/**
 * Local mobile chat cache: keeps the latest synced thread snapshot in memory and in AsyncStorage
 * so reopening a chat renders instantly and incremental polls can ask the desktop only for
 * messages newer than the newest cached timestamp.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LinkChatThread } from '../link/chatProtocol';

const KEY_PREFIX = 'unyra.link.threadCache.';
const MAX_CACHED_MESSAGES = 200;
const MAX_CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface CachedThread {
  savedAt: number;
  thread: LinkChatThread;
}

const memory = new Map<string, CachedThread>();
const signatures = new Map<string, string>();
const inflightLoads = new Map<string, Promise<CachedThread | null>>();

function cacheId(scopeKey: string, chatId: string): string {
  return `${scopeKey}|${chatId}`;
}

function storageKeyOf(id: string): string {
  return KEY_PREFIX + encodeURIComponent(id);
}

function sanitizeThread(thread: LinkChatThread): LinkChatThread {
  const messages = thread.messages.slice(-MAX_CACHED_MESSAGES);
  const trimmed = thread.messages.length > messages.length;
  return {
    chatId: thread.chatId,
    kind: thread.kind,
    title: thread.title,
    messages,
    running: false,
    updatedAt: thread.updatedAt,
    hasMore: trimmed ? true : thread.hasMore,
  };
}

function isValidThread(value: unknown): value is LinkChatThread {
  if (!value || typeof value !== 'object') return false;
  const t = value as Partial<LinkChatThread>;
  return (
    typeof t.chatId === 'string' &&
    (t.kind === 'group' || t.kind === 'private') &&
    typeof t.title === 'string' &&
    Array.isArray(t.messages) &&
    t.messages.every(
      (m) =>
        m &&
        typeof m === 'object' &&
        typeof (m as { id?: unknown }).id === 'string' &&
        typeof (m as { ts?: unknown }).ts === 'number',
    ) &&
    typeof t.updatedAt === 'number'
  );
}

/** Synchronous in-memory lookup used to paint the chat immediately on screen open. */
export function getCachedThread(scopeKey: string, chatId: string): CachedThread | null {
  if (!scopeKey) return null;
  const hit = memory.get(cacheId(scopeKey, chatId));
  if (!hit) return null;
  if (Date.now() - hit.savedAt > MAX_CACHE_AGE_MS) {
    memory.delete(cacheId(scopeKey, chatId));
    return null;
  }
  return hit;
}

/** Load a persisted cache entry when it is not in memory yet (cold app start). */
export async function loadCachedThread(scopeKey: string, chatId: string): Promise<CachedThread | null> {
  if (!scopeKey) return null;
  const mem = getCachedThread(scopeKey, chatId);
  if (mem) return mem;
  const id = cacheId(scopeKey, chatId);
  const inflight = inflightLoads.get(id);
  if (inflight) return inflight;
  const task = (async (): Promise<CachedThread | null> => {
    try {
      const raw = await AsyncStorage.getItem(storageKeyOf(id));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<CachedThread>;
      if (
        !parsed ||
        typeof parsed.savedAt !== 'number' ||
        Date.now() - parsed.savedAt > MAX_CACHE_AGE_MS ||
        !isValidThread(parsed.thread)
      ) {
        await AsyncStorage.removeItem(storageKeyOf(id));
        return null;
      }
      const entry: CachedThread = { savedAt: parsed.savedAt, thread: sanitizeThread(parsed.thread) };
      memory.set(id, entry);
      signatures.set(id, JSON.stringify(entry.thread));
      return entry;
    } catch {
      return null;
    }
  })().finally(() => {
    inflightLoads.delete(id);
  });
  inflightLoads.set(id, task);
  return task;
}

/** Persist a thread snapshot; skips identical snapshots so steady polling does not churn storage. */
export async function saveCachedThread(scopeKey: string, thread: LinkChatThread): Promise<void> {
  if (!scopeKey) return;
  const id = cacheId(scopeKey, thread.chatId);
  const sanitized = sanitizeThread(thread);
  const signature = JSON.stringify(sanitized);
  if (signatures.get(id) === signature) return;
  signatures.set(id, signature);
  const entry: CachedThread = { savedAt: Date.now(), thread: sanitized };
  memory.set(id, entry);
  try {
    await AsyncStorage.setItem(storageKeyOf(id), JSON.stringify(entry));
  } catch {}
}

export interface MessageCacheStats {
  entries: number;
  bytes: number;
}

export async function getMessageCacheStats(): Promise<MessageCacheStats> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(KEY_PREFIX));
    if (!keys.length) return { entries: 0, bytes: 0 };
    const pairs = await AsyncStorage.multiGet(keys);
    let bytes = 0;
    let entries = 0;
    for (const pair of pairs) {
      const value = pair[1];
      if (typeof value === 'string' && value.length > 0) {
        entries += 1;
        bytes += value.length;
      }
    }
    return { entries, bytes };
  } catch {
    return { entries: memory.size, bytes: 0 };
  }
}

/** Remove all locally cached chat threads (memory + persistent storage). */
export async function clearMessageCache(): Promise<void> {
  memory.clear();
  signatures.clear();
  inflightLoads.clear();
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(KEY_PREFIX));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch {}
}