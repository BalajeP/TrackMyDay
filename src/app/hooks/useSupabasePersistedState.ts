import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import {
  isDeviceOnline,
  isLikelyNetworkError,
  notifySyncNetworkLost,
  notifySyncNetworkOk,
  NETWORK_RETRY_SYNC_EVENT,
} from '../utils/networkStatus';

export function useSupabasePersistedState<T>(
  key: string,
  loggedOutDefault: T,
  loggedInDefault: T,
  accessToken: string | null,
): [T, React.Dispatch<React.SetStateAction<T>>, () => void, boolean, boolean] {
  // All useState calls first
  const [value, setValue] = useState<T>(loggedOutDefault);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  const [isSubUser, setIsSubUser] = useState(false);
  const [adminId, setAdminId] = useState<string | null>(null);

  // All useRef calls second
  const lastSavedRef = useRef<string>('');
  const valueRef = useRef<T>(value);
  const loggedOutDefaultRef = useRef(loggedOutDefault);
  const loggedInDefaultRef = useRef(loggedInDefault);
  const targetUserIdRef = useRef<string | null>(null);
  const isLoadedRef = useRef(false);
  const hasUnsavedRef = useRef(false);
  const saveRef = useRef<() => Promise<void>>(async () => {});

  // All useEffect calls third

  // 1. Keep refs in sync
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    isLoadedRef.current = isLoaded;
  }, [isLoaded]);

  // 2. Extract user ID & sub-user status from access token
  useEffect(() => {
    if (!accessToken) {
      setUserId(null);
      setIsSubUser(false);
      setAdminId(null);
      targetUserIdRef.current = null;
      return;
    }

    try {
      const payload = JSON.parse(atob(accessToken.split('.')[1]));
      const extractedUserId = payload.sub || null;
      const subUserFlag = payload.role === 'subadmin' || payload.isMainAdmin === false;
      const extractedAdminId = payload.adminId || null;
      console.log(`[${key}] Extracted userId from token:`, extractedUserId, 'isSubUser:', subUserFlag, 'adminId:', extractedAdminId);
      setUserId(extractedUserId);
      setIsSubUser(subUserFlag);
      setAdminId(extractedAdminId);
    } catch (err) {
      console.error(`[${key}] Failed to decode token:`, err);
      setUserId(null);
      setIsSubUser(false);
      setAdminId(null);
      targetUserIdRef.current = null;
    }
  }, [accessToken, key]);

  // 3. Load data from Supabase when userId, isSubUser or adminId changes
  useEffect(() => {
    if (!accessToken || !userId) {
      console.log(`[${key}] No auth, using default`);
      setValue(loggedOutDefaultRef.current);
      lastSavedRef.current = JSON.stringify(loggedOutDefaultRef.current);
      setIsLoaded(false);
      setHasUnsavedChanges(false);
      return;
    }

    console.log(`[${key}] Loading from Supabase database... (isSubUser: ${isSubUser}, adminId: ${adminId})`);
    setIsLoaded(false);

    // 1. Query for exact user_id match
    supabase
      .from('user_data')
      .select('user_id, data_value')
      .eq('user_id', userId)
      .eq('data_key', key)
      .maybeSingle()
      .then(async ({ data, error }) => {
        if (error) {
          console.error(`[${key}] Error loading from Supabase:`, error);
          if (isLikelyNetworkError(error)) {
            notifySyncNetworkLost();
          }
        }

        if (data && data.data_value) {
          targetUserIdRef.current = data.user_id;
          const loadedData = data.data_value as T;
          lastSavedRef.current = JSON.stringify(loadedData);
          setValue(loadedData);
          console.log(`✓ [${key}] Loaded user record from Supabase database (user: ${userId})`);
          setIsLoaded(true);
          setHasUnsavedChanges(false);
          return;
        }

        // 2. If sub-admin user has no custom record yet, load shared dataset created by their owning Main Admin
        if (isSubUser) {
          let sharedQuery = supabase
            .from('user_data')
            .select('user_id, data_value')
            .eq('data_key', key);

          if (adminId) {
            sharedQuery = sharedQuery.eq('user_id', adminId);
          } else {
            sharedQuery = sharedQuery.order('updated_at', { ascending: false }).limit(1);
          }

          const { data: sharedList, error: sharedErr } = await sharedQuery;

          if (!sharedErr && sharedList && sharedList.length > 0 && sharedList[0].data_value) {
            targetUserIdRef.current = sharedList[0].user_id;
            const loadedData = sharedList[0].data_value as T;
            lastSavedRef.current = JSON.stringify(loadedData);
            setValue(loadedData);
            console.log(`✓ [${key}] Sub-user loaded shared dataset (owned by ${sharedList[0].user_id})`);
            setIsLoaded(true);
            setHasUnsavedChanges(false);
            return;
          }
        }

        // 3. Standalone main user or no shared record — start fresh with defaults
        targetUserIdRef.current = userId;
        const defaultData = loggedInDefaultRef.current;
        lastSavedRef.current = JSON.stringify(defaultData);
        setValue(defaultData);
        console.log(`✓ [${key}] No saved data found for user ${userId}, using default`);
        setIsLoaded(true);
        setHasUnsavedChanges(false);
      });
  }, [accessToken, key, userId, isSubUser, adminId]);

  // Save function - persists to Supabase database and notifies listeners
  const save = useCallback(async () => {
    const saveUserId = targetUserIdRef.current || userId;
    if (!accessToken || !saveUserId || !isLoadedRef.current) {
      return;
    }

    try {
      const currentValue = valueRef.current;
      const serialized = JSON.stringify(currentValue);
      if (serialized === lastSavedRef.current) {
        hasUnsavedRef.current = false;
        setHasUnsavedChanges(false);
        return;
      }

      if (!isDeviceOnline()) {
        notifySyncNetworkLost();
        return;
      }

      // Upsert to Supabase database
      const { error } = await supabase
        .from('user_data')
        .upsert({
          user_id: saveUserId,
          data_key: key,
          data_value: currentValue,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'user_id,data_key'
        });

      if (error) {
        console.error(`✗ [${key}] Error saving to Supabase:`, error);
        if (isLikelyNetworkError(error)) {
          notifySyncNetworkLost();
        }
        throw error;
      }

      lastSavedRef.current = serialized;
      hasUnsavedRef.current = false;
      setHasUnsavedChanges(false);
      notifySyncNetworkOk();
      console.log(`✓ [${key}] AUTO-SAVED to Supabase database`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tmd:data-saved', { detail: { key } }));
      }
    } catch (err) {
      console.error(`✗ [${key}] Error saving:`, err);
      if (isLikelyNetworkError(err)) {
        notifySyncNetworkLost();
      }
    }
  }, [accessToken, userId, key]);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  // 4. Automatic debounced save on state changes
  useEffect(() => {
    if (!isLoaded || !accessToken || !userId) return;
    const serialized = JSON.stringify(value);
    const isDirty = serialized !== lastSavedRef.current;
    hasUnsavedRef.current = isDirty;
    setHasUnsavedChanges(isDirty);
    if (!isDirty) return;

    const timer = window.setTimeout(() => {
      save();
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, isLoaded, accessToken, userId, save]);

  // 5. Auto-retry dirty saves when network returns or user triggers retry
  useEffect(() => {
    const handleReconnectSave = () => {
      if (hasUnsavedRef.current && isLoadedRef.current && isDeviceOnline()) {
        saveRef.current();
      }
    };
    window.addEventListener('online', handleReconnectSave);
    window.addEventListener(NETWORK_RETRY_SYNC_EVENT, handleReconnectSave);
    return () => {
      window.removeEventListener('online', handleReconnectSave);
      window.removeEventListener(NETWORK_RETRY_SYNC_EVENT, handleReconnectSave);
    };
  }, []);

  // 6. Flush pending unsaved changes when component unmounts
  useEffect(() => {
    return () => {
      if (hasUnsavedRef.current && isLoadedRef.current) {
        saveRef.current();
      }
    };
  }, []);

  return [value, setValue, save, hasUnsavedChanges, isLoaded];
}
