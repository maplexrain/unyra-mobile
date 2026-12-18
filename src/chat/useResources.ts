/**
 * Resource tree sync for the selected goal. The desktop side owns the topology, so mobile only
 * requests the flattened node list for the active goal and rebuilds the nesting from `parentId`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchResources } from '../link/chatClient';
import { linkClient, type LinkClientState } from '../link/client';
import type { LinkResourceNode } from '../link/chatProtocol';

interface ResourceData {
  key: string;
  goalTitle: string;
  nodes: LinkResourceNode[];
  loaded: boolean;
  refreshing: boolean;
  error: string | null;
  lastSyncAt: number | null;
}

function emptyData(key: string): ResourceData {
  return {
    key,
    goalTitle: '',
    nodes: [],
    loaded: false,
    refreshing: false,
    error: null,
    lastSyncAt: null,
  };
}

export interface ResourcesController {
  nodes: LinkResourceNode[];
  goalTitle: string;
  loaded: boolean;
  refreshing: boolean;
  error: string | null;
  lastSyncAt: number | null;
  refresh: () => Promise<void>;
}

export function useResources(
  linkState: LinkClientState,
  goalId: string | null,
  active: boolean,
): ResourcesController {
  const session = linkState.session;
  const connected = Boolean(session && linkState.online);
  const sessionKey = session
    ? `${session.desktopId}|${session.host}:${session.port}|${session.token}|goal:${goalId ?? ''}`
    : '';
  const scopeReady = Boolean(session && goalId);

  const [data, setData] = useState<ResourceData>(() => emptyData(''));
  const inFlightRef = useRef<string | null>(null);
  const currentKeyRef = useRef(sessionKey);

  const view = useMemo(
    () => (data.key === sessionKey ? data : emptyData(sessionKey)),
    [data, sessionKey],
  );

  useEffect(() => {
    currentKeyRef.current = sessionKey;
  }, [sessionKey]);

  const updateData = useCallback(
    (snapshotKey: string, patch: (base: ResourceData) => ResourceData) => {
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
      const result = await fetchResources(goalId);
      if (!result.ok || !result.data) {
        const message = result.error || '同步资源失败';
        updateData(snapshotKey, (base) => ({ ...base, loaded: true, error: message }));
        return;
      }
      const nodes = Array.isArray(result.data.nodes) ? result.data.nodes : [];
      updateData(snapshotKey, (base) => ({
        ...base,
        nodes,
        goalTitle: result.data?.goalTitle ?? '',
        loaded: true,
        error: null,
        lastSyncAt: Date.now(),
      }));
    } finally {
      if (inFlightRef.current === snapshotKey) inFlightRef.current = null;
    }
  }, [sessionKey, goalId, updateData]);

  // Kick off on connect / goal change, then poll while this tab is the one on screen.
  useEffect(() => {
    if (!sessionKey || !scopeReady || !connected) return;
    void fetchList();
    if (!active) return;
    const timer = setInterval(() => {
      const current = linkClient.getState();
      if (current.session && current.online) void fetchList();
    }, 15000);
    return () => clearInterval(timer);
  }, [sessionKey, scopeReady, connected, active, fetchList]);

  // Refresh whenever the resource tab comes back to the foreground.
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
    nodes: view.nodes,
    goalTitle: view.goalTitle,
    loaded: view.loaded,
    refreshing: view.refreshing,
    error: view.error,
    lastSyncAt: view.lastSyncAt,
    refresh,
  };
}