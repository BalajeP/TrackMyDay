import { useState, useMemo } from 'react';
import {
  BookOpen,
  X,
  Search,
  CheckCircle2,
  Home,
  IndianRupee,
  Activity,
  ListChecks,
  Utensils,
  Dumbbell,
  Target,
  Calendar,
  Settings,
  ChevronRight,
  ExternalLink,
  AlertCircle,
  HelpCircle,
  Maximize2,
  Shield,
  Zap,
  RefreshCw,
  MessageSquareText,
} from 'lucide-react';
import { APP_VERSION } from '../version';

export type GuideSectionId =
  | 'home'
  | 'overview'
  | 'chat'
  | 'quick'
  | 'expenses'
  | 'activities'
  | 'tracking'
  | 'meals'
  | 'workout'
  | 'plans'
  | 'calendar'
  | 'settings'
  | 'updates';

interface GuideSection {
  id: GuideSectionId;
  shortTitle: string;
  title: string;
  shortDesc: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  screenshot?: string;
  tabTarget?: string;
  highlights: string[];
  steps: { title: string; desc: string }[];
  proTips: string[];
}

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'home',
    shortTitle: 'Home Hub',
    title: 'Home Hub, All-Components Grid & Reorder',
    shortDesc: 'Your starting dashboard with live clock, welcome quotes, full 4-column Quick View grid, and custom card order.',
    badge: 'Landing Hub',
    icon: Home,
    color: 'from-indigo-600 to-purple-600',
    tabTarget: 'home',
    highlights: [
      'All Components Visible on Mobile & Desktop: Quick View orbs display across a multi-row 4-column mobile grid (and wrapped desktop bar) so no feature is hidden.',
      'Drag & Long-Press Swap Reorder: Drag orbs on laptop or long-press / tap Reorder on mobile & laptop to swap component order (Home always remains first).',
      'Live Clock & Welcome Quote: Real-time Date, Day, Time, custom Welcome Note, and a rotating positivity quote on sign-in.',
      'Real-Time Quick Snapshots: Syncs Habits %, Meals Home vs Junk badge, Expenses Spent vs In-Hand purse, Quick Links/Notes count, Latest Weight, Plans & Calendar events.',
    ],
    steps: [
      {
        title: '1. Jump to Any Component Immediately',
        desc: 'Tap any circular icon in the Quick View grid or any capsule summary card below to open that component straight away, or tap Refresh to re-sync totals.',
      },
      {
        title: '2. Reorder Component Positions',
        desc: 'On desktop, drag any Quick View icon over another to swap places. On mobile or laptop, long-press an icon (or tap Reorder) then tap two icons to swap or use the Left / Right nudge buttons.',
      },
      {
        title: '3. Customize Your Welcome Quote',
        desc: 'Tap the Info (i) icon next to your welcome message for quick help, or customize your Display Name and Home Welcome Note inside Settings -> Account Info.',
      },
    ],
    proTips: [
      'Your custom component order saves automatically per account in Supabase and stays synced across phone and desktop.',
    ],
  },
  {
    id: 'overview',
    shortTitle: 'Nav & Roles',
    title: 'Navigation, Scroll Cues & Role Security',
    shortDesc: 'Pinned Home tab with nav scroll arrows, adaptive semi-circle menu, drawer, and Admin/Sub-Admin roles.',
    badge: 'Navigation & Security',
    icon: Shield,
    color: 'from-blue-600 to-indigo-600',
    highlights: [
      'Pinned Home + Nav Scroll Arrows (‹ / ›): Home stays locked on the left while left/right scroll buttons on the top nav reveal additional component tabs clearly on mobile.',
      'Adaptive Semi-Circle Switcher: Tap the top-left grid button to open a floating arc menu with adaptive spacing and drag/tap component swapping.',
      'Top-Right Chat Box & Avatar Menu: Tap the Chat box icon beside your avatar to chat across separate TMD accounts by email, username, or Chat ID; tap your Avatar for Settings, User Guide, App Update, Install App & Confirm Logout.',
      'Multi-Tenant Role Isolation: Click the Track My Day icon in the header anytime to check Main Admin vs Sub-Admin and Edit vs View-Only access.',
    ],
    steps: [
      {
        title: '1. Navigate Effortlessly on Small Screens',
        desc: 'Tap the ‹ or › arrows beside the top tabs (or swipe sideways) to reach hidden tabs — the active tab scrolls smoothly into center view while Home stays pinned.',
      },
      {
        title: '2. Use the Floating Arc Menu or Drawer',
        desc: 'Tap the hamburger icon for the full vertical Page Navigation Drawer, or the grid icon for the floating Semi-Circle Switcher.',
      },
      {
        title: '3. Verify Permissions or Sign Out Safely',
        desc: 'Click the brand icon for role status, or tap your avatar -> Logout -> Confirm Logout to avoid accidental sign-outs.',
      },
    ],
    proTips: [
      'If a yellow "View Only Access Mode" banner is visible, your account was granted read-only access by the Main Admin.',
    ],
  },
  {
    id: 'chat',
    shortTitle: 'User Chat',
    title: 'E2EE User Chat, Images, GIFs & Vanish Timers',
    shortDesc: 'Request-approved X25519 End-to-End Encrypted chat with photos, GIFs, 1d/2d/1w vanish timers & automatic month-end cleanup.',
    badge: 'E2EE Messaging',
    icon: MessageSquareText,
    color: 'from-violet-600 to-indigo-600',
    highlights: [
      'Request & Accept Consent Gate: Searching under Find lets you send a Chat Request — nobody can message you until you tap Accept.',
      'Encrypted Images & GIFs: Share compressed photos or animated GIFs/reactions end-to-end encrypted inside X25519 + HMAC-SHA256.',
      'Disappearing Timer (1 Day / 2 Days / 1 Week): Pick how long messages stay per chat with live countdown chips on every bubble.',
      'Clean Header, (i) Info Tooltip & Chat Settings Menu: Displays your own avatar/name, keeps recipient emails hidden, places E2EE + Month-End vanish policy inside the (i) Info tooltip, and groups Vanish Mode, Block & Delete inside the Settings gear menu.',
    ],
    steps: [
      {
        title: '1. Find a User, Send Request & Accept',
        desc: 'Open the Chat box beside your avatar -> Find -> search at least 2 chars -> send Request. Once accepted under Requests, E2EE unlocks automatically.',
      },
      {
        title: '2. Send Encrypted Text, Images & GIFs',
        desc: 'Use the Image button to attach/caption photos, tap GIF to send animated reaction stickers, upload a .gif, or paste a GIF link — all encrypted before upload.',
      },
      {
        title: '3. Manage Vanish Mode, Block & Delete via Settings',
        desc: 'Tap the Settings gear icon in any chat to set Vanish Mode (Month End, 1 Day, 2 Days, or 1 Week), Block/Unblock, or Delete Chat. The database clears all chat messages at every month end.',
      },
    ],
    proTips: [
      'Hover or tap the (i) Info icon in the Chat header anytime to view E2EE details, copy your TMD Chat ID, and check days remaining until Month-End cleanup.',
    ],
  },
  {
    id: 'quick',
    shortTitle: 'Quick Hub',
    title: 'Quick Hub: Saved Links & Editable Table Notes',
    shortDesc: 'Bookmark preferred websites for quick opening and store structured 2×2 / 3×3 / custom key-value notes with one-tap copy.',
    badge: 'Links & Notes',
    icon: Zap,
    color: 'from-sky-600 to-indigo-600',
    tabTarget: 'quick',
    highlights: [
      'Two Subheaders in One Place: Switch smoothly between 1. Links (web bookmarks) and 2. Notes (structured key-value table cards).',
      'One-Tap Saved Links: Bookmark favorite portals with category chips, pinning, search, and direct Open Link launch.',
      'Flexible Table Notes (2×2, 3×3 or Custom): Create key-value grids with Title, optional Description, secret/password masking (Eye toggle), Pinning & Search.',
      'Simplified Card View & Working Copy: Keeps sensitive values tidy until you tap View, with reliable one-tap Copy buttons and "✓ Copied" confirmation on both HTTPS & LAN HTTP.',
    ],
    steps: [
      {
        title: '1. Save & Open Quick Links',
        desc: 'Under Quick -> Links, tap + Add Link, enter Title, URL, Category, and optional note. Tap Open Link anytime to launch the site directly.',
      },
      {
        title: '2. Create Structured Table Notes',
        desc: 'Switch to Quick -> Notes, tap + Add Note, pick a layout (2×2, 3×3, or Custom rows), fill Title + key-value pairs (e.g., portal credentials or quick references), and save.',
      },
      {
        title: '3. Reveal or Copy in One Tap',
        desc: 'Tap View on a note card to expand its values, toggle the Eye icon to mask/unmask sensitive entries, and tap Copy to copy any field cleanly to your clipboard.',
      },
    ],
    proTips: [
      'Pin frequently used links or notes so they always stay anchored at the top of your Quick tab.',
    ],
  },
  {
    id: 'expenses',
    shortTitle: 'Expenses & PDF',
    title: 'Expenses, Purse Balance & Upward Quick Menu',
    shortDesc: 'Tap-for-action Debit/Credit cards, Spent vs In-Hand purse math, auto-save, touch drag-reorder, Trip splits & PDF export.',
    badge: 'Expense Tracker',
    icon: IndianRupee,
    color: 'from-emerald-600 to-teal-600',
    screenshot: '/guide-assets/trip_expense.png',
    tabTarget: 'expenses',
    highlights: [
      '3-Icon Upward Triangle Quick Menu: Tap any Debit/Credit category card to reveal Add Entry (+), View Details (Eye), and Add + View (+Eye) icons for 4 seconds.',
      'View-Only Inspection & Close: Opening View Details locks Add Entry / Add Column controls so you can review numbers safely and close cleanly with the Close button.',
      'Live Purse Balance: Header & Home Expenses card display Spent in Red and In Hand (Credit minus Debit) in Green in real time.',
      'Auto-Save & Mobile Touch Drag: Every entry auto-saves directly to Supabase, and the ⋮⋮ handle lets you drag-reorder cards cleanly on touchscreens and mice.',
    ],
    steps: [
      {
        title: '1. Use the Category Card Quick Actions',
        desc: 'Tap a Daily Debit or Credit category card, then pick + (Add Entry directly), Eye (View Details read-only), or +Eye (Add + View full spreadsheet).',
      },
      {
        title: '2. Track Spent vs In-Hand Purse Balance',
        desc: 'Record Debit cards for spending and Credit cards for income. Filter by Today, Week, Month, Year, or Custom Month/Year while watching In Hand update live.',
      },
      {
        title: '3. Saved History, Trip Expenses & Top PDF Export',
        desc: 'Tap History inside Category Breakdown to search, edit, or delete filtered saved items (category, date, time, amount), use the top-right PDF button for Daily Expenses, or export each Trip card individually.',
      },
    ],
    proTips: [
      'You never need to click a Save button — all expense rows, columns, and card order auto-save to the cloud as you edit.',
    ],
  },
  {
    id: 'activities',
    shortTitle: 'Activities',
    title: 'Daily Activities & Habit Tracker',
    shortDesc: 'Auto-saved Mon-Sun habit matrix with live daily completion percentage synced to Home Quick View.',
    badge: 'Habit Tracker',
    icon: Activity,
    color: 'from-indigo-600 to-violet-600',
    screenshot: '/guide-assets/daily_activities.png',
    tabTarget: 'activities',
    highlights: [
      'Mon-Sun Weekly Grid: Check off habits day by day and navigate between weeks effortlessly.',
      'Instant Auto-Save: Every checkmark, new habit, or rename saves automatically to Supabase.',
      'Live Progress Ring & Home Sync: Displays today’s completion ratio and percentage right inside Home Quick View.',
      'Safe Habit Management: Rename, reorder, or remove habits with confirmation prompts.',
    ],
    steps: [
      {
        title: '1. Add Daily Habits',
        desc: 'Enter a habit name (e.g., "Morning Walk", "Read 20 Mins") and tap Add to include it in your weekly tracker.',
      },
      {
        title: '2. Check Off Each Day',
        desc: 'Tap the Mon-Sun boxes as you finish each habit — progress saves automatically with zero extra clicks.',
      },
      {
        title: '3. Review Weekly Streaks',
        desc: 'Use the week selector arrows to inspect past weeks or monitor today’s percentage from Home Quick View.',
      },
    ],
    proTips: [
      'Check Home Quick View throughout the day to push your daily habit score toward 100%.',
    ],
  },
  {
    id: 'tracking',
    shortTitle: 'Tracking',
    title: 'Tracking Reminders & Maintenance Logs',
    shortDesc: 'Organize bills, vehicle servicing, cylinder refills, and due-date alerts by category with auto-save.',
    badge: 'Reminders & Alerts',
    icon: ListChecks,
    color: 'from-rose-600 to-pink-600',
    screenshot: '/guide-assets/tracking_reminders.png',
    tabTarget: 'tracking',
    highlights: [
      'Progress & Completed Sections: New tracking categories start under Progress (top); tap Complete on any card to move it into Completed (bottom), or move it back anytime.',
      'Auto-Saved History & Home Counts: Changes persist automatically and Home Quick View shows live progress vs completed counts (e.g., 12 progress • 6 completed).',
      'Date & Time Scheduling: Attach target due dates/times with active vs completed history views.',
      'Device Notifications: Trigger timely browser/mobile reminders when scheduled items become due.',
    ],
    steps: [
      {
        title: '1. Create Custom Categories',
        desc: 'Add categories for recurring household or vehicle items so every log stays grouped cleanly.',
      },
      {
        title: '2. Schedule Reminder Entries',
        desc: 'Add an item with its due date and optional reminder time to keep upcoming tasks visible.',
      },
      {
        title: '3. Move Categories Between Progress & Completed',
        desc: 'Tap Complete on any tracking card header to move it into the Completed list below, or tap Progress on a completed card to reopen it.',
      },
    ],
    proTips: [
      'Keep important bill renewal dates here so Home Quick View reminds you of active tracking count at a glance.',
    ],
  },
  {
    id: 'meals',
    shortTitle: 'Meals & PDF',
    title: 'Meal Schedule, Color Status Boxes & Color PDF',
    shortDesc: 'Plan 6 daily meal slots with Green/Orange/Red/Yellow box shading, mobile 1-tap toggle, and top-right Export PDF.',
    badge: 'Nutrition & Meals',
    icon: Utensils,
    color: 'from-amber-600 to-orange-600',
    screenshot: '/guide-assets/meal_schedule.png',
    tabTarget: 'meals',
    highlights: [
      'Color-Coded Meal Boxes (No Side Lines): Boxes shade automatically — Green (Cooked), Orange (Changed), Red (Ate Out), and Yellow (Skip).',
      'Laptop Hover + Mobile 1-Tap Control: Hover over any meal cell on desktop or tap the mobile status button beside the dropdown to cycle status cleanly.',
      'Color-Matched Top-Right Export PDF: Click Export PDF in the top-right corner for a landscape weekly schedule PDF with matching color boxes and legend.',
      'Home Healthy vs Junk Mood & Auto-Save: Every meal and status auto-saves and updates your Home Quick View Healthy 👍 / Junk 👎 status.',
    ],
    steps: [
      {
        title: '1. Plan Weekly Meals Across 6 Slots',
        desc: 'Pick saved dishes or add custom items for Morning Drink, Breakfast, Snacks, Lunch, Fruit, and Dinner from Mon-Sun.',
      },
      {
        title: '2. Mark Status (Hover or Mobile Tap)',
        desc: 'Set Cooked (green), Changed (orange), Ate Out (red), or Skip (yellow) by hovering on desktop or tapping the quick-status icon on phone.',
      },
      {
        title: '3. Export Color-Coded Meal PDF',
        desc: 'Click Export PDF at the top-right to preview and download a crisp landscape A4 meal report with full color shading.',
      },
    ],
    proTips: [
      'Using the color legend lets you judge a whole week’s healthy vs outside eating ratio in one glance.',
    ],
  },
  {
    id: 'workout',
    shortTitle: 'Workout',
    title: 'Workout, Target Weight Goal & History Log',
    shortDesc: 'Organize training routines, set an inline Target Weight with goal celebration, and browse collapsible paginated weight logs.',
    badge: 'Fitness & Health',
    icon: Dumbbell,
    color: 'from-cyan-600 to-blue-600',
    screenshot: '/guide-assets/workout_schedule.png',
    tabTarget: 'workout',
    highlights: [
      'Inline Target Weight Column: Edit your target weight directly inside the weigh-in section and unlock a special celebration effect when achieved.',
      'Collapsible Weight History (15 Rows / 3 Columns): Shows your latest weight when collapsed; expands into a 3-column grid highlighting Recent (sky), Lowest (green), and Highest (red) with 15 entries per page.',
      'Target Weight & Reordering: Edit Target Weight inline for celebration feedback, edit Workout Type titles inline, and drag the grip handle (⋮⋮) to reorder categories on laptop or mobile.',
    ],
    steps: [
      {
        title: '1. Set Your Target Weight Goal',
        desc: 'Enter your target weight in the Target Weight column beside your weigh-in input — the app tracks remaining progress automatically.',
      },
      {
        title: '2. Log Daily Weight & Expand History',
        desc: 'Add weigh-ins by date. Keep Weight History collapsed to see your latest weight cleanly, or expand it to browse 15 entries per page across a 3-column grid with Recent, Lowest & Highest highlights.',
      },
      {
        title: '3. Track Exercise Groups',
        desc: 'Build custom workout categories and check off completed exercises; everything auto-saves to Supabase.',
      },
    ],
    proTips: [
      'Even if older entries exist, Track My Day sorts by most recent entry date so Home always shows your true latest weight.',
    ],
  },
  {
    id: 'plans',
    shortTitle: 'Plans & Goals',
    title: 'Plans & Goals Roadmap',
    shortDesc: 'Manage Short-Term and Long-Term plan cards with checklists, progress bars, search, and auto-save.',
    badge: 'Goals & Vision',
    icon: Target,
    color: 'from-purple-600 to-indigo-600',
    screenshot: '/guide-assets/plans_goals.png',
    tabTarget: 'plans',
    highlights: [
      'Short-Term vs Long-Term Plans: Separate immediate milestones from multi-year goals.',
      'Actionable Subtasks & Progress Bars: Track completion percentage visually on every card.',
      'Confirm Delete Protection: Prompts before deleting any card or goal item.',
      'Live Home Counts: Home Quick View displays active Short-Term and Long-Term plan counts.',
    ],
    steps: [
      {
        title: '1. Create Short or Long-Term Plan Cards',
        desc: 'Choose a category emoji icon, pick Short Term or Long Term, and describe your milestone.',
      },
      {
        title: '2. Check Off Checklist Milestones',
        desc: 'Open any plan card to add subtasks and check them off as you move toward 100%.',
      },
      {
        title: '3. Filter & Search Goals',
        desc: 'Switch between All, Short Term, and Long Term views or search keywords across goals.',
      },
    ],
    proTips: [
      'Everything in Plans auto-saves cleanly — check Home Quick View anytime for your active counts.',
    ],
  },
  {
    id: 'calendar',
    shortTitle: 'Calendar',
    title: 'Calendar View, Sacred Tithi & Notifications',
    shortDesc: 'Schedule custom events, import 2026 Sacred Tithi dates in one tap, and get multi-day lock-screen reminders.',
    badge: 'Calendar & Scheduler',
    icon: Calendar,
    color: 'from-pink-600 to-rose-600',
    screenshot: '/guide-assets/calendar_view.png',
    tabTarget: 'calendar',
    highlights: [
      'Month Grid & Events List Views: Mobile-friendly search and period filters (This Week, This Month, All Events).',
      '2026 Sacred Tithi One-Click Importer: Load Amavasai, Pournami, Pradosham & Sivarathri events instantly.',
      'Advance Lock-Screen Notifications: Configure 1-day, 2-day, or 1-week advance alerts powered by the PWA Service Worker.',
      'Home Sync: Displays today’s scheduled event(s) on Home or reminds you to "Create a memorable day".',
    ],
    steps: [
      {
        title: '1. Add Custom Events on Any Date',
        desc: 'Tap a date in Calendar View to add titles, icons, reminder times, and notes.',
      },
      {
        title: '2. Import 2026 Sacred Tithi Events',
        desc: 'Use the one-click "+ Load 2026 Tithi Events" button to add major auspicious dates with 8 AM reminders.',
      },
      {
        title: '3. Enable Push Notifications',
        desc: 'Turn on device notifications in the Calendar panel and send a test alert to verify lock-screen delivery.',
      },
    ],
    proTips: [
      'Installing Track My Day as a PWA enables background service-worker checks for scheduled event alerts.',
    ],
  },
  {
    id: 'settings',
    shortTitle: 'Settings & Theme',
    title: 'Base Color Customizer, Settings & OTP Security',
    shortDesc: 'Personalize app base accent color, Light/Dark themes, 3 languages, avatars, OTP password security & sub-tenants.',
    badge: 'Customization & Auth',
    icon: Settings,
    color: 'from-slate-700 to-gray-900',
    screenshot: '/guide-assets/settings_modal.png',
    highlights: [
      'Custom App Base Color Picker: Pick from curated presets or choose any custom hex color in Settings -> Appearance & Theme to re-skin buttons, tabs, badges & menus across the entire app.',
      'Account Info & Welcome Note: Customize Display Name, Photo/Emoji/Letter Avatar, and your Home Welcome Note.',
      'Compact 2-Column Mobile Settings: All Settings topics render together in a stable 2-column grid on mobile without sideways scrolling.',
      '6-Digit Email OTP & Strict Policy: 3-minute expiring email OTP verification for Create Account, Forgot Password & Change Password with all 6 password complexity rules, plus Sub-Tenant permissions.',
    ],
    steps: [
      {
        title: '1. Customize Your App Base Color',
        desc: 'Open Avatar Menu -> Settings -> Appearance & Theme, tap any color preset or use the Custom Color Picker (and Reset anytime to restore default).',
      },
      {
        title: '2. Update Profile, Welcome Note & Language',
        desc: 'Customize your name/avatar/Welcome Note under Account Info, or switch between English, தமிழ், and हिन्दी under Language.',
      },
      {
        title: '3. Manage Passwords & Sub-Users',
        desc: 'Use Change Password for OTP-verified resets, or open Sub-Tenant Creation (Main Admin) to assign section and trip permissions.',
      },
    ],
    proTips: [
      'Your chosen App Base Color persists per user in Supabase so your theme follows you on both phone and laptop.',
    ],
  },
  {
    id: 'updates',
    shortTitle: 'Updates & PWA',
    title: 'App Updates, Connectivity Monitor & PWA Install',
    shortDesc: 'Check for new releases with "What’s New" notes, stay informed on internet connectivity, and install as a mobile app.',
    badge: 'Updates & Offline',
    icon: RefreshCw,
    color: 'from-emerald-700 to-indigo-700',
    highlights: [
      'System / App Update Center: Open User Menu -> App Update (or Settings -> App Update) to preview upcoming updates before tapping Update Now or Check for Updates.',
      'Pre-Update & Upcoming Updates Preview: See what features, improvements, and fixes are inside an incoming update or planned next before installing.',
      'Offline Fade Lock & Back-Online Reload: When internet drops, pages fade out and lock beneath a centered Offline screen with Check Connection fallback; once online, a bottom Back-Online popup reloads the page automatically.',
      'Automatic Auto-Save Across Pages: Expenses, Meals, Activities, Tracking, Workout, Plans, Quick Notes & Links all auto-save without manual Save buttons.',
      'Installable PWA App: Add Track My Day to your Android, iPhone, Windows, or Mac home screen for fullscreen viewing and notifications.',
    ],
    steps: [
      {
        title: '1. Preview Upcoming Updates & Install',
        desc: 'Tap your top-right Avatar -> App Update (notice the green dot badge when an update is ready), review the incoming & Upcoming Updates preview, and tap Update Now.',
      },
      {
        title: '2. Handle Offline or Weak Internet',
        desc: 'If Wi-Fi or mobile data drops, pages fade out and lock safely behind an Offline screen. Turn connectivity back on (or tap Check Connection) to see the bottom Online popup and auto-reload.',
      },
      {
        title: '3. Install on Phone or Desktop',
        desc: 'On Android Chrome/Edge or Desktop, tap Avatar -> Install. On iPhone Safari, tap Share -> Add to Home Screen.',
      },
    ],
    proTips: [
      'Every time new features or fixes are deployed, their summary notes appear inside App Update so you always know what’s new before updating.',
    ],
  },
];

interface UserGuideModalProps {
  onClose: () => void;
  onNavigateTab?: (tabId: string) => void;
  initialSection?: GuideSectionId;
}

export default function UserGuideModal({
  onClose,
  onNavigateTab,
  initialSection = 'home',
}: UserGuideModalProps) {
  const [activeSectionId, setActiveSectionId] = useState<GuideSectionId>(initialSection);
  const [searchQuery, setSearchQuery] = useState('');
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return GUIDE_SECTIONS;
    const q = searchQuery.toLowerCase();
    return GUIDE_SECTIONS.filter(
      (sec) =>
        sec.title.toLowerCase().includes(q) ||
        sec.shortTitle.toLowerCase().includes(q) ||
        sec.shortDesc.toLowerCase().includes(q) ||
        sec.highlights.some((h) => h.toLowerCase().includes(q)) ||
        sec.steps.some((s) => s.title.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q)) ||
        sec.proTips.some((p) => p.toLowerCase().includes(q))
    );
  }, [searchQuery]);

  const activeSection = useMemo(() => {
    return (
      GUIDE_SECTIONS.find((sec) => sec.id === activeSectionId) ||
      filteredSections[0] ||
      GUIDE_SECTIONS[0]
    );
  }, [activeSectionId, filteredSections]);

  const currentIndex = GUIDE_SECTIONS.findIndex((s) => s.id === activeSection.id);
  const prevSection = currentIndex > 0 ? GUIDE_SECTIONS[currentIndex - 1] : null;
  const nextSection = currentIndex < GUIDE_SECTIONS.length - 1 ? GUIDE_SECTIONS[currentIndex + 1] : null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-gray-900 rounded-none sm:rounded-2xl shadow-2xl border-0 sm:border border-gray-200 dark:border-gray-700 w-full max-w-5xl h-screen sm:h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 flex-shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-gray-900 dark:text-gray-100 text-sm sm:text-lg tracking-tight truncate">
                  Track My Day — User Guide &amp; Assist
                </h2>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0">
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                Updated walkthrough covering every feature, shortcut &amp; improvement
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white cursor-pointer flex-shrink-0"
            title="Close Guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main 2-Column Layout */}
        <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
          {/* Mobile: Compact 2-Column Grid of All Topics (non-scrollable horizontally) */}
          <div className="md:hidden border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/60 flex-shrink-0">
            {/* Search Box on mobile */}
            <div className="px-2 pt-2 pb-1">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search features..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-7 pr-6 py-1 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 p-2 max-h-40 overflow-y-auto">
              {filteredSections.map((sec) => {
                const Icon = sec.icon;
                const isActive = activeSection.id === sec.id;
                return (
                  <button
                    key={sec.id}
                    onClick={() => setActiveSectionId(sec.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold min-w-0 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-750'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">{sec.shortTitle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Desktop Left Sidebar Navigation */}
          <div className="hidden md:flex w-72 border-r border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/60 flex-col flex-shrink-0">
            <div className="p-3 border-b border-gray-100 dark:border-gray-800">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search features, guides..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400 dark:text-gray-500 px-3 py-1">
                Components &amp; Topics ({filteredSections.length})
              </p>
              {filteredSections.map((sec) => {
                const Icon = sec.icon;
                const isActive = activeSection.id === sec.id;
                return (
                  <button
                    key={sec.id}
                    onClick={() => setActiveSectionId(sec.id)}
                    className={`w-full text-left p-2.5 rounded-xl transition-all flex items-start gap-2.5 cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-gray-800'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-gray-200 dark:bg-gray-800 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold truncate leading-tight block">{sec.title}</span>
                      <p
                        className={`text-[10px] truncate mt-0.5 ${
                          isActive ? 'text-indigo-100' : 'text-gray-400 dark:text-gray-500'
                        }`}
                      >
                        {sec.badge}
                      </p>
                    </div>
                    {isActive && <ChevronRight className="w-4 h-4 text-white/70 flex-shrink-0 mt-1" />}
                  </button>
                );
              })}

              {filteredSections.length === 0 && (
                <div className="text-center py-8 px-4 text-xs text-gray-400">
                  No guide topics matching "{searchQuery}"
                </div>
              )}
            </div>
          </div>

          {/* Right Detailed Content Container */}
          <div className="flex-1 overflow-y-auto touch-scroll p-4 sm:p-7 space-y-6 bg-white dark:bg-gray-900">
            {/* Hero Banner */}
            <div className={`p-5 sm:p-6 rounded-2xl bg-gradient-to-br ${activeSection.color} text-white shadow-lg space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="bg-white/20 backdrop-blur-xs text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">
                  {activeSection.badge}
                </span>
                {activeSection.tabTarget && onNavigateTab && (
                  <button
                    onClick={() => {
                      onNavigateTab(activeSection.tabTarget!);
                      onClose();
                    }}
                    className="flex items-center gap-1.5 bg-white text-indigo-900 hover:bg-indigo-50 text-xs font-bold px-3 py-1.5 rounded-xl transition-colors shadow-sm cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open {activeSection.shortTitle}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <activeSection.icon className="w-7 h-7 sm:w-8 sm:h-8 flex-shrink-0" />
                <div>
                  <h3 className="text-lg sm:text-2xl font-black tracking-tight">{activeSection.title}</h3>
                  <p className="text-xs sm:text-sm text-white/90 mt-0.5 leading-relaxed">{activeSection.shortDesc}</p>
                </div>
              </div>
            </div>

            {/* Visual Preview Screenshot (if present) */}
            {activeSection.screenshot && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                    <Maximize2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>UI Visual Preview</span>
                  </span>
                  <span className="text-[11px] text-gray-400">Click image to enlarge</span>
                </div>
                <div
                  onClick={() => setPreviewImage(activeSection.screenshot!)}
                  className="group relative rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 shadow-sm cursor-pointer bg-gray-50 dark:bg-gray-800 hover:border-indigo-400 dark:hover:border-indigo-600 transition-all"
                >
                  <img
                    src={activeSection.screenshot}
                    alt={`${activeSection.title} visual guide`}
                    className="w-full h-auto max-h-72 object-cover object-top group-hover:scale-[1.01] transition-transform duration-300"
                  />
                </div>
              </div>
            )}

            {/* Key Capabilities / Highlights */}
            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Key Highlights &amp; Features</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeSection.highlights.map((h, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-100 dark:border-gray-750 text-xs text-gray-700 dark:text-gray-300 flex items-start gap-2.5 leading-relaxed"
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 flex-shrink-0" />
                    <span>{h}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Step-by-step Instructions */}
            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-500" />
                <span>Step-by-Step How-To Guide</span>
              </h4>
              <div className="space-y-2.5">
                {activeSection.steps.map((step, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700 shadow-2xs space-y-1"
                  >
                    <h5 className="text-xs font-bold text-gray-900 dark:text-gray-100">{step.title}</h5>
                    <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">{step.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Pro Tips Section */}
            {activeSection.proTips && activeSection.proTips.length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 space-y-2">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-bold text-xs">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Pro Tips &amp; Best Practices</span>
                </div>
                <ul className="space-y-1.5 pl-6 list-disc text-xs text-amber-800 dark:text-amber-300/90">
                  {activeSection.proTips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Prev / Close / Next Topic Navigation */}
            <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-2">
              {prevSection ? (
                <button
                  onClick={() => setActiveSectionId(prevSection.id)}
                  className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <span>← {prevSection.shortTitle}</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                >
                  Close
                </button>
                {nextSection && (
                  <button
                    onClick={() => setActiveSectionId(nextSection.id)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <span>Next: {nextSection.shortTitle} →</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Screenshot Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[10000] bg-black/85 flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-w-5xl max-h-[90vh] overflow-hidden rounded-2xl border border-white/20 shadow-2xl">
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img src={previewImage} alt="Enlarged visual" className="max-w-full max-h-[85vh] object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
