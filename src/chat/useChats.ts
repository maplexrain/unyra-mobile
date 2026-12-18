/**
 * Chat list synchronization + local unread / pin bookkeeping.
 *
 * Only the currently selected target (goal) is synced: changing `goalId` resets the list and
 * polling requests `GET /api/link/chats?goalId=...`. Read cursors, pinned chats and manually
 * marked-unread chats stay local to the phone.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchChatList } from '../link/chatClient';
import { linkClient, type LinkClientState } from '../link/client';
import type { LinkChatSummary } from '../link/chatProtocol';
import {
  loadChatPrefs,
  loadChatReadCounts,
  saveChatPrefs,
  saveChatReadCounts,
} from '../link/storage';

export interface ChatsController {
  chats: LinkChatSummary[];
  pinnedIds: string[];
  unreadByChat: Record<string, number>;
  totalUnread: number;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  lastSyncAt: number | null;
  refresh: () => Promise<void>;
  markRead: (chatId: string, count?: number) => void;
  markUnread: (chatId: string) => void;
  togglePin: (chatId: string) => void;
}

interface ChatsData {
  key: string;
  chats: LinkChatSummary[];
  reads: Record<string, number>;
  pinned: string[];
  forcedUnread: string[];
  readsLoaded: boolean;
  synced: boolean;
  refreshing: boolean;
  error: string | null;
  lastSyncAt: number | null;
}

function emptyData(key: string): ChatsData {
  return {
    key,
    chats: [],
    reads: {},
    pinned: [],
    forcedUnread: [],
    readsLoaded: false,
    synced: false,
    refreshing: false,
    error: null,
    lastSyncAt: null,
  };
}

function reconcileReads(
  chats: LinkChatSummary[],
  current: Record<string, number>,
): { next: Record<string, number>; changed: boolean } {
  let next = current;
  let changed = false;
  for (const chat of chats) {
    const count = Math.max(0, Math.floor(chat.messageCount || 0));
    const existing = current[chat.id];
    if (existing === undefined || count < existing) {
      if (next === current) next = { ...current };
      next[chat.id] = count;
      changed = true;
    }
  }
  return { next, changed };
}

export function useChats(linkState: LinkClientState, goalId: string | null): ChatsController {
  const session = linkState.session;
  const connected = Boolean(session && linkState.online);
  const sessionKey = session
    ? `${session.desktopId}|${session.host}:${session.port}|${session.token}|goal:${goalId ?? ''}`
    : '';
  const scopeReady = Boolean(session && goalId);

  const [data, setData] = useState<ChatsData>(() => emptyData(''));
  const fetchingRef = useRef(false);

  // Derived view for the current pairing/target: stale data is hidden immediately.
  const active = useMemo(
    () => (data.key === sessionKey ? data : emptyData(sessionKey)),
    [data, sessionKey],
  );

  // Load persisted read cursors + local chat preferences for each pairing/target scope.
  useEffect(() => {
    if (!sessionKey) return;
    if (!scopeReady) return;
    let cancelled = false;
    void (async () => {
      const [storedReads, prefs] = await Promise.all([loadChatReadCounts(), loadChatPrefs()]);
      if (cancelled) return;
      setData({
        key: sessionKey,
        chats: [],
        reads: storedReads,
        pinned: prefs.pinned,
        forcedUnread: prefs.forcedUnread,
        readsLoaded: true,
        synced: false,
        refreshing: false,
        error: null,
        lastSyncAt: null,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionKey, scopeReady]);

  useEffect(() => {
    if (!sessionKey || !active.readsLoaded) return;
    void saveChatReadCounts(active.reads);
  }, [sessionKey, active.readsLoaded, active.reads]);

  useEffect(() => {
    if (!sessionKey || !active.readsLoaded) return;
    void saveChatPrefs({ pinned: active.pinned, forcedUnread: active.forcedUnread });
  }, [sessionKey, active.readsLoaded, active.pinned, active.forcedUnread]);

  const fetchList = useCallback(async (): Promise<void> => {
    if (!sessionKey || !goalId || fetchingRef.current) return;
    const snapshotKey = sessionKey;
    fetchingRef.current = true;
    try {
      const result = await fetchChatList(goalId);
      if (!result.ok || !result.data) {
        const message = result.error || '同步会话列表失败';
        setData((prev) => (prev.key === snapshotKey ? { ...prev, error: message, synced: true } : prev));
        return;
      }
      const nextChats = Array.isArray(result.data.chats) ? result.data.chats : [];
      setData((prev) => {
        if (prev.key !== snapshotKey) return prev;
        const reconciled = reconcileReads(nextChats, prev.reads);
        return {
          ...prev,
          chats: nextChats,
          reads: reconciled.changed ? reconciled.next : prev.reads,
          error: null,
          synced: true,
          lastSyncAt: Date.now(),
        };
      });
    } finally {
      fetchingRef.current = false;
    }
  }, [sessionKey, goalId]);

  // Poll while connected (2s cadence keeps unread/preview near real-time without busy traffic).
  useEffect(() => {
    if (!sessionKey || !scopeReady || !active.readsLoaded || !connected) return;
    void fetchList();
    const timer = setInterval(() => {
      const current = linkClient.getState();
      if (current.session && current.online) void fetchList();
    }, 2000);
    return () => clearInterval(timer);
  }, [sessionKey, scopeReady, active.readsLoaded, connected, fetchList]);

  const refresh = useCallback(async () => {
    if (!sessionKey) return;
    const snapshotKey = sessionKey;
    setData((prev) => (prev.key === snapshotKey ? { ...prev, refreshing: true } : prev));
    try {
      await fetchList();
    } finally {
      setData((prev) => (prev.key === snapshotKey ? { ...prev, refreshing: false } : prev));
    }
  }, [sessionKey, fetchList]);

  const markRead = useCallback(
    (chatId: string, count?: number) => {
      if (!sessionKey) return;
      setData((prev) => {
        if (prev.key !== sessionKey) return prev;
        let target = count;
        if (target === undefined) {
          target = prev.chats.find((c) => c.id === chatId)?.messageCount;
        }
        const hadForced = prev.forcedUnread.includes(chatId);
        if (target === undefined) {
          return hadForced ? { ...prev, forcedUnread: prev.forcedUnread.filter((id) => id !== chatId) } : prev;
        }
        const normalized = Math.max(0, Math.floor(target));
        const existing = prev.reads[chatId];
        const needsIncrease = existing === undefined || normalized > existing;
        if (!needsIncrease && !hadForced) return prev;
        return {
          ...prev,
          reads: needsIncrease ? { ...prev.reads, [chatId]: normalized } : prev.reads,
          forcedUnread: hadForced ? prev.forcedUnread.filter((id) => id !== chatId) : prev.forcedUnread,
        };
      });
    },
    [sessionKey],
  );

  const markUnread = useCallback(
    (chatId: string) => {
      if (!sessionKey) return;
      setData((prev) => {
        if (prev.key !== sessionKey) return prev;
        if (prev.forcedUnread.includes(chatId)) return prev;
        return { ...prev, forcedUnread: [...prev.forcedUnread, chatId] };
      });
    },
    [sessionKey],
  );

  const togglePin = useCallback(
    (chatId: string) => {
      if (!sessionKey) return;
      setData((prev) => {
        if (prev.key !== sessionKey) return prev;
        const pinned = prev.pinned.includes(chatId)
          ? prev.pinned.filter((id) => id !== chatId)
          : [chatId, ...prev.pinned];
        return { ...prev, pinned };
      });
    },
    [sessionKey],
  );

  const orderedChats = useMemo(() => {
    if (active.pinned.length === 0) return active.chats;
    const order = new Map(active.pinned.map((id, index) => [id, index]));
    return [...active.chats].sort((a, b) => {
      const pa = order.has(a.id);
      const pb = order.has(b.id);
      if (pa && pb) return (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
      if (pa) return -1;
      if (pb) return 1;
      return 0;
    });
  }, [active.chats, active.pinned]);

  const unreadByChat = useMemo(() => {
    const forced = new Set(active.forcedUnread);
    const out: Record<string, number> = {};
    for (const chat of active.chats) {
      const read = active.reads[chat.id] ?? chat.messageCount;
      const base = Math.max(0, chat.messageCount - read);
      out[chat.id] = forced.has(chat.id) ? Math.max(1, base) : base;
    }
    return out;
  }, [active.chats, active.reads, active.forcedUnread]);

  const totalUnread = useMemo(() => {
    let total = 0;
    for (const value of Object.values(unreadByChat)) total += value;
    return total;
  }, [unreadByChat]);

  return {
    chats: orderedChats,
    pinnedIds: active.pinned,
    unreadByChat,
    totalUnread,
    loading: Boolean(sessionKey && scopeReady) && (!active.readsLoaded || (connected && !active.synced)),
    refreshing: active.refreshing,
    error: active.error,
    lastSyncAt: active.lastSyncAt,
    refresh,
    markRead,
    markUnread,
    togglePin,
  };
}