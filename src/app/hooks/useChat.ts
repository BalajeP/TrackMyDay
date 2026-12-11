import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { AppUserProfile } from '../services/subAdminService';
import {
  chatService,
  ChatProfile,
  ChatMessage,
  EnrichedConversation,
  generateDeterministicChatCode,
} from '../services/chatService';
import {
  ensureLocalIdentityKeypair,
  deriveRoomSharedKey,
  encryptChatMessage,
  decryptChatMessage,
} from '../utils/e2eeCrypto';
import {
  VanishMode,
  ChatContentPayload,
  serializeChatContent,
  parseChatContent,
  isMessageExpired,
} from '../utils/chatMediaAndExpiry';

interface ActiveAvatarInfo {
  name: string;
  avatarType: 'letter' | 'emoji' | 'photo';
  avatarValue: string;
}

export function useChat(
  userProfile: AppUserProfile | null,
  activeUserProfile: ActiveAvatarInfo,
  isChatOpen: boolean
) {
  const myUserId = userProfile?.id || '';
  const myChatCode = useMemo(() => generateDeterministicChatCode(myUserId), [myUserId]);

  const [myProfile, setMyProfile] = useState<ChatProfile | null>(null);
  const [myPrivateKeyBytes, setMyPrivateKeyBytes] = useState<Uint8Array | null>(null);
  const [needsDatabaseSetup, setNeedsDatabaseSetup] = useState(false);
  const [needsUpgradeMigration, setNeedsUpgradeMigration] = useState(false);
  const [conversations, setConversations] = useState<EnrichedConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [rawMessages, setRawMessages] = useState<ChatMessage[]>([]);
  const [searchResults, setSearchResults] = useState<ChatProfile[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [expiryTick, setExpiryTick] = useState(0);

  const activeConvIdRef = useRef<string | null>(activeConversationId);
  activeConvIdRef.current = activeConversationId;
  const isChatOpenRef = useRef(isChatOpen);
  isChatOpenRef.current = isChatOpen;

  const refreshConversations = useCallback(async (silent = false) => {
    if (!myUserId) return;
    if (!silent) setLoadingConversations(true);
    await chatService.purgeExpiredMessages();
    const res = await chatService.fetchConversations(myUserId);
    if (res.missingTables) {
      setNeedsDatabaseSetup(true);
      setConversations([]);
    } else if (res.error) {
      if (!silent) setChatError(res.error);
    } else {
      setNeedsDatabaseSetup(false);
      if (res.needsUpgrade) setNeedsUpgradeMigration(true);
      setConversations(res.items);
    }
    if (!silent) setLoadingConversations(false);
  }, [myUserId]);

  const refreshMessages = useCallback(async (conversationId: string, silent = false) => {
    if (!conversationId) return;
    if (!silent) setLoadingMessages(true);
    const res = await chatService.fetchMessages(conversationId);
    if (res.needsUpgrade) {
      setNeedsUpgradeMigration(true);
    }
    if (res.error) {
      if (!silent) setChatError(res.error);
    } else {
      setRawMessages(res.messages);
      if (isChatOpenRef.current && myUserId) {
        const hasUnreadFromPeer = res.messages.some(
          (m) => m.sender_id !== myUserId && !m.read_at
        );
        if (hasUnreadFromPeer) {
          await chatService.markConversationRead(conversationId, myUserId);
          setConversations((prev) =>
            prev.map((item) =>
              item.conversation.id === conversationId ? { ...item, unreadCount: 0 } : item
            )
          );
        }
      }
    }
    if (!silent) setLoadingMessages(false);
  }, [myUserId]);

  // 1. Register / sync own chat profile + X25519 identity keypair + purge old-month messages on login
  useEffect(() => {
    if (!userProfile?.id) {
      setMyProfile(null);
      setMyPrivateKeyBytes(null);
      setConversations([]);
      setRawMessages([]);
      setActiveConversationId(null);
      setNeedsDatabaseSetup(false);
      setNeedsUpgradeMigration(false);
      return;
    }

    let cancelled = false;
    (async () => {
      const existingRes = await chatService.fetchMyProfileRow(userProfile.id);
      if (cancelled) return;
      if (existingRes.missingTables) {
        setNeedsDatabaseSetup(true);
        return;
      }

      const { publicKeyB64, privateKeyBytes, encryptedBackup } = ensureLocalIdentityKeypair(
        userProfile.id,
        existingRes.profile?.e2ee_key_backup
      );
      setMyPrivateKeyBytes(privateKeyBytes);

      const res = await chatService.upsertMyProfile({
        userId: userProfile.id,
        email: userProfile.email,
        username: userProfile.username,
        displayName: activeUserProfile.name || userProfile.name || 'TMD User',
        avatarType: activeUserProfile.avatarType,
        avatarValue: activeUserProfile.avatarValue,
        role: userProfile.isMainAdmin ? 'admin' : 'subadmin',
        e2eePublicKey: publicKeyB64,
        e2eeKeyBackup: encryptedBackup,
      });

      if (cancelled) return;
      if (res.missingTables) {
        setNeedsDatabaseSetup(true);
      } else {
        setNeedsDatabaseSetup(false);
        setNeedsUpgradeMigration(res.needsUpgrade);
        if (res.profile) setMyProfile(res.profile);
        refreshConversations(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    userProfile?.id,
    userProfile?.email,
    userProfile?.username,
    userProfile?.name,
    userProfile?.isMainAdmin,
    activeUserProfile.name,
    activeUserProfile.avatarType,
    activeUserProfile.avatarValue,
    refreshConversations,
  ]);

  // 2. Heartbeat last_seen_at & live disappearing-message purge timer
  useEffect(() => {
    if (!myUserId || needsDatabaseSetup) return;
    const timer = setInterval(() => {
      setExpiryTick((t) => t + 1);
      if (navigator.onLine) {
        chatService.touchLastSeen(myUserId);
        chatService.purgeExpiredMessages();
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [myUserId, needsDatabaseSetup]);

  // 3. Realtime messages + conversations + profiles + presence tracking
  useEffect(() => {
    if (!myUserId || needsDatabaseSetup) return;

    const msgChannel = supabase
      .channel(`tmd-chat-sync-${myUserId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tmd_chat_messages' },
        (payload) => {
          const row = (payload.new || payload.old) as ChatMessage | undefined;
          if (!row?.conversation_id) return;

          if (row.conversation_id === activeConvIdRef.current && isChatOpenRef.current) {
            refreshMessages(row.conversation_id, true);
          }
          refreshConversations(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tmd_chat_conversations' },
        () => {
          refreshConversations(true);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'tmd_chat_profiles' },
        () => {
          refreshConversations(true);
        }
      )
      .subscribe();

    const presenceChannel = supabase.channel('tmd-chat-online', {
      config: { presence: { key: myUserId } },
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        setOnlineUserIds(new Set(Object.keys(state)));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({ user_id: myUserId, online_at: new Date().toISOString() });
        }
      });

    const fallbackTimer = setInterval(() => {
      if (!navigator.onLine) return;
      refreshConversations(true);
      if (isChatOpenRef.current && activeConvIdRef.current) {
        refreshMessages(activeConvIdRef.current, true);
      }
    }, 10000);

    return () => {
      clearInterval(fallbackTimer);
      supabase.removeChannel(msgChannel);
      supabase.removeChannel(presenceChannel);
    };
  }, [myUserId, needsDatabaseSetup, refreshConversations, refreshMessages]);

  // 4. Load messages when active conversation changes or modal opens
  useEffect(() => {
    if (isChatOpen && !needsDatabaseSetup) {
      refreshConversations(true);
      if (activeConversationId) {
        const activeConv = conversations.find((c) => c.conversation.id === activeConversationId);
        if (activeConv?.conversation.status === 'accepted') {
          refreshMessages(activeConversationId, false);
        } else {
          setRawMessages([]);
        }
      } else {
        setRawMessages([]);
      }
    }
  }, [isChatOpen, activeConversationId, needsDatabaseSetup, refreshConversations, refreshMessages]);

  const activeEnriched = useMemo(
    () => conversations.find((c) => c.conversation.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  // Derive shared X25519 conversation key when accepted and both keys exist
  const activeSharedKey = useMemo(() => {
    if (
      !myPrivateKeyBytes ||
      !activeEnriched ||
      activeEnriched.conversation.status !== 'accepted' ||
      !activeEnriched.peer.e2ee_public_key
    ) {
      return null;
    }
    return deriveRoomSharedKey(
      myPrivateKeyBytes,
      activeEnriched.peer.e2ee_public_key,
      activeEnriched.conversation.room_key
    );
  }, [myPrivateKeyBytes, activeEnriched]);

  const messages = useMemo<ChatMessage[]>(() => {
    void expiryTick;
    return rawMessages
      .filter((msg) => !isMessageExpired(msg.expires_at, msg.created_at))
      .map((msg) => {
        const dec = decryptChatMessage(activeSharedKey, msg.body);
        const parsedContent = !dec.locked ? parseChatContent(dec.text) : undefined;
        return {
          ...msg,
          decryptedBody: dec.text,
          parsedContent,
          isEncrypted: dec.encrypted,
          isLocked: dec.locked,
        };
      });
  }, [rawMessages, activeSharedKey, expiryTick]);

  const searchTmdUsers = useCallback(
    async (query: string) => {
      if (!myUserId) return;
      const trimmed = query.trim();
      if (!trimmed) {
        setSearchResults([]);
        return;
      }
      setSearchLoading(true);
      const res = await chatService.searchUsers(trimmed, myUserId);
      if (res.missingTables) {
        setNeedsDatabaseSetup(true);
        setSearchResults([]);
      } else {
        setSearchResults(res.users);
      }
      setSearchLoading(false);
    },
    [myUserId]
  );

  const sendChatRequest = useCallback(
    async (peer: ChatProfile) => {
      if (!myUserId) return null;
      setChatError(null);
      const res = await chatService.sendChatRequest(myUserId, peer.user_id);
      if (res.needsUpgrade) {
        setNeedsUpgradeMigration(true);
      }
      if (res.error || !res.conversation) {
        setChatError(res.error || 'Could not send chat request');
        return null;
      }
      const convId = res.conversation.id;
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.conversation.id === convId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], conversation: res.conversation!, peer };
          return updated;
        }
        return [{ conversation: res.conversation!, peer, unreadCount: 0 }, ...prev];
      });
      setActiveConversationId(convId);
      if (res.conversation.status === 'accepted') {
        await refreshMessages(convId, false);
      } else {
        setRawMessages([]);
      }
      return convId;
    },
    [myUserId, refreshMessages]
  );

  const acceptChatRequest = useCallback(
    async (conversationId: string) => {
      setChatError(null);
      const res = await chatService.updateConversationStatus(conversationId, 'accepted');
      if (res.error) {
        setChatError(res.error);
        return false;
      }
      setConversations((prev) =>
        prev.map((c) =>
          c.conversation.id === conversationId
            ? { ...c, conversation: { ...c.conversation, status: 'accepted' } }
            : c
        )
      );
      setActiveConversationId(conversationId);
      await refreshMessages(conversationId, false);
      return true;
    },
    [refreshMessages]
  );

  const declineChatRequest = useCallback(async (conversationId: string) => {
    setChatError(null);
    const res = await chatService.updateConversationStatus(conversationId, 'declined');
    if (res.error) {
      setChatError(res.error);
      return false;
    }
    setConversations((prev) =>
      prev.map((c) =>
        c.conversation.id === conversationId
          ? { ...c, conversation: { ...c.conversation, status: 'declined' } }
          : c
      )
    );
    return true;
  }, []);

  const setConversationVanishMode = useCallback(
    async (conversationId: string, vanishMode: VanishMode) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.conversation.id === conversationId
            ? { ...c, conversation: { ...c.conversation, vanish_mode: vanishMode } }
            : c
        )
      );
      const res = await chatService.updateConversationVanishMode(conversationId, vanishMode);
      if (res.needsUpgrade) {
        setNeedsUpgradeMigration(true);
      }
    },
    []
  );

  const sendContentMessage = useCallback(
    async (payload: ChatContentPayload, vanishOverride?: VanishMode) => {
      if (!myUserId || !activeConversationId) return false;
      if (payload.kind === 'text' && !payload.text.trim()) return false;
      if (!activeEnriched || activeEnriched.conversation.status !== 'accepted') {
        setChatError('Chat request must be accepted before sending encrypted messages.');
        return false;
      }
      if (!activeSharedKey) {
        setChatError(
          'Waiting for End-to-End Encryption key exchange with recipient (ask them to open Track My Day once after update).'
        );
        return false;
      }

      const mode: VanishMode = vanishOverride || activeEnriched.conversation.vanish_mode || 'month_end';
      const serialized = serializeChatContent(
        payload.kind === 'text' ? { kind: 'text', text: payload.text.trim() } : payload
      );
      const encryptedBody = encryptChatMessage(activeSharedKey, serialized);

      const previewLabel =
        payload.kind === 'image'
          ? 'Encrypted image'
          : payload.kind === 'gif'
          ? 'Encrypted GIF'
          : 'Encrypted message';

      setSending(true);
      setChatError(null);
      const senderName = activeUserProfile.name || userProfile?.name || 'TMD User';

      const res = await chatService.sendMessage({
        conversationId: activeConversationId,
        senderId: myUserId,
        senderName,
        encryptedBody,
        isEncrypted: true,
        vanishMode: mode,
        previewLabel,
      });
      setSending(false);
      if (res.needsUpgrade) {
        setNeedsUpgradeMigration(true);
      }
      if (res.error || !res.message) {
        setChatError(res.error || 'Failed to send message');
        return false;
      }
      setRawMessages((prev) => {
        if (prev.some((m) => m.id === res.message!.id)) return prev;
        return [...prev, res.message!];
      });
      setConversations((prev) =>
        prev
          .map((c) =>
            c.conversation.id === activeConversationId
              ? {
                  ...c,
                  conversation: {
                    ...c.conversation,
                    last_message_text: previewLabel,
                    last_message_at: res.message!.created_at,
                  },
                }
              : c
          )
          .sort(
            (a, b) =>
              new Date(b.conversation.last_message_at).getTime() -
              new Date(a.conversation.last_message_at).getTime()
          )
      );
      return true;
    },
    [
      myUserId,
      activeConversationId,
      activeEnriched,
      activeSharedKey,
      activeUserProfile.name,
      userProfile?.name,
    ]
  );

  const sendMessage = useCallback(
    async (text: string, vanishOverride?: VanishMode) => {
      return sendContentMessage({ kind: 'text', text }, vanishOverride);
    },
    [sendContentMessage]
  );

  const toggleBlockActiveConversation = useCallback(
    async (conversationId: string, currentlyBlockedByMe: boolean) => {
      if (!myUserId) return;
      const nextVal = currentlyBlockedByMe ? null : myUserId;
      const res = await chatService.setConversationBlocked(conversationId, nextVal);
      if (res.error) {
        setChatError(res.error);
        return;
      }
      setConversations((prev) =>
        prev.map((c) =>
          c.conversation.id === conversationId
            ? { ...c, conversation: { ...c.conversation, blocked_by: nextVal } }
            : c
        )
      );
    },
    [myUserId]
  );

  const deleteConversation = useCallback(
    async (conversationId: string) => {
      const res = await chatService.deleteConversation(conversationId);
      if (res.error) {
        setChatError(res.error);
        return;
      }
      setConversations((prev) => prev.filter((c) => c.conversation.id !== conversationId));
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setRawMessages([]);
      }
    },
    [activeConversationId]
  );

  const deleteMessage = useCallback(async (messageId: string) => {
    const res = await chatService.deleteMessage(messageId);
    if (res.error) {
      setChatError(res.error);
      return;
    }
    setRawMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, []);

  const incomingRequestCount = useMemo(
    () =>
      conversations.filter(
        (c) =>
          c.conversation.status === 'pending' &&
          c.conversation.initiated_by !== myUserId &&
          !c.conversation.blocked_by
      ).length,
    [conversations, myUserId]
  );

  const totalUnreadCount = useMemo(
    () =>
      conversations.reduce((sum, item) => sum + (item.unreadCount || 0), 0) +
      incomingRequestCount,
    [conversations, incomingRequestCount]
  );

  return {
    myUserId,
    myChatCode: myProfile?.chat_code || myChatCode,
    myPublicKeyB64: myProfile?.e2ee_public_key || null,
    myProfile,
    needsDatabaseSetup,
    needsUpgradeMigration,
    conversations,
    activeConversationId,
    setActiveConversationId,
    messages,
    isActiveThreadE2EE: Boolean(activeSharedKey),
    searchResults,
    searchLoading,
    loadingConversations,
    loadingMessages,
    sending,
    chatError,
    setChatError,
    onlineUserIds,
    incomingRequestCount,
    totalUnreadCount,
    refreshConversations,
    searchTmdUsers,
    sendChatRequest,
    acceptChatRequest,
    declineChatRequest,
    setConversationVanishMode,
    sendContentMessage,
    sendMessage,
    toggleBlockActiveConversation,
    deleteConversation,
    deleteMessage,
  };
}
