import { useState, useEffect, useRef } from 'react';
import {
  MessageSquareText,
  X,
  Search,
  Send,
  Copy,
  Check,
  CheckCheck,
  ChevronLeft,
  Info,
  UserPlus,
  Users,
  ShieldBan,
  ShieldCheck,
  Trash2,
  RefreshCw,
  Database,
  Loader2,
  WifiOff,
  Lock,
  Clock,
  CheckCircle2,
  XCircle,
  ImagePlus,
  Film,
  Timer,
  AlertTriangle,
  Settings,
} from 'lucide-react';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import {
  CHAT_SETUP_SQL,
  CHAT_UPGRADE_007_SQL,
  ChatMessage,
  ChatProfile,
  EnrichedConversation,
} from '../services/chatService';
import {
  VanishMode,
  VANISH_OPTIONS,
  ChatContentPayload,
  CURATED_CHAT_GIFS,
  prepareChatImageFile,
  getMonthEndCountdownInfo,
  formatExpiryRemaining,
  parseChatContent,
} from '../utils/chatMediaAndExpiry';

interface ChatBoxModalProps {
  onClose: () => void;
  myUserId: string;
  myChatCode: string;
  myDisplayName: string;
  myAvatarType?: 'photo' | 'emoji' | 'letter';
  myAvatarValue?: string;
  needsDatabaseSetup: boolean;
  needsUpgradeMigration: boolean;
  isActiveThreadE2EE: boolean;
  incomingRequestCount: number;
  conversations: EnrichedConversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string | null) => void;
  messages: ChatMessage[];
  searchResults: ChatProfile[];
  searchLoading: boolean;
  loadingConversations: boolean;
  loadingMessages: boolean;
  sending: boolean;
  chatError: string | null;
  onClearError: () => void;
  onlineUserIds: Set<string>;
  onRefresh: () => void;
  onSearchUsers: (query: string) => void;
  onSendChatRequest: (peer: ChatProfile) => Promise<string | null>;
  onAcceptChatRequest: (conversationId: string) => Promise<boolean>;
  onDeclineChatRequest: (conversationId: string) => Promise<boolean>;
  onSetVanishMode: (conversationId: string, mode: VanishMode) => Promise<void>;
  onSendContentMessage: (payload: ChatContentPayload, vanishOverride?: VanishMode) => Promise<boolean>;
  onToggleBlock: (conversationId: string, currentlyBlockedByMe: boolean) => Promise<void>;
  onDeleteConversation: (conversationId: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to textarea selection copy
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function maskEmail(email?: string | null): string {
  if (!email) return '';
  const [local, domain] = email.split('@');
  if (!domain) return email;
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

function isRecentlyOnline(profile: ChatProfile, onlineSet: Set<string>): boolean {
  if (onlineSet.has(profile.user_id)) return true;
  if (!profile.last_seen_at) return false;
  const diffMs = Date.now() - new Date(profile.last_seen_at).getTime();
  return diffMs >= 0 && diffMs < 90 * 1000;
}

function formatMessageTime(iso: string): string {
  try {
    return format(parseISO(iso), 'h:mm a');
  } catch {
    return '';
  }
}

function formatDateDivider(iso: string): string {
  try {
    const dt = parseISO(iso);
    if (isToday(dt)) return 'Today';
    if (isYesterday(dt)) return 'Yesterday';
    return format(dt, 'MMM d, yyyy');
  } catch {
    return '';
  }
}

function ChatAvatar({
  profile,
  isOnline,
  size = 'md',
}: {
  profile: ChatProfile;
  isOnline: boolean;
  size?: 'sm' | 'md';
}) {
  const dimClass = size === 'sm' ? 'w-9 h-9 text-xs' : 'w-10 h-10 text-sm';
  return (
    <div className="relative shrink-0">
      <div
        className={`${dimClass} rounded-full bg-indigo-100 dark:bg-indigo-950 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center font-bold text-indigo-700 dark:text-indigo-300 overflow-hidden`}
      >
        {profile.avatar_type === 'photo' && profile.avatar_value ? (
          <img
            src={profile.avatar_value}
            alt={profile.display_name}
            className="w-full h-full object-cover"
          />
        ) : profile.avatar_type === 'emoji' && profile.avatar_value ? (
          <span className="text-base leading-none">{profile.avatar_value}</span>
        ) : (
          <span>{(profile.display_name || 'T').charAt(0).toUpperCase()}</span>
        )}
      </div>
      {isOnline && (
        <span
          title="Online now"
          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-gray-800"
        />
      )}
    </div>
  );
}

export default function ChatBoxModal({
  onClose,
  myUserId,
  myChatCode,
  myDisplayName,
  myAvatarType = 'letter',
  myAvatarValue,
  needsDatabaseSetup,
  needsUpgradeMigration,
  isActiveThreadE2EE,
  incomingRequestCount,
  conversations,
  activeConversationId,
  onSelectConversation,
  messages,
  searchResults,
  searchLoading,
  loadingConversations,
  loadingMessages,
  sending,
  chatError,
  onClearError,
  onlineUserIds,
  onRefresh,
  onSearchUsers,
  onSendChatRequest,
  onAcceptChatRequest,
  onDeclineChatRequest,
  onSetVanishMode,
  onSendContentMessage,
  onToggleBlock,
  onDeleteConversation,
  onDeleteMessage,
}: ChatBoxModalProps) {
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'requests' | 'directory'>('chats');
  const [searchInput, setSearchInput] = useState('');
  const [draft, setDraft] = useState('');
  const [showInfoHelp, setShowInfoHelp] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedUpgradeSql, setCopiedUpgradeSql] = useState(false);
  const [confirmDeleteConv, setConfirmDeleteConv] = useState(false);
  const [showThreadSettings, setShowThreadSettings] = useState(false);

  // Media & GIF & Lightbox state
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [customGifUrl, setCustomGifUrl] = useState('');
  const [pendingMedia, setPendingMedia] = useState<{
    kind: 'image' | 'gif';
    dataUrl: string;
    caption: string;
  } | null>(null);
  const [mediaPrepError, setMediaPrepError] = useState<string | null>(null);
  const [lightboxMediaUrl, setLightboxMediaUrl] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const gifFileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const infoPopoverRef = useRef<HTMLDivElement>(null);
  const threadSettingsRef = useRef<HTMLDivElement>(null);

  const monthEndInfo = getMonthEndCountdownInfo();
  const activeEnriched = conversations.find((c) => c.conversation.id === activeConversationId) || null;
  const activeVanishMode: VanishMode = activeEnriched?.conversation.vanish_mode || 'month_end';

  const acceptedConversations = conversations.filter((c) => c.conversation.status === 'accepted');
  const requestConversations = conversations.filter((c) => c.conversation.status !== 'accepted');

  // Auto-search directory only when query has >= 2 chars
  useEffect(() => {
    if (needsDatabaseSetup) return;
    const trimmed = searchInput.trim();
    if (trimmed.length >= 2) {
      const timer = setTimeout(() => {
        onSearchUsers(trimmed);
      }, 250);
      return () => clearTimeout(timer);
    } else {
      onSearchUsers('');
    }
  }, [searchInput, needsDatabaseSetup, onSearchUsers]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConversationId]);

  useEffect(() => {
    setConfirmDeleteConv(false);
    setShowThreadSettings(false);
    setShowGifPicker(false);
    setPendingMedia(null);
    setMediaPrepError(null);
  }, [activeConversationId]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showInfoHelp && infoPopoverRef.current && !infoPopoverRef.current.contains(target)) {
        setShowInfoHelp(false);
      }
      if (showThreadSettings && threadSettingsRef.current && !threadSettingsRef.current.contains(target)) {
        setShowThreadSettings(false);
        setConfirmDeleteConv(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowInfoHelp(false);
        setShowThreadSettings(false);
        setConfirmDeleteConv(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showInfoHelp, showThreadSettings]);

  const myHeaderProfile: ChatProfile = {
    user_id: myUserId,
    chat_code: myChatCode,
    username: myDisplayName,
    email: null,
    display_name: myDisplayName || 'User',
    avatar_type: myAvatarType,
    avatar_value: myAvatarValue || (myDisplayName || 'U').charAt(0).toUpperCase(),
    role: 'user',
    public_key: null,
    last_seen_at: new Date().toISOString(),
  };

  const handleCopyMyId = async () => {
    const ok = await copyTextSafe(myChatCode);
    if (ok) {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    }
  };

  const handleCopySql = async () => {
    const ok = await copyTextSafe(CHAT_SETUP_SQL);
    if (ok) {
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    }
  };

  const handleCopyUpgradeSql = async () => {
    const ok = await copyTextSafe(CHAT_UPGRADE_007_SQL);
    if (ok) {
      setCopiedUpgradeSql(true);
      setTimeout(() => setCopiedUpgradeSql(false), 2000);
    }
  };

  const handleSelectImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaPrepError(null);
    try {
      const prepared = await prepareChatImageFile(file);
      setPendingMedia({ kind: prepared.kind, dataUrl: prepared.dataUrl, caption: '' });
      setShowGifPicker(false);
    } catch (err: any) {
      setMediaPrepError(err?.message || 'Could not process image.');
    }
  };

  const handleSendPendingMedia = async () => {
    if (!pendingMedia || sending) return;
    const item = pendingMedia;
    setPendingMedia(null);
    const payload: ChatContentPayload =
      item.kind === 'gif'
        ? { kind: 'gif', url: item.dataUrl, caption: item.caption.trim() || undefined }
        : { kind: 'image', dataUrl: item.dataUrl, caption: item.caption.trim() || undefined };

    const ok = await onSendContentMessage(payload, activeVanishMode);
    if (!ok) {
      setPendingMedia(item);
    }
  };

  const handleSendCuratedGif = async (url: string, label?: string) => {
    setShowGifPicker(false);
    await onSendContentMessage({ kind: 'gif', url, label }, activeVanishMode);
  };

  const handleSendCustomGifUrl = async () => {
    const trimmed = customGifUrl.trim();
    if (!trimmed) return;
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
      setCustomGifUrl('');
      setShowGifPicker(false);
      await onSendContentMessage({ kind: 'gif', url: parsed.toString() }, activeVanishMode);
    } catch {
      setMediaPrepError('Please enter a valid http/https GIF URL.');
    }
  };

  const handleSend = async () => {
    if (pendingMedia) {
      await handleSendPendingMedia();
      return;
    }
    if (!draft.trim() || sending) return;
    const text = draft;
    setDraft('');
    const ok = await onSendContentMessage({ kind: 'text', text }, activeVanishMode);
    if (!ok) {
      setDraft(text);
    }
  };

  const filteredAccepted = searchInput.trim()
    ? acceptedConversations.filter((item) => {
        const q = searchInput.toLowerCase();
        return (
          item.peer.display_name.toLowerCase().includes(q) ||
          (item.peer.email || '').toLowerCase().includes(q) ||
          (item.peer.username || '').toLowerCase().includes(q) ||
          item.peer.chat_code.toLowerCase().includes(q)
        );
      })
    : acceptedConversations;

  const isBlocked = Boolean(activeEnriched?.conversation.blocked_by);
  const isBlockedByMe = activeEnriched?.conversation.blocked_by === myUserId;
  const convStatus = activeEnriched?.conversation.status || 'pending';
  const isIncomingPending =
    convStatus === 'pending' && activeEnriched?.conversation.initiated_by !== myUserId;
  const isOutgoingPending =
    convStatus === 'pending' && activeEnriched?.conversation.initiated_by === myUserId;

  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white dark:bg-gray-900 rounded-none sm:rounded-2xl shadow-2xl border-0 sm:border border-gray-200 dark:border-gray-700 w-full max-w-4xl h-dvh sm:h-[85dvh] flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ChatAvatar profile={myHeaderProfile} isOnline={navigator.onLine} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-gray-100 truncate">
                  {myDisplayName}
                </h2>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[9px] font-bold shrink-0">
                  <Lock className="w-2.5 h-2.5" />
                  <span>E2EE</span>
                </span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                TMD Chat · <span className="font-mono font-semibold">{myChatCode}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div ref={infoPopoverRef} className="relative group/info">
              <button
                type="button"
                onClick={() => setShowInfoHelp((v) => !v)}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  showInfoHelp
                    ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                    : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
                aria-label="Chat Box Info"
                aria-expanded={showInfoHelp}
              >
                <Info className="w-4.5 h-4.5" />
              </button>

              {/* Simplified Hover & Click Info Tooltip */}
              <div
                role="tooltip"
                className={`${
                  showInfoHelp ? 'block' : 'hidden group-hover/info:block'
                } absolute right-0 top-full mt-2 w-72 sm:w-80 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-xl p-3.5 text-left z-50 space-y-2.5 animate-in fade-in duration-150`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>E2EE &amp; Auto-Vanish</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMyId}
                    className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedId ? 'Copied' : myChatCode}</span>
                  </button>
                </div>

                <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
                  Find users &amp; send a <strong>Chat Request</strong>. Once accepted, messages, images &amp; GIFs are end-to-end encrypted (X25519).
                </p>

                <div className="px-2.5 py-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5 leading-snug">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    All messages automatically vanish at <strong>Month End</strong> ({monthEndInfo.endDateLabel} ·{' '}
                    {monthEndInfo.daysRemaining === 0 ? 'today!' : `${monthEndInfo.daysRemaining}d left`}) or earlier via{' '}
                    <strong>1d / 2d / 1w</strong> vanish settings.
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
              title="Refresh Chats"
              aria-label="Refresh Chats"
            >
              <RefreshCw className={`w-4 h-4 ${loadingConversations ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
              title="Close Chat"
              aria-label="Close Chat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Upgrade 007 + 008 Migration Banner */}
        {!needsDatabaseSetup && needsUpgradeMigration && (
          <div className="px-4 py-2 bg-amber-100/70 dark:bg-amber-950/70 border-b border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-semibold">
              Run <code className="font-mono">007</code> / <code className="font-mono">008</code> SQL in Supabase SQL Editor for database-level Request/Accept, E2EE keys &amp; Month-End vanish cleanup.
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyUpgradeSql}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                {copiedUpgradeSql ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedUpgradeSql ? 'Copied SQL!' : 'Copy Upgrade SQL'}</span>
              </button>
              <button
                type="button"
                onClick={onRefresh}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-amber-300 dark:border-amber-700 text-[11px] font-bold cursor-pointer"
              >
                Re-Check
              </button>
            </div>
          </div>
        )}

        {/* Offline / Error strip */}
        {!navigator.onLine && (
          <div className="px-4 py-2 bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900 text-[11px] font-semibold text-red-700 dark:text-red-300 flex items-center gap-2 shrink-0">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>You are offline. Turn on Wi-Fi or mobile data to send &amp; receive messages.</span>
          </div>
        )}

        {(chatError || mediaPrepError) && (
          <div className="px-4 py-2 bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2 shrink-0">
            <span className="truncate">{chatError || mediaPrepError}</span>
            <button
              type="button"
              onClick={() => {
                onClearError();
                setMediaPrepError(null);
              }}
              className="text-[11px] font-bold underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Database Setup Required View */}
        {needsDatabaseSetup ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-8 flex items-center justify-center">
            <div className="max-w-xl w-full p-5 sm:p-6 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-gray-800 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-gray-100">
                    One-Time Supabase Chat Setup Needed
                  </h3>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 leading-relaxed">
                    Run migrations <code className="font-mono text-[11px]">006</code>,{' '}
                    <code className="font-mono text-[11px]">007</code> &amp;{' '}
                    <code className="font-mono text-[11px]">008</code> in your Supabase SQL Editor, then tap Re-Check.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                >
                  {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSql ? 'Copied SQL Script!' : 'Copy Full SQL Script'}</span>
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-800 dark:text-gray-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>I Ran It — Re-Check</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Main Responsive 2-Pane Chat Area */
          <div className="flex-1 flex overflow-hidden">
            {/* LEFT PANE: Chats / Requests / Find Users */}
            <div
              className={`${
                activeEnriched ? 'hidden md:flex' : 'flex'
              } w-full md:w-80 border-r border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/70 flex-col shrink-0`}
            >
              {/* Own Shareable Chat ID Strip */}
              <div className="px-3.5 py-2 border-b border-gray-100 dark:border-gray-800 bg-white/80 dark:bg-gray-800/60 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 block">
                    Your TMD Chat ID
                  </span>
                  <span className="text-xs font-extrabold font-mono text-indigo-600 dark:text-indigo-400">
                    {myChatCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyMyId}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
                >
                  {copiedId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedId ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {/* Search Input & 3 Sub-Tabs */}
              <div className="p-2.5 space-y-2 border-b border-gray-100 dark:border-gray-800">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchInput(val);
                      if (val.trim().length >= 2 && sidebarTab !== 'directory') {
                        setSidebarTab('directory');
                      }
                    }}
                    placeholder="Search email, name or TMD-ID..."
                    className="w-full pl-8 pr-7 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => setSearchInput('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1 bg-gray-200/70 dark:bg-gray-800 p-0.5 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSidebarTab('chats')}
                    className={`py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      sidebarTab === 'chats'
                        ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400'
                    }`}
                  >
                    <MessageSquareText className="w-3 h-3" />
                    <span>Chats ({acceptedConversations.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSidebarTab('requests')}
                    className={`py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer relative ${
                      sidebarTab === 'requests'
                        ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    <span>Requests</span>
                    {incomingRequestCount > 0 && (
                      <span className="px-1 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-extrabold leading-none">
                        {incomingRequestCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSidebarTab('directory')}
                    className={`py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      sidebarTab === 'directory'
                        ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400'
                    }`}
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>Find</span>
                  </button>
                </div>
              </div>

              {/* Tab Content List */}
              <div className="flex-1 overflow-y-auto touch-scroll p-2 space-y-1.5">
                {sidebarTab === 'chats' && (
                  filteredAccepted.length === 0 ? (
                    <div className="text-center py-10 px-4 space-y-3">
                      <Users className="w-9 h-9 text-gray-300 dark:text-gray-600 mx-auto" />
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                          No connected chats yet
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                          Search someone under <strong>Find</strong> to send a Chat Request. Messaging unlocks once accepted.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSidebarTab('directory')}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Find a User</span>
                      </button>
                    </div>
                  ) : (
                    filteredAccepted.map(({ conversation, peer, unreadCount }) => {
                      const isActive = conversation.id === activeConversationId;
                      const online = isRecentlyOnline(peer, onlineUserIds);
                      return (
                        <button
                          key={conversation.id}
                          type="button"
                          onClick={() => onSelectConversation(conversation.id)}
                          className={`w-full p-2.5 rounded-xl text-left flex items-center gap-2.5 transition-all cursor-pointer border ${
                            isActive
                              ? 'bg-indigo-50/90 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 shadow-2xs'
                              : 'bg-white dark:bg-gray-800/80 border-gray-100 dark:border-gray-800 hover:border-gray-200 dark:hover:border-gray-700'
                          }`}
                        >
                          <ChatAvatar profile={peer} isOnline={online} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate flex items-center gap-1">
                                <Lock className="w-3 h-3 text-emerald-500 shrink-0" />
                                <span className="truncate">{peer.display_name}</span>
                              </span>
                              <span className="text-[10px] text-gray-400 dark:text-gray-500 shrink-0">
                                {formatMessageTime(conversation.last_message_at)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1.5 mt-0.5">
                              <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                {conversation.blocked_by
                                  ? 'Blocked'
                                  : conversation.last_message_text || 'E2EE chat ready — say hi!'}
                              </span>
                              {unreadCount > 0 && (
                                <span className="px-1.5 py-0.2 min-w-[18px] text-center rounded-full bg-indigo-600 text-white text-[10px] font-extrabold shrink-0">
                                  {unreadCount > 99 ? '99+' : unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )
                )}

                {sidebarTab === 'requests' && (
                  requestConversations.length === 0 ? (
                    <div className="text-center py-10 px-4 text-xs text-gray-500 dark:text-gray-400">
                      No pending chat requests right now.
                    </div>
                  ) : (
                    requestConversations.map(({ conversation, peer }) => {
                      const incoming =
                        conversation.status === 'pending' &&
                        conversation.initiated_by !== myUserId;
                      const outgoing =
                        conversation.status === 'pending' &&
                        conversation.initiated_by === myUserId;
                      return (
                        <div
                          key={conversation.id}
                          onClick={() => onSelectConversation(conversation.id)}
                          className={`p-2.5 rounded-xl bg-white dark:bg-gray-800 border transition-all cursor-pointer space-y-2 ${
                            conversation.id === activeConversationId
                              ? 'border-indigo-300 dark:border-indigo-700'
                              : 'border-gray-100 dark:border-gray-700'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <ChatAvatar profile={peer} isOnline={isRecentlyOnline(peer, onlineUserIds)} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                                  {peer.display_name}
                                </span>
                                <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 shrink-0">
                                  {peer.chat_code}
                                </span>
                              </div>
                              <span className="text-[10px] text-gray-500 dark:text-gray-400 block truncate">
                                {incoming
                                  ? 'Incoming chat request'
                                  : outgoing
                                  ? 'Pending approval...'
                                  : 'Request declined'}
                              </span>
                            </div>
                          </div>

                          {incoming && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center gap-1.5 pt-1 border-t border-gray-100 dark:border-gray-700"
                            >
                              <button
                                type="button"
                                onClick={async () => {
                                  await onAcceptChatRequest(conversation.id);
                                  setSidebarTab('chats');
                                }}
                                className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Accept</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeclineChatRequest(conversation.id)}
                                className="flex-1 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-red-50 dark:hover:bg-red-950/50 text-gray-700 dark:text-gray-200 hover:text-red-600 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Decline</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )
                )}

                {sidebarTab === 'directory' && (
                  <div className="space-y-2">
                    {searchInput.trim().length < 2 ? (
                      <div className="text-center py-8 px-3 space-y-2">
                        <Search className="w-7 h-7 text-gray-300 dark:text-gray-600 mx-auto" />
                        <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                          Search to Connect
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                          Enter at least 2 characters of someone&apos;s{' '}
                          <strong>Email</strong>, <strong>Username</strong>, <strong>Name</strong>, or{' '}
                          <code className="font-mono font-bold">TMD-XXXX</code> ID to send an encrypted chat request.
                        </p>
                      </div>
                    ) : searchLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
                      </div>
                    ) : searchResults.length === 0 ? (
                      <div className="text-center py-8 px-3 text-xs text-gray-500 dark:text-gray-400">
                        No TMD user found matching &quot;{searchInput}&quot;.
                      </div>
                    ) : (
                      searchResults.map((peer) => {
                        const existing = conversations.find(
                          (c) =>
                            c.conversation.participant_a === peer.user_id ||
                            c.conversation.participant_b === peer.user_id
                        );
                        const existingStatus = existing?.conversation.status;
                        const statusLabel =
                          existingStatus === 'accepted'
                            ? 'Open'
                            : existingStatus === 'pending'
                            ? existing?.conversation.initiated_by === myUserId
                              ? 'Pending'
                              : 'Respond'
                            : 'Request';

                        return (
                          <button
                            key={peer.user_id}
                            type="button"
                            onClick={async () => {
                              if (existing) {
                                onSelectConversation(existing.conversation.id);
                                setSidebarTab(existing.conversation.status === 'accepted' ? 'chats' : 'requests');
                              } else {
                                await onSendChatRequest(peer);
                                setSidebarTab('requests');
                              }
                              setSearchInput('');
                            }}
                            className="w-full p-2.5 rounded-xl bg-white dark:bg-gray-800/90 border border-gray-100 dark:border-gray-700/80 hover:border-indigo-300 dark:hover:border-indigo-700 flex items-center gap-2.5 text-left transition-all cursor-pointer"
                          >
                            <ChatAvatar profile={peer} isOnline={isRecentlyOnline(peer, onlineUserIds)} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                                  {peer.display_name}
                                </span>
                                <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 shrink-0">
                                  {peer.chat_code}
                                </span>
                              </div>
                              <span className="text-[10px] text-gray-500 dark:text-gray-400 block truncate">
                                {existingStatus === 'accepted'
                                  ? peer.email || peer.username
                                  : maskEmail(peer.email) || peer.username || 'TMD Account'}
                              </span>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-1 rounded-lg shrink-0 ${
                                statusLabel === 'Open'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : statusLabel === 'Pending'
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                  : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT PANE: Request Approval Card OR E2EE Media/Vanish Active Thread */}
            <div
              className={`${
                activeEnriched ? 'flex' : 'hidden md:flex'
              } flex-1 flex-col bg-white dark:bg-gray-900 min-w-0`}
            >
              {!activeEnriched ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Lock className="w-7 h-7" />
                  </div>
                  <div className="max-w-sm space-y-1">
                    <h3 className="text-sm font-extrabold text-gray-900 dark:text-gray-100">
                      Private, Request-Approved E2EE Chat
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                      Send encrypted text, photos, and GIFs with disappearing timers (`1d`, `2d`, `1w`) and automatic monthly cleanup.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Thread Header + Disappearing Timer Control */}
                  <div className="px-3 sm:px-4 py-2.5 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2 bg-gray-50/50 dark:bg-gray-900/60 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectConversation(null)}
                        className="md:hidden p-1.5 rounded-lg hover:bg-gray-200/70 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300 cursor-pointer shrink-0"
                        aria-label="Back to chats"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <ChatAvatar
                        profile={activeEnriched.peer}
                        isOnline={isRecentlyOnline(activeEnriched.peer, onlineUserIds)}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                            {activeEnriched.peer.display_name}
                          </h3>
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 shrink-0">
                            {activeEnriched.peer.chat_code}
                          </span>
                          {convStatus === 'accepted' && isActiveThreadE2EE && (
                            <span
                              title="End-to-End Encrypted via X25519 + HMAC-SHA256"
                              className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 shrink-0"
                            >
                              <Lock className="w-2.5 h-2.5" />
                              <span className="hidden sm:inline">E2EE</span>
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                          {convStatus !== 'accepted'
                            ? convStatus === 'pending'
                              ? 'Pending chat request approval'
                              : 'Chat request declined'
                            : isRecentlyOnline(activeEnriched.peer, onlineUserIds)
                            ? 'Online now'
                            : 'End-to-End Encrypted'}
                        </p>
                      </div>
                    </div>

                    {/* Chat Settings Menu (Vanish Mode, Block, Delete Chat) */}
                    <div ref={threadSettingsRef} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setShowThreadSettings((v) => !v);
                          setConfirmDeleteConv(false);
                        }}
                        className={`p-2 rounded-xl transition-colors cursor-pointer flex items-center gap-1 ${
                          showThreadSettings
                            ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                            : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                        }`}
                        title="Chat Settings"
                        aria-label="Chat Settings"
                        aria-expanded={showThreadSettings}
                      >
                        <Settings className="w-4 h-4" />
                      </button>

                      {showThreadSettings && (
                        <div className="absolute right-0 top-full mt-1.5 w-60 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-xl z-40 p-2 space-y-1.5 animate-in fade-in duration-150">
                          {convStatus === 'accepted' && (
                            <div className="px-2 py-1.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/60 space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-bold text-amber-800 dark:text-amber-200">
                                <span className="flex items-center gap-1.5">
                                  <Timer className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                  <span>Vanish Mode</span>
                                </span>
                                <span className="text-[9px] font-medium opacity-80">Month End max</span>
                              </div>
                              <div className="grid grid-cols-2 gap-1">
                                {VANISH_OPTIONS.map((opt) => {
                                  const isSelected = activeVanishMode === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() =>
                                        onSetVanishMode(activeEnriched.conversation.id, opt.id as VanishMode)
                                      }
                                      className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                        isSelected
                                          ? 'bg-amber-500 text-white shadow-xs'
                                          : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-amber-100/70 dark:hover:bg-gray-700'
                                      }`}
                                    >
                                      <span>{opt.label}</span>
                                      {isSelected && <Check className="w-3 h-3 shrink-0" />}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {(!activeEnriched.conversation.blocked_by || isBlockedByMe) && (
                            <button
                              type="button"
                              onClick={() => {
                                onToggleBlock(activeEnriched.conversation.id, isBlockedByMe);
                                setShowThreadSettings(false);
                              }}
                              className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                                isBlockedByMe
                                  ? 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                  : 'text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                              }`}
                            >
                              {isBlockedByMe ? (
                                <ShieldCheck className="w-4 h-4 shrink-0" />
                              ) : (
                                <ShieldBan className="w-4 h-4 shrink-0" />
                              )}
                              <span>{isBlockedByMe ? 'Unblock User' : 'Block User'}</span>
                            </button>
                          )}

                          {!confirmDeleteConv ? (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteConv(true)}
                              className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" />
                              <span>Delete Chat</span>
                            </button>
                          ) : (
                            <div className="px-2.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 space-y-1.5">
                              <p className="text-[11px] font-semibold text-red-700 dark:text-red-300">
                                Delete this chat?
                              </p>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteConversation(activeEnriched.conversation.id);
                                    setConfirmDeleteConv(false);
                                    setShowThreadSettings(false);
                                  }}
                                  className="flex-1 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteConv(false)}
                                  className="flex-1 py-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[11px] font-semibold text-gray-600 dark:text-gray-300 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Consent Gates OR Messages */}
                  {convStatus !== 'accepted' ? (
                    <div className="flex-1 flex items-center justify-center p-6 bg-gray-50/40 dark:bg-gray-950/30">
                      <div className="max-w-sm w-full p-5 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xs text-center space-y-4">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                          {isIncomingPending ? (
                            <UserPlus className="w-6 h-6" />
                          ) : convStatus === 'declined' ? (
                            <XCircle className="w-6 h-6 text-red-500" />
                          ) : (
                            <Clock className="w-6 h-6" />
                          )}
                        </div>

                        {isIncomingPending && (
                          <>
                            <div className="space-y-1">
                              <h4 className="text-sm font-extrabold text-gray-900 dark:text-gray-100">
                                {activeEnriched.peer.display_name} wants to chat with you
                              </h4>
                              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                                Accept this request to exchange X25519 keys and start an{' '}
                                <strong>End-to-End Encrypted</strong> conversation. Until accepted, no messages can be exchanged.
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onAcceptChatRequest(activeEnriched.conversation.id);
                                  setSidebarTab('chats');
                                }}
                                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Accept &amp; Unlock Chat</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeclineChatRequest(activeEnriched.conversation.id)}
                                className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-red-50 dark:hover:bg-red-950/50 text-gray-700 dark:text-gray-200 hover:text-red-600 text-xs font-bold cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </>
                        )}

                        {isOutgoingPending && (
                          <>
                            <div className="space-y-1">
                              <h4 className="text-sm font-extrabold text-gray-900 dark:text-gray-100">
                                Waiting for {activeEnriched.peer.display_name} to Accept
                              </h4>
                              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                                Your encrypted chat request has been sent. Messaging opens as soon as they accept.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteConversation(activeEnriched.conversation.id)}
                              className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer"
                            >
                              Cancel Request
                            </button>
                          </>
                        )}

                        {convStatus === 'declined' && (
                          <>
                            <div className="space-y-1">
                              <h4 className="text-sm font-extrabold text-gray-900 dark:text-gray-100">
                                Chat Request Declined
                              </h4>
                              <p className="text-xs text-gray-500 dark:text-gray-400">
                                This chat request was declined. You can remove it or send a fresh request.
                              </p>
                            </div>
                            <div className="flex items-center justify-center gap-2">
                              {!isBlocked && (
                                <button
                                  type="button"
                                  onClick={() => onSendChatRequest(activeEnriched.peer)}
                                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                                >
                                  Send Request Again
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteConversation(activeEnriched.conversation.id)}
                                className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-600 text-xs font-bold text-gray-600 dark:text-gray-300 cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Accepted E2EE Messages Feed */}
                      <div className="flex-1 overflow-y-auto touch-scroll p-3 sm:p-4 space-y-2.5 bg-gray-50/40 dark:bg-gray-950/30">
                        <div className="flex flex-wrap justify-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <Lock className="w-3 h-3" />
                            <span>
                              {isActiveThreadE2EE
                                ? 'End-to-End Encrypted (Text, Images & GIFs)'
                                : 'Waiting for recipient E2EE public key...'}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                            <Timer className="w-3 h-3" />
                            <span>
                              Timer: {VANISH_OPTIONS.find((o) => o.id === activeVanishMode)?.label || 'Month End'}
                            </span>
                          </span>
                        </div>

                        {loadingMessages && messages.length === 0 ? (
                          <div className="flex items-center justify-center h-40">
                            <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                          </div>
                        ) : messages.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-12 text-center px-4 space-y-1">
                            <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                              Request accepted — say hello to {activeEnriched.peer.display_name}!
                            </p>
                            <p className="text-[11px] text-gray-400">
                              Messages vanish per timer (`1d / 2d / 1w`) and strictly at every month end ({monthEndInfo.endDateLabel}).
                            </p>
                          </div>
                        ) : (
                          messages.map((msg, idx) => {
                            const isMine = msg.sender_id === myUserId;
                            const curDay = formatDateDivider(msg.created_at);
                            const prevDay = idx > 0 ? formatDateDivider(messages[idx - 1].created_at) : '';
                            const showDateChip = curDay && curDay !== prevDay;
                            const content =
                              msg.parsedContent ??
                              (!msg.isLocked ? parseChatContent(msg.decryptedBody ?? msg.body) : undefined);
                            const vanishLabel = formatExpiryRemaining(msg.expires_at, msg.vanish_mode);

                            return (
                              <div key={msg.id} className="space-y-2">
                                {showDateChip && (
                                  <div className="flex justify-center my-1">
                                    <span className="px-2.5 py-0.5 rounded-full bg-gray-200/80 dark:bg-gray-800 text-[10px] font-semibold text-gray-600 dark:text-gray-400">
                                      {curDay}
                                    </span>
                                  </div>
                                )}

                                <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} group`}>
                                  <div
                                    className={`max-w-[82%] sm:max-w-[72%] rounded-2xl p-2.5 sm:px-3.5 sm:py-2.5 shadow-2xs space-y-1.5 ${
                                      isMine
                                        ? 'bg-indigo-600 text-white rounded-br-sm'
                                        : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-200/80 dark:border-gray-700 rounded-bl-sm'
                                    }`}
                                  >
                                    {content?.kind === 'image' && (
                                      <div className="space-y-1.5">
                                        <img
                                          src={content.dataUrl}
                                          alt={content.caption || 'Shared photo'}
                                          onClick={() => setLightboxMediaUrl(content.dataUrl)}
                                          className="rounded-xl max-h-60 w-auto object-cover cursor-pointer border border-black/10 dark:border-white/10"
                                        />
                                        {content.caption && (
                                          <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
                                            {content.caption}
                                          </p>
                                        )}
                                      </div>
                                    )}

                                    {content?.kind === 'gif' && (
                                      <div className="space-y-1">
                                        <img
                                          src={content.url}
                                          alt={content.label || content.caption || 'GIF'}
                                          onClick={() => setLightboxMediaUrl(content.url)}
                                          className="rounded-xl max-h-48 w-auto object-contain cursor-pointer"
                                        />
                                        {content.caption && (
                                          <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
                                            {content.caption}
                                          </p>
                                        )}
                                      </div>
                                    )}

                                    {(!content || content.kind === 'text') && (
                                      <p
                                        className={`text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed ${
                                          msg.isLocked ? 'italic opacity-80' : ''
                                        }`}
                                      >
                                        {content ? content.text : msg.decryptedBody ?? msg.body}
                                      </p>
                                    )}

                                    <div
                                      className={`flex items-center justify-end gap-1.5 text-[9px] sm:text-[10px] ${
                                        isMine ? 'text-indigo-100/90' : 'text-gray-400 dark:text-gray-500'
                                      }`}
                                    >
                                      {isMine && (
                                        <button
                                          type="button"
                                          onClick={() => onDeleteMessage(msg.id)}
                                          className="opacity-0 group-hover:opacity-100 hover:text-white transition-opacity cursor-pointer"
                                          title="Delete message"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                      <span
                                        className="inline-flex items-center gap-0.5 opacity-85"
                                        title={`Vanishes automatically: ${vanishLabel}`}
                                      >
                                        <Timer className="w-2.5 h-2.5" />
                                        <span>{vanishLabel}</span>
                                      </span>
                                      {msg.isEncrypted && (
                                        <Lock className="w-2.5 h-2.5 opacity-80" title="End-to-End Encrypted" />
                                      )}
                                      <span>{formatMessageTime(msg.created_at)}</span>
                                      {isMine &&
                                        (msg.read_at ? (
                                          <CheckCheck className="w-3.5 h-3.5 text-emerald-300" title="Read" />
                                        ) : (
                                          <Check className="w-3 h-3 opacity-80" title="Sent" />
                                        ))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                        <div ref={messagesEndRef} />
                      </div>

                      {/* Staged GIF Picker Popover above Composer */}
                      {showGifPicker && !isBlocked && (
                        <div className="border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-850 p-3 space-y-2.5 shrink-0 animate-in fade-in duration-150">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                              <Film className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                              <span>Send Animated Reaction / GIF</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => gifFileInputRef.current?.click()}
                                className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-gray-700 cursor-pointer"
                              >
                                Upload .gif
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowGifPicker(false)}
                                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-4 gap-1.5">
                            {CURATED_CHAT_GIFS.map((g) => (
                              <button
                                key={g.id}
                                type="button"
                                disabled={!isActiveThreadE2EE || sending}
                                onClick={() => handleSendCuratedGif(g.url, g.label)}
                                className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 hover:border-indigo-400 hover:scale-[1.03] transition-all cursor-pointer bg-white dark:bg-gray-800"
                                title={`Send ${g.label}`}
                              >
                                <img src={g.url} alt={g.label} className="w-full h-14 sm:h-16 object-cover" />
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="url"
                              value={customGifUrl}
                              onChange={(e) => setCustomGifUrl(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && handleSendCustomGifUrl()}
                              placeholder="Or paste GIF URL (https://...)"
                              className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={handleSendCustomGifUrl}
                              disabled={!customGifUrl.trim() || !isActiveThreadE2EE}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              Send GIF
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Staged Photo / GIF Preview Strip */}
                      {pendingMedia && !isBlocked && (
                        <div className="border-t border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 p-2.5 flex items-center gap-3 shrink-0">
                          <img
                            src={pendingMedia.dataUrl}
                            alt="Preview"
                            className="w-14 h-14 rounded-xl object-cover border border-indigo-200 dark:border-indigo-700 shrink-0"
                          />
                          <input
                            type="text"
                            value={pendingMedia.caption}
                            onChange={(e) =>
                              setPendingMedia({ ...pendingMedia, caption: e.target.value })
                            }
                            onKeyDown={(e) => e.key === 'Enter' && handleSendPendingMedia()}
                            placeholder="Add an optional caption..."
                            className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          <button
                            type="button"
                            onClick={() => setPendingMedia(null)}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-white dark:hover:bg-gray-800 cursor-pointer"
                            title="Discard image"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      {/* Hidden File Inputs */}
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleSelectImageFile}
                        className="hidden"
                      />
                      <input
                        ref={gifFileInputRef}
                        type="file"
                        accept="image/gif"
                        onChange={handleSelectImageFile}
                        className="hidden"
                      />

                      {/* Composer or Blocked Banner */}
                      {isBlocked ? (
                        <div className="p-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 text-center text-xs text-gray-500 dark:text-gray-400 flex items-center justify-center gap-2">
                          <span>
                            {isBlockedByMe
                              ? 'You blocked this conversation.'
                              : 'Messages are disabled for this conversation.'}
                          </span>
                          {isBlockedByMe && (
                            <button
                              type="button"
                              onClick={() => onToggleBlock(activeEnriched.conversation.id, true)}
                              className="text-indigo-600 dark:text-indigo-400 font-bold underline cursor-pointer"
                            >
                              Unblock
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="p-2.5 sm:p-3 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex items-end gap-1.5 sm:gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={!isActiveThreadE2EE || sending}
                            onClick={() => imageInputRef.current?.click()}
                            className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-gray-600 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer disabled:opacity-50 shrink-0 h-9 sm:h-10 flex items-center justify-center"
                            title="Send encrypted image or photo"
                            aria-label="Send image"
                          >
                            <ImagePlus className="w-4.5 h-4.5" />
                          </button>

                          <button
                            type="button"
                            disabled={!isActiveThreadE2EE || sending}
                            onClick={() => setShowGifPicker((v) => !v)}
                            className={`px-2.5 rounded-xl border text-[11px] font-extrabold transition-colors cursor-pointer disabled:opacity-50 shrink-0 h-9 sm:h-10 flex items-center justify-center ${
                              showGifPicker
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600'
                            }`}
                            title="Send GIF or animated reaction"
                            aria-label="Open GIF picker"
                          >
                            GIF
                          </button>

                          <textarea
                            rows={1}
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSend();
                              }
                            }}
                            disabled={!isActiveThreadE2EE}
                            placeholder={
                              pendingMedia
                                ? 'Tap Send to share encrypted media...'
                                : isActiveThreadE2EE
                                ? 'Type an encrypted message...'
                                : 'Waiting for E2EE key exchange...'
                            }
                            className="flex-1 px-3 py-2 text-xs sm:text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none max-h-28 disabled:opacity-60"
                          />

                          <button
                            type="button"
                            onClick={handleSend}
                            disabled={(!draft.trim() && !pendingMedia) || sending || !isActiveThreadE2EE}
                            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0 h-9 sm:h-10 shadow-xs"
                            aria-label="Send encrypted message"
                          >
                            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            <span className="hidden sm:inline">Send</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Image / GIF Lightbox */}
      {lightboxMediaUrl && (
        <div
          className="fixed inset-0 z-[10000] bg-black/85 flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setLightboxMediaUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[90dvh] overflow-hidden rounded-2xl border border-white/20 shadow-2xl">
            <button
              type="button"
              onClick={() => setLightboxMediaUrl(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxMediaUrl}
              alt="Enlarged chat media"
              className="max-w-full max-h-[85dvh] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
