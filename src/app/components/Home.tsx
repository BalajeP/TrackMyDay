import { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  Calendar as CalendarIcon,
  ArrowRight,
  RefreshCw,
  Pencil,
  Sparkles,
  CheckCircle2,
  Database,
} from 'lucide-react';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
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
  onOpenAccountSettings: () => void;
}

interface UserDataRow {
  user_id: string;
  data_key: string;
  data_value: unknown;
  updated_at?: string;
}

interface PageSavedSummary {
  summary: string;
  lastSavedAt: string | null;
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

function buildPageSummary(
  pageId: NavigablePageId,
  rowsByKey: Record<string, UserDataRow>,
  activePerson: string,
  userProfile: AppUserProfile | null
): PageSavedSummary {
  if (pageId === 'activities') {
    const row = rowsByKey[`habit_data_${activePerson}`];
    if (!row) return { summary: 'No habits saved yet', lastSavedAt: null };
    const val = (row.data_value || {}) as {
      habits?: { id: string }[];
      todos?: { id: string; completed?: boolean }[];
      checks?: Record<string, Record<string, boolean>>;
    };
    const habitsCount = Array.isArray(val.habits) ? val.habits.length : 0;
    const todosCount = Array.isArray(val.todos) ? val.todos.length : 0;
    const todayKey = format(new Date(), 'yyyy-MM-dd');
    const doneToday = Array.isArray(val.habits)
      ? val.habits.filter((h) => Boolean(val.checks?.[h.id]?.[todayKey])).length
      : 0;
    return {
      summary: `${doneToday}/${habitsCount} habits today • ${todosCount} to-dos`,
      lastSavedAt: row.updated_at || null,
    };
  }

  if (pageId === 'meals') {
    const row = rowsByKey['meals_plan'];
    if (!row) return { summary: 'No meals planned yet', lastSavedAt: null };
    const plan = (row.data_value || {}) as Record<string, Record<string, { planned?: string; actual?: string }>>;
    const days = Object.keys(plan);
    let mealCount = 0;
    days.forEach((d) => {
      Object.values(plan[d] || {}).forEach((entry) => {
        if (entry?.planned || entry?.actual) mealCount++;
      });
    });
    return {
      summary: `${mealCount} meals across ${days.length} ${days.length === 1 ? 'day' : 'days'}`,
      lastSavedAt: row.updated_at || null,
    };
  }

  if (pageId === 'expenses') {
    const debitRow = rowsByKey['expenses'];
    const creditRow = rowsByKey['expenses_credits'];
    const tripRow = rowsByKey['trip_expenses'];
    const isSubUser = userProfile?.isMainAdmin === false;
    const newest = isSubUser
      ? pickNewestTimestamp(tripRow?.updated_at)
      : pickNewestTimestamp(debitRow?.updated_at, creditRow?.updated_at, tripRow?.updated_at);
    if (!newest) return { summary: 'No expenses or trips saved yet', lastSavedAt: null };

    const tripState = (tripRow?.data_value || {}) as { trips?: { id?: string }[] };
    const allTrips = Array.isArray(tripState.trips) ? tripState.trips : [];
    const allowedTripIds = userProfile?.allowedTripIds || ['*'];
    const visibleTrips =
      !isSubUser || allowedTripIds.includes('*')
        ? allTrips.length
        : allTrips.filter((tr) => tr.id && allowedTripIds.includes(tr.id)).length;

    if (isSubUser) {
      return {
        summary: `${visibleTrips} ${visibleTrips === 1 ? 'trip' : 'trips'} accessible`,
        lastSavedAt: newest,
      };
    }

    const debits = Array.isArray(debitRow?.data_value) ? debitRow.data_value.length : 0;
    const credits = Array.isArray(creditRow?.data_value) ? creditRow.data_value.length : 0;
    return {
      summary: `${debits} debit • ${credits} credit • ${visibleTrips} ${visibleTrips === 1 ? 'trip' : 'trips'}`,
      lastSavedAt: newest,
    };
  }

  if (pageId === 'tracking') {
    const catRow = rowsByKey['tracking_categories'];
    const remRow = rowsByKey['tracking_reminders'];
    const newest = pickNewestTimestamp(catRow?.updated_at, remRow?.updated_at);
    if (!newest) return { summary: 'No reminders saved yet', lastSavedAt: null };

    const cats = Array.isArray(catRow?.data_value) ? catRow.data_value.length : 0;
    const reminders = Array.isArray(remRow?.data_value)
      ? (remRow.data_value as { completed?: boolean }[])
      : [];
    const pending = reminders.filter((r) => !r.completed).length;
    return {
      summary: `${cats} categories • ${pending} pending reminders`,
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
      ? (weightRow.data_value as { weight?: number | string }[])
      : [];
    const latestWeight = weights.length > 0 ? weights[weights.length - 1]?.weight : undefined;
    return {
      summary:
        latestWeight !== undefined && latestWeight !== ''
          ? `${cats} workout groups • Latest: ${latestWeight} kg`
          : `${cats} workout groups • ${weights.length} weight logs`,
      lastSavedAt: newest,
    };
  }

  if (pageId === 'plans') {
    const row = rowsByKey['plans_data'];
    if (!row) return { summary: 'No plans saved yet', lastSavedAt: null };
    const val = (row.data_value || {}) as {
      plans?: { items?: { completed?: boolean }[] }[];
    };
    const plansList = Array.isArray(val.plans) ? val.plans : [];
    let totalItems = 0;
    let completedItems = 0;
    plansList.forEach((p) => {
      (p.items || []).forEach((item) => {
        totalItems++;
        if (item.completed) completedItems++;
      });
    });
    return {
      summary: `${plansList.length} ${plansList.length === 1 ? 'plan' : 'plans'} • ${completedItems}/${totalItems} done`,
      lastSavedAt: row.updated_at || null,
    };
  }

  if (pageId === 'calendar') {
    const row = rowsByKey['calendar_events'];
    if (!row) return { summary: 'No events saved yet', lastSavedAt: null };
    const events = Array.isArray(row.data_value)
      ? (row.data_value as { title?: string; date?: string }[])
      : [];
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const nextEvent = [...events]
      .filter((ev) => ev.date && ev.date >= todayStr)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))[0];

    const nextLabel = nextEvent?.title
      ? ` • Next: ${nextEvent.title.slice(0, 18)}${nextEvent.title.length > 18 ? '…' : ''} (${format(parseISO(nextEvent.date!), 'MMM d')})`
      : '';
    return {
      summary: `${events.length} ${events.length === 1 ? 'event' : 'events'}${nextLabel}`,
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
  onOpenAccountSettings,
}: HomeProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [summaries, setSummaries] = useState<Record<string, PageSavedSummary>>({});
  const [loadingStats, setLoadingStats] = useState(false);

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

      // Prefer the active user's own record if both user_id and admin_id rows exist for a key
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
  }, [userProfile?.id, userProfile?.isMainAdmin, userProfile?.adminId, pages, activePerson]);

  useEffect(() => {
    fetchLastSavedDetails();
  }, [fetchLastSavedDetails]);

  const displayName =
    activeUserProfile.name || userProfile?.name || userProfile?.username || 'User';
  const customWelcome = activeUserProfile.welcomeNote?.trim();
  const welcomeMessage =
    customWelcome || `welcome Dude "${displayName}" TrackMyDude`;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Welcome Banner + Live Date / Day / Time */}
      <section className="relative overflow-hidden rounded-2xl border border-indigo-100 dark:border-indigo-900/50 bg-gradient-to-br from-indigo-600 via-indigo-600 to-purple-700 text-white shadow-lg p-4 sm:p-6">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          {/* Left: User Avatar & Customizable Welcome Note */}
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
            <div
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center overflow-hidden ring-2 ring-white/80 shadow-md flex-shrink-0 font-bold text-lg sm:text-2xl"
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

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-[10px] sm:text-[11px] font-semibold backdrop-blur-xs">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  <span>Home Hub</span>
                </span>
                <span className="text-[11px] text-indigo-100 font-medium">
                  @{userProfile?.username || 'user'} •{' '}
                  {userProfile?.isMainAdmin ? 'Main Admin' : 'Sub-Admin'}
                </span>
              </div>

              <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight break-words leading-snug">
                {welcomeMessage}
              </h2>

              <button
                type="button"
                onClick={onOpenAccountSettings}
                className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-indigo-100 hover:text-white underline-offset-2 hover:underline cursor-pointer pt-0.5"
              >
                <Pencil className="w-3 h-3" />
                <span>{customWelcome ? 'Edit welcome note' : 'Customize welcome note'}</span>
              </button>
            </div>
          </div>

          {/* Right: Live Date, Day & Time */}
          <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-xl px-4 py-3 flex sm:flex-col items-center sm:items-end justify-between gap-2 flex-shrink-0">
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

      {/* Short-Form Overview & Quick Navigation to All Other Pages */}
      <section className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>All Pages &amp; Last Saved Snapshot</span>
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Tap any card to jump directly to that section
            </p>
          </div>
          <button
            type="button"
            onClick={fetchLastSavedDetails}
            disabled={loadingStats}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors shadow-2xs cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {pages.map((page) => {
            const Icon = page.icon;
            const info = summaries[page.id];
            const hasSaved = Boolean(info?.lastSavedAt);

            return (
              <button
                key={page.id}
                type="button"
                onClick={() => onNavigate(page.id)}
                className="group text-left bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700 p-4 sm:p-5 shadow-xs hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition-all cursor-pointer flex flex-col justify-between gap-3.5"
              >
                {/* Top Row: Icon + Title + Arrow */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center flex-shrink-0 ${page.bgClass}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {page.label}
                      </h4>
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mt-0.5">
                        {page.desc}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all flex-shrink-0 mt-1" />
                </div>

                {/* Bottom Strip: Short-Form Data Summary & Last Saved Time */}
                <div className="pt-2.5 border-t border-gray-100 dark:border-gray-750 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 flex-shrink-0 ${
                        hasSaved ? 'text-emerald-500' : 'text-gray-300 dark:text-gray-600'
                      }`}
                    />
                    <span className="truncate">
                      {loadingStats && !info ? 'Loading snapshot...' : info?.summary || 'Ready'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-400 dark:text-gray-500">
                    <Clock className="w-3 h-3 flex-shrink-0" />
                    <span className="truncate">
                      Last saved: {loadingStats && !info ? '...' : formatLastSavedLabel(info?.lastSavedAt || null)}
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
