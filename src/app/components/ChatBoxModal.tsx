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
} from 'lucide-react';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import {
  CHAT_SETUP_SQL,
  ChatMessage,
  ChatProfile,
  EnrichedConversation,
} from '../services/chatService';

interface ChatBoxModalProps {
  onClose: () => void;
  myUserId: string;
  myChatCode: string;
  myDisplayName: string;
  needsDatabaseSetup: boolean;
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
  onOpenConversationWithUser: (peer: ChatProfile) => Promise<string | null>;
  onSendMessage: (body: string) => Promise<boolean>;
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
  needsDatabaseSetup,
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
  onOpenConversationWithUser,
  onSendMessage,
  onToggleBlock,
  onDeleteConversation,
  onDeleteMessage,
}: ChatBoxModalProps) {
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'directory'>('chats');
  const [searchInput, setSearchInput] = useState('');
  const [draft, setDraft] = useState('');
  const [showInfoHelp, setShowInfoHelp] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [confirmDeleteConv, setConfirmDeleteConv] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activeEnriched = conversations.find((c) => c.conversation.id === activeConversationId) || null;

  // Debounced directory search
  useEffect(() => {
    if (needsDatabaseSetup) return;
    const trimmed = searchInput.trim();
    if (sidebarTab === 'directory' || trimmed.length > 0) {
      const timer = setTimeout(() => {
        onSearchUsers(trimmed);
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [searchInput, sidebarTab, needsDatabaseSetup, onSearchUsers]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConversationId]);

  useEffect(() => {
    setConfirmDeleteConv(false);
  }, [activeConversationId]);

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

  const handleSend = async () => {
    if (!draft.trim() || sending) return;
    const text = draft;
    setDraft('');
    const ok = await onSendMessage(text);
    if (!ok) {
      setDraft(text);
    }
  };

  const filteredConversations = searchInput.trim()
    ? conversations.filter((item) => {
        const q = searchInput.toLowerCase();
        return (
          item.peer.display_name.toLowerCase().includes(q) ||
          (item.peer.email || '').toLowerCase().includes(q) ||
          (item.peer.username || '').toLowerCase().includes(q) ||
          item.peer.chat_code.toLowerCase().includes(q)
        );
      })
    : conversations;

  const isBlocked = Boolean(activeEnriched?.conversation.blocked_by);
  const isBlockedByMe = activeEnriched?.conversation.blocked_by === myUserId;

  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white dark:bg-gray-900 rounded-none sm:rounded-2xl shadow-2xl border-0 sm:border border-gray-200 dark:border-gray-700 w-full max-w-4xl h-dvh sm:h-[84dvh] flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <MessageSquareText className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-gray-100 truncate">
                TMD User Chat
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                Message any Track My Day account directly
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowInfoHelp((v) => !v)}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                showInfoHelp
                  ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                  : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              title="Chat Box Info & How to Connect"
              aria-label="Chat Box Info"
            >
              <Info className="w-4.5 h-4.5" />
            </button>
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

        {/* Chat Info Banner (toggled by Info button) */}
        {showInfoHelp && (
          <div className="px-4 sm:px-5 py-3 bg-indigo-50/80 dark:bg-indigo-950/50 border-b border-indigo-100 dark:border-indigo-900/70 text-xs text-indigo-900 dark:text-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0 animate-in fade-in duration-150">
            <div className="space-y-0.5">
              <p className="font-bold">How Cross-Account TMD Chat Works</p>
              <p className="text-[11px] text-indigo-800/90 dark:text-indigo-300/90 leading-relaxed">
                Signed in as <strong>{myDisplayName}</strong>. Share your Chat ID{' '}
                <code className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-gray-800 font-mono font-bold">
                  {myChatCode}
                </code>{' '}
                or email with another TMD user — then search their email, name, username, or Chat ID under{' '}
                <strong>Find Users</strong> to start chatting in real time.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyMyId}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center gap-1.5 shrink-0 self-start sm:self-auto cursor-pointer"
            >
              {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId ? 'Copied ID' : `Copy ${myChatCode}`}</span>
            </button>
          </div>
        )}

        {/* Offline / Error strip */}
        {!navigator.onLine && (
          <div className="px-4 py-2 bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900 text-[11px] font-semibold text-red-700 dark:text-red-300 flex items-center gap-2 shrink-0">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>You are offline. Turn on Wi-Fi or mobile data to send &amp; receive messages.</span>
          </div>
        )}

        {chatError && (
          <div className="px-4 py-2 bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2 shrink-0">
            <span className="truncate">{chatError}</span>
            <button
              type="button"
              onClick={onClearError}
              className="text-[11px] font-bold underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Database Setup Required View (when 006 SQL migration not run yet) */}
        {needsDatabaseSetup ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-8 flex items-center justify-center">
            <div className="max-w-xl w-full p-5 sm:p-6 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-gray-800 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-gray-100">
                    One-Time Supabase Chat Table Setup Needed
                  </h3>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 leading-relaxed">
                    To connect separate Track My Day accounts cleanly, run the migration{' '}
                    <code className="px-1 py-0.5 rounded bg-white dark:bg-gray-900 font-mono text-[11px]">
                      supabase/migrations/006_create_tmd_chat_tables.sql
                    </code>{' '}
                    in your Supabase SQL Editor, then tap Refresh.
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
                  <span>{copiedSql ? 'Copied SQL Script!' : 'Copy SQL Script'}</span>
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
            {/* LEFT PANE: Conversations + Find Users Directory */}
            <div
              className={`${
                activeEnriched ? 'hidden md:flex' : 'flex'
              } w-full md:w-80 border-r border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/70 flex-col shrink-0`}
            >
              {/* Own Shareable Chat ID Strip */}
              <div className="px-3.5 py-2.5 border-b border-gray-100 dark:border-gray-800 bg-white/80 dark:bg-gray-800/60 flex items-center justify-between gap-2">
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

              {/* Search Input & Tabs */}
              <div className="p-2.5 space-y-2 border-b border-gray-100 dark:border-gray-800">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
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

                <div className="grid grid-cols-2 gap-1 bg-gray-200/70 dark:bg-gray-800 p-0.5 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSidebarTab('chats')}
                    className={`py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      sidebarTab === 'chats'
                        ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400'
                    }`}
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    <span>Chats ({conversations.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSidebarTab('directory');
                      onSearchUsers(searchInput);
                    }}
                    className={`py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      sidebarTab === 'directory'
                        ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Find Users</span>
                  </button>
                </div>
              </div>

              {/* Conversation List or Directory Search Results */}
              <div className="flex-1 overflow-y-auto touch-scroll p-2 space-y-1">
                {sidebarTab === 'chats' && !searchInput.trim() ? (
                  filteredConversations.length === 0 ? (
                    <div className="text-center py-10 px-4 space-y-3">
                      <Users className="w-9 h-9 text-gray-300 dark:text-gray-600 mx-auto" />
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                          No chats started yet
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400">
                          Find any Track My Day user by email, username, or Chat ID to start messaging.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSidebarTab('directory');
                          onSearchUsers('');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Browse TMD Users</span>
                      </button>
                    </div>
                  ) : (
                    filteredConversations.map(({ conversation, peer, unreadCount }) => {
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
                              <span className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                                {peer.display_name}
                              </span>
                              <span className="text-[10px] text-gray-400 dark:text-gray-500 shrink-0">
                                {formatMessageTime(conversation.last_message_at)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1.5 mt-0.5">
                              <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                {conversation.blocked_by
                                  ? 'Blocked'
                                  : conversation.last_message_text || `Chat ID: ${peer.chat_code}`}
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
                ) : (
                  /* Directory / Search Results */
                  <div className="space-y-1.5">
                    {searchInput.trim() && filteredConversations.length > 0 && (
                      <>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-2 pt-1">
                          Existing Chats
                        </p>
                        {filteredConversations.map(({ conversation, peer, unreadCount }) => (
                          <button
                            key={conversation.id}
                            type="button"
                            onClick={() => onSelectConversation(conversation.id)}
                            className="w-full p-2.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 flex items-center gap-2.5 text-left hover:border-indigo-300 cursor-pointer"
                          >
                            <ChatAvatar profile={peer} isOnline={isRecentlyOnline(peer, onlineUserIds)} size="sm" />
                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-bold text-gray-900 dark:text-gray-100 block truncate">
                                {peer.display_name}
                              </span>
                              <span className="text-[10px] text-gray-400 block truncate">
                                {peer.email || peer.chat_code}
                              </span>
                            </div>
                            {unreadCount > 0 && (
                              <span className="px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                                {unreadCount}
                              </span>
                            )}
                          </button>
                        ))}
                      </>
                    )}

                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-2 pt-1">
                      TMD Accounts Directory
                    </p>

                    {searchLoading ? (
                      <div className="flex items-center justify-center py-8 text-gray-400">
                        <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
                      </div>
                    ) : searchResults.length === 0 ? (
                      <div className="text-center py-8 px-3 text-xs text-gray-500 dark:text-gray-400">
                        No other TMD users found{searchInput.trim() ? ` matching "${searchInput}"` : ' yet'}. Ask them to open Track My Day once to appear here!
                      </div>
                    ) : (
                      searchResults.map((peer) => {
                        const online = isRecentlyOnline(peer, onlineUserIds);
                        return (
                          <button
                            key={peer.user_id}
                            type="button"
                            onClick={async () => {
                              await onOpenConversationWithUser(peer);
                              setSidebarTab('chats');
                              setSearchInput('');
                            }}
                            className="w-full p-2.5 rounded-xl bg-white dark:bg-gray-800/90 border border-gray-100 dark:border-gray-700/80 hover:border-indigo-300 dark:hover:border-indigo-700 flex items-center gap-2.5 text-left transition-all cursor-pointer"
                          >
                            <ChatAvatar profile={peer} isOnline={online} size="sm" />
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
                                {peer.email || peer.username || (peer.role === 'admin' ? 'Main Admin' : 'Sub Admin')}
                              </span>
                            </div>
                            <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                              Chat →
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT PANE: Active Message Thread */}
            <div
              className={`${
                activeEnriched ? 'flex' : 'hidden md:flex'
              } flex-1 flex-col bg-white dark:bg-gray-900 min-w-0`}
            >
              {!activeEnriched ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <MessageSquareText className="w-7 h-7" />
                  </div>
                  <div className="max-w-sm space-y-1">
                    <h3 className="text-sm font-extrabold text-gray-900 dark:text-gray-100">
                      Select a Conversation or Find a User
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                      Chat securely with friends, family, or teammates across any Track My Day account using their email, name, or{' '}
                      <code className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">TMD-ID</code>.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Thread Header */}
                  <div className="px-3 sm:px-4 py-2.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2 bg-gray-50/50 dark:bg-gray-900/60 shrink-0">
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
                        </div>
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                          {isRecentlyOnline(activeEnriched.peer, onlineUserIds)
                            ? 'Online now'
                            : activeEnriched.peer.email || 'TMD Account'}
                        </p>
                      </div>
                    </div>

                    {/* Thread Actions (Block & Delete) */}
                    <div className="flex items-center gap-1 shrink-0">
                      {(!activeEnriched.conversation.blocked_by || isBlockedByMe) && (
                        <button
                          type="button"
                          onClick={() => onToggleBlock(activeEnriched.conversation.id, isBlockedByMe)}
                          className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                            isBlockedByMe
                              ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                              : 'text-gray-500 dark:text-gray-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                          }`}
                          title={isBlockedByMe ? 'Unblock user' : 'Block user'}
                        >
                          {isBlockedByMe ? <ShieldCheck className="w-4 h-4" /> : <ShieldBan className="w-4 h-4" />}
                        </button>
                      )}

                      {!confirmDeleteConv ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteConv(true)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                          title="Delete conversation"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteConversation(activeEnriched.conversation.id);
                              setConfirmDeleteConv(false);
                            }}
                            className="text-[10px] font-bold text-red-600 dark:text-red-300 cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteConv(false)}
                            className="text-[10px] text-gray-500 dark:text-gray-400 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Messages Feed */}
                  <div className="flex-1 overflow-y-auto touch-scroll p-3 sm:p-4 space-y-2.5 bg-gray-50/40 dark:bg-gray-950/30">
                    {loadingMessages && messages.length === 0 ? (
                      <div className="flex items-center justify-center h-full">
                        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-center px-4 space-y-1">
                        <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                          Say hello to {activeEnriched.peer.display_name}!
                        </p>
                        <p className="text-[11px] text-gray-400">
                          Messages sync in real time across devices.
                        </p>
                      </div>
                    ) : (
                      messages.map((msg, idx) => {
                        const isMine = msg.sender_id === myUserId;
                        const curDay = formatDateDivider(msg.created_at);
                        const prevDay = idx > 0 ? formatDateDivider(messages[idx - 1].created_at) : '';
                        const showDateChip = curDay && curDay !== prevDay;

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
                                className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-3.5 py-2 shadow-2xs space-y-1 ${
                                  isMine
                                    ? 'bg-indigo-600 text-white rounded-br-sm'
                                    : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-200/80 dark:border-gray-700 rounded-bl-sm'
                                }`}
                              >
                                <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
                                  {msg.body}
                                </p>
                                <div
                                  className={`flex items-center justify-end gap-1.5 text-[10px] ${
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
                    <div className="p-2.5 sm:p-3 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex items-end gap-2 shrink-0">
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
                        placeholder="Type a message..."
                        className="flex-1 px-3.5 py-2 text-xs sm:text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none max-h-28"
                      />
                      <button
                        type="button"
                        onClick={handleSend}
                        disabled={!draft.trim() || sending}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0 h-9 sm:h-10 shadow-xs"
                        aria-label="Send message"
                      >
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        <span className="hidden sm:inline">Send</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
