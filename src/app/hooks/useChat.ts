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
  const [needsDatabaseSetup, setNeedsDatabaseSetup] = useState(false);
  const [conversations, setConversations] = useState<EnrichedConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [searchResults, setSearchResults] = useState<ChatProfile[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());

  const activeConvIdRef = useRef<string | null>(activeConversationId);
  activeConvIdRef.current = activeConversationId;
  const isChatOpenRef = useRef(isChatOpen);
  isChatOpenRef.current = isChatOpen;

  const refreshConversations = useCallback(async (silent = false) => {
    if (!myUserId) return;
    if (!silent) setLoadingConversations(true);
    const res = await chatService.fetchConversations(myUserId);
    if (res.missingTables) {
      setNeedsDatabaseSetup(true);
      setConversations([]);
    } else if (res.error) {
      if (!silent) setChatError(res.error);
    } else {
      setNeedsDatabaseSetup(false);
      setConversations(res.items);
    }
    if (!silent) setLoadingConversations(false);
  }, [myUserId]);

  const refreshMessages = useCallback(async (conversationId: string, silent = false) => {
    if (!conversationId) return;
    if (!silent) setLoadingMessages(true);
    const res = await chatService.fetchMessages(conversationId);
    if (res.error) {
      if (!silent) setChatError(res.error);
    } else {
      setMessages(res.messages);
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

  // 1. Register / sync own chat profile on login or profile edit
  useEffect(() => {
    if (!userProfile?.id) {
      setMyProfile(null);
      setConversations([]);
      setMessages([]);
      setActiveConversationId(null);
      setNeedsDatabaseSetup(false);
      return;
    }

    let cancelled = false;
    (async () => {
      const res = await chatService.upsertMyProfile({
        userId: userProfile.id,
        email: userProfile.email,
        username: userProfile.username,
        displayName: activeUserProfile.name || userProfile.name || 'TMD User',
        avatarType: activeUserProfile.avatarType,
        avatarValue: activeUserProfile.avatarValue,
        role: userProfile.isMainAdmin ? 'admin' : 'subadmin',
      });
      if (cancelled) return;
      if (res.missingTables) {
        setNeedsDatabaseSetup(true);
      } else {
        setNeedsDatabaseSetup(false);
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

  // 2. Heartbeat last_seen_at while logged in
  useEffect(() => {
    if (!myUserId || needsDatabaseSetup) return;
    const timer = setInterval(() => {
      if (navigator.onLine) {
        chatService.touchLastSeen(myUserId);
      }
    }, 45000);
    return () => clearInterval(timer);
  }, [myUserId, needsDatabaseSetup]);

  // 3. Realtime messages + conversations + presence tracking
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

    // Reliable fallback poll if Supabase replication is not enabled for custom tables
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
        refreshMessages(activeConversationId, false);
      }
    }
  }, [isChatOpen, activeConversationId, needsDatabaseSetup, refreshConversations, refreshMessages]);

  const searchTmdUsers = useCallback(
    async (query: string) => {
      if (!myUserId) return;
      setSearchLoading(true);
      const res = await chatService.searchUsers(query, myUserId);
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

  const openConversationWithUser = useCallback(
    async (peer: ChatProfile) => {
      if (!myUserId) return null;
      setChatError(null);
      const res = await chatService.getOrCreateConversation(myUserId, peer.user_id);
      if (res.error || !res.conversation) {
        setChatError(res.error || 'Could not start conversation');
        return null;
      }
      const convId = res.conversation.id;
      setConversations((prev) => {
        const exists = prev.some((c) => c.conversation.id === convId);
        if (exists) return prev;
        return [{ conversation: res.conversation!, peer, unreadCount: 0 }, ...prev];
      });
      setActiveConversationId(convId);
      await refreshMessages(convId, false);
      return convId;
    },
    [myUserId, refreshMessages]
  );

  const sendMessage = useCallback(
    async (text: string) => {
      if (!myUserId || !activeConversationId || !text.trim()) return false;
      setSending(true);
      setChatError(null);
      const senderName = activeUserProfile.name || userProfile?.name || 'TMD User';
      const res = await chatService.sendMessage({
        conversationId: activeConversationId,
        senderId: myUserId,
        senderName,
        body: text,
      });
      setSending(false);
      if (res.error || !res.message) {
        setChatError(res.error || 'Failed to send message');
        return false;
      }
      setMessages((prev) => {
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
                    last_message_text: res.message!.body.slice(0, 140),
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
    [myUserId, activeConversationId, activeUserProfile.name, userProfile?.name]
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
        setMessages([]);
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
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, []);

  const totalUnreadCount = useMemo(
    () => conversations.reduce((sum, item) => sum + (item.unreadCount || 0), 0),
    [conversations]
  );

  return {
    myUserId,
    myChatCode: myProfile?.chat_code || myChatCode,
    myProfile,
    needsDatabaseSetup,
    conversations,
    activeConversationId,
    setActiveConversationId,
    messages,
    searchResults,
    searchLoading,
    loadingConversations,
    loadingMessages,
    sending,
    chatError,
    setChatError,
    onlineUserIds,
    totalUnreadCount,
    refreshConversations,
    searchTmdUsers,
    openConversationWithUser,
    sendMessage,
    toggleBlockActiveConversation,
    deleteConversation,
    deleteMessage,
  };
}
