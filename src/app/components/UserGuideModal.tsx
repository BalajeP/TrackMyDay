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
  Smartphone,
  ChevronRight,
  ExternalLink,
  AlertCircle,
  HelpCircle,
  Maximize2,
  Shield,
} from 'lucide-react';

export type GuideSectionId =
  | 'home'
  | 'overview'
  | 'expenses'
  | 'activities'
  | 'tracking'
  | 'meals'
  | 'workout'
  | 'plans'
  | 'calendar'
  | 'settings'
  | 'pwa';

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
    title: 'Home Hub & Quick View',
    shortDesc: 'Your starting page after every login with live clock, quotes, and synced page summaries.',
    badge: 'Landing Hub',
    icon: Home,
    color: 'from-indigo-600 to-purple-600',
    tabTarget: 'home',
    highlights: [
      'Always First Page: Every login opens cleanly on Home (and Home stays pinned on the mobile nav bar while scrolling tabs).',
      'Welcome Quote & Rotating Positivity: Displays "Welcome <name>" (customizable in Settings -> Account Info) plus a fresh positive quote on each login.',
      'Live Clock Widget: Real-time Date, Day, and Time updated every second.',
      'Quick View Orbs & Floating Capsules: Vibrant color-coded cards showing live synced stats from every permitted page.',
    ],
    steps: [
      {
        title: '1. Customize Your Welcome Quote',
        desc: 'Tap the Info (i) icon beside your welcome message for instructions, then go to App Settings -> Account Info -> Home Welcome Note.',
      },
      {
        title: '2. Read Live Page Snapshots',
        desc: 'Quick View automatically reflects today’s habits, Meals Healthy/Junk status, monthly Expenses Spent vs In-Hand purse balance, Tracking count, Workout latest weight, Plans counts, and Calendar events.',
      },
      {
        title: '3. One-Tap Navigation',
        desc: 'Tap any circular page orb at the top or any floating Quick View card to jump straight to that section, or tap Refresh to re-sync.',
      },
    ],
    proTips: [
      'On mobile, scroll the top page tabs horizontally — the Home tab remains pinned next to the quick-menu button.',
    ],
  },
  {
    id: 'overview',
    shortTitle: 'Navigation & Roles',
    title: 'Navigation, Header Menus & Roles',
    shortDesc: 'Semi-circle quick switcher, left navigation drawer, role badge popover, and user menu.',
    badge: 'Navigation & Security',
    icon: Shield,
    color: 'from-blue-600 to-indigo-600',
    highlights: [
      'Dual Navigation Controls: Open the left slide-out Page Navigation list or tap the grid icon for a floating Semi-Circle Page Switcher.',
      'Brand Icon Role Popover: Click the Track My Day people icon to inspect your active role (Main Admin vs Sub-Admin) and Edit/View-Only mode.',
      'Single Right-Corner User Menu: Click your User Avatar logo to open Settings, User Guide, Install App, and Logout with Confirm Logout verification.',
      'Multi-Tenant Cloud Isolation: Real-time sync with Supabase PostgreSQL across phone, tablet, and desktop.',
    ],
    steps: [
      {
        title: '1. Quick Page Switching',
        desc: 'Use the pinned Home tab, scrollable page tabs, top-left menu drawer, or the semi-circle radial orb menu.',
      },
      {
        title: '2. Check Active Role & Access',
        desc: 'Click the Track My Day icon in the header to verify whether you are signed in as Main Admin or Sub-Admin and view your edit permissions.',
      },
      {
        title: '3. Safe Logout Confirmation',
        desc: 'Click your avatar in the top-right corner, tap Logout, and confirm with "Confirm Logout" so you never sign out accidentally.',
      },
    ],
    proTips: [
      'If a yellow "View Only Access Mode" banner appears, your account has read-only permissions assigned by your Main Admin.',
    ],
  },
  {
    id: 'expenses',
    shortTitle: 'Expenses & PDF',
    title: 'Daily Debit/Credit, Trip Splits & PDF Reports',
    shortDesc: 'Manage daily Debit & Credit cards, purse balance, touch drag-reorder, trip splits, and PDF downloads.',
    badge: 'Expense Tracker',
    icon: IndianRupee,
    color: 'from-emerald-600 to-teal-600',
    screenshot: '/guide-assets/trip_expense.png',
    tabTarget: 'expenses',
    highlights: [
      'Debit & Credit Subtopics: Track Daily Debit spending and Credit income with shared Add Card & Category filters plus Purse Balance (Spent in Red, In Hand in Green).',
      'Mobile & Desktop Drag Reorder: Drag the grip handle (⋮⋮) on Daily or Trip cards — works smoothly with touch on phones as well as mouse.',
      'Detail Modal UX: Tap outside any open detail card or click Done at the bottom to close immediately.',
      'Dedicated PDF Report Download: Exports a standalone report (Export Date left, Track My Day center, User Logo & Name right -> Report Expense/Credit Cards -> Detailed Details).',
      'Trip Expense Splits: Multi-trip custom tables, time range pickers, automated member splits, and settlement breakdown.',
    ],
    steps: [
      {
        title: '1. Switch Between Daily (Debit / Credit) & Trip Expenses',
        desc: 'Use the top toggle to manage Daily Debit/Credit cards or open Trip Expenses for group settlements.',
      },
      {
        title: '2. Track Purse Balance & Filters',
        desc: 'Filter by Today, This Week, This Month, This Year, or Custom Month/Year, and watch Spent (red) vs In Hand (green) update live.',
      },
      {
        title: '3. Reorder Cards on Mobile or Laptop',
        desc: 'Hold and drag the ⋮⋮ grip handle at the top-left of any card to rearrange your cards in any order.',
      },
      {
        title: '4. Download Clean PDF Report',
        desc: 'Click Export PDF -> preview the 3-column header, Cards Summary, and Detailed Details -> click Download PDF.',
      },
    ],
    proTips: [
      'Both Daily Debit and Daily Credit share customizable category icons and auto-save directly to Supabase.',
    ],
  },
  {
    id: 'activities',
    shortTitle: 'Activities',
    title: 'Daily Activities & Habit Tracker',
    shortDesc: 'Weekly Mon-Sun habit matrix with live daily completion sync shown on Home Quick View.',
    badge: 'Habit Tracker',
    icon: Activity,
    color: 'from-indigo-600 to-violet-600',
    screenshot: '/guide-assets/daily_activities.png',
    tabTarget: 'activities',
    highlights: [
      'Day-by-Day Grid: Visual Mon-Sun weekly grid for checking off daily habits.',
      'Today Progress Bar: Real-time completion percentage synced directly to Home Quick View.',
      'Weekly Navigation: Jump back or forward week-by-week to review streaks.',
      'Full Habit Management: Add, rename, or delete habits cleanly with confirmation prompts.',
    ],
    steps: [
      {
        title: '1. Add Daily Habits',
        desc: 'Type a habit name (e.g., "Wake up 6:30", "Drink 3L Water") and click Add.',
      },
      {
        title: '2. Check Off Daily Logs',
        desc: 'Tap each day checkbox as you finish habits, then click Save Activities.',
      },
      {
        title: '3. Track Progress on Home',
        desc: 'Return to Home anytime to see your completed habit ratio and percentage in Quick View.',
      },
    ],
    proTips: [
      'Aim for 100% daily score to stay consistent across every day of the week.',
    ],
  },
  {
    id: 'tracking',
    shortTitle: 'Tracking',
    title: 'Tracking Reminders & Maintenance Categories',
    shortDesc: 'Group recurring bills, service logs, cylinder refills, and reminders by custom category.',
    badge: 'Reminders & Alerts',
    icon: ListChecks,
    color: 'from-rose-600 to-pink-600',
    screenshot: '/guide-assets/tracking_reminders.png',
    tabTarget: 'tracking',
    highlights: [
      'Category Grouping: Organize reminders into Bills, Health, Car Maintenance, Cylinder, Subscriptions, etc.',
      'Visibility Controls: Share categories with Partner or keep private via the bounded dark/light dropdown.',
      'Date & Time Alerts: Schedule due dates and times with active/completed history.',
      'Desktop & Mobile Notifications: Native notification alerts when due.',
    ],
    steps: [
      {
        title: '1. Create a Category',
        desc: 'Add custom tracking categories such as "Electricity Bill" or "Car Service".',
      },
      {
        title: '2. Add Reminder Entries',
        desc: 'Log reminder details with target date and optional notification timing.',
      },
      {
        title: '3. Mark Completed',
        desc: 'Check off completed items while keeping past dates logged for future reference.',
      },
    ],
    proTips: [
      'Your total tracked category count is displayed right on your Home Quick View Tracking card.',
    ],
  },
  {
    id: 'meals',
    shortTitle: 'Meals & PDF',
    title: 'Meal Schedule, Home vs Junk Mood & PDF Export',
    shortDesc: 'Plan 6 daily meal slots per day, monitor Home vs Outside food mood, and download landscape PDFs.',
    badge: 'Nutrition & Meals',
    icon: Utensils,
    color: 'from-amber-600 to-orange-600',
    screenshot: '/guide-assets/meal_schedule.png',
    tabTarget: 'meals',
    highlights: [
      '6-Column Daily Meal Matrix: Plan Morning Drink, Breakfast, Snacks, Lunch, Fruit, and Dinner across Mon-Sun.',
      'Home Healthy vs Junk Mood: Home Quick View automatically shows Home 👍 or Junk 👎 at day start, "Home foods only and it\'s a healthy day" when mostly cooked, or "It\'s a junk day" when mostly ate out.',
      'Reusable Options Library: Save favorite dishes per meal type for quick selection.',
      'Landscape PDF Download: Export a clean weekly report ("Track My Day : Meal Tracker") with KPI tiles and user logo header.',
    ],
    steps: [
      {
        title: '1. Select Meals for Each Day',
        desc: 'Pick from saved dishes or add a new option right inside any cell dropdown.',
      },
      {
        title: '2. Update Meal Status',
        desc: 'Mark meals as Cooked (home healthy), Changed, or Ate Out (outside/junk). Home Quick View updates automatically from today’s marks.',
      },
      {
        title: '3. Download Meal PDF Report',
        desc: 'Click Export PDF Report -> Download PDF for a crisp landscape A4 weekly schedule.',
      },
    ],
    proTips: [
      'Mark your Cooked meals throughout the day to turn your Home Meals Quick View badge green 👍.',
    ],
  },
  {
    id: 'workout',
    shortTitle: 'Workout',
    title: 'Workout Schedule & Body Weight Log',
    shortDesc: 'Organize workout groups, log exercise sets/reps, and track morning weight trends.',
    badge: 'Fitness & Health',
    icon: Dumbbell,
    color: 'from-cyan-600 to-blue-600',
    screenshot: '/guide-assets/workout_schedule.png',
    tabTarget: 'workout',
    highlights: [
      'Custom Muscle Group Categories: Organize Chest, Back, Legs, Cardio, Yoga, etc.',
      'Exercise Routines: Add exercises with target reps, sets, and notes.',
      'Body Weight Log: Record weight entries with dates; your latest weight is surfaced on Home Quick View.',
      'Routine Checklists: Check off sets as you train.',
    ],
    steps: [
      {
        title: '1. Set Up Workout Groups',
        desc: 'Create category cards for Push Day, Pull Day, Leg Day, or Cardio.',
      },
      {
        title: '2. Log Exercises & Weight',
        desc: 'Add sets/reps to routines and log your body weight regularly.',
      },
      {
        title: '3. Save Session Updates',
        desc: 'Click Save Workouts so your Home Quick View stays updated with your latest weight.',
      },
    ],
    proTips: [
      'Consistent morning weigh-ins give the clearest trend in your Workout Quick View summary.',
    ],
  },
  {
    id: 'plans',
    shortTitle: 'Plans & Goals',
    title: 'Plans & Goals Roadmap',
    shortDesc: 'Manage Short-Term and Long-Term plan cards with checklists, progress bars, and counts.',
    badge: 'Goals & Vision',
    icon: Target,
    color: 'from-purple-600 to-indigo-600',
    screenshot: '/guide-assets/plans_goals.png',
    tabTarget: 'plans',
    highlights: [
      'Short-Term vs Long-Term Plans: Separate immediate milestones from multi-year goals.',
      'Checklist Subtasks & Notes: Break every goal into trackable steps with completion % bars.',
      'Safe Delete Prompts: High-priority confirm dialog ensures cards or items are never removed by mistake.',
      'Quick View Counts: Home displays your exact Short-Term and Long-Term plan counts.',
    ],
    steps: [
      {
        title: '1. Create Short-Term or Long-Term Plans',
        desc: 'Add a plan card, choose an icon from the emoji categories, and pick Short Term or Long Term.',
      },
      {
        title: '2. Add Actionable Items',
        desc: 'Open the card to add step-by-step tasks and check them off as you make progress.',
      },
      {
        title: '3. Filter & Search',
        desc: 'Filter by All, Short Term, or Long Term and search keywords across all cards.',
      },
    ],
    proTips: [
      'Check Home Quick View anytime for an instant Short-Term vs Long-Term count.',
    ],
  },
  {
    id: 'calendar',
    shortTitle: 'Calendar',
    title: 'Calendar View & Event Notifications',
    shortDesc: 'Schedule events, load 2026 Sacred Tithi dates, and view today’s events on Home.',
    badge: 'Calendar & Scheduler',
    icon: Calendar,
    color: 'from-pink-600 to-rose-600',
    screenshot: '/guide-assets/calendar_view.png',
    tabTarget: 'calendar',
    highlights: [
      'Interactive Month & Events List Views: Responsive search and period filters for phone and desktop.',
      'Sacred Tithi One-Click Importer: Load 2026 Amavasai, Pournami, Pradosham & Sivarathri events.',
      'Multi-Day Advance Alerts: Set 1-day, 2-day, or 1-week advance lock-screen notifications.',
      'Home Sync: Shows today’s scheduled event(s) on Home Quick View or encourages you to "Create a memorable day".',
    ],
    steps: [
      {
        title: '1. Pick a Date or View Upcoming Events',
        desc: 'Tap any calendar date to view or add custom events with icons, times, and notes.',
      },
      {
        title: '2. Import Sacred Tithi Dates',
        desc: 'Click "+ Load 2026 Tithi Events" to populate major auspicious dates in one tap.',
      },
      {
        title: '3. Enable Device Notifications',
        desc: 'Enable notifications and test them so scheduled reminders alert you on time.',
      },
    ],
    proTips: [
      'When no events are scheduled today, Home Quick View reminds you to "Create a memorable day".',
    ],
  },
  {
    id: 'settings',
    shortTitle: 'Settings & OTP',
    title: 'Settings, Welcome Note & OTP Security',
    shortDesc: 'Customize avatar & welcome note, theme/language, sub-tenants, and 6-digit OTP password security.',
    badge: 'Settings & Security',
    icon: Settings,
    color: 'from-slate-700 to-gray-900',
    screenshot: '/guide-assets/settings_modal.png',
    highlights: [
      'Account Info & Welcome Note: Customize your Display Name, Tenant Avatar (Photo/Emoji/Letter), and Home Welcome Note.',
      '6-Digit Email OTP Recovery (3-Min Expiry): Both Login "Forgot Password?" and Settings "Change Password" send a secure 6-digit email code valid for 3 minutes before allowing a password change.',
      'Strict Password Policy Checklist: Enforces 8-25 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char (excluding spaces or `$\\"), and confirm match.',
      'Theme & Multi-Language: Switch Light/Dark mode and English / தமிழ் / हिन्दी anytime.',
      'Sub-Tenant Management (Main Admin): Create sub-users with Edit or View-Only permissions and component/trip restrictions.',
    ],
    steps: [
      {
        title: '1. Customize Avatar & Home Welcome Note',
        desc: 'Open Settings -> Account Info to change your avatar, display name, or set a custom Home Welcome Note.',
      },
      {
        title: '2. Secure Password Change / Forgot Password',
        desc: 'Request the 6-digit recovery code to your email, verify it within 3 minutes, enter a new password passing all 6 rules, and confirm.',
      },
      {
        title: '3. Manage Theme, Language & Sub-Tenants',
        desc: 'Switch themes/languages in Settings, or use Sub-Tenant Creation (Main Admin) to control team/family access.',
      },
    ],
    proTips: [
      'On mobile, all Settings tabs appear in a compact 2-column grid so every option is visible without scrolling sideways.',
    ],
  },
  {
    id: 'pwa',
    shortTitle: 'PWA Install',
    title: 'PWA Mobile App Install & Offline Access',
    shortDesc: 'Install Track My Day on Android, iOS, Windows, or Mac directly from your browser.',
    badge: 'Mobile & Offline',
    icon: Smartphone,
    color: 'from-emerald-700 to-indigo-700',
    highlights: [
      'Installable App Experience: Launch Track My Day from your phone home screen or desktop taskbar.',
      'User Menu Install Option: When supported, tap your User Avatar in the top-right header -> Install.',
      'Offline Asset Caching: Pre-cached UI assets keep the app responsive even on slow connections.',
      'Mobile & Laptop Optimized: Clean touch targets, mobile drag-reorder, and pinned Home tab.',
    ],
    steps: [
      {
        title: '1. Android (Chrome / Edge)',
        desc: 'Open the top-right User Avatar menu -> Install, or tap browser menu (⋮) -> Install app.',
      },
      {
        title: '2. iPhone / iPad (Safari)',
        desc: 'Tap Share -> scroll down and tap "Add to Home Screen".',
      },
      {
        title: '3. Desktop (Chrome / Edge / Mac)',
        desc: 'Click Install inside the User Avatar menu or use the browser address bar install icon.',
      },
    ],
    proTips: [
      'Installing as a PWA unlocks fullscreen mobile viewing and lock-screen calendar notifications.',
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
              <h2 className="font-extrabold text-gray-900 dark:text-gray-100 text-sm sm:text-lg tracking-tight truncate">
                Track My Day — User Guide &amp; Assist
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                Updated walkthrough &amp; feature guide for all Track My Day components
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

            {/* Prev / Next Topic Navigation */}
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
