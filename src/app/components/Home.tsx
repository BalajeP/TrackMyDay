import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Clock,
  Calendar as CalendarIcon,
  ArrowUpRight,
  RefreshCw,
  Info,
  Sparkles,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { format, isToday, isYesterday } from 'date-fns';
import { supabase } from '../../lib/supabaseClient';
import { AppUserProfile } from '../hooks/useAuth';

export type NavigablePageId =
  | 'activities'
  | 'meals'
  | 'workout'
  | 'plans'
  | 'expenses'
  | 'calendar'
  | 'tracking';

export interface HomePageCardInfo {
  id: NavigablePageId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  bgClass: string;
}

export interface HomeUserProfile {
  name: string;
  avatarType: 'letter' | 'emoji' | 'photo';
  photo?: string;
  emoji?: string;
  letter: string;
  bgColor: string;
  welcomeNote?: string;
}

interface HomeProps {
  userProfile: AppUserProfile | null;
  activeUserProfile: HomeUserProfile;
  activePerson: 'partner1' | 'partner2' | 'both';
  pages: HomePageCardInfo[];
  onNavigate: (pageId: NavigablePageId) => void;
}

interface UserDataRow {
  user_id: string;
  data_key: string;
  data_value: unknown;
  updated_at?: string;
}

type MealMoodKind = 'start' | 'healthy' | 'junk' | 'mixed';

interface PageSavedSummary {
  summary: string;
  lastSavedAt: string | null;
  mealMood?: MealMoodKind;
  expenseStats?: {
    monthLabel: string;
    spent: number;
    inHand: number;
  };
}

const LOGIN_QUOTES = [
  "It's your day!",
  "It's a good day!",
  'Cheers - Celebrate small wins',
  'Trust yourself - Believe in yourself',
  'Keep blooming - Keep shining',
  'Small steps - Big moves',
  'Grace today - Kindness forever',
  'Bright ahead - Future focused',
  'All is well - Gratitude guaranteed',
];

interface PageVisualTheme {
  orbGradient: string;
  cardBg: string;
  border: string;
  pillBg: string;
  glow: string;
}

const PAGE_THEMES: Record<NavigablePageId, PageVisualTheme> = {
  activities: {
    orbGradient: 'from-emerald-400 to-teal-600 shadow-emerald-500/35',
    cardBg: 'from-emerald-50/90 via-white to-teal-50/70 dark:from-emerald-950/40 dark:via-gray-800 dark:to-teal-950/30',
    border: 'border-emerald-200/80 dark:border-emerald-800/60 hover:border-emerald-400 dark:hover:border-emerald-600',
    pillBg: 'bg-emerald-100/90 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
    glow: 'hover:shadow-emerald-500/15',
  },
  meals: {
    orbGradient: 'from-amber-400 to-orange-500 shadow-amber-500/35',
    cardBg: 'from-amber-50/90 via-white to-orange-50/70 dark:from-amber-950/40 dark:via-gray-800 dark:to-orange-950/30',
    border: 'border-amber-200/80 dark:border-amber-800/60 hover:border-amber-400 dark:hover:border-amber-600',
    pillBg: 'bg-amber-100/90 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
    glow: 'hover:shadow-amber-500/15',
  },
  expenses: {
    orbGradient: 'from-indigo-500 to-violet-600 shadow-indigo-500/35',
    cardBg: 'from-indigo-50/90 via-white to-violet-50/70 dark:from-indigo-950/40 dark:via-gray-800 dark:to-violet-950/30',
    border: 'border-indigo-200/80 dark:border-indigo-800/60 hover:border-indigo-400 dark:hover:border-indigo-600',
    pillBg: 'bg-indigo-100/90 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300',
    glow: 'hover:shadow-indigo-500/15',
  },
  tracking: {
    orbGradient: 'from-purple-500 to-fuchsia-600 shadow-purple-500/35',
    cardBg: 'from-purple-50/90 via-white to-fuchsia-50/70 dark:from-purple-950/40 dark:via-gray-800 dark:to-fuchsia-950/30',
    border: 'border-purple-200/80 dark:border-purple-800/60 hover:border-purple-400 dark:hover:border-purple-600',
    pillBg: 'bg-purple-100/90 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300',
    glow: 'hover:shadow-purple-500/15',
  },
  workout: {
    orbGradient: 'from-rose-400 to-pink-600 shadow-rose-500/35',
    cardBg: 'from-rose-50/90 via-white to-pink-50/70 dark:from-rose-950/40 dark:via-gray-800 dark:to-pink-950/30',
    border: 'border-rose-200/80 dark:border-rose-800/60 hover:border-rose-400 dark:hover:border-rose-600',
    pillBg: 'bg-rose-100/90 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300',
    glow: 'hover:shadow-rose-500/15',
  },
  plans: {
    orbGradient: 'from-blue-500 to-cyan-600 shadow-blue-500/35',
    cardBg: 'from-blue-50/90 via-white to-sky-50/70 dark:from-blue-950/40 dark:via-gray-800 dark:to-sky-950/30',
    border: 'border-blue-200/80 dark:border-blue-800/60 hover:border-blue-400 dark:hover:border-blue-600',
    pillBg: 'bg-blue-100/90 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    glow: 'hover:shadow-blue-500/15',
  },
  calendar: {
    orbGradient: 'from-teal-400 to-cyan-600 shadow-teal-500/35',
    cardBg: 'from-teal-50/90 via-white to-cyan-50/70 dark:from-teal-950/40 dark:via-gray-800 dark:to-cyan-950/30',
    border: 'border-teal-200/80 dark:border-teal-800/60 hover:border-teal-400 dark:hover:border-teal-600',
    pillBg: 'bg-teal-100/90 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300',
    glow: 'hover:shadow-teal-500/15',
  },
};

function pickSessionQuote(userId?: string): string {
  const sessionKey = `tmd_session_quote_${userId || 'guest'}`;
  const lastIdxKey = `tmd_last_quote_idx_${userId || 'guest'}`;
  try {
    const existing = sessionStorage.getItem(sessionKey);
    if (existing) return existing;

    const prevIdx = Number(localStorage.getItem(lastIdxKey) ?? '-1');
    const candidates = LOGIN_QUOTES.map((_, idx) => idx).filter((idx) => idx !== prevIdx);
    const chosenIdx = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
    const chosenQuote = LOGIN_QUOTES[chosenIdx];
    sessionStorage.setItem(sessionKey, chosenQuote);
    localStorage.setItem(lastIdxKey, String(chosenIdx));
    return chosenQuote;
  } catch {
    return LOGIN_QUOTES[Math.floor(Math.random() * LOGIN_QUOTES.length)];
  }
}

function formatLastSavedLabel(isoString: string | null): string {
  if (!isoString) return 'Not saved yet';
  try {
    const dt = new Date(isoString);
    if (isNaN(dt.getTime())) return 'Saved';
    if (isToday(dt)) return `Today, ${format(dt, 'h:mm a')}`;
    if (isYesterday(dt)) return `Yesterday, ${format(dt, 'h:mm a')}`;
    return format(dt, 'dd MMM yyyy, h:mm a');
  } catch {
    return 'Saved';
  }
}

function pickNewestTimestamp(...dates: (string | undefined | null)[]): string | null {
  let bestIso: string | null = null;
  let bestMs = -1;
  for (const iso of dates) {
    if (!iso) continue;
    const ms = new Date(iso).getTime();
    if (!isNaN(ms) && ms > bestMs) {
      bestMs = ms;
      bestIso = iso;
    }
  }
  return bestIso;
}

interface RawExpenseRecord {
  person?: string;
  date?: string;
  amount?: number;
  items?: { date?: string; amount?: number }[];
}

function sumMonthlyAmount(records: unknown, activePerson: string, monthPrefix: string): number {
  if (!Array.isArray(records)) return 0;
  return (records as RawExpenseRecord[])
    .filter((exp) => !exp.person || exp.person === activePerson)
    .reduce((total, exp) => {
      if (Array.isArray(exp.items) && exp.items.length > 0) {
        const itemsSum = exp.items
          .filter((item) => !item.date || item.date.startsWith(monthPrefix))
          .reduce((s, item) => s + (Number(item.amount) || 0), 0);
        return total + itemsSum;
      }
      return total + (!exp.date || exp.date.startsWith(monthPrefix) ? Number(exp.amount) || 0 : 0);
    }, 0);
}

const MEAL_COLUMN_KEYS = ['morningDrink', 'breakfast', 'snacks', 'lunch', 'fruit', 'dinner'] as const;

function buildPageSummary(
  pageId: NavigablePageId,
  rowsByKey: Record<string, UserDataRow>,
  activePerson: string,
  userProfile: AppUserProfile | null
): PageSavedSummary {
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  if (pageId === 'activities') {
    const row = rowsByKey[`habit_data_${activePerson}`];
    if (!row) return { summary: 'No habits saved yet', lastSavedAt: null };
    const val = (row.data_value || {}) as {
      habits?: { id: string }[];
      logs?: { habitId: string; date: string; completed: boolean }[];
    };
    const habits = Array.isArray(val.habits) ? val.habits : [];
    const logs = Array.isArray(val.logs) ? val.logs : [];
    const doneToday = habits.filter((h) =>
      logs.some((l) => l.habitId === h.id && l.date === todayStr && l.completed)
    ).length;
    const pct = habits.length > 0 ? Math.round((doneToday / habits.length) * 100) : 0;
    return {
      summary: `${doneToday}/${habits.length} habits today (${pct}%)`,
      lastSavedAt: row.updated_at || null,
    };
  }

  if (pageId === 'meals') {
    const row = rowsByKey['meals_plan'];
    const plan = (row?.data_value || {}) as Record<
      string,
      Record<string, { planned?: string; status?: string; actual?: string }>
    >;
    const todayMeals = plan[todayStr] || {};
    let cookedCount = 0;
    let ateOutCount = 0;

    MEAL_COLUMN_KEYS.forEach((colKey) => {
      const entry = todayMeals[colKey];
      if (!entry) return;
      if (entry.status === 'cooked') cookedCount++;
      else if (entry.status === 'ate-out') ateOutCount++;
    });

    if (cookedCount === 0 && ateOutCount === 0) {
      return {
        summary: 'Home or Junk',
        mealMood: 'start',
        lastSavedAt: row?.updated_at || null,
      };
    }

    if (cookedCount > ateOutCount) {
      return {
        summary: `Home foods only and it's a healthy day (${cookedCount}/6)`,
        mealMood: 'healthy',
        lastSavedAt: row?.updated_at || null,
      };
    }

    if (ateOutCount > cookedCount) {
      return {
        summary: `It's a junk day (${ateOutCount}/6 outside)`,
        mealMood: 'junk',
        lastSavedAt: row?.updated_at || null,
      };
    }

    return {
      summary: `${cookedCount} Home • ${ateOutCount} Junk today`,
      mealMood: 'mixed',
      lastSavedAt: row?.updated_at || null,
    };
  }

  if (pageId === 'expenses') {
    const debitRow = rowsByKey['expenses'];
    const creditRow = rowsByKey['credits'] || rowsByKey['expenses_credits'];
    const tripRow = rowsByKey['trip_expenses'];
    const isSubUser = userProfile?.isMainAdmin === false;
    const newest = isSubUser
      ? pickNewestTimestamp(tripRow?.updated_at)
      : pickNewestTimestamp(debitRow?.updated_at, creditRow?.updated_at, tripRow?.updated_at);

    if (isSubUser) {
      const tripState = (tripRow?.data_value || {}) as { trips?: { id?: string }[] };
      const allTrips = Array.isArray(tripState.trips) ? tripState.trips : [];
      const allowedTripIds = userProfile?.allowedTripIds || ['*'];
      const visibleTrips = allowedTripIds.includes('*')
        ? allTrips.length
        : allTrips.filter((tr) => tr.id && allowedTripIds.includes(tr.id)).length;
      return {
        summary: `${visibleTrips} ${visibleTrips === 1 ? 'trip' : 'trips'} accessible`,
        lastSavedAt: newest,
      };
    }

    if (!newest) return { summary: 'No expenses saved yet', lastSavedAt: null };

    const monthPrefix = format(new Date(), 'yyyy-MM');
    const monthLabel = format(new Date(), 'MMM yyyy');
    const monthDebit = sumMonthlyAmount(debitRow?.data_value, activePerson, monthPrefix);
    const monthCredit = sumMonthlyAmount(creditRow?.data_value, activePerson, monthPrefix);
    const inHandAmount = monthCredit - monthDebit;

    return {
      summary: `Spent (${monthLabel}): ₹${monthDebit.toFixed(2)}`,
      expenseStats: {
        monthLabel,
        spent: monthDebit,
        inHand: inHandAmount,
      },
      lastSavedAt: newest,
    };
  }

  if (pageId === 'tracking') {
    const catRow = rowsByKey['tracking_categories'];
    const remRow = rowsByKey['tracking_reminders'];
    const newest = pickNewestTimestamp(catRow?.updated_at, remRow?.updated_at);
    if (!newest) return { summary: '0 categories', lastSavedAt: null };

    const cats = Array.isArray(catRow?.data_value) ? catRow.data_value.length : 0;
    return {
      summary: `${cats} ${cats === 1 ? 'category' : 'categories'}`,
      lastSavedAt: newest,
    };
  }

  if (pageId === 'workout') {
    const catRow = rowsByKey['workout_categories'];
    const weightRow = rowsByKey['workout_weights'];
    const newest = pickNewestTimestamp(catRow?.updated_at, weightRow?.updated_at);
    if (!newest) return { summary: 'No workouts saved yet', lastSavedAt: null };

    const cats = Array.isArray(catRow?.data_value) ? catRow.data_value.length : 0;
    const weights = Array.isArray(weightRow?.data_value)
      ? (weightRow.data_value as { id?: string; date?: string; weight?: number | string; person?: string }[])
      : [];
    const personWeights = weights.filter((w) => !w.person || w.person === activePerson);
    const sortedWeights = [...personWeights].sort((a, b) => {
      const timeA = a.date ? new Date(a.date).getTime() : 0;
      const timeB = b.date ? new Date(b.date).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return (b.id || '').localeCompare(a.id || '');
    });
    const latestWeight = sortedWeights.length > 0 ? sortedWeights[0]?.weight : undefined;
    return {
      summary:
        latestWeight !== undefined && latestWeight !== ''
          ? `${cats} workout groups • Latest: ${latestWeight} kg`
          : `${cats} workout groups • ${personWeights.length} weight logs`,
      lastSavedAt: newest,
    };
  }

  if (pageId === 'plans') {
    const row = rowsByKey['plans_data'];
    if (!row) return { summary: 'Short term: 0 • Long term: 0', lastSavedAt: null };
    const val = (row.data_value || {}) as {
      plans?: { type?: 'short_term' | 'long_term' }[];
    };
    const plansList = Array.isArray(val.plans) ? val.plans : [];
    const shortCount = plansList.filter((p) => p.type === 'short_term').length;
    const longCount = plansList.filter((p) => p.type === 'long_term').length;
    return {
      summary: `Short term: ${shortCount} • Long term: ${longCount}`,
      lastSavedAt: row.updated_at || null,
    };
  }

  if (pageId === 'calendar') {
    const row = rowsByKey['calendar_events'];
    if (!row) return { summary: 'Create a memorable day', lastSavedAt: null };
    const events = Array.isArray(row.data_value)
      ? (row.data_value as { title?: string; date?: string; icon?: string }[])
      : [];
    const todayEvents = events.filter((ev) => ev.date === todayStr && ev.title);

    if (todayEvents.length === 0) {
      return {
        summary: 'Create a memorable day',
        lastSavedAt: row.updated_at || null,
      };
    }

    const formatted = todayEvents
      .slice(0, 2)
      .map((ev) => `${ev.icon ? `${ev.icon} ` : ''}${ev.title}`)
      .join(', ');
    const more = todayEvents.length > 2 ? ` +${todayEvents.length - 2} more` : '';
    return {
      summary: `Today: ${formatted}${more}`,
      lastSavedAt: row.updated_at || null,
    };
  }

  return { summary: 'Ready to view', lastSavedAt: null };
}

export default function Home({
  userProfile,
  activeUserProfile,
  activePerson,
  pages,
  onNavigate,
}: HomeProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [summaries, setSummaries] = useState<Record<string, PageSavedSummary>>({});
  const [loadingStats, setLoadingStats] = useState(false);
  const [showWelcomeInfo, setShowWelcomeInfo] = useState(false);
  const [loginQuote, setLoginQuote] = useState<string>(() => pickSessionQuote(userProfile?.id));
  const welcomeInfoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLoginQuote(pickSessionQuote(userProfile?.id));
  }, [userProfile?.id]);

  useEffect(() => {
    if (!showWelcomeInfo) return;
    const handleOutside = (e: MouseEvent) => {
      if (welcomeInfoRef.current && !welcomeInfoRef.current.contains(e.target as Node)) {
        setShowWelcomeInfo(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowWelcomeInfo(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showWelcomeInfo]);

  // Live Date, Day, Time clock
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const fetchLastSavedDetails = useCallback(async () => {
    if (!userProfile?.id) return;
    setLoadingStats(true);
    try {
      const targetUserIds =
        !userProfile.isMainAdmin && userProfile.adminId
          ? [userProfile.id, userProfile.adminId]
          : [userProfile.id];

      const { data, error } = await supabase
        .from('user_data')
        .select('user_id, data_key, data_value, updated_at')
        .in('user_id', targetUserIds);

      if (error || !Array.isArray(data)) {
        return;
      }

      const rowsByKey: Record<string, UserDataRow> = {};
      data.forEach((rawRow) => {
        const row = rawRow as UserDataRow;
        const existing = rowsByKey[row.data_key];
        if (!existing || row.user_id === userProfile.id) {
          rowsByKey[row.data_key] = row;
        }
      });

      const nextSummaries: Record<string, PageSavedSummary> = {};
      pages.forEach((page) => {
        nextSummaries[page.id] = buildPageSummary(page.id, rowsByKey, activePerson, userProfile);
      });
      setSummaries(nextSummaries);
    } catch (err) {
      console.warn('[Home] Failed to load last saved summaries:', err);
    } finally {
      setLoadingStats(false);
    }
  }, [userProfile, pages, activePerson]);

  useEffect(() => {
    fetchLastSavedDetails();
    const handleFocusOrSaved = () => fetchLastSavedDetails();
    window.addEventListener('focus', handleFocusOrSaved);
    window.addEventListener('tmd:data-saved', handleFocusOrSaved);
    return () => {
      window.removeEventListener('focus', handleFocusOrSaved);
      window.removeEventListener('tmd:data-saved', handleFocusOrSaved);
    };
  }, [fetchLastSavedDetails]);

  const displayName =
    activeUserProfile.name || userProfile?.name || userProfile?.username || 'User';
  const customWelcome = activeUserProfile.welcomeNote?.trim();
  const welcomeMessage = customWelcome || `Welcome ${displayName}`;

  const renderSummaryPill = (page: HomePageCardInfo, info?: PageSavedSummary, theme?: PageVisualTheme) => {
    if (loadingStats && !info) {
      return <span className="text-xs text-gray-400">Syncing...</span>;
    }

    if (page.id === 'meals' && info?.mealMood) {
      if (info.mealMood === 'start') {
        return (
          <span className="inline-flex items-center gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <span>Home</span>
              <ThumbsUp className="w-3.5 h-3.5" />
            </span>
            <span className="text-gray-400 text-[11px]">or</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
              <span>Junk</span>
              <ThumbsDown className="w-3.5 h-3.5" />
            </span>
          </span>
        );
      }

      if (info.mealMood === 'healthy') {
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-2xl text-[11px] sm:text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 leading-snug">
            <ThumbsUp className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{info.summary}</span>
          </span>
        );
      }

      if (info.mealMood === 'junk') {
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-2xl text-[11px] sm:text-xs font-bold bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300 leading-snug">
            <ThumbsDown className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{info.summary}</span>
          </span>
        );
      }
    }

    if (page.id === 'expenses' && info?.expenseStats) {
      const { monthLabel, spent, inHand } = info.expenseStats;
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
            Spent ({monthLabel}): ₹{spent.toFixed(2)}
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
            In Hand: {inHand < 0 ? '-' : ''}₹{Math.abs(inHand).toFixed(2)}
          </span>
        </div>
      );
    }

    return (
      <span
        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
          theme?.pillBg || 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200'
        }`}
      >
        {info?.summary || 'Ready'}
      </span>
    );
  };

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* Welcome Banner + Inspiring Login Quote + Live Date / Day / Time */}
      <section className="relative rounded-3xl border border-indigo-100 dark:border-indigo-900/50 bg-gradient-to-br from-indigo-600 via-indigo-600 to-purple-700 text-white shadow-xl p-4 sm:p-6">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          {/* Left: User Avatar & Welcome Quote + Info Icon + Daily Uplifting Quote */}
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div
              className="w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center overflow-hidden ring-2 ring-white/85 shadow-lg flex-shrink-0 font-bold text-lg sm:text-2xl"
              style={{ backgroundColor: activeUserProfile.bgColor || '#4F46E5' }}
            >
              {activeUserProfile.avatarType === 'photo' && activeUserProfile.photo ? (
                <img
                  src={activeUserProfile.photo}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : activeUserProfile.avatarType === 'emoji' && activeUserProfile.emoji ? (
                <span className="leading-none">{activeUserProfile.emoji}</span>
              ) : (
                <span>
                  {(activeUserProfile.letter || displayName[0] || 'U').toUpperCase()}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight break-words leading-snug">
                  {welcomeMessage}
                </h2>
                <div ref={welcomeInfoRef} className="relative inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => setShowWelcomeInfo((v) => !v)}
                    title="To customize welcome note, visit App Settings -> Account Info"
                    aria-label="How to customize welcome note"
                    className="p-1 rounded-full text-indigo-100 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                  {showWelcomeInfo && (
                    <div className="fixed inset-x-4 top-28 sm:inset-x-auto sm:absolute sm:left-0 sm:top-full sm:mt-2 z-30 max-w-xs sm:w-64 mx-auto sm:mx-0 rounded-xl bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 border border-indigo-100 dark:border-gray-700 shadow-xl p-3 text-xs animate-in fade-in zoom-in-95 duration-150">
                      <p className="leading-relaxed">
                        To customize your welcome note, visit{' '}
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          App Settings → Account Info
                        </span>
                        .
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Rotating Positive Quote Per Login */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs sm:text-sm font-medium text-indigo-50 border border-white/15">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />
                <span>{loginQuote}</span>
              </div>
            </div>
          </div>

          {/* Right: Live Date, Day & Time */}
          <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 flex sm:flex-col items-center sm:items-end justify-between gap-2 flex-shrink-0">
            <div className="flex items-center gap-2 text-white">
              <Clock className="w-4 h-4 text-indigo-200 flex-shrink-0" />
              <span className="text-lg sm:text-2xl font-black tracking-tight tabular-nums">
                {format(now, 'hh:mm:ss a')}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-indigo-100">
              <CalendarIcon className="w-3.5 h-3.5 text-indigo-200 hidden sm:inline" />
              <span>{format(now, 'EEEE')}</span>
              <span>•</span>
              <span>{format(now, 'dd MMM yyyy')}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Quick View Section Header + Floating Colorful Page Orbs Strip */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-gray-100 tracking-tight">
              Quick View
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Live overview &amp; one-tap jump to any tracker
            </p>
          </div>
          <button
            type="button"
            onClick={fetchLastSavedDetails}
            disabled={loadingStats}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 transition-all shadow-xs cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Innovative Floating Circular Quick-Jump Bar */}
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar touch-scroll py-2 px-1">
          {pages.map((page) => {
            const Icon = page.icon;
            const theme = PAGE_THEMES[page.id];
            return (
              <button
                key={`orb-${page.id}`}
                type="button"
                onClick={() => onNavigate(page.id)}
                className="group flex flex-col items-center gap-1.5 flex-shrink-0 cursor-pointer"
                title={`Open ${page.label}`}
              >
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-br ${theme.orbGradient} text-white flex items-center justify-center shadow-lg ring-4 ring-white dark:ring-gray-900 group-hover:-translate-y-1.5 group-hover:scale-110 transition-all duration-200`}
                >
                  <Icon className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
                </div>
                <span className="text-[11px] font-bold text-gray-700 dark:text-gray-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  {page.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Floating Colorful Capsule List (2-column staggered vibrant pills on desktop, single stack on mobile) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 pt-1">
          {pages.map((page) => {
            const Icon = page.icon;
            const info = summaries[page.id];
            const theme = PAGE_THEMES[page.id];

            return (
              <button
                key={page.id}
                type="button"
                onClick={() => onNavigate(page.id)}
                className={`group relative text-left rounded-3xl border bg-gradient-to-br ${theme.cardBg} ${theme.border} ${theme.glow} p-4 sm:p-5 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-200 cursor-pointer flex items-center gap-3.5 sm:gap-4`}
              >
                {/* Floating Circular Colored Icon Medallion */}
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-br ${theme.orbGradient} text-white flex items-center justify-center shadow-lg ring-4 ring-white/90 dark:ring-gray-800 flex-shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-all duration-200`}
                >
                  <Icon className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
                </div>

                {/* Page Title, Short Description, Synced Quick View Pill & Last Saved */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-gray-100 truncate">
                        {page.label}
                      </h4>
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-1 mt-0.5">
                        {page.desc}
                      </p>
                    </div>
                    <span className="w-7 h-7 rounded-full bg-white/90 dark:bg-gray-700/80 border border-gray-200/70 dark:border-gray-600 flex items-center justify-center text-gray-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all flex-shrink-0 shadow-2xs">
                      <ArrowUpRight className="w-4 h-4" />
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    {renderSummaryPill(page, info, theme)}
                    <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                      <Clock className="w-3 h-3 flex-shrink-0" />
                      <span>{loadingStats && !info ? '...' : formatLastSavedLabel(info?.lastSavedAt || null)}</span>
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
