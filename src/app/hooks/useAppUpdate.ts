import { useState, useEffect, useCallback, useRef } from 'react';
import {
  APP_VERSION,
  APP_RELEASES,
  APP_UPCOMING_RELEASES,
  ReleaseEntry,
  ReleaseManifest,
  UpcomingRelease,
} from '../version';

function compareVersions(remote: string, current: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('.')
      .map((part) => parseInt(part, 10) || 0);
  const r = parse(remote);
  const c = parse(current);
  const len = Math.max(r.length, c.length);
  for (let i = 0; i < len; i++) {
    const rv = r[i] ?? 0;
    const cv = c[i] ?? 0;
    if (rv > cv) return 1;
    if (rv < cv) return -1;
  }
  return 0;
}

export function useAppUpdate() {
  const [remoteManifest, setRemoteManifest] = useState<ReleaseManifest | null>(null);
  const [swWaiting, setSwWaiting] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const lastCheckMsRef = useRef<number>(0);

  const checkForUpdates = useCallback(async (silent = false) => {
    if (!navigator.onLine) {
      if (!silent) {
        setCheckError('You are offline. Connect to the internet to check for updates.');
      }
      return { hasUpdate: swWaiting, offline: true };
    }

    setIsChecking(true);
    if (!silent) setCheckError(null);

    let foundSwUpdate = false;
    let remoteVersionFound: string | null = null;

    try {
      // 1. Trigger Service Worker update check if available
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update();
            if (reg.waiting) {
              waitingWorkerRef.current = reg.waiting;
              setSwWaiting(true);
              foundSwUpdate = true;
            }
          }
        } catch {
          // Non-fatal in dev or unsupported browsers
        }
      }

      // 2. Fetch live server release manifest (bypassing HTTP & SW caches)
      const resp = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });

      if (!resp.ok) {
        throw new Error(`Update server responded with HTTP ${resp.status}`);
      }

      const data = (await resp.json()) as ReleaseManifest;
      if (data && typeof data.currentVersion === 'string') {
        setRemoteManifest(data);
        remoteVersionFound = data.currentVersion;
        setCheckError(null);
      }

      lastCheckMsRef.current = Date.now();
      setLastCheckedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch (err: any) {
      if (!silent) {
        setCheckError(err?.message || 'Could not reach the update server. Check your internet connection.');
      }
    } finally {
      setIsChecking(false);
    }

    const versionNewer =
      remoteVersionFound !== null && compareVersions(remoteVersionFound, APP_VERSION) > 0;
    return { hasUpdate: versionNewer || foundSwUpdate || swWaiting, offline: false };
  }, [swWaiting]);

  // Monitor Service Worker state transitions
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let registration: ServiceWorkerRegistration | undefined;
    let cleanupUpdateFound: (() => void) | undefined;

    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg) return;
      registration = reg;

      if (reg.waiting) {
        waitingWorkerRef.current = reg.waiting;
        setSwWaiting(true);
      }

      const handleUpdateFound = () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorkerRef.current = newWorker;
            setSwWaiting(true);
          }
        });
      };

      reg.addEventListener('updatefound', handleUpdateFound);
      cleanupUpdateFound = () => reg.removeEventListener('updatefound', handleUpdateFound);
    }).catch(() => {});

    return () => {
      cleanupUpdateFound?.();
      void registration;
    };
  }, []);

  // Silent check shortly after launch and when returning online or focusing after 5 mins
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      checkForUpdates(true);
    }, 1500);

    const handleOnline = () => {
      checkForUpdates(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheckMsRef.current > 5 * 60 * 1000) {
        checkForUpdates(true);
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimeout(initialTimer);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [checkForUpdates]);

  const applyUpdate = useCallback(async () => {
    setIsUpdating(true);
    try {
      // Clear cached static bundles while keeping SW notification storage intact
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames
            .filter((name) => name !== 'tmd-sw-events-v1')
            .map((name) => caches.delete(name))
        );
      }

      // Activate waiting service worker if present
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const waiting = waitingWorkerRef.current || reg?.waiting;
        if (waiting) {
          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (!settled) {
                settled = true;
                resolve();
              }
            };
            navigator.serviceWorker.addEventListener('controllerchange', finish, { once: true });
            waiting.postMessage({ type: 'SKIP_WAITING' });
            setTimeout(finish, 1200);
          });
        } else if (reg) {
          await reg.update().catch(() => {});
        }
      }
    } catch (err) {
      console.warn('[AppUpdate] Error preparing update:', err);
    }

    // Hard-reload current location to pick up the newest build
    window.location.reload();
  }, []);

  const latestVersion = remoteManifest?.currentVersion || APP_VERSION;
  const hasNewerManifestVersion = compareVersions(latestVersion, APP_VERSION) > 0;
  const hasUpdate = hasNewerManifestVersion || swWaiting;
  const releases: ReleaseEntry[] =
    remoteManifest?.releases && remoteManifest.releases.length > 0
      ? remoteManifest.releases
      : APP_RELEASES;
  const upcoming: UpcomingRelease[] =
    remoteManifest?.upcoming && remoteManifest.upcoming.length > 0
      ? remoteManifest.upcoming
      : APP_UPCOMING_RELEASES;

  return {
    installedVersion: APP_VERSION,
    latestVersion,
    hasUpdate,
    hasNewerManifestVersion,
    swWaiting,
    releases,
    upcoming,
    isChecking,
    isUpdating,
    lastCheckedAt,
    checkError,
    checkForUpdates,
    applyUpdate,
  };
}
