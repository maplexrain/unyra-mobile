/**
 * Secure persistence for the mobile link session. Tokens go into expo-secure-store on native
 * (Keychain / Android Keystore), with a localStorage fallback for Expo web testing.
 */
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import type { KnownDesktop, LinkPlatform, StoredSession } from './protocol';

const KEY_DEVICE_ID = 'unyra.link.deviceId';
const KEY_SESSION = 'unyra.link.session';
const KEY_KNOWN = 'unyra.link.knownDesktops';
const KEY_CHAT_READS = 'unyra.link.chatReads';
const KEY_CHAT_PREFS = 'unyra.link.chatPrefs';
const KEY_SELECTED_GOALS = 'unyra.link.selectedGoals';
const KEY_PUSH = 'unyra.link.pushPrefs';

export interface PushPrefs {
  /** Local chat notifications while the app is backgrounded. On by default, WeChat-style. */
  enabled: boolean;
}

async function getRaw(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function setRaw(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {}
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {}
}

async function deleteRaw(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch {}
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {}
}

function randomDeviceId(): string {
  const bytes = new Uint8Array(12);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return 'm_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getPlatform(): LinkPlatform {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'web') return 'web';
  return 'unknown';
}

export function getDeviceModel(): string | undefined {
  return Device.modelName || undefined;
}

export function getDeviceName(): string {
  const base = Device.deviceName || Device.modelName;
  if (base && base.trim()) return base.trim();
  if (Platform.OS === 'web') return 'Unyra Web';
  return Platform.OS === 'ios' ? 'iPhone' : 'Android 手机';
}

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await getRaw(KEY_DEVICE_ID);
  if (existing && /^[A-Za-z0-9_-]{8,80}$/.test(existing)) return existing;
  const next = randomDeviceId();
  await setRaw(KEY_DEVICE_ID, next);
  return next;
}

export async function loadSession(): Promise<StoredSession | null> {
  const raw = await getRaw(KEY_SESSION);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.token === 'string' &&
      typeof parsed.deviceId === 'string' &&
      typeof parsed.desktopId === 'string' &&
      typeof parsed.host === 'string' &&
      typeof parsed.port === 'number' &&
      typeof parsed.pairedAt === 'number'
    ) {
      return {
        token: parsed.token,
        deviceId: parsed.deviceId,
        desktopId: parsed.desktopId,
        desktopName: parsed.desktopName || 'Unyra 电脑',
        desktopVersion: parsed.desktopVersion || '',
        host: parsed.host,
        port: parsed.port,
        pairedAt: parsed.pairedAt,
      };
    }
  } catch {}
  return null;
}

export async function saveSession(session: StoredSession): Promise<void> {
  await setRaw(KEY_SESSION, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  await deleteRaw(KEY_SESSION);
}

export async function loadKnownDesktops(): Promise<KnownDesktop[]> {
  const raw = await getRaw(KEY_KNOWN);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Partial<KnownDesktop>[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is KnownDesktop =>
        !!d &&
        typeof d.serverId === 'string' &&
        typeof d.host === 'string' &&
        typeof d.port === 'number',
    );
  } catch {
    return [];
  }
}

export async function saveKnownDesktops(desktops: KnownDesktop[]): Promise<void> {
  await setRaw(KEY_KNOWN, JSON.stringify(desktops.slice(0, 10)));
}

/** Local read cursors for chat unread badges: chatId -> last seen messageCount */
export async function loadChatReadCounts(): Promise<Record<string, number>> {
  const raw = await getRaw(KEY_CHAT_READS);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        out[id] = Math.floor(value);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function saveChatReadCounts(counts: Record<string, number>): Promise<void> {
  await setRaw(KEY_CHAT_READS, JSON.stringify(counts));
}

export interface ChatPrefs {
  pinned: string[];
  forcedUnread: string[];
}

/** Local chat list preferences (pinned chats + manually marked unread). */
export async function loadChatPrefs(): Promise<ChatPrefs> {
  const raw = await getRaw(KEY_CHAT_PREFS);
  if (!raw) return { pinned: [], forcedUnread: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<ChatPrefs>;
    const clean = (list: unknown): string[] =>
      Array.isArray(list) ? Array.from(new Set(list.filter((x): x is string => typeof x === 'string' && x.length > 0))) : [];
    return { pinned: clean(parsed.pinned), forcedUnread: clean(parsed.forcedUnread) };
  } catch {
    return { pinned: [], forcedUnread: [] };
  }
}

export async function saveChatPrefs(prefs: ChatPrefs): Promise<void> {
  await setRaw(KEY_CHAT_PREFS, JSON.stringify(prefs));
}

/** Last selected mobile sync target for a given desktop. */
export async function loadSelectedGoal(desktopId: string): Promise<string | null> {
  const raw = await getRaw(KEY_SELECTED_GOALS);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const value = parsed && typeof parsed === 'object' ? parsed[desktopId] : null;
    return typeof value === 'string' && value ? value : null;
  } catch {
    return null;
  }
}

export async function saveSelectedGoal(desktopId: string, goalId: string | null): Promise<void> {
  let map: Record<string, string> = {};
  const raw = await getRaw(KEY_SELECTED_GOALS);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [key, value] of Object.entries(parsed)) {
          if (typeof value === 'string' && value) map[key] = value;
        }
      }
    } catch {}
  }
  if (goalId) map[desktopId] = goalId;
  else delete map[desktopId];
  await setRaw(KEY_SELECTED_GOALS, JSON.stringify(map));
}

/** Chat push preference (local notifications while the app is in the background). */
export async function loadPushPrefs(): Promise<PushPrefs> {
  const raw = await getRaw(KEY_PUSH);
  if (!raw) return { enabled: true };
  try {
    const parsed = JSON.parse(raw) as Partial<PushPrefs>;
    return { enabled: parsed?.enabled !== false };
  } catch {
    return { enabled: true };
  }
}

export async function savePushPrefs(prefs: PushPrefs): Promise<void> {
  await setRaw(KEY_PUSH, JSON.stringify({ enabled: prefs.enabled !== false }));
}