import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexie';
import { getSupabaseClient } from '../lib/supabase';
import { runSupabaseSync } from '../lib/syncEngine';
import type { SyncStatusKind } from '../types/domain';

export function useSync(pendingCount: number, lastSyncedAt: string | null) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [user, setUser] = useState<User | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [configVersion, setConfigVersion] = useState(0);
  const syncingRef = useRef(false);

  const schemaMissingMeta = useLiveQuery(
    () => db.sync_meta.get('schema_missing_v2'),
    [],
    undefined,
  );
  const schemaMigrationNeeded = schemaMissingMeta?.value === 'true';

  const refreshAuth = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) {
      setUser(null);
      return;
    }
    const { data } = await client.auth.getUser();
    setUser(data?.user ?? null);
  }, []);

  const syncNow = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client || syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    setLastError(null);
    try {
      const res = await runSupabaseSync();
      if (res.error) {
        setLastError(res.error);
      }
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
    const client = getSupabaseClient();
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        syncNow();
      }
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [refreshAuth, syncNow, configVersion]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      syncNow();
    };
    const onOffline = () => setIsOnline(false);
    const onFocus = () => {
      if (navigator.onLine) syncNow();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onFocus);
    };
  }, [syncNow]);

  // Debounced auto-sync setiap ada perubahan lokal saat online & login
  useEffect(() => {
    if (pendingCount === 0 || !isOnline || !user) return;
    const timerId = window.setTimeout(() => {
      syncNow();
    }, 2000);
    return () => window.clearTimeout(timerId);
  }, [pendingCount, isOnline, user, syncNow]);

  const client = getSupabaseClient();
  let status: SyncStatusKind = 'local_only';
  if (client && user) {
    if (syncing) status = 'syncing';
    else if (!isOnline) status = 'offline';
    else if (lastError) status = 'error';
    else status = 'synced';
  }

  return {
    status,
    isOnline,
    user,
    hasSupabaseClient: Boolean(client),
    pendingCount,
    lastSyncedAt,
    lastError,
    schemaMigrationNeeded,
    syncNow,
    bumpConfigVersion: () => setConfigVersion((v) => v + 1),
  };
}
