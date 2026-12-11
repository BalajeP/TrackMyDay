import { useState } from 'react';
import {
  RefreshCw,
  DownloadCloud,
  CheckCircle2,
  Sparkles,
  Zap,
  Wrench,
  X,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { ReleaseChangeType, ReleaseEntry } from '../version';

export interface AppUpdateStateProps {
  installedVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  swWaiting?: boolean;
  releases: ReleaseEntry[];
  isChecking: boolean;
  isUpdating: boolean;
  lastCheckedAt: string | null;
  checkError: string | null;
  onCheckForUpdates: (silent?: boolean) => Promise<unknown>;
  onApplyUpdate: () => Promise<void>;
}

const CHANGE_BADGE_MAP: Record<
  ReleaseChangeType,
  { label: string; className: string; icon: typeof Sparkles }
> = {
  feature: {
    label: 'New Feature',
    className:
      'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    icon: Sparkles,
  },
  improvement: {
    label: 'Improvement',
    className:
      'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    icon: Zap,
  },
  fix: {
    label: 'Fix',
    className:
      'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    icon: Wrench,
  },
};

export function AppUpdatePanel({
  installedVersion,
  latestVersion,
  hasUpdate,
  releases,
  isChecking,
  isUpdating,
  lastCheckedAt,
  checkError,
  onCheckForUpdates,
  onApplyUpdate,
}: AppUpdateStateProps) {
  const [expandedOlderVersions, setExpandedOlderVersions] = useState<Record<string, boolean>>({});

  const toggleVersion = (version: string) => {
    setExpandedOlderVersions((prev) => ({ ...prev, [version]: !prev[version] }));
  };

  return (
    <div className="space-y-5">
      {/* Live Status & Update Action Card */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border shadow-xs transition-all ${
          hasUpdate
            ? 'bg-gradient-to-br from-indigo-600 via-purple-600 to-indigo-700 text-white border-indigo-500 shadow-lg shadow-indigo-500/20'
            : 'bg-gray-50/90 dark:bg-gray-900/70 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                hasUpdate
                  ? 'bg-white/20 text-white backdrop-blur-xs'
                  : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
              }`}
            >
              {hasUpdate ? (
                <DownloadCloud className="w-6 h-6 animate-bounce" />
              ) : (
                <CheckCircle2 className="w-6 h-6" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm sm:text-base font-extrabold tracking-tight">
                  {hasUpdate ? `Update Ready: v${latestVersion}` : 'App is Up to Date'}
                </h4>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    hasUpdate
                      ? 'bg-white/20 text-white border-white/30'
                      : 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                  }`}
                >
                  Installed: v{installedVersion}
                </span>
              </div>

              <p
                className={`text-xs mt-1 leading-relaxed ${
                  hasUpdate ? 'text-white/90' : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {hasUpdate
                  ? `A newer version (v${latestVersion}) with new improvements and features is ready to install.`
                  : 'You are running the latest version of Track My Day. Check anytime for newly shipped improvements.'}
              </p>

              {lastCheckedAt && (
                <p
                  className={`text-[10px] mt-1.5 flex items-center gap-1 ${
                    hasUpdate ? 'text-white/75' : 'text-gray-400 dark:text-gray-500'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  <span>Last checked at {lastCheckedAt}</span>
                </p>
              )}
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
            {hasUpdate && (
              <button
                type="button"
                onClick={onApplyUpdate}
                disabled={isUpdating}
                className="w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 text-xs font-extrabold shadow-md flex items-center gap-2 transition-all cursor-pointer disabled:opacity-70"
              >
                {isUpdating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Updating App...</span>
                  </>
                ) : (
                  <>
                    <DownloadCloud className="w-4 h-4" />
                    <span>Update Now</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onCheckForUpdates(false)}
              disabled={isChecking || isUpdating}
              className={`w-full sm:w-auto justify-center px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 ${
                hasUpdate
                  ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              <span>{isChecking ? 'Checking...' : 'Check for Updates'}</span>
            </button>
          </div>
        </div>

        {checkError && (
          <div
            className={`mt-3 p-2.5 rounded-xl text-xs flex items-center gap-2 ${
              hasUpdate
                ? 'bg-black/20 text-white border border-white/20'
                : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{checkError}</span>
          </div>
        )}
      </div>

      {/* Release Notes / What's Done in This Update */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>What&apos;s New &amp; Release Notes</span>
          </h4>
          <span className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">
            {releases.length} {releases.length === 1 ? 'Release' : 'Releases'}
          </span>
        </div>

        <div className="space-y-3">
          {releases.map((release, idx) => {
            const isLatest = idx === 0;
            const isExpanded = isLatest || !!expandedOlderVersions[release.version];
            const isCurrentInstalled = release.version === installedVersion;
            const isIncomingUpdate = hasUpdate && release.version === latestVersion && !isCurrentInstalled;

            return (
              <div
                key={release.version}
                className={`rounded-2xl border overflow-hidden transition-colors ${
                  isIncomingUpdate
                    ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => !isLatest && toggleVersion(release.version)}
                  className={`w-full px-4 py-3.5 flex items-start justify-between gap-3 text-left ${
                    !isLatest ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800' : 'cursor-default'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-lg bg-indigo-600 text-white">
                        v{release.version}
                      </span>
                      <span className="text-[11px] font-semibold text-gray-400 dark:text-gray-500">
                        {release.releasedAt}
                      </span>
                      {isIncomingUpdate && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          New Update
                        </span>
                      )}
                      {isCurrentInstalled && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Current</span>
                        </span>
                      )}
                    </div>
                    <h5 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                      {release.title}
                    </h5>
                    <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                      {release.summary}
                    </p>
                  </div>

                  {!isLatest && (
                    <span className="p-1 text-gray-400 shrink-0 mt-1">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  )}
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-gray-100 dark:border-gray-700/70 space-y-2.5">
                    {release.changes.map((change, cIdx) => {
                      const badge = CHANGE_BADGE_MAP[change.type] || CHANGE_BADGE_MAP.improvement;
                      const BadgeIcon = badge.icon;
                      return (
                        <div
                          key={cIdx}
                          className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/70 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-2.5"
                        >
                          <span
                            className={`inline-flex self-start items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 sm:mt-0.5 ${badge.className}`}
                          >
                            <BadgeIcon className="w-3 h-3" />
                            <span>{badge.label}</span>
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-gray-900 dark:text-gray-100">
                              {change.title}
                            </p>
                            <p className="text-[11px] text-gray-600 dark:text-gray-400 mt-0.5 leading-relaxed">
                              {change.description}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface AppUpdateModalProps extends AppUpdateStateProps {
  onClose: () => void;
}

export default function AppUpdateModal({ onClose, ...updateState }: AppUpdateModalProps) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white dark:bg-gray-800 rounded-none sm:rounded-2xl shadow-2xl border-0 sm:border border-gray-200 dark:border-gray-700 w-full max-w-2xl h-dvh sm:h-auto sm:max-h-[88dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between shrink-0 bg-white dark:bg-gray-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <RefreshCw className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-gray-100 truncate">
                App Update &amp; Release Notes
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                Check for improvements, inspect changelog &amp; update in one tap
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors text-gray-500 dark:text-gray-400 cursor-pointer shrink-0"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto touch-scroll p-4 sm:p-6">
          <AppUpdatePanel {...updateState} />
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/50 flex items-center justify-between shrink-0">
          <span className="text-[11px] font-semibold text-gray-400 dark:text-gray-500">
            Track My Day · v{updateState.installedVersion}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-gray-200/80 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 text-xs font-bold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
