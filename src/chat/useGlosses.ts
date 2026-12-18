/**
 * Gloss / knowledge-base sync for the selected goal. Only the currently selected target is
 * requested; switching goals hides stale entries immediately and fetches the new goal's entries.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchGlosses } from '../link/chatClient';
import { linkClient, type LinkClientState } from '../link/client';
import type { LinkGlossEntry } from '../link/chatProtocol';

const POLL_MS = 10000;

interface GlossData {
  key: string;
  entries: LinkGlossEntry[];
  loaded: boolean;
  refreshing: boolean;
  error: string | null;
  lastSyncAt: number | null;
}

function emptyData(key: string): GlossData {
  return {
    key,
    entries: [],
    loaded: false,
    refreshing: false,
    error: null,
    lastSyncAt: null,
  };
}

export interface GlossesController {
  entries: LinkGlossEntry[];
  loaded: boolean;
  refreshing: boolean;
  error: string | null;
  lastSyncAt: number | null;
  refresh: () => Promise<void>;
}

export function useGlosses(
  linkState: LinkClientState,
  goalId: string | null,
  active: boolean,
): GlossesController {
  const session = linkState.session;
  const connected = Boolean(session && linkState.online);
  const sessionKey = session
    ? `${session.desktopId}|${session.host}:${session.port}|${session.token}|goal:${goalId ?? ''}`
    : '';
  const scopeReady = Boolean(session && goalId);

  const [data, setData] = useState<GlossData>(() => emptyData(''));
  const inFlightRef = useRef<string | null>(null);
  const currentKeyRef = useRef(sessionKey);

  const view = useMemo(
    () => (data.key === sessionKey ? data : emptyData(sessionKey)),
    [data, sessionKey],
  );

  useEffect(() => {
    currentKeyRef.current = sessionKey;
  }, [sessionKey]);

  // Apply a response only if its scope is still the active one; initialize the keyed record on
  // first response so the initial empty state never swallows the first successful sync.
  const updateData = useCallback(
    (snapshotKey: string, patch: (base: GlossData) => GlossData) => {
      setData((prev) => {
        if (currentKeyRef.current !== snapshotKey) return prev;
        const base = prev.key === snapshotKey ? prev : emptyData(snapshotKey);
        return patch(base);
      });
    },
    [],
  );

  const fetchList = useCallback(async (): Promise<void> => {
    if (!sessionKey || !goalId) return;
    if (inFlightRef.current === sessionKey) return;
    const snapshotKey = sessionKey;
    inFlightRef.current = snapshotKey;
    try {
      const result = await fetchGlosses(goalId);
      if (!result.ok || !result.data) {
        const message = result.error || '同步释义失败';
        updateData(snapshotKey, (base) => ({ ...base, loaded: true, error: message }));
        return;
      }
      const entries = Array.isArray(result.data.entries) ? result.data.entries : [];
      updateData(snapshotKey, (base) => ({
        ...base,
        entries,
        loaded: true,
        error: null,
        lastSyncAt: Date.now(),
      }));
    } finally {
      if (inFlightRef.current === snapshotKey) inFlightRef.current = null;
    }
  }, [sessionKey, goalId, updateData]);

  // Kick off on connect / goal change, then poll while the tab is alive.
  useEffect(() => {
    if (!sessionKey || !scopeReady || !connected) return;
    void fetchList();
    const timer = setInterval(() => {
      const current = linkClient.getState();
      if (current.session && current.online) void fetchList();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [sessionKey, scopeReady, connected, fetchList]);

  // Refresh immediately whenever the 释义 tab comes back to the foreground.
  const wasActive = useRef(false);
  useEffect(() => {
    if (active && !wasActive.current && connected && scopeReady) {
      void fetchList();
    }
    wasActive.current = active;
  }, [active, connected, scopeReady, fetchList]);

  const refresh = useCallback(async (): Promise<void> => {
    if (!sessionKey || !goalId) return;
    const snapshotKey = sessionKey;
    updateData(snapshotKey, (base) => ({ ...base, refreshing: true }));
    try {
      await fetchList();
    } finally {
      updateData(snapshotKey, (base) => ({ ...base, refreshing: false, loaded: true }));
    }
  }, [sessionKey, goalId, fetchList, updateData]);

  return {
    entries: view.entries,
    loaded: view.loaded,
    refreshing: view.refreshing,
    error: view.error,
    lastSyncAt: view.lastSyncAt,
    refresh,
  };
}