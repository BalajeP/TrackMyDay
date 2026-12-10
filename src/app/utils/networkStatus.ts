import { useEffect, useRef, useState } from 'react';

export const OFFLINE_ERROR_MESSAGE =
  'No internet connection. Please turn on Wi-Fi or mobile data and try again.';

export const NETWORK_SYNC_LOST_EVENT = 'tmd:network-sync-lost';
export const NETWORK_SYNC_OK_EVENT = 'tmd:network-sync-ok';
export const NETWORK_RETRY_SYNC_EVENT = 'tmd:network-retry-sync';

export function isDeviceOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (!isDeviceOnline()) return true;
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : (err as { message?: string } | null)?.message || '';

  return /failed to fetch|networkerror|network request failed|load failed|err_internet_disconnected|err_network|fetch failed|network connection|timeout|unable to connect/i.test(
    msg
  );
}

export function notifySyncNetworkLost(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NETWORK_SYNC_LOST_EVENT));
  }
}

export function notifySyncNetworkOk(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NETWORK_SYNC_OK_EVENT));
  }
}

export function triggerManualSyncRetry(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NETWORK_RETRY_SYNC_EVENT));
  }
}

export function useNetworkStatus() {
  const [online, setOnline] = useState<boolean>(() => isDeviceOnline());
  const [syncError, setSyncError] = useState<boolean>(false);
  const [justRestored, setJustRestored] = useState<boolean>(false);
  const wasDisconnectedRef = useRef<boolean>(!isDeviceOnline());
  const restoredTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const markRestoredIfNeeded = () => {
      if (wasDisconnectedRef.current) {
        wasDisconnectedRef.current = false;
        setJustRestored(true);
        if (restoredTimerRef.current) clearTimeout(restoredTimerRef.current);
        restoredTimerRef.current = setTimeout(() => {
          setJustRestored(false);
        }, 3500);
      }
    };

    const handleOnline = () => {
      setOnline(true);
      setSyncError(false);
      markRestoredIfNeeded();
    };

    const handleOffline = () => {
      wasDisconnectedRef.current = true;
      setOnline(false);
      setJustRestored(false);
    };

    const handleSyncLost = () => {
      wasDisconnectedRef.current = true;
      setSyncError(true);
      setJustRestored(false);
    };

    const handleSyncOk = () => {
      setSyncError(false);
      if (isDeviceOnline()) {
        setOnline(true);
        markRestoredIfNeeded();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(NETWORK_SYNC_LOST_EVENT, handleSyncLost);
    window.addEventListener(NETWORK_SYNC_OK_EVENT, handleSyncOk);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(NETWORK_SYNC_LOST_EVENT, handleSyncLost);
      window.removeEventListener(NETWORK_SYNC_OK_EVENT, handleSyncOk);
      if (restoredTimerRef.current) clearTimeout(restoredTimerRef.current);
    };
  }, []);

  return {
    online,
    syncError,
    isDisconnected: !online || syncError,
    justRestored,
  };
}
