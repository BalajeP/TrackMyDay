import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  Calendar,
  Activity,
  Utensils,
  Dumbbell,
  IndianRupee,
  Users,
  Pencil,
  X,
  Camera,
  Smile,
  Type,
  ListChecks,
  LogOut,
  Loader2,
  Download,
  Settings,
  Sun,
  Moon,
  Globe,
  UserPlus,
  Trash2,
  Edit2,
  CheckSquare,
  Square,
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Lock,
  User,
  KeyRound,
  Target,
  BookOpen,
  HelpCircle,
  Shield,
  Menu,
  LayoutGrid,
  Compass,
  ChevronLeft,
  ChevronRight,
  Home as HomeIcon,
  Palette,
  RotateCcw,
  WifiOff,
  Wifi,
  RefreshCw,
  MessageSquareText,
  Zap,
  ArrowLeftRight,
  DownloadCloud,
} from 'lucide-react';
import { format } from 'date-fns';
import Home, { HomePageCardInfo } from './components/Home';
import DailyActivities from './components/DailyActivities';
import MealSchedule from './components/MealSchedule';
import WorkoutSchedule from './components/WorkoutSchedule';
import Plans from './components/Plans';
import Expenditure from './components/Expenditure';
import CalendarView from './components/CalendarView';
import Tracking from './components/Tracking';
import Quick from './components/Quick';
import AuthPage from './components/AuthPage';
import OtpPasswordResetFlow from './components/OtpPasswordResetFlow';
import PWAWrapper from './components/PWAWrapper';
import UserGuideModal from './components/UserGuideModal';
import AppUpdateModal, { AppUpdatePanel, AppUpdateStateProps } from './components/AppUpdateModal';
import ChatBoxModal from './components/ChatBoxModal';
import { useAuth, AppUserRecord, AppUserProfile } from './hooks/useAuth';
import { useSupabasePersistedState } from './hooks/useSupabasePersistedState';
import { usePWA } from './hooks/usePWA';
import { useAppUpdate } from './hooks/useAppUpdate';
import { useChat } from './hooks/useChat';
import { Language, t } from './utils/translations';
import { startNotificationScheduler, stopNotificationScheduler } from './utils/notificationScheduler';
import {
  ACCENT_PRESETS,
  ACCENT_STORAGE_KEY,
  DEFAULT_ACCENT_HEX,
  applyAccentColor,
  getSavedAccentColor,
  normalizeHex,
} from './utils/accentTheme';
import {
  useNetworkStatus,
  triggerManualSyncRetry,
  isDeviceOnline,
  notifySyncNetworkOk,
} from './utils/networkStatus';
import { supabase } from '../lib/supabaseClient';
import { APP_VERSION, APP_RELEASE_NAME } from './version';

type Tab = 'home' | 'activities' | 'meals' | 'workout' | 'plans' | 'expenses' | 'calendar' | 'tracking' | 'quick';
type Person = 'partner1' | 'partner2' | 'both';
type AvatarType = 'letter' | 'emoji' | 'photo';
type ThemeMode = 'light' | 'dark';

export interface TrackingReminder {
  id: string;
  categoryName: string;
  title: string;
  date: string;
  time: string;
  person: Person;
  completed: boolean;
}

interface PartnerProfile {
  name: string;
  avatarType: AvatarType;
  photo?: string;
  emoji?: string;
  letter: string;
  bgColor: string;
  welcomeNote?: string;
}

const BG_COLORS = [
  '#6366f1','#8b5cf6','#ec4899','#f43f5e',
  '#f97316','#eab308','#22c55e','#14b8a6',
  '#3b82f6','#06b6d4','#64748b','#78716c',
];

const EMOJI_CATEGORIES = {
  'Reactions': ['😀','😊','🥰','😍','🤩','😎','🥳','😇','🤗','😄','😁','🤣','😂','🙂','🤭','😘','😗','😙','😚','💪','👍','🙌','👏','🫶','❤️','🧡','💛','💚','💙','💜'],
  'Flowers': ['🌸','🌺','🌻','🌹','🌷','💐','🌼','🌿','🍀','🌱','🪷','🌾','🍁','🍂','🍃','🌴','🌵','🎋','🌲','🌳','🎍','🪻','🪸','🫧','✨','🌟','⭐','🌙','☀️','🌈'],
  'Animals': ['🐱','🐶','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🦄','🐸','🐵','🦋','🦜','🐙','🦒','ZE','🦧','🐘','🦛','🦏','🐬','🐳','🦭','🦅','🦆','🦉'],
};

const DEFAULT_PARTNER1: PartnerProfile = { name: 'Partner 1', avatarType: 'letter', letter: 'P', bgColor: '#6366f1' };
const DEFAULT_PARTNER2: PartnerProfile = { name: 'Partner 2', avatarType: 'letter', letter: 'P', bgColor: '#ec4899' };

interface AppConfig {
  partner1: PartnerProfile;
  partner2: PartnerProfile;
  activePerson: Person;
  activeTab: Tab;
}

const DEFAULT_CONFIG: AppConfig = {
  partner1: DEFAULT_PARTNER1,
  partner2: DEFAULT_PARTNER2,
  activePerson: 'partner1',
  activeTab: 'home',
};

const COMPONENT_OPTIONS: { id: Tab; label: string }[] = [
  { id: 'expenses', label: 'Trip Expense' },
  { id: 'activities', label: 'Daily Activities' },
  { id: 'tracking', label: 'Tracking Reminders' },
  { id: 'meals', label: 'Meal Schedule' },
  { id: 'workout', label: 'Workout Schedule' },
  { id: 'plans', label: 'Plans & Goals' },
  { id: 'calendar', label: 'Calendar View' },
  { id: 'quick', label: 'Quick (Links & Notes)' },
];

// ── Avatar display ────────────────────────────────────────────────────────────
function Avatar({ profile, size = 'md' }: { profile: PartnerProfile; size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'sm' ? 'w-8 h-8 text-sm' : size === 'lg' ? 'w-14 h-14 text-2xl' : 'w-11 h-11 text-lg';
  if (profile.avatarType === 'photo' && profile.photo) {
    return <img src={profile.photo} alt={profile.name} className={`${dim} rounded-full object-cover ring-2 ring-white`} />;
  }
  return (
    <div className={`${dim} rounded-full flex items-center justify-center ring-2 ring-white font-bold select-none`} style={{ backgroundColor: profile.bgColor }}>
      <span className="text-white leading-none">
        {profile.avatarType === 'emoji' ? profile.emoji : profile.letter.toUpperCase().charAt(0) || '?'}
      </span>
    </div>
  );
}

// ── Settings Modal with 2-Column Sidebar Section Layout ────────────────────────
function SettingsModal({
  theme,
  onThemeChange,
  accentColor,
  onAccentColorChange,
  lang,
  onLangChange,
  userProfile,
  partner1,
  onUpdateProfileName,
  onUpdateWelcomeNote,
  onOpenAvatarPicker,
  onSendResetOtp,
  onVerifyResetOtp,
  onResetPassword,
  logout,
  fetchAppUsers,
  createAppUser,
  updateAppUser,
  deleteAppUser,
  onOpenUserGuide,
  appUpdateState,
  onClose,
}: {
  theme: ThemeMode;
  onThemeChange: (t: ThemeMode) => void;
  accentColor: string;
  onAccentColorChange: (hex: string) => void;
  lang: Language;
  onLangChange: (l: Language) => void;
  userProfile: AppUserProfile | null;
  partner1: PartnerProfile;
  onUpdateProfileName: (newName: string) => void;
  onUpdateWelcomeNote: (note: string) => void;
  onOpenAvatarPicker: () => void;
  onSendResetOtp: (
    email: string
  ) => Promise<{ success: boolean; expiresInSeconds?: number; message?: string; error?: string }>;
  onVerifyResetOtp: (
    email: string,
    code: string
  ) => Promise<{ valid: boolean; resetToken?: string; error?: string }>;
  onResetPassword: (
    email: string,
    resetToken: string,
    newPassword: string,
    confirmPassword: string
  ) => Promise<boolean>;
  logout: () => Promise<void>;
  fetchAppUsers: () => Promise<AppUserRecord[]>;
  createAppUser: (newUser: Omit<AppUserRecord, 'id'>) => Promise<{ success: boolean; error?: string }>;
  updateAppUser: (id: string, updates: Partial<AppUserRecord>) => Promise<{ success: boolean; error?: string }>;
  deleteAppUser: (id: string) => Promise<{ success: boolean; error?: string }>;
  onOpenUserGuide?: () => void;
  appUpdateState: AppUpdateStateProps;
  onClose: () => void;
}) {
  const isMainAdmin = userProfile?.isMainAdmin || false;
  const [activeSettingsTab, setActiveSettingsTab] = useState<'account' | 'theme' | 'language' | 'password' | 'guide' | 'update' | 'users'>('account');

  // Account Info edit state
  const [profileNameInput, setProfileNameInput] = useState(partner1.name || userProfile?.name || '');
  const [profileNameSaved, setProfileNameSaved] = useState(false);
  const [welcomeNoteInput, setWelcomeNoteInput] = useState(partner1.welcomeNote || '');
  const [welcomeNoteSaved, setWelcomeNoteSaved] = useState(false);

  // Change Password completion banner state
  const [passSuccess, setPassSuccess] = useState<string | null>(null);

  // User Management State
  const [usersList, setUsersList] = useState<AppUserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);

  // Available Trips fetched from database
  const [availableTrips, setAvailableTrips] = useState<{ id: string; title: string }[]>([]);

  // New User Form State
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [accessLevel, setAccessLevel] = useState<'edit' | 'view_only'>('edit');
  const [allowedComponents, setAllowedComponents] = useState<string[]>(['expenses']);
  const [allowedTripIds, setAllowedTripIds] = useState<string[]>(['*']);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const languages: { id: Language; label: string; flag: string }[] = [
    { id: 'en', label: 'English', flag: '🇬🇧' },
    { id: 'ta', label: 'தமிழ்', flag: '🇮🇳' },
    { id: 'hi', label: 'हिन्दी', flag: '🇮🇳' },
  ];

  const loadUsers = useCallback(async () => {
    if (!isMainAdmin) return;
    setLoadingUsers(true);
    const data = await fetchAppUsers();
    setUsersList(data);
    setLoadingUsers(false);
  }, [isMainAdmin, fetchAppUsers]);

  const loadTrips = useCallback(async () => {
    if (!isMainAdmin || !userProfile?.id) return;
    try {
      const { data } = await supabase
        .from('user_data')
        .select('data_value')
        .eq('user_id', userProfile.id)
        .eq('data_key', 'trip_expenses');

      if (data && data.length > 0) {
        const allTrips: { id: string; title: string }[] = [];
        data.forEach((row: any) => {
          if (row.data_value && Array.isArray(row.data_value.trips)) {
            row.data_value.trips.forEach((t: any) => {
              if (t && (t.id || t.title)) {
                const tripId = t.id || t.title;
                const tripTitle = t.title || 'Untitled Trip';
                if (!allTrips.some((existing) => existing.id === tripId || existing.title === tripTitle)) {
                  allTrips.push({ id: tripId, title: tripTitle });
                }
              }
            });
          }
        });
        setAvailableTrips(allTrips);
      } else {
        setAvailableTrips([]);
      }
    } catch (err) {
      console.error('Failed to load trips for user management:', err);
      setAvailableTrips([]);
    }
  }, [isMainAdmin, userProfile]);

  useEffect(() => {
    if (activeSettingsTab === 'users') {
      loadUsers();
      loadTrips();
    }
  }, [activeSettingsTab, loadUsers, loadTrips]);

  const resetForm = () => {
    setUsername('');
    setEmail('');
    setName('');
    setPassword('');
    setShowPassword(false);
    setAccessLevel('edit');
    setAllowedComponents(['expenses']);
    setAllowedTripIds(['*']);
    setFormError(null);
    setFormSuccess(null);
    setShowAddForm(false);
    setEditingUserId(null);
  };

  const handleToggleComponent = (compId: string) => {
    setAllowedComponents((prev) =>
      prev.includes(compId) ? prev.filter((c) => c !== compId) : [...prev, compId]
    );
  };

  const handleToggleTrip = (tripId: string) => {
    if (tripId === '*') {
      setAllowedTripIds(['*']);
      return;
    }
    setAllowedTripIds((prev) => {
      const filtered = prev.filter((id) => id !== '*');
      if (filtered.includes(tripId)) {
        const next = filtered.filter((id) => id !== tripId);
        return next.length === 0 ? ['*'] : next;
      } else {
        return [...filtered, tripId];
      }
    });
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!username.trim()) { setFormError('Please enter a username.'); return; }
    if (!email.trim()) { setFormError('Please enter an email.'); return; }
    if (!name.trim()) { setFormError('Please enter a name.'); return; }
    if (!password || password.length < 4) { setFormError('Password must be at least 4 characters.'); return; }
    if (allowedComponents.length === 0) { setFormError('Select at least one allowed component.'); return; }

    setSubmitting(true);
    try {
      if (editingUserId) {
        // Update existing user
        const res = await updateAppUser(editingUserId, {
          username: username.trim(),
          email: email.trim(),
          name: name.trim(),
          password,
          access_level: accessLevel,
          allowed_components: allowedComponents,
          allowed_trip_ids: allowedTripIds,
        });
        if (!res.success) {
          setFormError(res.error || 'Failed to update user.');
        } else {
          setFormSuccess('User updated successfully!');
          resetForm();
          loadUsers();
        }
      } else {
        // Create new user
        const res = await createAppUser({
          username: username.trim().toLowerCase(),
          email: email.trim().toLowerCase(),
          name: name.trim(),
          password,
          role: 'subadmin',
          access_level: accessLevel,
          allowed_components: allowedComponents,
          allowed_trip_ids: allowedTripIds,
        });
        if (!res.success) {
          setFormError(res.error || 'Failed to create user. Username/email might already exist.');
        } else {
          setFormSuccess('Sub-Admin / Trip User created successfully!');
          resetForm();
          loadUsers();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const startEditUser = (user: AppUserRecord) => {
    setEditingUserId(user.id);
    setUsername(user.username);
    setEmail(user.email);
    setName(user.name);
    setPassword(user.password || '');
    setAccessLevel((user.access_level as 'edit' | 'view_only') || 'edit');
    setAllowedComponents(Array.isArray(user.allowed_components) ? user.allowed_components : ['expenses']);
    setAllowedTripIds(Array.isArray(user.allowed_trip_ids) && user.allowed_trip_ids.length > 0 ? user.allowed_trip_ids : ['*']);
    setShowAddForm(true);
    setFormError(null);
    setFormSuccess(null);
  };

  const handleSaveProfileName = () => {
    if (profileNameInput.trim()) {
      onUpdateProfileName(profileNameInput.trim());
      setProfileNameSaved(true);
      setTimeout(() => setProfileNameSaved(false), 2000);
    }
  };

  const handleSaveWelcomeNote = () => {
    onUpdateWelcomeNote(welcomeNoteInput.trim());
    setWelcomeNoteSaved(true);
    setTimeout(() => setWelcomeNoteSaved(false), 2000);
  };

  const handleResetWelcomeNote = () => {
    setWelcomeNoteInput('');
    onUpdateWelcomeNote('');
    setWelcomeNoteSaved(true);
    setTimeout(() => setWelcomeNoteSaved(false), 2000);
  };

  const sidebarItems = [
    { id: 'account' as const, label: 'Account Info', icon: User },
    { id: 'theme' as const, label: 'Appearance & Theme', icon: Sun },
    { id: 'language' as const, label: 'Language', icon: Globe },
    { id: 'password' as const, label: 'Change Password', icon: KeyRound },
    { id: 'guide' as const, label: 'User Guide & Assist', icon: BookOpen, badge: 'Help' },
    {
      id: 'update' as const,
      label: 'App Update',
      icon: DownloadCloud,
      badge: appUpdateState.hasUpdate ? 'New' : `v${appUpdateState.installedVersion}`,
    },
    ...(isMainAdmin ? [{ id: 'users' as const, label: 'Sub-Tenant Creation', icon: Users, badge: 'Admin' }] : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/50 p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white dark:bg-gray-800 rounded-none sm:rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border-0 sm:border border-gray-100 dark:border-gray-700 h-screen sm:h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700 flex-shrink-0 bg-white dark:bg-gray-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-gray-900 dark:text-gray-100 text-base">{t('settingsTitle', lang)}</h2>
              <p className="text-[11px] text-gray-400">Manage account details, preferences &amp; user management</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors">
            <X className="w-4 h-4 text-gray-500 dark:text-gray-400" />
          </button>
        </div>

        {/* Responsive Layout: static 2-column compact grid on mobile, sidebar on lg+ */}
        <div className="flex flex-col lg:flex-row flex-1 overflow-hidden">
          {/* Mobile: Compact 2-Column Nested Topics Grid (non-scrollable, shows all topics) */}
          <div className="lg:hidden border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/50 flex-shrink-0">
            <div className="grid grid-cols-2 gap-1.5 p-2">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSettingsTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveSettingsTab(item.id)}
                    className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold min-w-0 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200/70 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${isActive ? 'text-white' : 'text-gray-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span className={`text-[8px] px-1 py-0.2 rounded font-bold flex-shrink-0 ${
                        isActive ? 'bg-white/20 text-white' : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300'
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Desktop: Left Sidebar Column */}
          <div className="hidden lg:flex flex-col w-64 border-r border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/50 p-3 space-y-1 flex-shrink-0 overflow-y-auto">
            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider px-3 py-1.5">Settings Menu</p>
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSettingsTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveSettingsTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-xs font-bold'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-gray-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-gray-400 dark:text-gray-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Main Content Area */}
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto bg-white dark:bg-gray-800">
            {/* 1. ACCOUNT INFO SECTION */}
            {activeSettingsTab === 'account' && (
              <div className="space-y-6 max-w-xl">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                    <User className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    <span>Account Information</span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">View user credentials and customize your tenant avatar profile</p>
                </div>

                {/* Profile Card */}
                <div className="p-4 bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-2xl flex items-center gap-4">
                  <Avatar profile={partner1} size="lg" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{partner1.name}</h4>
                      {isMainAdmin ? (
                        <span className="text-[9px] bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full font-bold">Main Admin</span>
                      ) : (
                        <span className="text-[9px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold">Sub-Admin</span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 font-mono mt-0.5">@{userProfile?.username || 'user'}</p>
                    <p className="text-xs text-gray-400 truncate">{userProfile?.email}</p>
                  </div>
                  <button
                    onClick={onOpenAvatarPicker}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-xs"
                  >
                    Change Avatar
                  </button>
                </div>

                {/* Account Details Form */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Username</label>
                    <input
                      type="text"
                      value={`@${userProfile?.username || ''}`}
                      disabled
                      className="w-full px-3 py-2 text-xs border border-gray-200 dark:border-gray-700 rounded-xl bg-gray-100 dark:bg-gray-900 text-gray-500 font-mono cursor-not-allowed"
                    />
                    <p className="text-[10px] text-gray-400 mt-1">Username is tenant-specific and cannot be modified.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Email Address</label>
                    <input
                      type="email"
                      value={userProfile?.email || ''}
                      disabled
                      className="w-full px-3 py-2 text-xs border border-gray-200 dark:border-gray-700 rounded-xl bg-gray-100 dark:bg-gray-900 text-gray-500 font-mono cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Display Name</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={profileNameInput}
                        onChange={(e) => setProfileNameInput(e.target.value)}
                        placeholder="Enter your name"
                        className="flex-1 px-3 py-2 text-xs border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-400"
                      />
                      <button
                        onClick={handleSaveProfileName}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-colors"
                      >
                        {profileNameSaved ? 'Saved! ✓' : 'Save Name'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Home Welcome Note
                    </label>
                    <input
                      type="text"
                      value={welcomeNoteInput}
                      onChange={(e) => setWelcomeNoteInput(e.target.value)}
                      placeholder={`Welcome ${profileNameInput || partner1.name || 'User'}`}
                      className="w-full px-3 py-2 text-xs border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-400"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                      <p className="text-[10px] text-gray-400">
                        Leave blank to use default: Welcome {profileNameInput || partner1.name || 'User'}
                      </p>
                      <div className="flex items-center gap-2 ml-auto">
                        {welcomeNoteInput && (
                          <button
                            type="button"
                            onClick={handleResetWelcomeNote}
                            className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                          >
                            Reset Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSaveWelcomeNote}
                          className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                        >
                          {welcomeNoteSaved ? 'Saved! ✓' : 'Save Welcome Note'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. THEME SECTION */}
            {activeSettingsTab === 'theme' && (
              <div className="space-y-6 max-w-xl">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                    <Sun className="w-5 h-5 text-amber-500" />
                    <span>Appearance &amp; Theme</span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Customize application dark mode / light mode interface</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={() => onThemeChange('light')}
                    className={`flex flex-col items-center justify-center gap-3 p-5 rounded-2xl border-2 transition-all cursor-pointer ${
                      theme === 'light'
                        ? 'border-indigo-600 bg-indigo-50/70 text-indigo-700 font-bold shadow-md'
                        : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                    }`}
                  >
                    <Sun className="w-8 h-8 text-amber-500" />
                    <span className="text-sm font-semibold">{t('lightMode', lang)}</span>
                    {theme === 'light' && <span className="text-[10px] bg-indigo-600 text-white px-2.5 py-0.5 rounded-full font-bold">{t('active', lang)}</span>}
                  </button>

                  <button
                    onClick={() => onThemeChange('dark')}
                    className={`flex flex-col items-center justify-center gap-3 p-5 rounded-2xl border-2 transition-all cursor-pointer ${
                      theme === 'dark'
                        ? 'border-indigo-500 bg-gray-900 text-indigo-400 font-bold shadow-md'
                        : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                    }`}
                  >
                    <Moon className="w-8 h-8 text-indigo-400" />
                    <span className="text-sm font-semibold">{t('darkMode', lang)}</span>
                    {theme === 'dark' && <span className="text-[10px] bg-indigo-500 text-white px-2.5 py-0.5 rounded-full font-bold">{t('active', lang)}</span>}
                  </button>
                </div>

                {/* App Base / Accent Color Customization */}
                <div className="pt-4 border-t border-gray-200 dark:border-gray-700 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <span>App Base Color</span>
                      </h4>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Applies across navigation tabs, primary buttons, cards, badges, and highlights
                      </p>
                    </div>
                    {normalizeHex(accentColor) !== DEFAULT_ACCENT_HEX && (
                      <button
                        type="button"
                        onClick={() => onAccentColorChange(DEFAULT_ACCENT_HEX)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg border border-indigo-200 dark:border-indigo-800 flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  {/* Preset Color Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {ACCENT_PRESETS.map((preset) => {
                      const isSelected = normalizeHex(accentColor) === preset.hex;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onAccentColorChange(preset.hex)}
                          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/50 shadow-xs'
                              : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center text-white shadow-xs shrink-0 ring-2 ring-white dark:ring-gray-800"
                            style={{ backgroundColor: preset.hex }}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                          <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">
                            {preset.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Hex Color Picker + Live Preview */}
                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="color"
                        value={normalizeHex(accentColor)}
                        onChange={(e) => onAccentColorChange(e.target.value)}
                        aria-label="Pick custom base color"
                        className="w-9 h-9 rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent cursor-pointer p-0.5"
                      />
                      <div>
                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200 block">
                          Custom Color Picker
                        </span>
                        <span className="text-[11px] font-mono text-gray-500 dark:text-gray-400 uppercase">
                          {normalizeHex(accentColor)}
                        </span>
                      </div>
                    </label>

                    <div className="flex items-center flex-wrap gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold shadow-2xs">
                        Button
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold">
                        Soft Badge
                      </span>
                      <span className="px-2 py-1 border-b-2 border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold">
                        Active Tab
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. LANGUAGE SECTION */}
            {activeSettingsTab === 'language' && (
              <div className="space-y-6 max-w-xl">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                    <Globe className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    <span>Language Selection</span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Select your preferred display language for application interface</p>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {languages.map((l) => (
                    <button
                      key={l.id}
                      onClick={() => onLangChange(l.id)}
                      className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all ${
                        lang === l.id
                          ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold shadow-md'
                          : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                      }`}
                    >
                      <span className="text-3xl">{l.flag}</span>
                      <span className="text-sm font-semibold">{l.label}</span>
                      {lang === l.id && <span className="text-[9px] bg-indigo-600 text-white px-2 py-0.2 rounded-full font-bold">Selected</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 4. CHANGE PASSWORD SECTION */}
            {activeSettingsTab === 'password' && (
              <div className="space-y-6 max-w-md">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                    <KeyRound className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    <span>Change Account Password</span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Verify your email with a 6-digit recovery code first. Once updated, you will be signed out so you can log in with your new password.
                  </p>
                </div>

                {passSuccess ? (
                  <div className="p-3.5 bg-green-50 dark:bg-green-950/60 border border-green-200 dark:border-green-800 rounded-xl flex items-center gap-2 text-xs font-medium text-green-700 dark:text-green-300">
                    <Check className="w-4 h-4 flex-shrink-0" />
                    <span>{passSuccess}</span>
                  </div>
                ) : (
                  <OtpPasswordResetFlow
                    presetEmail={userProfile?.email}
                    submitLabel="Change Password & Log Out"
                    onSendResetOtp={onSendResetOtp}
                    onVerifyResetOtp={onVerifyResetOtp}
                    onResetPassword={onResetPassword}
                    onSuccess={() => {
                      setPassSuccess('Password updated successfully! Logging out...');
                      setTimeout(async () => {
                        await logout();
                      }, 900);
                    }}
                  />
                )}
              </div>
            )}

            {/* 5. USER GUIDE & HOW IT WORKS / ASSIST */}
            {activeSettingsTab === 'guide' && (
              <div className="space-y-6 max-w-2xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                      <span>User Guide &amp; How It Works</span>
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Visual walkthroughs, step-by-step documentation &amp; component assistance
                    </p>
                  </div>
                  {onOpenUserGuide && (
                    <button
                      onClick={onOpenUserGuide}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-indigo-600/20 cursor-pointer self-start sm:self-auto"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Open Full Interactive Guide</span>
                    </button>
                  )}
                </div>

                {/* App Version Info Card */}
                <div className="p-4 bg-gradient-to-r from-indigo-50/80 via-purple-50/60 to-pink-50/60 dark:from-gray-800 dark:via-gray-850 dark:to-gray-800 border border-indigo-100 dark:border-gray-700 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shadow-xs">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100">{APP_RELEASE_NAME}</h4>
                        <span className="bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                          v{APP_VERSION}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                        Multi-tenant personal &amp; family daily organization platform
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSettingsTab('update')}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <DownloadCloud className="w-3.5 h-3.5" />
                    <span>{appUpdateState.hasUpdate ? 'Update Available' : 'Check Updates'}</span>
                  </button>
                </div>

                {/* Quick Topics Grid */}
                <div className="space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Component Documentation &amp; Features
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { title: 'Home Hub, Grid & Reorder', icon: HomeIcon, desc: '4-col mobile orb grid, drag/long-press swap & live snapshots.', color: 'text-indigo-600' },
                      { title: 'TMD Cross-Account E2EE Chat', icon: MessageSquareText, desc: 'Request-approved E2EE chat with images, GIFs, 1d/2d/1w & month-end vanish.', color: 'text-violet-500' },
                      { title: 'Expenses, Purse & Auto-Save', icon: IndianRupee, desc: 'Upward triangle quick actions, Spent vs In Hand & Trip splits.', color: 'text-emerald-500' },
                      { title: 'Quick: Links & Table Notes', icon: Zap, desc: 'In-app link viewer & custom 2x2 / 3x3 key-value notes with copy.', color: 'text-sky-500' },
                      { title: 'Daily Activities & Habits', icon: Activity, desc: 'Mon-Sun checkmarks, streaks, and auto-saved completion bars.', color: 'text-indigo-500' },
                      { title: 'Meal Schedule & Color PDF', icon: Utensils, desc: 'Green/Orange/Red/Yellow meal boxes, mobile 1-tap & Export PDF.', color: 'text-amber-500' },
                      { title: 'Workout, Target & History', icon: Dumbbell, desc: 'Editable titles, drag-reorder, target goal & 15-entry highlighted log.', color: 'text-cyan-500' },
                      { title: 'Plans, Tracking & Calendar', icon: Calendar, desc: 'Short/Long goals, reminders, Sacred Tithi & advance alerts.', color: 'text-pink-500' },
                      { title: 'Theme Colors, OTP & Updates', icon: Palette, desc: 'Custom App Base Color, App Update notes, OTP & sub-tenants.', color: 'text-purple-500' },
                    ].map((item, idx) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={idx}
                          onClick={onOpenUserGuide}
                          className="p-3.5 bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-xl hover:border-indigo-300 dark:hover:border-indigo-600 transition-all cursor-pointer group flex items-start gap-3"
                        >
                          <div className={`p-2 rounded-lg bg-white dark:bg-gray-800 shadow-2xs ${item.color} group-hover:scale-110 transition-transform`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h5 className="text-xs font-bold text-gray-900 dark:text-gray-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {item.title}
                            </h5>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 leading-normal">
                              {item.desc}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {onOpenUserGuide && (
                  <div className="pt-2">
                    <button
                      onClick={onOpenUserGuide}
                      className="w-full py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white text-xs font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Launch Comprehensive Interactive Guide with Screenshots</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 5B. SYSTEM / APP UPDATE & RELEASE NOTES */}
            {activeSettingsTab === 'update' && (
              <div className="space-y-4 max-w-2xl">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                    <DownloadCloud className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    <span>App Update &amp; Release Notes</span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Check for newly published improvements, inspect update notes, and update directly from your device
                  </p>
                </div>
                <AppUpdatePanel {...appUpdateState} />
              </div>
            )}

            {/* 6. SUB-TENANT CREATION (USER MANAGEMENT) */}
            {activeSettingsTab === 'users' && isMainAdmin && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                      <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                      <span>Sub-Admins &amp; Trip Users Management</span>
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Manage credentials, section access &amp; trip permissions for sub-tenants</p>
                  </div>
                  {!showAddForm && (
                    <button
                      onClick={() => { resetForm(); setShowAddForm(true); }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 transition-colors shadow-xs"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Create User</span>
                    </button>
                  )}
                </div>

                {/* User management list & form... */}
                {formError && (
                  <div className="p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-xl flex items-center gap-2 text-xs text-red-700 dark:text-red-300">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}
                {formSuccess && (
                  <div className="p-3 bg-green-50 dark:bg-green-950/60 border border-green-200 dark:border-green-800 rounded-xl flex items-center gap-2 text-xs text-green-700 dark:text-green-300">
                    <Check className="w-4 h-4 flex-shrink-0" />
                    <span>{formSuccess}</span>
                  </div>
                )}

                {showAddForm && (
                  <form onSubmit={handleCreateUser} className="bg-gray-50 dark:bg-gray-900/80 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 bg-indigo-600 dark:bg-indigo-700">
                      <div className="flex items-center gap-2">
                        <UserPlus className="w-4 h-4 text-white" />
                        <h4 className="text-xs font-bold text-white">
                          {editingUserId ? 'Edit Sub-Admin / Trip User' : 'Create New Sub-Admin / Trip User'}
                        </h4>
                      </div>
                      <button type="button" onClick={resetForm} className="text-white/70 hover:text-white transition-colors">
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-4 space-y-4">
                      <div>
                        <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Login Credentials
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Username *</label>
                            <input
                              type="text"
                              value={username}
                              onChange={(e) => setUsername(e.target.value)}
                              placeholder="e.g. tripuser1"
                              required
                              className="w-full px-2.5 py-2 text-xs border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Email *</label>
                            <input
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="user@example.com"
                              required
                              className="w-full px-2.5 py-2 text-xs border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Full Name *</label>
                            <input
                              type="text"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="e.g. Alex Smith"
                              required
                              className="w-full px-2.5 py-2 text-xs border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-1">Password *</label>
                            <div className="relative">
                              <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Min 4 characters"
                                required
                                minLength={4}
                                className="w-full pl-2.5 pr-8 py-2 text-xs border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                              >
                                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-3">
                          <div>
                            <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Permission Level</p>
                            <div className="space-y-1.5">
                              <button
                                type="button"
                                onClick={() => setAccessLevel('edit')}
                                className={`w-full p-2.5 rounded-lg border text-left text-xs transition-colors flex items-center gap-2 ${
                                  accessLevel === 'edit'
                                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold'
                                    : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
                                }`}
                              >
                                <Pencil className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                                <div>
                                  <div className="font-semibold">Edit Access</div>
                                  <div className="text-[9px] text-gray-400">Can add, edit &amp; delete</div>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => setAccessLevel('view_only')}
                                className={`w-full p-2.5 rounded-lg border text-left text-xs transition-colors flex items-center gap-2 ${
                                  accessLevel === 'view_only'
                                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold'
                                    : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                                <div>
                                  <div className="font-semibold">View Only</div>
                                  <div className="text-[9px] text-gray-400">Read-only mode</div>
                                </div>
                              </button>
                            </div>
                          </div>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Allowed Sections</p>
                          <div className="space-y-1">
                            {COMPONENT_OPTIONS.map((comp) => {
                              const isSelected = allowedComponents.includes(comp.id);
                              return (
                                <button
                                  key={comp.id}
                                  type="button"
                                  onClick={() => handleToggleComponent(comp.id)}
                                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-xs transition-colors ${
                                    isSelected
                                      ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                                      : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-50'
                                  }`}
                                >
                                  {isSelected
                                    ? <CheckSquare className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                                    : <Square className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" />
                                  }
                                  <span className="truncate">{comp.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {allowedComponents.includes('expenses') && (
                        <div>
                          <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                            <span>Assigned Trip Expenses</span>
                            <span className="text-[9px] text-indigo-500 font-normal normal-case">Controls which trips user can view</span>
                          </p>
                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleTrip('*')}
                              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-left text-xs transition-colors ${
                                allowedTripIds.includes('*')
                                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                                  : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-50'
                              }`}
                            >
                              {allowedTripIds.includes('*')
                                ? <CheckSquare className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                                : <Square className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" />
                              }
                              <span className="font-bold truncate">All Trips</span>
                            </button>
                            {availableTrips.map((t) => {
                              const isSelected = !allowedTripIds.includes('*') && allowedTripIds.includes(t.id);
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => handleToggleTrip(t.id)}
                                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-left text-xs transition-colors ${
                                    isSelected
                                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                                      : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-50'
                                  }`}
                                >
                                  {isSelected
                                    ? <CheckSquare className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                                    : <Square className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" />
                                  }
                                  <span className="truncate">{t.title}</span>
                                </button>
                              );
                            })}
                          </div>
                          {availableTrips.length === 0 && (
                            <p className="text-[10px] text-gray-400 italic mt-1">No trips found. Create trips first to assign specific ones.</p>
                          )}
                        </div>
                      )}

                      <div className="flex gap-2 pt-1 border-t border-gray-200 dark:border-gray-700">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
                        >
                          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{editingUserId ? 'Save Changes' : 'Create User'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={resetForm}
                          className="px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-semibold rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {loadingUsers ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                  </div>
                ) : usersList.length === 0 ? (
                  <div className="text-center py-8 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl">
                    <Users className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">No sub-admins created yet</p>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">Click "Create User" to add sub-admins or trip users</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">{usersList.length} User{usersList.length !== 1 ? 's' : ''}</p>
                    {usersList.map((u) => {
                      const isViewOnly = u.access_level === 'view_only';
                      return (
                        <div key={u.id} className="bg-white dark:bg-gray-800/80 rounded-xl border border-gray-100 dark:border-gray-700 overflow-hidden">
                          <div className="flex items-center justify-between px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                                {u.name.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold text-gray-900 dark:text-gray-100">{u.name}</span>
                                  {isViewOnly ? (
                                    <span className="text-[9px] bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 rounded-full font-bold flex items-center gap-0.5">
                                      <Eye className="w-2.5 h-2.5" /> View Only
                                    </span>
                                  ) : (
                                    <span className="text-[9px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded-full font-bold flex items-center gap-0.5">
                                      <Pencil className="w-2.5 h-2.5" /> Edit Access
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono bg-gray-100 dark:bg-gray-700 px-1.5 py-0.2 rounded">@{u.username}</span>
                                  <span className="text-[10px] text-gray-400 dark:text-gray-500">{u.email}</span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => startEditUser(u)}
                                title="Edit User &amp; Permissions"
                                className="p-1.5 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteUser(u)}
                                title="Delete User"
                                className="p-1.5 text-gray-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="px-3 py-2 bg-gray-50 dark:bg-gray-900/40 border-t border-gray-100 dark:border-gray-700/60 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Sections:</span>
                              {Array.isArray(u.allowed_components) && u.allowed_components.length > 0 ? (
                                u.allowed_components.map((c) => {
                                  const compLabel = COMPONENT_OPTIONS.find((opt) => opt.id === c)?.label || c;
                                  return (
                                    <span key={c} className="text-[9px] bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.5 rounded font-medium">
                                      {compLabel}
                                    </span>
                                  );
                                })
                              ) : (
                                <span className="text-[9px] text-red-400 italic">None assigned</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">Trips:</span>
                              {!u.allowed_trip_ids || u.allowed_trip_ids.includes('*') ? (
                                <span className="text-[9px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded font-medium">
                                  All Trips
                                </span>
                              ) : (
                                u.allowed_trip_ids.map((tid) => {
                                  const tripObj = availableTrips.find((at) => at.id === tid);
                                  return (
                                    <span key={tid} className="text-[9px] bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 px-1.5 py-0.5 rounded font-medium">
                                      {tripObj?.title || tid}
                                    </span>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between bg-gray-50/50 dark:bg-gray-900/50 flex-shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-gray-400 font-semibold">TrackMyDay Enterprise</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper to compress and resize image to square avatar for fast loading and low storage footprint
function compressAvatarImage(file: File, maxDim = 256, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const width = img.width;
        const height = img.height;

        // Crop to square centered
        const minDim = Math.min(width, height);
        const startX = (width - minDim) / 2;
        const startY = (height - minDim) / 2;

        const targetDim = Math.min(minDim, maxDim);
        canvas.width = targetDim;
        canvas.height = targetDim;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        ctx.drawImage(
          img,
          startX,
          startY,
          minDim,
          minDim,
          0,
          0,
          targetDim,
          targetDim
        );

        // Export as compressed image
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

// ── Avatar picker modal ───────────────────────────────────────────────────────
function AvatarPickerModal({ profile, onSave, onClose }: { profile: PartnerProfile; onSave: (p: PartnerProfile) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<PartnerProfile>({ ...profile });
  const [tab, setTab] = useState<AvatarType>(profile.avatarType);
  const [emojiCat, setEmojiCat] = useState<keyof typeof EMOJI_CATEGORIES>('Reactions');
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (patch: Partial<PartnerProfile>) => setDraft((d) => ({ ...d, ...patch }));

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsProcessingPhoto(true);
      const compressedPhoto = await compressAvatarImage(file, 256, 0.85);
      set({ photo: compressedPhoto, avatarType: 'photo' });
      setTab('photo');
    } catch (err) {
      console.error('Error compressing uploaded avatar image:', err);
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-150">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-gray-100 dark:border-gray-700">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <h2 className="font-semibold text-gray-900 dark:text-gray-100">Edit Profile</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"><X className="w-4 h-4 text-gray-500 dark:text-gray-400" /></button>
        </div>
        <div className="p-5 space-y-5">
          <div className="flex items-center gap-4">
            <Avatar profile={{ ...draft, avatarType: tab }} size="lg" />
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Name</label>
              <input type="text" value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={20}
                className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-900 dark:text-white" />
            </div>
          </div>
          <div className="flex rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
            {([['photo', Camera, 'Photo'], ['emoji', Smile, 'Emoji'], ['letter', Type, 'Letter']] as const).map(([t, Icon, label]) => (
              <button key={t} onClick={() => setTab(t)} className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium transition-colors ${tab === t ? 'bg-indigo-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
                <Icon className="w-3.5 h-3.5" />{label}
              </button>
            ))}
          </div>
          {tab === 'photo' && (
            <div className="space-y-3">
              <button
                disabled={isProcessingPhoto}
                onClick={() => fileRef.current?.click()}
                className="w-full py-8 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl flex flex-col items-center gap-2 text-gray-500 dark:text-gray-400 hover:border-indigo-400 hover:text-indigo-600 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isProcessingPhoto ? (
                  <>
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                    <span className="text-sm font-medium">Processing & Compressing...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-8 h-8" />
                    <span className="text-sm font-medium">Upload photo</span>
                    <span className="text-xs text-gray-400">JPG or PNG (auto-optimized)</span>
                  </>
                )}
              </button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handlePhoto} />
              {draft.photo && <div className="flex items-center gap-3"><img src={draft.photo} alt="preview" className="w-12 h-12 rounded-full object-cover" /><button onClick={() => set({ photo: undefined })} className="text-xs text-red-500 hover:text-red-700">Remove photo</button></div>}
            </div>
          )}
          {tab === 'emoji' && (
            <div className="space-y-3">
              <div className="flex gap-1">
                {(Object.keys(EMOJI_CATEGORIES) as Array<keyof typeof EMOJI_CATEGORIES>).map((cat) => (
                  <button key={cat} onClick={() => setEmojiCat(cat)} className={`flex-1 py-1.5 text-xs rounded-lg transition-colors ${emojiCat === cat ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200 font-medium' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>{cat}</button>
                ))}
              </div>
              <div className="grid grid-cols-6 gap-1 max-h-40 overflow-y-auto touch-scroll">
                {EMOJI_CATEGORIES[emojiCat].map((em) => (
                  <button key={em} onClick={() => set({ emoji: em })} className={`text-xl py-1.5 rounded-lg transition-colors ${draft.emoji === em ? 'bg-indigo-100 dark:bg-indigo-900 ring-2 ring-indigo-400' : 'hover:bg-gray-100 dark:hover:bg-gray-700'}`}>{em}</button>
                ))}
              </div>
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">Background color</p>
                <div className="flex flex-wrap gap-2">
                  {BG_COLORS.map((c) => <button key={c} onClick={() => set({ bgColor: c })} style={{ backgroundColor: c }} className={`w-6 h-6 rounded-full transition-transform ${draft.bgColor === c ? 'scale-125 ring-2 ring-offset-1 ring-gray-400' : 'hover:scale-110'}`} />)}
                </div>
              </div>
            </div>
          )}
          {tab === 'letter' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Single letter</label>
                <input type="text" value={draft.letter} maxLength={1} onChange={(e) => set({ letter: e.target.value })} placeholder="A"
                  className="w-20 text-center text-3xl font-bold px-3 py-2 border border-gray-200 dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-900 dark:text-white" style={{ color: draft.bgColor }} />
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Background color</p>
                <div className="flex flex-wrap gap-2">
                  {BG_COLORS.map((c) => <button key={c} onClick={() => set({ bgColor: c })} style={{ backgroundColor: c }} className={`w-6 h-6 rounded-full transition-transform ${draft.bgColor === c ? 'scale-125 ring-2 ring-offset-1 ring-gray-400' : 'hover:scale-110'}`} />)}
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="px-5 pb-5">
          <button onClick={() => { onSave({ ...draft, avatarType: tab }); onClose(); }} className="w-full py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors">
            Save Profile
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Display-only User Avatar Badge (Avatar editing is managed in Settings > Account Info) ─────────
function UserAvatarBadge({ profile }: { profile: PartnerProfile }) {
  return (
    <div className="flex flex-col items-center gap-0.5 sm:gap-1 select-none flex-shrink-0">
      <div className="sm:hidden">
        <Avatar profile={profile} size="sm" />
      </div>
      <div className="hidden sm:block">
        <Avatar profile={profile} size="md" />
      </div>
      <span className="text-[9px] sm:text-[10px] font-semibold truncate max-w-[48px] sm:max-w-[70px] text-center text-gray-700 dark:text-gray-300">
        {profile.name}
      </span>
    </div>
  );
}

// ── Left Hand Page Navigation Drawer with Circular Page Icons ────────────────
interface PageNavItem {
  id: Tab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  desc: string;
  color: string;
  bgClass: string;
  activeBg: string;
}

function PageNavDrawer({
  isOpen,
  onClose,
  tabs,
  activeTab,
  onSelectTab,
  onOpenSettings,
  onOpenUserGuide,
  userProfile,
}: {
  isOpen: boolean;
  onClose: () => void;
  tabs: PageNavItem[];
  activeTab: Tab;
  onSelectTab: (t: Tab) => void;
  onOpenSettings: () => void;
  onOpenUserGuide: () => void;
  userProfile: AppUserProfile | null;
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity duration-300"
        onClick={onClose}
      />

      {/* Slide-out Left Drawer Panel */}
      <div className="fixed inset-y-0 left-0 max-w-full flex">
        <div className="w-[86vw] max-w-sm sm:w-96 bg-white dark:bg-gray-850 shadow-2xl border-r border-gray-200 dark:border-gray-700 flex flex-col h-full animate-in slide-in-from-left duration-250 ease-out z-10">
          {/* Drawer Header */}
          <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between bg-gradient-to-r from-indigo-50/80 via-purple-50/40 to-transparent dark:from-gray-800 dark:via-gray-800/80 dark:to-gray-850">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                  <span>Page Navigation</span>
                  <span className="text-[10px] font-extrabold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full">
                    {tabs.length} Pages
                  </span>
                </h2>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Select any page to jump directly
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-750 rounded-xl transition-colors cursor-pointer"
              title="Close Navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Drawer Body: Clean Navigation List */}
          <div className="flex-1 overflow-y-auto touch-scroll p-4 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 flex items-center gap-1.5">
                <ListChecks className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Navigation List
              </span>
              <span className="text-xxs text-gray-400 dark:text-gray-500">
                {tabs.length} Pages Available
              </span>
            </div>

            <div className="space-y-1.5">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      onSelectTab(tab.id);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl transition-all cursor-pointer text-left border group ${
                      isActive
                        ? 'bg-indigo-50/90 dark:bg-indigo-950/70 border-indigo-200 dark:border-indigo-800 shadow-xs'
                        : 'bg-white dark:bg-gray-800/80 border-gray-100 dark:border-gray-750 hover:bg-gray-50 dark:hover:bg-gray-750 hover:border-gray-200 dark:hover:border-gray-700 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${
                          isActive
                            ? `${tab.activeBg} shadow-xs ring-2 ring-indigo-400/40`
                            : `${tab.bgClass}`
                        }`}
                      >
                        <Icon className="w-4.5 h-4.5 stroke-[2.2]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm font-semibold truncate ${
                              isActive
                                ? 'text-indigo-600 dark:text-indigo-300 font-bold'
                                : 'text-gray-900 dark:text-gray-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400'
                            }`}
                          >
                            {tab.label}
                          </span>
                          {isActive && (
                            <span className="text-[10px] bg-indigo-600 text-white px-2 py-0.5 rounded-full font-bold shadow-2xs">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                          {tab.desc}
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        isActive
                          ? 'text-indigo-600 dark:text-indigo-400 translate-x-0.5'
                          : 'text-gray-400 dark:text-gray-500 group-hover:text-gray-600 dark:group-hover:text-gray-300 group-hover:translate-x-0.5'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="p-3.5 border-t border-gray-100 dark:border-gray-750 bg-gray-50/70 dark:bg-gray-900/60 flex items-center justify-between gap-2">
            <button
              onClick={() => {
                onClose();
                onOpenUserGuide();
              }}
              className="flex-1 py-2 px-3 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            >
              <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
              <span>User Guide</span>
            </button>
            <button
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="flex-1 py-2 px-3 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            >
              <Settings className="w-3.5 h-3.5 text-gray-500" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Floating Semi-Circle Arc Menu for Second Row Menu Icon ──────────────────
function FloatingSemiCircleMenu({
  isOpen,
  onClose,
  anchorOrigin,
  tabs,
  activeTab,
  onSelectTab,
  onReorderPages,
}: {
  isOpen: boolean;
  onClose: () => void;
  anchorOrigin: { x: number; y: number } | null;
  tabs: PageNavItem[];
  activeTab: Tab;
  onSelectTab: (t: Tab) => void;
  onReorderPages?: (draggedId: Tab, targetId: Tab) => void;
}) {
  const [reorderMode, setReorderMode] = useState(false);
  const [swapSelectedId, setSwapSelectedId] = useState<Tab | null>(null);
  const [dragSourceId, setDragSourceId] = useState<Tab | null>(null);
  const [dragOverId, setDragOverId] = useState<Tab | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  const cancelLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      cancelLongPressTimer();
      setReorderMode(false);
      setSwapSelectedId(null);
      setDragSourceId(null);
      setDragOverId(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (reorderMode) {
          setReorderMode(false);
          setSwapSelectedId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelLongPressTimer();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, reorderMode, onClose, cancelLongPressTimer]);

  if (!isOpen || !anchorOrigin) return null;

  const startLongPress = (tabId: Tab, clientX: number, clientY: number) => {
    if (!onReorderPages || tabId === 'home') return;
    cancelLongPressTimer();
    touchStartPosRef.current = { x: clientX, y: clientY };

    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      suppressNextClickRef.current = true;
      setReorderMode(true);
      setSwapSelectedId(tabId);
      try {
        navigator.vibrate?.(30);
      } catch {
        // Ignore unsupported vibration
      }
    }, 350);
  };

  const checkMoveCancelLongPress = (clientX: number, clientY: number) => {
    const start = touchStartPosRef.current;
    if (start && longPressTimerRef.current !== null) {
      if (Math.hypot(clientX - start.x, clientY - start.y) > 14) {
        cancelLongPressTimer();
      }
    }
  };

  const endLongPress = () => {
    cancelLongPressTimer();
    touchStartPosRef.current = null;
    if (suppressNextClickRef.current) {
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 150);
    }
  };

  const { x: cx, y: cy } = anchorOrigin;
  // Staggered dual-arc semi-circle: odd spokes (1st, 3rd, 5th...) use the longer outer radius
  // and even spokes (2nd, 4th, 6th...) use the shorter inner radius so adjacent icons never collide,
  // even as more components are added. Also keep bottom icons clear of the left viewport edge.
  const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const ringGap = vw < 420 ? 50 : 56;
  const maxOuterSafeR = Math.max(
    185,
    Math.min(vw - cx - 44, vh - cy - 72, vw < 420 ? 228 : 260)
  );
  const startAngle = -20;
  const minCosForLeftMargin = Math.max(-0.35, Math.min(0.14, (42 - cx) / maxOuterSafeR));
  const maxAllowedEndAngle = (Math.acos(minCosForLeftMargin) * 180) / Math.PI;
  const endAngle = Math.max(startAngle + 45, Math.min(96, Math.floor(maxAllowedEndAngle)));

  const sameRingStepRad =
    tabs.length > 2
      ? (2 * ((endAngle - startAngle) * Math.PI)) / 180 / (tabs.length - 1)
      : Math.PI / 3;
  const sameRingDesiredSpacing = vw < 420 ? 52 : 60;
  const minInnerR =
    sameRingStepRad > 0
      ? sameRingDesiredSpacing / (2 * Math.sin(sameRingStepRad / 2))
      : 150;

  const innerR = Math.min(
    maxOuterSafeR - ringGap,
    Math.max(vw < 420 ? 152 : 168, Math.round(minInnerR))
  );
  const outerR = Math.min(
    maxOuterSafeR,
    Math.max(innerR + ringGap, vw < 420 ? 208 : 230)
  );

  const items = tabs.map((tab, idx) => {
    const angleDeg =
      tabs.length > 1
        ? startAngle + (idx * (endAngle - startAngle)) / (tabs.length - 1)
        : 0;
    const rad = (angleDeg * Math.PI) / 180;
    // 1-based odd items (idx 0, 2, 4...) sit on the longer outer arc; even items (idx 1, 3, 5...) on the shorter inner arc
    const spokeLength = idx % 2 === 0 ? outerR : innerR;
    const rawX = cx + spokeLength * Math.cos(rad);
    const rawY = cy + spokeLength * Math.sin(rad);
    const x = Math.min(vw - 44, Math.max(42, rawX));
    const y = Math.min(vh - 46, Math.max(32, rawY));
    return { tab, x, y, angleDeg };
  });

  const handleRadialButtonClick = (e: React.MouseEvent, tabId: Tab) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) return;

    if (!reorderMode) {
      onSelectTab(tabId);
      onClose();
      return;
    }

    if (tabId === 'home') return;

    if (!swapSelectedId) {
      setSwapSelectedId(tabId);
      return;
    }

    if (swapSelectedId === tabId) {
      setSwapSelectedId(null);
      return;
    }

    onReorderPages?.(swapSelectedId, tabId);
    setSwapSelectedId(null);
  };

  return (
    <div className="fixed inset-0 z-[55] overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-xs transition-opacity duration-200 animate-in fade-in"
        onClick={onClose}
      />

      {/* Top Reorder / Swap Control Pill inside Radial Overlay */}
      {onReorderPages && tabs.length > 2 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[59] flex items-center gap-2 px-3.5 py-2 rounded-full bg-gray-900/90 dark:bg-gray-800/95 text-white text-xs shadow-2xl border border-white/15 backdrop-blur-md max-w-[92vw]"
        >
          <span className="truncate font-medium">
            {reorderMode
              ? swapSelectedId
                ? `Selected "${tabs.find((t) => t.id === swapSelectedId)?.label}" — tap another icon to swap`
                : 'Tap two icons to swap order (Home is fixed)'
              : 'Drag or long-press icons to reorder'}
          </span>
          <button
            type="button"
            onClick={() => {
              setReorderMode((v) => !v);
              setSwapSelectedId(null);
            }}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
              reorderMode
                ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white'
            }`}
          >
            {reorderMode ? (
              <>
                <Check className="w-3 h-3" />
                <span>Done</span>
              </>
            ) : (
              <>
                <ArrowLeftRight className="w-3 h-3" />
                <span>Reorder</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Spoke lines connecting central menu button to floating circle icons */}
      <svg className="fixed inset-0 pointer-events-none z-[56] w-full h-full overflow-visible">
        {items.map((it) => (
          <line
            key={`spoke-${it.tab.id}`}
            x1={cx}
            y1={cy}
            x2={it.x}
            y2={it.y}
            stroke="currentColor"
            className="text-indigo-400/50 dark:text-indigo-400/40"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
        ))}
      </svg>

      {/* Morphing Center Close Button at (cx, cy) */}
      <button
        onClick={onClose}
        className="fixed -translate-x-1/2 -translate-y-1/2 z-[58] w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-indigo-600 text-white shadow-xl ring-4 ring-indigo-400/50 flex items-center justify-center cursor-pointer transition-transform hover:scale-105 active:scale-95"
        style={{ left: `${cx}px`, top: `${cy}px` }}
        title="Close menu"
        aria-label="Close page menu"
      >
        <X className="w-4 h-4 stroke-[2.5]" />
      </button>

      {/* Floating Circular Page Icons along the Semi-Circle */}
      {items.map((it, idx) => {
        const Icon = it.tab.icon;
        const isActive = activeTab === it.tab.id;
        const isFixedHome = it.tab.id === 'home';
        const canReorder = !isFixedHome && Boolean(onReorderPages);
        const isSwapSelected = swapSelectedId === it.tab.id;
        const isDragTarget = dragOverId === it.tab.id && dragSourceId !== it.tab.id;
        const isDragSource = dragSourceId === it.tab.id;

        return (
          <button
            key={it.tab.id}
            draggable={canReorder}
            onDragStart={(e) => {
              if (!canReorder) {
                e.preventDefault();
                return;
              }
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', it.tab.id);
              setDragSourceId(it.tab.id);
              cancelLongPressTimer();
            }}
            onDragOver={(e) => {
              if (!canReorder || !dragSourceId || dragSourceId === it.tab.id) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              setDragOverId(it.tab.id);
            }}
            onDragLeave={() => {
              if (dragOverId === it.tab.id) setDragOverId(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (!canReorder) return;
              const source = dragSourceId || (e.dataTransfer.getData('text/plain') as Tab);
              if (source && source !== 'home' && source !== it.tab.id) {
                onReorderPages?.(source, it.tab.id);
              }
              setDragSourceId(null);
              setDragOverId(null);
            }}
            onDragEnd={() => {
              setDragSourceId(null);
              setDragOverId(null);
            }}
            onTouchStart={(e) => {
              if (e.touches.length === 1) {
                startLongPress(it.tab.id, e.touches[0].clientX, e.touches[0].clientY);
              }
            }}
            onTouchMove={(e) => {
              if (e.touches.length === 1) {
                checkMoveCancelLongPress(e.touches[0].clientX, e.touches[0].clientY);
              }
            }}
            onTouchEnd={endLongPress}
            onTouchCancel={endLongPress}
            onMouseDown={(e) => {
              if (e.button === 0 && !reorderMode) {
                startLongPress(it.tab.id, e.clientX, e.clientY);
              }
            }}
            onMouseMove={(e) => {
              if (!dragSourceId) {
                checkMoveCancelLongPress(e.clientX, e.clientY);
              }
            }}
            onMouseUp={endLongPress}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => handleRadialButtonClick(e, it.tab.id)}
            className={`fixed -translate-x-1/2 -translate-y-1/2 z-[57] w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center select-none transition-all duration-200 group shadow-xl active:scale-95 animate-in zoom-in-50 duration-200 ${
              isDragSource
                ? 'opacity-50 scale-95 cursor-grabbing'
                : isSwapSelected
                ? `${it.tab.activeBg} ring-4 ring-amber-400 scale-115 z-[59] cursor-pointer`
                : isDragTarget
                ? `${it.tab.bgClass} border-2 ring-4 ring-amber-400 scale-115 cursor-grab`
                : reorderMode && isFixedHome
                ? `${it.tab.bgClass} border-2 opacity-45 cursor-not-allowed`
                : reorderMode
                ? `${it.tab.bgClass} border-2 ring-2 ring-dashed ring-indigo-400 cursor-pointer`
                : isActive
                ? `${it.tab.activeBg} ring-4 ring-indigo-400/80 dark:ring-indigo-500/80 shadow-indigo-500/50 scale-110 cursor-pointer`
                : `${it.tab.bgClass} border-2 hover:scale-115 shadow-md ${canReorder ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`
            }`}
            style={{
              left: `${it.x}px`,
              top: `${it.y}px`,
              animationDelay: `${idx * 25}ms`,
            }}
            title={isFixedHome ? 'Home (pinned first)' : `${it.tab.label} (drag or long-press to swap)`}
            aria-label={it.tab.label}
          >
            <Icon className="w-5 h-5 stroke-[2.2] group-hover:scale-110 transition-transform" />

            {/* Always-visible centered label pill underneath every component icon */}
            <span
              className={`absolute top-full mt-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold leading-tight whitespace-nowrap shadow-md pointer-events-none transition-all duration-150 backdrop-blur-xs border ${
                isSwapSelected
                  ? 'bg-amber-500 text-white border-amber-400'
                  : isActive && !reorderMode
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-white/95 dark:bg-gray-900/95 text-gray-800 dark:text-gray-100 border-gray-200/80 dark:border-gray-700/80 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-500'
              }`}
            >
              {it.tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  const {
    userProfile,
    accessToken,
    loading: authLoading,
    error: authError,
    login,
    signup,
    sendSignupOtp,
    verifySignupOtpAndCreateAccount,
    logout,
    sendPasswordResetOtp,
    verifyPasswordResetOtp,
    resetPasswordWithToken,
    clearError,
    fetchAppUsers,
    createAppUser,
    updateAppUser,
    deleteAppUser,
    changePassword,
  } = useAuth();

  const { isInstallable, promptInstall } = usePWA();
  const appUpdate = useAppUpdate();

  const [config, setConfig, saveConfig] = useSupabasePersistedState<AppConfig>('app_config', DEFAULT_CONFIG, DEFAULT_CONFIG, accessToken);
  const [trackingReminders, setTrackingReminders, saveTracking] = useSupabasePersistedState<TrackingReminder[]>('tracking_reminders', [], [], accessToken);
  const [editingPartner, setEditingPartner] = useState<'partner1' | 'partner2' | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showUserGuideModal, setShowUserGuideModal] = useState(false);
  const [showAppUpdateModal, setShowAppUpdateModal] = useState(false);
  const [showChatModal, setShowChatModal] = useState(false);
  const [showNavDrawer, setShowNavDrawer] = useState(false);
  const [showRadialMenu, setShowRadialMenu] = useState(false);
  const [radialOrigin, setRadialOrigin] = useState<{ x: number; y: number } | null>(null);
  const navMenuButtonRef = useRef<HTMLButtonElement>(null);

  // Header Brand Role Popover & Right-Corner User Menu Dropdown
  const [showBrandRolePopover, setShowBrandRolePopover] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [confirmLogoutStep, setConfirmLogoutStep] = useState(false);
  const brandRoleRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (brandRoleRef.current && !brandRoleRef.current.contains(e.target as Node)) {
        setShowBrandRolePopover(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
        setConfirmLogoutStep(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowBrandRolePopover(false);
        setShowUserMenu(false);
        setConfirmLogoutStep(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const handleToggleRadialMenu = () => {
    if (!showRadialMenu) {
      const rect = navMenuButtonRef.current?.getBoundingClientRect();
      if (rect) {
        setRadialOrigin({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
      }
      setShowRadialMenu(true);
    } else {
      setShowRadialMenu(false);
    }
  };

  // Theme State ('light' | 'dark')
  const [theme, setTheme] = useState<ThemeMode>(() => {
    return (localStorage.getItem('tmd_theme') as ThemeMode) || 'light';
  });

  // Live Network Connectivity & Sync Status
  const { online, syncError, isDisconnected, justRestored } = useNetworkStatus();
  const [checkingConnection, setCheckingConnection] = useState(false);
  const [offlineRetryHint, setOfflineRetryHint] = useState<string | null>(null);

  useEffect(() => {
    if (!isDisconnected) {
      setOfflineRetryHint(null);
      setCheckingConnection(false);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isDisconnected]);

  useEffect(() => {
    if (!isDisconnected && justRestored) {
      const reloadTimer = setTimeout(() => {
        window.location.reload();
      }, 1400);
      return () => clearTimeout(reloadTimer);
    }
  }, [isDisconnected, justRestored]);

  const handleCheckConnection = useCallback(() => {
    setCheckingConnection(true);
    setOfflineRetryHint(null);
    triggerManualSyncRetry();
    setTimeout(() => {
      setCheckingConnection(false);
      if (isDeviceOnline()) {
        notifySyncNetworkOk();
      } else {
        setOfflineRetryHint('Still offline — please turn on Wi-Fi or mobile data to resume.');
      }
    }, 450);
  }, []);

  // Base / Accent Color State (default #4f46e5 Indigo Violet)
  const [accentColor, setAccentColor] = useState<string>(() => {
    const initial = getSavedAccentColor();
    applyAccentColor(initial);
    return initial;
  });

  // Language State ('en' | 'ta' | 'hi')
  const [lang, setLang] = useState<Language>(() => {
    return (localStorage.getItem('tmd_language') as Language) || 'en';
  });

  // User-preferred component order (excluding pinned 'home')
  const [componentOrder, setComponentOrder] = useState<Tab[]>(() => {
    try {
      const saved = localStorage.getItem('tmd_component_order');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((id): id is Tab => typeof id === 'string' && id !== 'home');
        }
      }
    } catch {
      // Ignore parse errors
    }
    return [];
  });

  // Sync component order from Supabase per user on sign-in
  useEffect(() => {
    if (!userProfile?.id) return;
    supabase
      .from('user_data')
      .select('data_value')
      .eq('user_id', userProfile.id)
      .eq('data_key', 'app_component_order')
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data?.data_value && Array.isArray((data.data_value as { order?: unknown }).order)) {
          const remoteOrder = ((data.data_value as { order: unknown[] }).order).filter(
            (id): id is Tab => typeof id === 'string' && id !== 'home'
          );
          setComponentOrder(remoteOrder);
          try {
            localStorage.setItem('tmd_component_order', JSON.stringify(remoteOrder));
          } catch {
            // Ignore storage errors
          }
        }
      });
  }, [userProfile?.id]);

  useEffect(() => {
    localStorage.setItem('tmd_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    const normalized = applyAccentColor(accentColor);
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage write errors
    }
  }, [accentColor]);

  const handleAccentColorChange = useCallback(
    (hex: string) => {
      const normalized = applyAccentColor(hex);
      setAccentColor(normalized);
      try {
        localStorage.setItem(ACCENT_STORAGE_KEY, normalized);
      } catch {
        // Ignore storage write errors
      }
      if (userProfile?.id) {
        supabase
          .from('user_data')
          .upsert(
            {
              user_id: userProfile.id,
              data_key: 'app_accent_color',
              data_value: { color: normalized },
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,data_key' }
          )
          .then(({ error }) => {
            if (error) console.warn('[App] Error saving accent color to Supabase:', error);
          });
      }
    },
    [userProfile?.id]
  );

  // Sync saved accent color from Supabase per user on sign-in
  useEffect(() => {
    if (!userProfile?.id) return;
    supabase
      .from('user_data')
      .select('data_value')
      .eq('user_id', userProfile.id)
      .eq('data_key', 'app_accent_color')
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data?.data_value && typeof (data.data_value as { color?: string }).color === 'string') {
          const remoteColor = normalizeHex((data.data_value as { color: string }).color);
          setAccentColor(remoteColor);
          applyAccentColor(remoteColor);
          try {
            localStorage.setItem(ACCENT_STORAGE_KEY, remoteColor);
          } catch {
            // Ignore storage errors
          }
        }
      });
  }, [userProfile?.id]);

  useEffect(() => {
    localStorage.setItem('tmd_language', lang);
  }, [lang]);

  // Initialize background notification scheduler for calendar event reminders
  useEffect(() => {
    startNotificationScheduler();
    return () => {
      stopNotificationScheduler();
    };
  }, []);

  // Tenant-specific profile (Main Admin has their own profile, each sub-tenant has their own profile)
  const [tenantProfile, setTenantProfile] = useState<PartnerProfile | null>(null);

  // Load tenant-specific avatar profile from localStorage and Supabase user_data
  useEffect(() => {
    if (!userProfile) {
      setTenantProfile(null);
      return;
    }

    const storageKey = `tmd_profile_${userProfile.id}`;
    const localSaved = localStorage.getItem(storageKey);
    let initialProfile: PartnerProfile | null = null;

    if (localSaved) {
      try {
        const parsed = JSON.parse(localSaved);
        if (parsed && typeof parsed === 'object') {
          initialProfile = {
            ...parsed,
            name: userProfile.name || parsed.name || userProfile.username || 'User',
          };
        }
      } catch (e) {}
    }

    if (!initialProfile) {
      // Only if the user IS Main Admin, they can use customized config.partner1
      if (userProfile.isMainAdmin && config.partner1 && config.partner1.name !== 'Partner 1') {
        initialProfile = config.partner1;
      } else {
        // Sub-tenants NEVER inherit Main Admin's photo or profile!
        const initial = (userProfile.name || userProfile.username || 'U').charAt(0).toUpperCase();
        initialProfile = {
          name: userProfile.name || userProfile.username || 'User',
          avatarType: 'letter',
          letter: initial,
          bgColor: userProfile.isMainAdmin ? '#6366f1' : '#10b981',
        };
      }
    }

    setTenantProfile(initialProfile);

    // Sync from Supabase user_data table for this specific user
    supabase
      .from('user_data')
      .select('data_value')
      .eq('user_id', userProfile.id)
      .eq('data_key', 'tenant_profile')
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data && data.data_value) {
          const dbProfile = data.data_value as PartnerProfile;
          setTenantProfile(dbProfile);
          try {
            localStorage.setItem(storageKey, JSON.stringify(dbProfile));
          } catch (e) {
            console.warn('[App] LocalStorage quota error when saving tenant profile:', e);
          }
        }
      });
  }, [userProfile?.id, userProfile?.isMainAdmin]);

  // Compute active user profile to display (strictly tenant-specific)
  const activeUserProfile = useMemo<PartnerProfile>(() => {
    if (tenantProfile) return tenantProfile;
    if (!userProfile) return DEFAULT_PARTNER1;
    const initial = (userProfile.name || userProfile.username || 'U').charAt(0).toUpperCase();
    return {
      name: userProfile.name || userProfile.username || 'User',
      avatarType: 'letter',
      letter: initial,
      bgColor: userProfile.isMainAdmin ? '#6366f1' : '#10b981',
    };
  }, [tenantProfile, userProfile]);

  const activeChatAvatar = useMemo(
    () => ({
      name: activeUserProfile.name,
      avatarType: activeUserProfile.avatarType,
      avatarValue:
        activeUserProfile.avatarType === 'photo'
          ? activeUserProfile.photo || ''
          : activeUserProfile.avatarType === 'emoji'
          ? activeUserProfile.emoji || ''
          : activeUserProfile.letter || activeUserProfile.name.charAt(0).toUpperCase(),
    }),
    [activeUserProfile]
  );

  const chat = useChat(userProfile, activeChatAvatar, showChatModal);

  // Save tenant-specific profile
  const handleSaveTenantProfile = useCallback((p: PartnerProfile) => {
    if (!userProfile) return;
    setTenantProfile(p);
    try {
      localStorage.setItem(`tmd_profile_${userProfile.id}`, JSON.stringify(p));
    } catch (e) {
      console.warn('[App] LocalStorage quota error when saving tenant profile:', e);
    }

    // If main admin, also save to config.partner1
    if (userProfile.isMainAdmin) {
      setConfig((s) => ({ ...s, partner1: p }));
      setTimeout(saveConfig, 0);
    }

    // Save to user_data table in Supabase for this user_id
    supabase
      .from('user_data')
      .upsert({
        user_id: userProfile.id,
        data_key: 'tenant_profile',
        data_value: p,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id,data_key'
      })
      .then(({ error }) => {
        if (error) console.warn('[App] Error saving tenant_profile to Supabase:', error);
      });
  }, [userProfile, saveConfig]);

  // Unsaved-changes guard
  const [pendingTab, setPendingTab] = useState<Tab | null>(null);
  const currentSaveFnRef = useRef<(() => void) | null>(null);
  const [currentTabHasUnsaved, setCurrentTabHasUnsaved] = useState(false);

  const handleUnsavedChanges = useCallback((hasChanges: boolean, saveFn: () => void) => {
    setCurrentTabHasUnsaved(hasChanges);
    if (hasChanges) currentSaveFnRef.current = saveFn;
    else currentSaveFnRef.current = null;
  }, []);

  const { partner1 } = config;
  const [activeTab, setActiveTabState] = useState<Tab>('home');
  const activePerson = 'partner1' as Person;

  // Always land on Home first whenever user logs in or switches session, and rotate login quote on logout
  useEffect(() => {
    setActiveTabState('home');
    if (!accessToken) {
      try {
        Object.keys(sessionStorage)
          .filter((k) => k.startsWith('tmd_session_quote_'))
          .forEach((k) => sessionStorage.removeItem(k));
      } catch {}
    }
  }, [accessToken]);

  const setPartner1 = (p: PartnerProfile) => {
    setConfig((s) => ({ ...s, partner1: p }));
    setTimeout(saveConfig, 0);
  };
  const commitTabChange = (t: Tab) => {
    setCurrentTabHasUnsaved(false);
    currentSaveFnRef.current = null;
    setActiveTabState(t);
  };

  const setActiveTab = (t: Tab) => {
    if (t !== activeTab && currentSaveFnRef.current) {
      currentSaveFnRef.current();
    }
    commitTabChange(t);
  };

  // Mobile hardware / gesture Back button stack:
  // Thread -> Chat List -> Home/Page -> Exit App
  const navStackRef = useRef<Array<'subtab' | 'chat_list' | 'chat_thread'>>([]);
  const ignoreNextPopCountRef = useRef<number>(0);

  useEffect(() => {
    const handlePopState = () => {
      if (ignoreNextPopCountRef.current > 0) {
        ignoreNextPopCountRef.current -= 1;
        return;
      }
      const popped = navStackRef.current.pop();
      if (!popped) return;

      if (popped === 'chat_thread') {
        chat.setActiveConversationId(null);
      } else if (popped === 'chat_list') {
        chat.setActiveConversationId(null);
        setShowChatModal(false);
      } else if (popped === 'subtab') {
        commitTabChange('home');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [chat.setActiveConversationId]);

  useEffect(() => {
    if (!accessToken) {
      if (navStackRef.current.length > 0) {
        const dropCount = navStackRef.current.length;
        navStackRef.current = [];
        ignoreNextPopCountRef.current += 1;
        window.history.go(-dropCount);
      }
      return;
    }

    const desired: Array<'subtab' | 'chat_list' | 'chat_thread'> = [];
    if (activeTab !== 'home') desired.push('subtab');
    if (showChatModal) desired.push('chat_list');
    if (showChatModal && chat.activeConversationId) desired.push('chat_thread');

    const current = navStackRef.current;
    // Find common prefix length
    let commonLen = 0;
    while (
      commonLen < current.length &&
      commonLen < desired.length &&
      current[commonLen] === desired[commonLen]
    ) {
      commonLen += 1;
    }

    const toPop = current.length - commonLen;
    if (toPop > 0) {
      navStackRef.current = current.slice(0, commonLen);
      ignoreNextPopCountRef.current += 1;
      window.history.go(-toPop);
    }

    for (let i = commonLen; i < desired.length; i += 1) {
      const layer = desired[i];
      navStackRef.current.push(layer);
      window.history.pushState(
        { ...(window.history.state || {}), tmdLayer: layer },
        ''
      );
    }
  }, [accessToken, activeTab, showChatModal, chat.activeConversationId]);

  const addTrackingReminder = (reminder: Omit<TrackingReminder, 'id' | 'completed'>) => {
    setTrackingReminders((prev) => [...prev, { ...reminder, id: Date.now().toString(), completed: false }]);
    setTimeout(saveTracking, 0);
  };

  const updateTrackingReminders = (reminders: TrackingReminder[] | ((prev: TrackingReminder[]) => TrackingReminder[])) => {
    setTrackingReminders(reminders);
    setTimeout(saveTracking, 0);
  };

  const allTabs: PageNavItem[] = useMemo(() => [
    {
      id: 'home' as Tab,
      label: t('home', lang),
      icon: HomeIcon,
      desc: lang === 'ta' ? 'முகப்பு & அனைத்து பக்க சுருக்கம்' : lang === 'hi' ? 'होम और सभी पेज सारांश' : 'Welcome hub, clock & page summaries',
      color: 'indigo',
      bgClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
      activeBg: 'bg-indigo-600 text-white',
    },
    {
      id: 'activities' as Tab,
      label: t('activities', lang),
      icon: Activity,
      desc: lang === 'ta' ? 'தினசரி பழக்கங்கள் & பணிகள்' : lang === 'hi' ? 'दैनिक आदतें और कार्य' : 'Daily habits, routines & tasks',
      color: 'emerald',
      bgClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      activeBg: 'bg-emerald-600 text-white',
    },
    {
      id: 'meals' as Tab,
      label: t('meals', lang),
      icon: Utensils,
      desc: lang === 'ta' ? 'உணவு அட்டவணை & திட்டங்கள்' : lang === 'hi' ? 'भोजन कार्यक्रम और योजना' : 'Breakfast, lunch, snacks & dinner plans',
      color: 'amber',
      bgClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400 border-amber-200 dark:border-amber-800',
      activeBg: 'bg-amber-600 text-white',
    },
    {
      id: 'expenses' as Tab,
      label: t('expenses', lang),
      icon: IndianRupee,
      desc: lang === 'ta' ? 'செலவு கார்டுகள் & பயண செலவுகள்' : lang === 'hi' ? 'व्यय कार्ड और यात्रा खर्च' : 'Expense cards, custom columns & trip splits',
      color: 'indigo',
      bgClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
      activeBg: 'bg-indigo-600 text-white',
    },
    {
      id: 'tracking' as Tab,
      label: t('tracking', lang),
      icon: ListChecks,
      desc: lang === 'ta' ? 'நினைவூட்டல்கள் & பராமரிப்பு' : lang === 'hi' ? 'अनुस्मारक और रखरखाव' : 'Reminders, cylinder, service & custom categories',
      color: 'purple',
      bgClass: 'bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400 border-purple-200 dark:border-purple-800',
      activeBg: 'bg-purple-600 text-white',
    },
    {
      id: 'workout' as Tab,
      label: t('workout', lang),
      icon: Dumbbell,
      desc: lang === 'ta' ? 'உடற்பயிற்சி & எடை கண்காணிப்பு' : lang === 'hi' ? 'कसरत दिनचर्या और वजन ट्रैकिंग' : 'Exercise schedules & body weight tracking',
      color: 'rose',
      bgClass: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 border-rose-200 dark:border-rose-800',
      activeBg: 'bg-rose-600 text-white',
    },
    {
      id: 'plans' as Tab,
      label: t('plans', lang),
      icon: Target,
      desc: lang === 'ta' ? 'குறுகிய & நீண்ட கால இலக்குகள்' : lang === 'hi' ? 'अल्पकालिक और दीर्घकालिक योजनाएं' : 'Short-term & long-term goals and milestones',
      color: 'blue',
      bgClass: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200 dark:border-blue-800',
      activeBg: 'bg-blue-600 text-white',
    },
    {
      id: 'calendar' as Tab,
      label: t('calendar', lang),
      icon: Calendar,
      desc: lang === 'ta' ? 'புனித நாட்கள், பண்டிகைகள் & நிகழ்வுகள்' : lang === 'hi' ? 'पवित्र दिन, त्यौहार और कार्यक्रम' : 'Sacred events, festivals & scheduled notifications',
      color: 'teal',
      bgClass: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400 border-teal-200 dark:border-teal-800',
      activeBg: 'bg-teal-600 text-white',
    },
    {
      id: 'quick' as Tab,
      label: t('quick', lang),
      icon: Zap,
      desc: lang === 'ta' ? 'விரைவு இணைப்புகள் & அட்டவணை குறிப்புகள்' : lang === 'hi' ? 'त्वरित लिंक और तालिका नोट्स' : 'Quick links & editable table notes',
      color: 'cyan',
      bgClass: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800',
      activeBg: 'bg-cyan-600 text-white',
    },
  ], [lang]);

  // Component access control filtering for sub-users (Home is always accessible as first page)
  const baseAllowed = userProfile?.allowedComponents || ['expenses', 'activities', 'tracking', 'meals', 'workout', 'plans', 'calendar', 'quick'];
  const allowedComponents = userProfile?.isMainAdmin
    ? Array.from(new Set([...baseAllowed, 'quick']))
    : baseAllowed.map((c) => ((c as string) === 'links' ? 'quick' : c));
  const allowedTripIds = userProfile?.allowedTripIds || ['*'];
  const tabs = useMemo(() => {
    const permitted = allTabs.filter((tab) => tab.id === 'home' || allowedComponents.includes(tab.id));
    const homeTab = permitted.find((t) => t.id === 'home');
    const others = permitted.filter((t) => t.id !== 'home');

    if (componentOrder.length > 0) {
      others.sort((a, b) => {
        const idxA = componentOrder.indexOf(a.id);
        const idxB = componentOrder.indexOf(b.id);
        const rankA = idxA === -1 ? Number.MAX_SAFE_INTEGER : idxA;
        const rankB = idxB === -1 ? Number.MAX_SAFE_INTEGER : idxB;
        return rankA - rankB;
      });
    }

    return homeTab ? [homeTab, ...others] : others;
  }, [allTabs, allowedComponents, componentOrder]);

  const homePageCards = useMemo(
    () =>
      tabs.filter(
        (tab): tab is PageNavItem & { id: HomePageCardInfo['id'] } => tab.id !== 'home'
      ),
    [tabs]
  );

  const handleReorderComponents = useCallback(
    (draggedId: Tab, targetId: Tab) => {
      if (draggedId === 'home' || targetId === 'home' || draggedId === targetId) return;
      const currentIds = homePageCards.map((c) => c.id as Tab);
      const fromIdx = currentIds.indexOf(draggedId);
      const toIdx = currentIds.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return;

      const updated = [...currentIds];
      const temp = updated[fromIdx];
      updated[fromIdx] = updated[toIdx];
      updated[toIdx] = temp;

      setComponentOrder(updated);
      try {
        localStorage.setItem('tmd_component_order', JSON.stringify(updated));
      } catch {
        // Ignore storage write errors
      }
      if (userProfile?.id) {
        supabase
          .from('user_data')
          .upsert(
            {
              user_id: userProfile.id,
              data_key: 'app_component_order',
              data_value: { order: updated },
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,data_key' }
          )
          .then(({ error }) => {
            if (error) console.warn('[App] Error saving component order to Supabase:', error);
          });
      }
    },
    [homePageCards, userProfile?.id]
  );
  const isReadOnly = userProfile?.accessLevel === 'view_only';
  const navTabsScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollTabsLeft, setCanScrollTabsLeft] = useState(false);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);

  const updateNavTabScrollState = useCallback(() => {
    const el = navTabsScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollTabsLeft(el.scrollLeft > 4);
    setCanScrollTabsRight(maxScroll - el.scrollLeft > 4);
  }, []);

  const scrollNavTabsBy = useCallback((delta: number) => {
    const el = navTabsScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(updateNavTabScrollState);
    window.addEventListener('resize', updateNavTabScrollState);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateNavTabScrollState);
    };
  }, [tabs, updateNavTabScrollState]);

  useEffect(() => {
    if (activeTab === 'home') return;
    const container = navTabsScrollRef.current;
    if (!container) return;
    const activeBtn = container.querySelector<HTMLElement>(`[data-tab-id="${activeTab}"]`);
    if (activeBtn) {
      const targetLeft = activeBtn.offsetLeft - container.clientWidth / 2 + activeBtn.clientWidth / 2;
      container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }, [activeTab]);

  // Ensure current active tab is permitted for user, otherwise return to Home
  useEffect(() => {
    const permittedIds = tabs.map((tab) => tab.id);
    if (permittedIds.length > 0 && !permittedIds.includes(activeTab)) {
      setActiveTabState('home');
    }
  }, [activeTab, tabs]);

  const sharedProps = {
    activePerson,
    partner1Name: activeUserProfile.name || partner1.name,
    partner2Name: '',
    userAvatarProfile: activeUserProfile,
    accessToken,
    lang,
    isReadOnly,
    allowedTripIds,
    isMainAdmin: userProfile?.isMainAdmin ?? true,
  };

  if (authLoading) {
    return (
      <PWAWrapper>
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
            <p className="text-sm text-gray-500 dark:text-gray-400">Loading...</p>
          </div>
        </div>
      </PWAWrapper>
    );
  }

  const connectivityOverlays = (
    <>
      {isDisconnected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Internet connectivity lost"
          className="fixed inset-0 z-[10050] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div className="max-w-sm w-full rounded-3xl bg-white dark:bg-gray-900 border border-red-200/90 dark:border-red-900/70 shadow-2xl p-6 text-center space-y-4">
            <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-red-500/20 animate-ping" />
              <div className="relative w-16 h-16 rounded-full bg-red-50 dark:bg-red-950/80 border border-red-200 dark:border-red-800 flex items-center justify-center text-red-600 dark:text-red-400 shadow-sm">
                <WifiOff className="w-8 h-8" />
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-gray-100">
                {!online ? 'Offline — Connection Lost' : 'Internet Connectivity Lost'}
              </h2>
              <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                Turn on Wi-Fi or mobile data. Pages are paused and navigation is locked until connectivity returns so your data stays protected.
              </p>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>Waiting for internet connection...</span>
            </div>

            {offlineRetryHint && (
              <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                {offlineRetryHint}
              </p>
            )}

            <button
              type="button"
              onClick={handleCheckConnection}
              disabled={checkingConnection}
              className="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-70 text-white text-xs sm:text-sm font-bold shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${checkingConnection ? 'animate-spin' : ''}`} />
              <span>{checkingConnection ? 'Checking Connection...' : 'Check Connection & Retry'}</span>
            </button>
          </div>
        </div>
      )}

      {!isDisconnected && justRestored && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[10060] w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-emerald-600 dark:bg-emerald-700 text-white border border-emerald-400/50 shadow-2xl px-4 py-3 flex items-center justify-between gap-3 animate-in slide-in-from-bottom-4 fade-in duration-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Wifi className="w-4 h-4 text-white animate-pulse" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold leading-tight">
                Online — Connection Restored
              </p>
              <p className="text-[11px] text-emerald-100 truncate">
                Reloading page to normal view...
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-2.5 py-1.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-[11px] font-extrabold shrink-0 cursor-pointer shadow-xs"
          >
            Reload
          </button>
        </div>
      )}
    </>
  );

  if (!accessToken) {
    return (
      <PWAWrapper>
        <div
          className={`transition-all duration-300 ${
            isDisconnected ? 'opacity-20 blur-[2px] pointer-events-none select-none' : ''
          }`}
          aria-hidden={isDisconnected}
        >
          <AuthPage
            onLogin={login}
            onSignup={signup}
            onSendSignupOtp={sendSignupOtp}
            onVerifySignupOtp={verifySignupOtpAndCreateAccount}
            onSendResetOtp={sendPasswordResetOtp}
            onVerifyResetOtp={verifyPasswordResetOtp}
            onResetPassword={resetPasswordWithToken}
            error={authError}
            clearError={clearError}
          />
        </div>
        {connectivityOverlays}
      </PWAWrapper>
    );
  }

  return (
    <PWAWrapper>
      <div
        className={`min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 transition-all duration-300 ${
          isDisconnected ? 'opacity-20 blur-[2px] pointer-events-none select-none' : ''
        }`}
        aria-hidden={isDisconnected}
      >
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-3">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              {/* Page Navigation Icon Button */}
              <button
                type="button"
                onClick={() => setShowNavDrawer(true)}
                title="Page Navigation (All Pages)"
                className="p-1.5 sm:p-2 -ml-1 text-gray-700 dark:text-gray-200 hover:text-indigo-600 dark:hover:text-indigo-400 bg-gray-100 hover:bg-indigo-50 dark:bg-gray-700/70 dark:hover:bg-gray-700 rounded-xl transition-all flex items-center justify-center cursor-pointer shadow-2xs group shrink-0"
                aria-label="Open page navigation"
              >
                <Menu className="w-4 h-4 sm:w-5 sm:h-5 group-hover:scale-105 transition-transform" />
              </button>

              {/* Track My Day Icon Button -> Shows Main Admin / Sub Admin popover on click */}
              <div ref={brandRoleRef} className="relative flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setShowBrandRolePopover((v) => !v)}
                  title="Account Role Info"
                  className={`p-1.5 rounded-xl transition-all cursor-pointer flex items-center justify-center ${
                    showBrandRolePopover
                      ? 'bg-indigo-100 dark:bg-indigo-950 ring-2 ring-indigo-300 dark:ring-indigo-700'
                      : 'hover:bg-indigo-50 dark:hover:bg-gray-700/60'
                  }`}
                  aria-label="Show account role"
                >
                  <Users className="w-5 h-5 sm:w-7 sm:h-7 text-indigo-600 dark:text-indigo-400" />
                </button>

                {showBrandRolePopover && (
                  <div className="absolute left-0 top-full mt-2 z-50 w-56 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 p-3 space-y-2 animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100 dark:border-gray-700">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          userProfile?.isMainAdmin
                            ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400'
                            : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        <Shield className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span
                          className={`text-xs font-extrabold block ${
                            userProfile?.isMainAdmin
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : 'text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {userProfile?.isMainAdmin ? 'Main Admin' : 'Sub Admin'}
                        </span>
                        <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate block">
                          {userProfile?.name || activeUserProfile.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 pt-0.5">
                      <span>Access Mode</span>
                      <span className="font-bold text-gray-800 dark:text-gray-200">
                        {isReadOnly ? 'View Only' : 'Full Edit'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <h1 className="text-sm sm:text-xl font-bold text-gray-900 dark:text-gray-100 leading-tight truncate">{t('appName', lang)}</h1>
                <p className="text-[10px] sm:text-xs text-gray-400 dark:text-gray-400 mt-0.5 truncate">{format(new Date(), 'EEE, MMM d, yyyy')}</p>
              </div>
            </div>

            {/* Right Header Controls: Chat Box Info Icon beside User Logo */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  setConfirmLogoutStep(false);
                  setShowChatModal(true);
                }}
                className="relative flex flex-col items-center gap-0.5 sm:gap-1 group cursor-pointer rounded-xl p-1 sm:px-2 hover:bg-indigo-50/70 dark:hover:bg-gray-700/60 transition-colors"
                title={`TMD User Chat (Your Chat ID: ${chat.myChatCode})`}
                aria-label="Open TMD User Chat"
              >
                <div className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200/80 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:ring-2 group-hover:ring-indigo-300 transition-all shadow-2xs">
                  <MessageSquareText className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                  {chat.totalUnreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center ring-2 ring-white dark:ring-gray-800 animate-pulse">
                      {chat.totalUnreadCount > 99 ? '99+' : chat.totalUnreadCount}
                    </span>
                  )}
                </div>
                <span className="text-[9px] sm:text-[10px] font-semibold text-gray-700 dark:text-gray-300">
                  Chat
                </span>
              </button>

              {/* Single Right Corner User Logo Icon -> Expands Settings, User Guide, Install, Logout + Confirm Logout */}
              <div ref={userMenuRef} className="relative flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu((v) => !v);
                  setConfirmLogoutStep(false);
                }}
                className="flex flex-col items-center gap-0.5 sm:gap-1 group cursor-pointer rounded-xl p-1 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                title="User Menu"
                aria-label="Open user menu"
              >
                <div className={`relative rounded-full transition-all ${showUserMenu ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-gray-800' : 'group-hover:ring-2 group-hover:ring-indigo-300'}`}>
                  <div className="sm:hidden">
                    <Avatar profile={activeUserProfile} size="sm" />
                  </div>
                  <div className="hidden sm:block">
                    <Avatar profile={activeUserProfile} size="md" />
                  </div>
                  {appUpdate.hasUpdate && (
                    <span
                      title={`Update available: v${appUpdate.latestVersion}`}
                      className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-gray-800 animate-pulse"
                    />
                  )}
                </div>
                <span className="text-[9px] sm:text-[10px] font-semibold truncate max-w-[56px] sm:max-w-[76px] text-center text-gray-700 dark:text-gray-300">
                  {activeUserProfile.name}
                </span>
              </button>

              {showUserMenu && (
                <div className="absolute right-0 top-full mt-2 z-50 w-60 sm:w-64 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  {/* Menu Header */}
                  <div className="px-4 py-3 bg-gradient-to-r from-indigo-50/80 to-purple-50/50 dark:from-gray-800 dark:to-gray-850 border-b border-gray-100 dark:border-gray-700 flex items-center gap-3">
                    <Avatar profile={activeUserProfile} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                        {activeUserProfile.name}
                      </p>
                      <p className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                        {userProfile?.isMainAdmin ? 'Main Admin' : 'Sub Admin'}
                      </p>
                    </div>
                  </div>

                  {/* Menu Options */}
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        setConfirmLogoutStep(false);
                        setShowSettingsModal(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-indigo-50 dark:hover:bg-gray-700 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-xl transition-colors cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                      <span>{t('settings', lang)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        setConfirmLogoutStep(false);
                        setShowUserGuideModal(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-indigo-50 dark:hover:bg-gray-700 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-xl transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
                      <span>{t('userGuide', lang)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        setConfirmLogoutStep(false);
                        setShowAppUpdateModal(true);
                        appUpdate.checkForUpdates(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-indigo-50 dark:hover:bg-gray-700 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-xl transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <DownloadCloud
                          className={`w-4 h-4 ${
                            appUpdate.hasUpdate
                              ? 'text-emerald-500 animate-pulse'
                              : 'text-gray-500 dark:text-gray-400'
                          }`}
                        />
                        <span>App Update</span>
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                          appUpdate.hasUpdate
                            ? 'bg-emerald-500 text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300'
                        }`}
                      >
                        {appUpdate.hasUpdate ? 'New' : `v${appUpdate.installedVersion}`}
                      </span>
                    </button>

                    {isInstallable && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowUserMenu(false);
                          setConfirmLogoutStep(false);
                          promptInstall();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-gray-700 rounded-xl transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>{t('install', lang)}</span>
                      </button>
                    )}

                    <div className="my-1 border-t border-gray-100 dark:border-gray-700" />

                    {!confirmLogoutStep ? (
                      <button
                        type="button"
                        onClick={() => setConfirmLogoutStep(true)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{t('logout', lang)}</span>
                      </button>
                    ) : (
                      <div className="p-2.5 bg-red-50/90 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl space-y-2 animate-in fade-in duration-150">
                        <p className="text-[11px] font-bold text-red-800 dark:text-red-200 text-center">
                          Confirm Logout?
                        </p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmLogoutStep(false)}
                            className="flex-1 py-1.5 px-2 text-[11px] font-semibold bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setShowUserMenu(false);
                              setConfirmLogoutStep(false);
                              await logout();
                            }}
                            className="flex-1 py-1.5 px-2 text-[11px] font-bold bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-2xs cursor-pointer"
                          >
                            Confirm Logout
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            </div>
          </div>
        </div>

        <nav className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8 border-t border-gray-100 dark:border-gray-750">
          <div className="flex items-center gap-1.5 py-0.5">
            {/* Floating Semi-Circle Arc Menu Button */}
            <button
              ref={navMenuButtonRef}
              type="button"
              onClick={handleToggleRadialMenu}
              title="Quick Floating Page Switcher"
              className={`flex items-center justify-center p-2 sm:px-3 sm:py-2 text-xs font-bold rounded-xl border transition-all shrink-0 cursor-pointer shadow-2xs group ${
                showRadialMenu
                  ? 'bg-indigo-600 text-white border-indigo-600 ring-2 ring-indigo-400/50 shadow-md'
                  : 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/70 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border-indigo-200 dark:border-indigo-800/80'
              }`}
            >
              <LayoutGrid className={`w-4 h-4 transition-transform duration-200 ${showRadialMenu ? 'rotate-90' : 'group-hover:rotate-12'}`} />
            </button>

            <div className="h-5 w-px bg-gray-200 dark:bg-gray-700 shrink-0 mx-0.5" />

            {/* Pinned Home Tab (stays fixed on mobile when scrolling other page tabs horizontally) */}
            {tabs
              .filter((tab) => tab.id === 'home')
              .map((homeTab) => {
                const HomeTabIcon = homeTab.icon;
                return (
                  <button
                    key={homeTab.id}
                    onClick={() => setActiveTab(homeTab.id)}
                    className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 sm:py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 text-xs sm:text-sm cursor-pointer ${
                      activeTab === homeTab.id
                        ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400 font-bold'
                        : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <HomeTabIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span>{homeTab.label}</span>
                  </button>
                );
              })}

            <div className="h-5 w-px bg-gray-200 dark:bg-gray-700 shrink-0 mx-0.5" />

            {/* Horizontally Scrollable Page Tabs with Visual Scroll Indicators */}
            <div className="relative flex items-center flex-1 min-w-0">
              {canScrollTabsLeft && (
                <button
                  type="button"
                  onClick={() => scrollNavTabsBy(-160)}
                  aria-label="Scroll components left"
                  title="Previous tabs"
                  className="shrink-0 mr-1 w-6 h-7 rounded-lg bg-indigo-50/90 dark:bg-indigo-950/70 border border-indigo-200/80 dark:border-indigo-800/80 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shadow-xs hover:bg-indigo-100 dark:hover:bg-indigo-900/80 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              )}

              <div
                ref={navTabsScrollRef}
                onScroll={updateNavTabScrollState}
                className="flex gap-1 overflow-x-auto no-scrollbar touch-scroll py-0.5 flex-1 min-w-0"
              >
                {tabs
                  .filter((tab) => tab.id !== 'home')
                  .map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        data-tab-id={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 text-xs sm:text-sm cursor-pointer ${
                          activeTab === tab.id
                            ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400 font-bold'
                            : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        {tab.label}
                      </button>
                    );
                  })}
              </div>

              {canScrollTabsRight && (
                <button
                  type="button"
                  onClick={() => scrollNavTabsBy(160)}
                  aria-label="Scroll components right"
                  title="More tabs"
                  className="shrink-0 ml-1 w-6 h-7 rounded-lg bg-indigo-50/90 dark:bg-indigo-950/70 border border-indigo-200/80 dark:border-indigo-800/80 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shadow-xs hover:bg-indigo-100 dark:hover:bg-indigo-900/80 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
        {/* Read Only Banner */}
        {isReadOnly && (
          <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-2xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 text-xs text-amber-800 dark:text-amber-300 shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-100 dark:bg-amber-900 flex items-center justify-center text-amber-700 dark:text-amber-300 flex-shrink-0">
                <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="min-w-0">
                <span className="font-bold text-xs sm:text-sm block">View Only Access Mode</span>
                <span className="text-[11px] sm:text-xs text-amber-700 dark:text-amber-400 block">You have read-only permissions for this component assigned by admin. Data modifications are restricted.</span>
              </div>
            </div>
            <span className="bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200 text-[10px] px-2.5 py-1 rounded-full font-extrabold uppercase tracking-wider shrink-0">
              Read Only
            </span>
          </div>
        )}

        {activeTab === 'home' && (
          <Home
            userProfile={userProfile}
            activeUserProfile={activeUserProfile}
            activePerson={activePerson}
            pages={homePageCards}
            onNavigate={(pageId) => setActiveTab(pageId)}
            onReorderPages={handleReorderComponents}
          />
        )}
        {activeTab === 'activities' && allowedComponents.includes('activities') && <DailyActivities {...sharedProps} trackingReminders={trackingReminders} onUpdateTrackingReminders={updateTrackingReminders} onUnsavedChanges={handleUnsavedChanges} />}
        {activeTab === 'meals'      && allowedComponents.includes('meals')      && <MealSchedule {...sharedProps} onUnsavedChanges={handleUnsavedChanges} />}
        {activeTab === 'workout'    && allowedComponents.includes('workout')    && <WorkoutSchedule {...sharedProps} onUnsavedChanges={handleUnsavedChanges} />}
        {activeTab === 'plans'      && allowedComponents.includes('plans')      && <Plans {...sharedProps} onUnsavedChanges={handleUnsavedChanges} isReadOnly={isReadOnly} />}
        {activeTab === 'expenses'   && allowedComponents.includes('expenses')   && <Expenditure {...sharedProps} onUnsavedChanges={handleUnsavedChanges} />}
        {activeTab === 'calendar'   && allowedComponents.includes('calendar')   && <CalendarView {...sharedProps} onUnsavedChanges={handleUnsavedChanges} />}
        {activeTab === 'tracking'   && allowedComponents.includes('tracking')   && <Tracking {...sharedProps} reminders={trackingReminders} onAddReminder={addTrackingReminder} onUpdateReminders={updateTrackingReminders} onUnsavedChanges={handleUnsavedChanges} />}
        {activeTab === 'quick'      && allowedComponents.includes('quick')      && <Quick {...sharedProps} />}
      </main>

      {editingPartner && (
        <AvatarPickerModal
          profile={activeUserProfile}
          onSave={(p) => {
            handleSaveTenantProfile(p);
            setEditingPartner(null);
          }}
          onClose={() => setEditingPartner(null)}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          theme={theme}
          onThemeChange={setTheme}
          accentColor={accentColor}
          onAccentColorChange={handleAccentColorChange}
          lang={lang}
          onLangChange={setLang}
          userProfile={userProfile}
          partner1={activeUserProfile}
          onUpdateProfileName={(newName) => {
            handleSaveTenantProfile({ ...activeUserProfile, name: newName });
          }}
          onUpdateWelcomeNote={(note) => {
            handleSaveTenantProfile({ ...activeUserProfile, welcomeNote: note });
          }}
          onOpenAvatarPicker={() => setEditingPartner('partner1')}
          onSendResetOtp={sendPasswordResetOtp}
          onVerifyResetOtp={verifyPasswordResetOtp}
          onResetPassword={resetPasswordWithToken}
          logout={logout}
          fetchAppUsers={fetchAppUsers}
          createAppUser={createAppUser}
          updateAppUser={updateAppUser}
          deleteAppUser={deleteAppUser}
          onOpenUserGuide={() => {
            setShowSettingsModal(false);
            setShowUserGuideModal(true);
          }}
          appUpdateState={{
            installedVersion: appUpdate.installedVersion,
            latestVersion: appUpdate.latestVersion,
            hasUpdate: appUpdate.hasUpdate,
            swWaiting: appUpdate.swWaiting,
            releases: appUpdate.releases,
            upcoming: appUpdate.upcoming,
            isChecking: appUpdate.isChecking,
            isUpdating: appUpdate.isUpdating,
            lastCheckedAt: appUpdate.lastCheckedAt,
            checkError: appUpdate.checkError,
            onCheckForUpdates: appUpdate.checkForUpdates,
            onApplyUpdate: appUpdate.applyUpdate,
          }}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showUserGuideModal && (
        <UserGuideModal
          onClose={() => setShowUserGuideModal(false)}
          onNavigateTab={(tabId) => {
            setActiveTab(tabId as Tab);
            setShowUserGuideModal(false);
          }}
        />
      )}

      {showAppUpdateModal && (
        <AppUpdateModal
          installedVersion={appUpdate.installedVersion}
          latestVersion={appUpdate.latestVersion}
          hasUpdate={appUpdate.hasUpdate}
          swWaiting={appUpdate.swWaiting}
          releases={appUpdate.releases}
          upcoming={appUpdate.upcoming}
          isChecking={appUpdate.isChecking}
          isUpdating={appUpdate.isUpdating}
          lastCheckedAt={appUpdate.lastCheckedAt}
          checkError={appUpdate.checkError}
          onCheckForUpdates={appUpdate.checkForUpdates}
          onApplyUpdate={appUpdate.applyUpdate}
          onClose={() => setShowAppUpdateModal(false)}
        />
      )}

      {showChatModal && userProfile && (
        <ChatBoxModal
          onClose={() => {
            chat.setActiveConversationId(null);
            setShowChatModal(false);
          }}
          myUserId={chat.myUserId}
          myChatCode={chat.myChatCode}
          myDisplayName={activeUserProfile.name}
          myAvatarType={activeChatAvatar.avatarType}
          myAvatarValue={activeChatAvatar.avatarValue}
          needsDatabaseSetup={chat.needsDatabaseSetup}
          needsUpgradeMigration={chat.needsUpgradeMigration}
          isActiveThreadE2EE={chat.isActiveThreadE2EE}
          incomingRequestCount={chat.incomingRequestCount}
          conversations={chat.conversations}
          activeConversationId={chat.activeConversationId}
          onSelectConversation={chat.setActiveConversationId}
          messages={chat.messages}
          searchResults={chat.searchResults}
          searchLoading={chat.searchLoading}
          loadingConversations={chat.loadingConversations}
          loadingMessages={chat.loadingMessages}
          sending={chat.sending}
          chatError={chat.chatError}
          onClearError={() => chat.setChatError(null)}
          onlineUserIds={chat.onlineUserIds}
          onRefresh={() => chat.refreshConversations(false)}
          onSearchUsers={chat.searchTmdUsers}
          onSendChatRequest={chat.sendChatRequest}
          onAcceptChatRequest={chat.acceptChatRequest}
          onDeclineChatRequest={chat.declineChatRequest}
          onSetVanishMode={chat.setConversationVanishMode}
          onSendContentMessage={chat.sendContentMessage}
          onToggleBlock={chat.toggleBlockActiveConversation}
          onDeleteConversation={chat.deleteConversation}
          onDeleteMessage={chat.deleteMessage}
        />
      )}

      {/* Page Navigation Left Hand Drawer (from Top Header Icon) */}
      {showNavDrawer && (
        <PageNavDrawer
          isOpen={showNavDrawer}
          onClose={() => setShowNavDrawer(false)}
          tabs={tabs}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenSettings={() => setShowSettingsModal(true)}
          onOpenUserGuide={() => setShowUserGuideModal(true)}
          userProfile={userProfile}
        />
      )}

      {/* Floating Semi-Circle Arc Menu (from Second Row Menu Icon) */}
      {showRadialMenu && (
        <FloatingSemiCircleMenu
          isOpen={showRadialMenu}
          onClose={() => setShowRadialMenu(false)}
          anchorOrigin={radialOrigin}
          tabs={tabs}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onReorderPages={handleReorderComponents}
        />
      )}
      </div>
      {connectivityOverlays}
    </PWAWrapper>
  );
}
