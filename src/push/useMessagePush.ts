/**
 * Chat push controller: keeps a per-chat baseline of unread counts and raises a local notification
 * whenever the app is not in the foreground and the desktop reports new messages. Tapping the
 * notification routes back into that thread.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, type AppStateStatus } from 'react-native';
import type { LinkChatSummary } from '../link/chatProtocol';
import { loadPushPrefs, savePushPrefs } from '../link/storage';
import {
  dismissChatNotifications,
  getPushPermission,
  installNotificationHandler,
  notifyChats,
  preparePushChannel,
  pushSupported,
  requestPushPermission,
  type PushPermission,
} from './notifications';

export interface MessagePushController {
  enabled: boolean;
  permission: PushPermission;
  supported: boolean;
  busy: boolean;
  toggle: (next: boolean) => Promise<{ ok: boolean; error?: string }>;
  openSystemSettings: () => void;
}

export function useMessagePush({
  chats,
  unreadByChat,
}: {
  chats: LinkChatSummary[];
  unreadByChat: Record<string, number>;
}): MessagePushController {
  const supported = pushSupported();
  const [enabled, setEnabled] = useState(supported);
  const [permission, setPermission] = useState<PushPermission>(supported ? 'unknown' : 'unsupported');
  const [busy, setBusy] = useState(false);

  const chatsRef = useRef(chats);
  const unreadRef = useRef(unreadByChat);
  const enabledRef = useRef(supported);

  useEffect(() => {
    chatsRef.current = chats;
  }, [chats]);

  useEffect(() => {
    unreadRef.current = unreadByChat;
  }, [unreadByChat]);

  const appStateRef = useRef<AppStateStatus>((AppState.currentState as AppStateStatus) ?? 'active');
  const baselineRef = useRef<Record<string, number> | null>(null);

  const syncPermission = useCallback(async () => {
    const next = await getPushPermission();
    setPermission(next);
    return next;
  }, []);

  // Load the preference and settle the OS permission state once.
  useEffect(() => {
    if (!supported) return;
    installNotificationHandler();
    let alive = true;
    void (async () => {
      const prefs = await loadPushPrefs();
      if (!alive) return;
      setEnabled(prefs.enabled);
      enabledRef.current = prefs.enabled;
      const state = await getPushPermission();
      if (!alive) return;
      setPermission(state);
      if (prefs.enabled) await preparePushChannel();
    })();
    return () => {
      alive = false;
    };
  }, [supported]);

  // Background window = the period we may raise notifications for.
  useEffect(() => {
    if (!supported) return;
    const subscription = AppState.addEventListener('change', (next) => {
      const prev = appStateRef.current;
      appStateRef.current = next;
      if (prev === 'active' && next !== 'active') {
        // Snapshot what the user has already seen so only genuinely new messages notify.
        baselineRef.current = { ...unreadRef.current };
        return;
      }
      if (next === 'active' && prev !== 'active') {
        baselineRef.current = null;
        void dismissChatNotifications();
        void getPushPermission().then(setPermission);
      }
    });
    return () => subscription.remove();
  }, [supported]);

  // Compare the freshest unread snapshot against the baseline while in the background.
  useEffect(() => {
    if (!supported || !enabledRef.current) return;
    const appState = appStateRef.current;
    if (appState === 'active') return;
    const baseline = baselineRef.current;
    if (!baseline) return;
    const pending: { chat: LinkChatSummary; added: number }[] = [];
    for (const chat of chatsRef.current) {
      const unread = Math.max(0, unreadByChat[chat.id] ?? 0);
      const seen = Math.max(0, baseline[chat.id] ?? 0);
      if (unread > seen) pending.push({ chat, added: unread - seen });
    }
    if (pending.length === 0) return;
    for (const entry of pending) baseline[entry.chat.id] = unreadByChat[entry.chat.id] ?? 0;
    void notifyChats(pending);
  }, [unreadByChat, supported]);

  const toggle = useCallback(
    async (next: boolean): Promise<{ ok: boolean; error?: string }> => {
      if (!supported) return { ok: false, error: '当前平台不支持消息通知' };
      setBusy(true);
      try {
        if (next) {
          const state = await requestPushPermission();
          setPermission(state);
          await preparePushChannel();
          setEnabled(true);
          enabledRef.current = true;
          await savePushPrefs({ enabled: true });
          if (state !== 'granted') {
            return {
              ok: false,
              error:
                state === 'denied'
                  ? '系统没有授予通知权限，请在系统设置里允许 Unyra 发送通知'
                  : '通知权限申请被取消，稍后可在系统设置里开启',
            };
          }
          return { ok: true };
        }
        setEnabled(false);
        enabledRef.current = false;
        baselineRef.current = null;
        await savePushPrefs({ enabled: false });
        await dismissChatNotifications();
        return { ok: true };
      } finally {
        setBusy(false);
      }
    },
    [supported],
  );

  const openSystemSettings = useCallback(() => {
    void Linking.openSettings().catch(() => {});
  }, []);

  const refreshPermission = useCallback(() => {
    void syncPermission();
  }, [syncPermission]);

  // Re-read the OS permission whenever the app comes back (user may have flipped it in Settings).
  useEffect(() => {
    if (!supported) return;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') refreshPermission();
    });
    return () => subscription.remove();
  }, [supported, refreshPermission]);

  return { enabled, permission, supported, busy, toggle, openSystemSettings };
}