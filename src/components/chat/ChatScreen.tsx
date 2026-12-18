import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Dimensions,
  FlatList,
  Keyboard,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { LinkClientState } from '../../link/client';
import { linkClient } from '../../link/client';
import {
  cancelAskAnswer,
  fetchChatThread,
  sendChatMessage,
  submitAskAnswer,
  type ChatAskAnswerPayload,
} from '../../link/chatClient';
import type {
  LinkChatFile,
  LinkChatMessage,
  LinkChatSummary,
  LinkChatThread,
  LinkChatUpload,
} from '../../link/chatProtocol';
import {
  formatMessageTime,
  shouldShowTime,
} from '../../chat/display';
import {
  getCachedThread,
  loadCachedThread,
  saveCachedThread,
} from '../../chat/messageCache';
import { colors } from '../../theme';
import {
  captureWithCamera,
  MAX_UPLOADS,
  MAX_UPLOAD_TOTAL_BYTES,
  pickDocuments,
  pickFromAlbum,
  type PendingUpload,
} from '../../chat/uploadPicker';
import { AttachmentTray } from './AttachmentTray';
import { CardStack } from './CardStack';
import { SenderAvatar } from './ChatAvatar';
import { PlusCircleIcon, SmileIcon } from './ComposerIcons';
import { ComposerPanelHost, type ComposerPanelKind } from './ComposerPanelHost';
import { MessageBubble, type BubbleMessage } from './MessageBubble';

interface PendingMessage {
  id: string;
  text: string;
  ts: number;
  status: 'sending' | 'sent' | 'failed';
  serverTs?: number;
  error?: string;
  files?: LinkChatFile[];
  uploads?: LinkChatUpload[];
}

function pendingMatchesMessage(p: PendingMessage, m: LinkChatMessage): boolean {
  if (m.sender !== 'user' || m.text.trim() !== p.text.trim()) return false;
  const expectsAttachment = Boolean(p.files?.length);
  if (expectsAttachment) {
    return (m.images?.length ?? 0) + (m.files?.length ?? 0) > 0;
  }
  return !(m.images?.length || m.files?.length);
}

interface RenderItem {
  key: string;
  message: BubbleMessage;
  /** Non-empty when this row is a stacked card deck of consecutive agent messages. */
  deck: BubbleMessage[];
  showTime: boolean;
  timeLabel: string;
  showAvatar: boolean;
  showName: boolean;
  tight: boolean;
}

const MAX_TEXT_LENGTH = 4000;
/** Telegram/WeChat-style dynamic loading: only render/fetch this many messages per page. */
const PAGE_SIZE = 40;

function mergeIncremental(prev: LinkChatThread | null, incoming: LinkChatThread): LinkChatThread {
  if (!prev || !prev.messages.length) return incoming;
  const hasMore = prev.hasMore ?? incoming.hasMore;
  if (!incoming.messages.length) return { ...incoming, messages: prev.messages, ...(hasMore !== undefined ? { hasMore } : {}) };
  const byId = new Map<string, LinkChatMessage>();
  for (const m of prev.messages) byId.set(m.id, m);
  for (const m of incoming.messages) byId.set(m.id, m);
  const merged = Array.from(byId.values()).sort((a, b) => a.ts - b.ts);
  return { ...incoming, messages: merged, ...(hasMore !== undefined ? { hasMore } : {}) };
}

function mergeOlder(prev: LinkChatThread, older: LinkChatThread): LinkChatThread {
  const byId = new Map<string, LinkChatMessage>();
  for (const m of older.messages) byId.set(m.id, m);
  for (const m of prev.messages) byId.set(m.id, m);
  const merged = Array.from(byId.values()).sort((a, b) => a.ts - b.ts);
  return { ...prev, messages: merged, hasMore: older.hasMore === true };
}

/** Id of the oldest message currently visible in the window, using the stored boundary id. */
function oldestVisibleIdOf(thread: LinkChatThread | null, startId: string | null): string | null {
  const all = thread?.messages ?? [];
  if (!all.length) return null;
  if (!startId) return all[0]!.id;
  const idx = all.findIndex((m) => m.id === startId);
  if (idx >= 0) return all[idx]!.id;
  return all[Math.max(0, all.length - PAGE_SIZE)]!.id;
}

function initialVisibleStartId(thread: LinkChatThread | null): string | null {
  if (!thread || thread.messages.length <= PAGE_SIZE) return null;
  return thread.messages[thread.messages.length - PAGE_SIZE]!.id;
}

function sameThread(a: LinkChatThread, b: LinkChatThread): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function ThinkingBubble({ chat }: { chat: LinkChatSummary }) {
  return (
    <View style={styles.thinkingRow}>
      <View style={styles.thinkingAvatar}>
        <SenderAvatar
          sender="agent"
          senderId={chat.roleId || chat.title}
          name={chat.title}
          avatarId={chat.avatarId}
          size={36}
        />
      </View>
      <View style={styles.thinkingBubble}>
        <ActivityIndicator size="small" color={colors.chatGreen} />
        <Text style={styles.thinkingText}>
          {chat.kind === 'group' ? '群成员正在思考…' : '正在思考…'}
        </Text>
      </View>
    </View>
  );
}

/**
 * Whether a keyboard event describes an IME that really occupies part of the screen.
 *
 * While `showSoftInputOnFocus={false}` a focused field keeps its caret without summoning a
 * keyboard: iOS implements that with an empty `inputView`, and UIKit may still report it as a
 * keyboard notification with a zero height. That is not an IME and must never pad or gate anything.
 */
function reportsRealKeyboard(event: KeyboardEvent | undefined): boolean {
  const height = event?.endCoordinates?.height ?? 0;
  return height > 0;
}

export function ChatScreen({
  chat,
  linkState,
  onBack,
  onSeen,
  userAvatar,
}: {
  chat: LinkChatSummary;
  linkState: LinkClientState;
  onBack: () => void;
  onSeen: (seenCount?: number) => void;
  userAvatar?: string | null;
}) {
  const session = linkState.session;
  const connected = Boolean(session && linkState.online);
  const sessionKey = session
    ? `${session.desktopId}|${session.host}:${session.port}|${session.token}`
    : '';

  // Paint from the in-memory thread cache immediately when available; persisted cache fills in cold start.
  const [initialCache] = useState(() => getCachedThread(sessionKey, chat.id));
  const [thread, setThread] = useState<LinkChatThread | null>(initialCache?.thread ?? null);
  const [visibleStartId, setVisibleStartId] = useState<string | null>(() =>
    initialVisibleStartId(initialCache?.thread ?? null),
  );
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const [initialLoading, setInitialLoading] = useState(!initialCache);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [input, setInput] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [panel, setPanel] = useState<ComposerPanelKind | null>(null);
  // Whether the soft keyboard currently occupies the bottom of the screen. Kept apart from `panel`
  // because opening a panel while the IME is up is a hand-off, not an instant switch: the IME has
  // to let go of the bottom area first, otherwise its inset lifts the freshly opened panel along
  // with the composer (the "menu rides up on top of the keyboard" bug).
  const [imeVisible, setImeVisible] = useState(false);
  // Bottom inset of the docked iOS keyboard. Managed here (instead of KeyboardAvoidingView) so that
  // a panel owning the bottom edge always means inset 0 — the KAV also caches inset values while
  // disabled (`enabled={false}` still writes its internal `_bottom`), which used to leave stale
  // padding behind after a panel session. Android resizes the window by itself, so this stays 0.
  const [kbInset, setKbInset] = useState(0);
  const [shownPanel, setShownPanel] = useState<ComposerPanelKind>('emoji');
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(null);
  const [picking, setPicking] = useState(false);

  const panelRef = useRef<ComposerPanelKind | null>(null);
  const imeVisibleRef = useRef(false);
  const kbInsetRef = useRef(0);
  // Focus hand-back for the caret: set when a panel blurs the field while an IME is on screen;
  // the focus is given back only once the IME has finished hiding (see `restoreCaret`).
  const restoreCaretRef = useRef(false);
  const lastFocusAtRef = useRef(0);
  const textInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const inputRef = useRef('');
  const uploadsRef = useRef<PendingUpload[]>([]);
  const selectionRef = useRef({ start: 0, end: 0 });
  const pickingRef = useRef(false);
  const mountedRef = useRef(true);
  const fetchingRef = useRef(false);
  const refreshQueuedRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const pendingRef = useRef<PendingMessage[]>([]);
  const sessionKeyRef = useRef(sessionKey);
  const localSeqRef = useRef(0);
  const onSeenRef = useRef(onSeen);
  const listRef = useRef<FlatList<RenderItem>>(null);
  const threadRef = useRef<LinkChatThread | null>(initialCache?.thread ?? null);
  const lastTsRef = useRef(
    initialCache?.thread.messages.length
      ? initialCache.thread.messages[initialCache.thread.messages.length - 1]!.ts
      : 0,
  );
  const atBottomRef = useRef(true);
  const initialBottomUntilRef = useRef(0);

  useEffect(() => {
    initialBottomUntilRef.current = Date.now() + 600;
  }, []);

  useEffect(() => {
    sessionKeyRef.current = sessionKey;
    onSeenRef.current = onSeen;
  }, [sessionKey, onSeen]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  // WeChat-style mutual exclusion: while an inline panel is open the soft keyboard never occupies
  // the bottom area. The primary guard is `showSoftInputOnFocus={panel === null}` on the TextInput,
  // which keeps the keyboard away even when the field itself holds focus (caret stays, emoji
  // insertion at any position keeps working). The keyboard tracking further down sequences the
  // IME → panel hand-off (blur, wait for the hide, then hand the caret back) and keeps the iOS
  // keyboard inset at 0 whenever a panel owns the bottom edge.

  // Cold start: hydrate from AsyncStorage cache before the first network response lands.
  useEffect(() => {
    let alive = true;
    if (!sessionKey || threadRef.current) return;
    void loadCachedThread(sessionKey, chat.id).then((cached) => {
      if (!alive || !cached || threadRef.current) return;
      threadRef.current = cached.thread;
      const last = cached.thread.messages[cached.thread.messages.length - 1];
      lastTsRef.current = last?.ts ?? 0;
      if (mountedRef.current) {
        setThread(cached.thread);
        setVisibleStartId(initialVisibleStartId(cached.thread));
        setInitialLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [sessionKey, chat.id]);

  const commitThread = useCallback(
    (next: LinkChatThread, persist: boolean) => {
      threadRef.current = next;
      const last = next.messages[next.messages.length - 1];
      lastTsRef.current = last?.ts ?? lastTsRef.current;
      if (mountedRef.current) setThread(next);
      if (persist) {
        const scope = sessionKeyRef.current;
        if (scope) void saveCachedThread(scope, next);
      }
    },
    [],
  );

  const updatePending = useCallback(
    (updater: (prev: PendingMessage[]) => PendingMessage[]) => {
      const next = updater(pendingRef.current);
      pendingRef.current = next;
      if (mountedRef.current) setPending(next);
    },
    [],
  );

  const loadThread = useCallback(async (): Promise<void> => {
    if (!sessionKey) return;
    if (fetchingRef.current) {
      refreshQueuedRef.current = true;
      return;
    }
    fetchingRef.current = true;
    try {
      // Cold start: wait for the persisted cache once so the first request can be incremental
      // (since = newest cached timestamp) instead of re-downloading already fetched history.
      if (!threadRef.current && sessionKey) {
        const cached = await loadCachedThread(sessionKey, chat.id);
        if (!mountedRef.current || sessionKeyRef.current !== sessionKey) return;
        if (cached && !threadRef.current) {
          threadRef.current = cached.thread;
          const last = cached.thread.messages[cached.thread.messages.length - 1];
          lastTsRef.current = last?.ts ?? 0;
          setThread(cached.thread);
          setVisibleStartId(initialVisibleStartId(cached.thread));
          setInitialLoading(false);
        }
      }
      do {
        refreshQueuedRef.current = false;
        const since = lastTsRef.current > 0 ? lastTsRef.current : undefined;
        // No cached thread yet → first request is a paged latest window; otherwise incremental since.
        const result = await fetchChatThread(chat.id, { ...(since ? { sinceTs: since } : {}), limit: PAGE_SIZE });
        if (!mountedRef.current || sessionKeyRef.current !== sessionKey) return;
        if (!result.ok || !result.data) {
          setError(result.error || '同步消息失败');
          setInitialLoading(false);
          break;
        }
        const incoming = result.data.thread;
        const prev = threadRef.current;
        const merged = mergeIncremental(prev, incoming);
        const finalThread = prev && sameThread(prev, merged) ? prev : merged;
        if (finalThread !== prev) commitThread(finalThread, true);
        setError(null);
        setInitialLoading(false);
        updatePending((items) => {
          return items.filter((item) => {
            if (item.status === 'sending') return true;
            const referenceTs = item.serverTs ?? item.ts;
            const matched = finalThread.messages.some(
              (m) =>
                pendingMatchesMessage(item, m) &&
                Math.abs(m.ts - referenceTs) <= 5000,
            );
            if (matched) return false;
            return Date.now() - item.ts < 15000;
          });
        });
        onSeenRef.current(finalThread.messages.length);
      } while (refreshQueuedRef.current && mountedRef.current);
    } finally {
      fetchingRef.current = false;
    }
  }, [chat.id, sessionKey, commitThread, updatePending]);

  // Poll the active thread every 1.5s while the desktop is online.
  useEffect(() => {
    if (!sessionKey || !connected) return;
    void loadThread();
    const timer = setInterval(() => {
      const current = linkClient.getState();
      if (current.session && current.online) void loadThread();
    }, 1500);
    return () => clearInterval(timer);
  }, [sessionKey, connected, loadThread]);

  // Only the newest window is rendered; older loaded messages stay in threadRef/cache and are
  // revealed page by page, and page before the server's oldest message is fetched on demand.
  const visibleMessages = useMemo<LinkChatMessage[]>(() => {
    const all = thread?.messages ?? [];
    if (!visibleStartId) return all;
    const idx = all.findIndex((m) => m.id === visibleStartId);
    if (idx >= 0) return all.slice(idx);
    return all.slice(-PAGE_SIZE);
  }, [thread?.messages, visibleStartId]);

  const localOlderIndex = useMemo(() => {
    const all = thread?.messages ?? [];
    const oldest = visibleMessages[0]?.id;
    if (!oldest) return all.length > 0 ? 0 : -1;
    return all.findIndex((m) => m.id === oldest);
  }, [thread?.messages, visibleMessages]);
  const hasOlder = Boolean(thread?.hasMore) || localOlderIndex > 0;

  const loadOlder = useCallback(async (): Promise<void> => {
    if (!sessionKey || loadingOlderRef.current) return;
    const current = threadRef.current;
    if (!current || !current.messages.length) return;
    const oldestId = oldestVisibleIdOf(current, visibleStartId);
    if (!oldestId) return;
    const idx = current.messages.findIndex((m) => m.id === oldestId);
    if (idx > 0) {
      // Older messages are already in memory/cache — reveal the previous page without a round trip.
      const nextIdx = Math.max(0, idx - PAGE_SIZE);
      setVisibleStartId(current.messages[nextIdx]!.id);
      setOlderError(null);
      return;
    }
    if (!current.hasMore) return;
    loadingOlderRef.current = true;
    if (mountedRef.current) setLoadingOlder(true);
    try {
      const result = await fetchChatThread(chat.id, { beforeId: oldestId, limit: PAGE_SIZE });
      if (!mountedRef.current || sessionKeyRef.current !== sessionKey) return;
      if (!result.ok || !result.data) {
        setOlderError(result.error || '加载更早消息失败');
        return;
      }
      const older = result.data.thread;
      const prev = threadRef.current;
      if (!prev) return;
      if (!older.messages.length) {
        commitThread({ ...prev, hasMore: false }, true);
        return;
      }
      const merged = mergeOlder(prev, older);
      commitThread(merged, true);
      setVisibleStartId(older.messages[0]!.id);
      setOlderError(null);
    } finally {
      loadingOlderRef.current = false;
      if (mountedRef.current) setLoadingOlder(false);
    }
  }, [chat.id, commitThread, sessionKey, visibleStartId]);

  const deliverPending = useCallback(
    async (id: string, text: string, attachments?: LinkChatUpload[]) => {
      const result = await sendChatMessage(chat.id, text, {
        ...(chat.roleId ? { roleId: chat.roleId } : {}),
        goalId: chat.goalId,
        ...(attachments?.length ? { uploads: attachments } : {}),
      });
      if (!mountedRef.current) return;
      if (result.ok && result.data) {
        const serverTs = result.data.ts;
        updatePending((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, status: 'sent', serverTs } : item,
          ),
        );
        void loadThread();
      } else {
        const message = result.error || '发送失败';
        updatePending((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, status: 'failed', error: message } : item,
          ),
        );
      }
    },
    [chat.id, chat.roleId, chat.goalId, loadThread, updatePending],
  );

  const sendText = useCallback(
    (raw: string, attach: PendingUpload[] = []) => {
      const text = raw.trim();
      if (!text && !attach.length) return;
      const current = linkClient.getState();
      if (!current.session || !current.online) {
        setSendError('未连接电脑，暂时无法发送消息');
        return;
      }
      if (text.length > MAX_TEXT_LENGTH) {
        setSendError(`消息太长了（最多 ${MAX_TEXT_LENGTH} 字）`);
        return;
      }
      setSendError(null);
      const uploadPayload: LinkChatUpload[] | undefined = attach.length
        ? attach.map((u) => ({ name: u.name, mime: u.mime, size: u.size, base64: u.base64 }))
        : undefined;
      const pendingFiles: LinkChatFile[] | undefined = attach.length
        ? attach.map((u) => ({ name: u.name, bytes: u.size, ...(u.mime.startsWith('image/') ? { binary: true } : {}) }))
        : undefined;
      const id = `local-${Date.now()}-${++localSeqRef.current}`;
      const entry: PendingMessage = {
        id,
        text,
        ts: Date.now(),
        status: 'sending',
        ...(pendingFiles ? { files: pendingFiles } : {}),
        ...(uploadPayload ? { uploads: uploadPayload } : {}),
      };
      updatePending((prev) => [...prev, entry]);
      void deliverPending(id, text, uploadPayload);
    },
    [deliverPending, updatePending],
  );

  const handleSuggestion = useCallback(
    (text: string) => {
      sendText(text);
    },
    [sendText],
  );

  const retryPending = useCallback(
    (localId: string) => {
      const item = pendingRef.current.find((p) => p.id === localId);
      if (!item) return;
      const current = linkClient.getState();
      if (!current.session || !current.online) {
        setSendError('未连接电脑，暂时无法发送消息');
        return;
      }
      setSendError(null);
      updatePending((prev) =>
        prev.map((p) =>
          p.id === localId ? { ...p, status: 'sending', error: undefined } : p,
        ),
      );
      void deliverPending(localId, item.text, item.uploads);
    },
    [deliverPending, updatePending],
  );

  const removeUpload = useCallback((uploadId: string) => {
    const next = uploadsRef.current.filter((item) => item.id !== uploadId);
    uploadsRef.current = next;
    if (mountedRef.current) setUploads(next);
  }, []);

  const handleSend = useCallback(() => {
    const text = inputRef.current;
    const attach = uploadsRef.current;
    if (!text.trim() && !attach.length) return;
    const current = linkClient.getState();
    if (!current.session || !current.online) {
      setSendError('未连接电脑，暂时无法发送消息');
      return;
    }
    inputRef.current = '';
    selectionRef.current = { start: 0, end: 0 };
    uploadsRef.current = [];
    setInput('');
    setUploads([]);
    setSelection(null);
    panelRef.current = null;
    setPanel(null);
    sendText(text, attach);
  }, [sendText]);

  const displayMessages = useMemo<BubbleMessage[]>(() => {
    const server = visibleMessages;
    // Keep server message object identity stable so memoized bubbles/cards skip unnecessary renders.
    const items: BubbleMessage[] = [...server];
    for (const p of pending) {
      const referenceTs = p.serverTs ?? p.ts;
      const matched =
        p.status !== 'sending' &&
        server.some(
          (m) =>
            pendingMatchesMessage(p, m) &&
            Math.abs(m.ts - referenceTs) <= 5000,
        );
      if (matched && p.status === 'sent') continue;
      items.push({
        id: p.id,
        sender: 'user',
        senderId: 'user',
        senderName: '我',
        ts: p.ts,
        kind: 'text',
        text: p.text,
        ...(p.files?.length ? { files: p.files } : {}),
        localId: p.id,
        ...(p.status === 'failed'
          ? { localStatus: 'failed' as const, ...(p.error ? { localError: p.error } : {}) }
          : p.status === 'sending'
            ? { localStatus: 'sending' as const }
            : {}),
      });
    }
    return items.sort((a, b) => a.ts - b.ts);
  }, [visibleMessages, pending]);

  const patchAskLocally = useCallback(
    (askId: string, patch: Partial<NonNullable<LinkChatMessage['ask']>>) => {
      const current = threadRef.current;
      if (!current) return;
      let touched = false;
      const messages = current.messages.map((m) => {
        if (!m.ask || m.ask.id !== askId) return m;
        touched = true;
        return { ...m, ask: { ...m.ask, ...patch } };
      });
      if (!touched) return;
      commitThread({ ...current, messages }, false);
    },
    [commitThread],
  );

  const handleAskSubmit = useCallback(
    async (askId: string, answers: ChatAskAnswerPayload[]): Promise<{ ok: boolean; error?: string }> => {
      const result = await submitAskAnswer(askId, answers);
      if (!result.ok) return { ok: false, error: result.error || '提交失败' };
      // Reflect the answer right away in the mobile bubble (desktop waiter already resolved by the
      // HTTP call above); a background incremental sync refreshes the authoritative thread.
      patchAskLocally(askId, {
        status: 'answered',
        answers: answers as unknown as NonNullable<LinkChatMessage['ask']>['answers'],
        settledAt: Date.now(),
      });
      setTimeout(() => {
        if (mountedRef.current) void loadThread();
      }, 160);
      return { ok: true };
    },
    [loadThread, patchAskLocally],
  );

  const handleAskCancel = useCallback(
    async (askId: string): Promise<{ ok: boolean; error?: string }> => {
      const result = await cancelAskAnswer(askId);
      if (!result.ok) return { ok: false, error: result.error || '操作失败' };
      patchAskLocally(askId, { status: 'cancelled', settledAt: Date.now() });
      setTimeout(() => {
        if (mountedRef.current) void loadThread();
      }, 160);
      return { ok: true };
    },
    [loadThread, patchAskLocally],
  );

  const renderItems = useMemo<RenderItem[]>(() => {
    const list: RenderItem[] = [];
    const msgs = displayMessages;
    const sameAgentCluster = (a: BubbleMessage, b: BubbleMessage): boolean =>
      a.sender === 'agent' &&
      b.sender === 'agent' &&
      !a.streaming &&
      !b.streaming &&
      a.senderId === b.senderId &&
      b.ts >= a.ts &&
      b.ts - a.ts <= 2 * 60 * 1000;

    const newSenderAfter = (index: number): boolean => {
      const msg = msgs[index]!;
      const prev = msgs[index - 1];
      return (
        !prev ||
        prev.sender !== msg.sender ||
        (msg.sender === 'agent' && prev.senderId !== msg.senderId) ||
        msg.ts - prev.ts > 2 * 60 * 1000
      );
    };

    let i = 0;
    while (i < msgs.length) {
      const msg = msgs[i]!;
      let end = i;
      if (msg.sender === 'agent' && !msg.streaming) {
        while (end + 1 < msgs.length && sameAgentCluster(msgs[end]!, msgs[end + 1]!)) {
          end++;
        }
      }
      const prev = msgs[i - 1];
      const showTime = prev ? shouldShowTime(prev.ts, msg.ts) : true;
      const newSender = newSenderAfter(i);
      if (end > i) {
        const deck = msgs.slice(i, end + 1);
        const first = deck[0]!;
        const last = deck[deck.length - 1]!;
        list.push({
          key: `deck:${first.id}-${last.id}-${deck.length}`,
          message: first,
          deck,
          showTime,
          timeLabel: showTime ? formatMessageTime(first.ts) : '',
          showAvatar: newSender,
          showName: chat.kind === 'group' && newSender,
          tight: false,
        });
      } else {
        const next = msgs[i + 1];
        const nextSameSender = Boolean(
          next &&
            next.sender === msg.sender &&
            (msg.sender !== 'agent' || next.senderId === msg.senderId) &&
            next.ts - msg.ts <= 2 * 60 * 1000,
        );
        list.push({
          key: msg.id,
          message: msg,
          deck: [],
          showTime,
          timeLabel: showTime ? formatMessageTime(msg.ts) : '',
          showAvatar: msg.sender !== 'system' && newSender,
          showName: chat.kind === 'group' && msg.sender === 'agent' && newSender,
          tight: nextSameSender,
        });
      }
      i = end + 1;
    }
    return list;
  }, [displayMessages, chat.kind]);

  const streamingText = thread?.streamingText?.trim() ?? '';
  const running = Boolean(thread?.running);
  const hasLiveBubble = running || Boolean(streamingText);

  const streamingMessage = useMemo<BubbleMessage | null>(() => {
    if (!streamingText) return null;
    return {
      id: 'streaming-bubble',
      sender: 'agent',
      senderId: chat.roleId || 'agent',
      senderName: chat.title,
      ...(chat.roleId ? { roleId: chat.roleId } : {}),
      ...(chat.avatarId ? { avatarId: chat.avatarId } : {}),
      ts: thread?.updatedAt || 0,
      kind: 'text',
      text: streamingText,
      streaming: true,
    };
  }, [streamingText, chat.roleId, chat.avatarId, chat.title, thread?.updatedAt]);

  const scrollToBottom = useCallback((animated: boolean) => {
    listRef.current?.scrollToEnd({ animated });
  }, []);

  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      if (Date.now() < initialBottomUntilRef.current || atBottomRef.current) {
        scrollToBottom(false);
      }
    }, 60);
    return () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
    };
  }, [renderItems.length, streamingText, running, scrollToBottom]);

  const handleListScroll = useCallback(
    (event: {
      nativeEvent: {
        contentOffset: { y: number };
        contentSize: { height: number };
        layoutMeasurement: { height: number };
      };
    }) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const distanceFromBottom =
        contentSize.height - (contentOffset.y + layoutMeasurement.height);
      atBottomRef.current = distanceFromBottom < 48;
      // WeChat/Telegram-style: reaching the top triggers loading/revealing the previous page.
      if (contentOffset.y <= 120 && hasOlder && !loadingOlderRef.current) {
        void loadOlder();
      }
    },
    [hasOlder, loadOlder],
  );

  const handleContentSizeChange = useCallback(() => {
    // Opening a message list always lands at the newest message; later growth only follows when
    // the user is already near the bottom.
    if (Date.now() < initialBottomUntilRef.current || atBottomRef.current) {
      scrollToBottom(false);
    }
  }, [scrollToBottom]);

  const handleInputChange = useCallback(
    (text: string) => {
      inputRef.current = text;
      setInput(text);
      if (sendError) setSendError(null);
    },
    [sendError],
  );

  const handleSelectionChange = useCallback(
    (event: { nativeEvent: { selection: { start: number; end: number } } }) => {
      const next = event.nativeEvent.selection;
      selectionRef.current = next;
      if (panel === 'emoji') setSelection(next);
    },
    [panel],
  );

  const insertAtCursor = useCallback((snippet: string) => {
    const prev = inputRef.current;
    const rawStart = Math.max(0, Math.min(prev.length, selectionRef.current.start));
    const rawEnd = Math.max(0, Math.min(prev.length, selectionRef.current.end));
    const start = Math.min(rawStart, rawEnd);
    const end = Math.max(rawStart, rawEnd);
    const next = prev.slice(0, start) + snippet + prev.slice(end);
    if (next.length > MAX_TEXT_LENGTH) return;
    const caret = start + snippet.length;
    const clamped = { start: caret, end: caret };
    inputRef.current = next;
    selectionRef.current = clamped;
    setInput(next);
    setSelection(clamped);
    setSendError(null);
  }, []);

  const focusInputSoon = useCallback(() => {
    // Blur → focus is deliberate: after a panel closes `showSoftInputOnFocus` flips back to true,
    // but a field that kept focus would stay keyboard-less. A fresh focus cycle re-summons the IME.
    requestAnimationFrame(() => {
      if (!mountedRef.current) return;
      const input = textInputRef.current;
      if (!input) return;
      input.blur();
      requestAnimationFrame(() => {
        if (mountedRef.current) textInputRef.current?.focus();
      });
    });
  }, []);

  const blurInput = useCallback(() => {
    const input = textInputRef.current;
    if (input) input.blur();
    else Keyboard.dismiss();
  }, []);

  /*
   * WeChat-style keyboard ↔ panel hand-off.
   *
   * `showSoftInputOnFocus={panel === null}` is the guard that keeps the IME away while a panel is
   * open, but it has two timing properties that make a naive `blur(); rAF(focus)` loop fail:
   *
   *  1. The prop only reaches the native view when React commits. Focusing before that (inside the
   *     press handler, or a rAF later while the commit is still in flight) lets Android's
   *     `requestFocusProgrammatically` / iOS's `becomeFirstResponder` summon a real keyboard again.
   *  2. Retracting an IME that is already on screen is asynchronous. Refocusing while it is still
   *     animating away cancels the dismissal — no `keyboardDidHide` ever fires.
   *
   * The combination used to deadlock the hand-off: the keyboard never left, the panel stayed gated
   * shut (`panelExpanded` waits for the hide), and every stray `keyboardDidShow` re-ran the same
   * blur/focus race.
   *
   * So the hand-off is split in two: blur now, and give the caret back only after the hide event
   * has landed (`restoreCaret`, called from `keyboardDidHide` / the safety valve) — by then the
   * native view has long received `showSoftInputOnFocus=false`, so the focus brings the blinking
   * caret back without any keyboard.
   */
  const restoreCaret = useCallback(() => {
    if (!restoreCaretRef.current) return;
    restoreCaretRef.current = false;
    if (panelRef.current === null) return;
    requestAnimationFrame(() => {
      if (!mountedRef.current || panelRef.current === null) return;
      const input = textInputRef.current;
      if (!input) return;
      lastFocusAtRef.current = Date.now();
      input.focus();
    });
  }, []);

  // iOS keyboard inset: only a docked keyboard (reaching the bottom edge of the window) pads the
  // composer, and only while no panel owns the bottom edge.
  const setInsetSmooth = useCallback((next: number, event?: KeyboardEvent) => {
    if (kbInsetRef.current === next) return;
    const duration = Number(event?.duration) || 0;
    if (duration > 0) {
      const easing = event?.easing;
      const ms = Math.max(duration, 10);
      LayoutAnimation.configureNext({
        duration: ms,
        update: {
          duration: ms,
          type: (easing && LayoutAnimation.Types[easing]) || 'keyboard',
        },
      });
    }
    kbInsetRef.current = next;
    setKbInset(next);
  }, []);

  const onKeyboardShow = useCallback(
    (event: KeyboardEvent) => {
      if (!reportsRealKeyboard(event)) return;
      if (panelRef.current !== null) {
        // An IME is on screen while a panel owns the bottom area. Either the previous hide is
        // still in flight (Android re-emits didShow for every inset change while the IME is
        // visible) or this IME ignored `showSoftInputOnFocus` and popped up over the panel.
        // Retract it; if it appeared right after we handed the caret back, stop handing the caret
        // back for this panel — otherwise focus and the IME would keep re-summoning each other.
        if (Date.now() - lastFocusAtRef.current < 800) restoreCaretRef.current = false;
        blurInput();
        return;
      }
      imeVisibleRef.current = true;
      setImeVisible(true);
    },
    [blurInput],
  );

  const onKeyboardHide = useCallback(
    (event?: KeyboardEvent) => {
      imeVisibleRef.current = false;
      if (panelRef.current !== null) setImeVisible(false);
      setInsetSmooth(0, event);
    },
    [setInsetSmooth],
  );

  const onKeyboardDidHide = useCallback(
    (event: KeyboardEvent) => {
      onKeyboardHide(event);
      restoreCaret();
    },
    [onKeyboardHide, restoreCaret],
  );

  const onIosKeyboardWillShow = useCallback(
    (event: KeyboardEvent) => {
      if (!reportsRealKeyboard(event)) return;
      onKeyboardShow(event);
      if (panelRef.current !== null) return; // a panel owns the bottom edge: never pad
      const win = Dimensions.get('window').height;
      const { screenY } = event.endCoordinates;
      // A docked IME starts inside the window and reaches its bottom edge. Anything else
      // (zero-origin caret notifications, floating/undocked keyboards) must not pad the composer.
      if (screenY <= 0 || screenY >= win) return;
      const overlap = Math.round(win - screenY);
      if (overlap <= 0 || overlap > win * 0.75) return;
      setInsetSmooth(overlap, event);
    },
    [onKeyboardShow, setInsetSmooth],
  );

  useEffect(() => {
    // iOS reports the will* events, which fire as the IME animation starts — the inset collapses
    // and the panel rises in the same frame, so keyboard and panel trade places on the bottom
    // edge. The caret is handed back on didHide (hide finished, prop long applied).
    // Android only emits the did* pair, so there the panel opens once the IME is fully gone.
    const subs =
      Platform.OS === 'ios'
        ? [
            Keyboard.addListener('keyboardWillShow', onIosKeyboardWillShow),
            Keyboard.addListener('keyboardWillHide', onKeyboardHide),
            Keyboard.addListener('keyboardDidHide', onKeyboardDidHide),
          ]
        : [
            Keyboard.addListener('keyboardDidShow', onKeyboardShow),
            Keyboard.addListener('keyboardDidHide', onKeyboardDidHide),
          ];
    return () => {
      for (const sub of subs) sub.remove();
    };
  }, [onIosKeyboardWillShow, onKeyboardShow, onKeyboardHide, onKeyboardDidHide]);

  const openPanel = useCallback(
    (next: ComposerPanelKind) => {
      panelRef.current = next;
      setShownPanel(next);
      setPanel(next);
      // Hand-off: while the IME is on screen the panel stays collapsed (`panelExpanded`) and only
      // `blur()` is issued, which is what makes the IME retract. Focus is NOT put back here: that
      // race re-summons the IME before `showSoftInputOnFocus=false` is committed and the panel
      // would never open. `restoreCaret` hands focus back on `keyboardDidHide` instead.
      const imeUp = imeVisibleRef.current;
      restoreCaretRef.current = imeUp;
      setImeVisible(imeUp);
      // Always blur: with no IME up this is a no-op unless the field holds the caret-only focus,
      // in which case the `[panel]` effect below hands focus straight back after the commit. If
      // an IME was up (even if our tracking somehow missed it) this is what retracts it.
      blurInput();
    },
    [blurInput],
  );

  // Opening a panel while no IME is on screen: this effect runs after the commit that set
  // `showSoftInputOnFocus=false`, so a focus issued here is ordered after the native prop update
  // and gives the field the blinking caret without summoning a keyboard.
  useEffect(() => {
    if (panel === null) return;
    if (restoreCaretRef.current || imeVisibleRef.current) return;
    const input = textInputRef.current;
    if (!input) return;
    lastFocusAtRef.current = Date.now();
    input.focus();
  }, [panel]);

  // Safety valve: if the hide event never lands (IME refused to retract, or events were missed
  // while the app was backgrounded), the panel must not stay wedged shut forever — release the
  // gate, drop any stale inset and hand the caret back.
  useEffect(() => {
    if (panel === null) return;
    const timer = setTimeout(() => {
      if (panelRef.current === null) return;
      if (imeVisibleRef.current) {
        imeVisibleRef.current = false;
        setImeVisible(false);
        setInsetSmooth(0);
      }
      restoreCaret();
    }, 1200);
    return () => clearTimeout(timer);
  }, [panel, restoreCaret, setInsetSmooth]);

  const closePanelState = useCallback(() => {
    panelRef.current = null;
    setPanel(null);
    setSelection(null);
  }, []);

  const toggleEmojiPanel = useCallback(() => {
    if (panelRef.current === 'emoji') {
      closePanelState();
      focusInputSoon();
      return;
    }
    const len = inputRef.current.length;
    const rawStart = Math.max(0, Math.min(len, selectionRef.current.start));
    const rawEnd = Math.max(0, Math.min(len, selectionRef.current.end));
    const clamped = { start: Math.min(rawStart, rawEnd), end: Math.max(rawStart, rawEnd) };
    selectionRef.current = clamped;
    setSelection(clamped);
    openPanel('emoji');
  }, [closePanelState, focusInputSoon, openPanel]);

  const togglePlusPanel = useCallback(() => {
    if (panelRef.current === 'plus') {
      closePanelState();
      return;
    }
    setSelection(null);
    openPanel('plus');
  }, [closePanelState, openPanel]);

  const handleEmojiCollapse = useCallback(() => {
    closePanelState();
    focusInputSoon();
  }, [closePanelState, focusInputSoon]);

  const addPickedUploads = useCallback((items: PendingUpload[], warning?: string) => {
    if (!items.length) return;
    const next = [...uploadsRef.current, ...items].slice(0, MAX_UPLOADS);
    uploadsRef.current = next;
    if (mountedRef.current) {
      setUploads(next);
      setSendError(warning ?? null);
      panelRef.current = null;
      setPanel(null);
    }
  }, []);

  const runPick = useCallback(
    async (source: 'album' | 'camera' | 'file') => {
      if (pickingRef.current) return;
      const current = uploadsRef.current;
      const remainingCount = MAX_UPLOADS - current.length;
      if (remainingCount <= 0) {
        setSendError(`最多添加 ${MAX_UPLOADS} 个附件`);
        return;
      }
      const usedBytes = current.reduce((sum, item) => sum + item.size, 0);
      const opts = { remainingCount, remainingBytes: Math.max(0, MAX_UPLOAD_TOTAL_BYTES - usedBytes) };
      pickingRef.current = true;
      setPicking(true);
      setSendError(null);
      const res =
        source === 'album'
          ? await pickFromAlbum(opts)
          : source === 'camera'
            ? await captureWithCamera(opts)
            : await pickDocuments(opts);
      pickingRef.current = false;
      if (!mountedRef.current) return;
      setPicking(false);
      if (res.items.length) addPickedUploads(res.items, res.error);
      else if (res.error) setSendError(res.error);
    },
    [addPickedUploads],
  );

  const handlePickAlbum = useCallback(() => {
    void runPick('album');
  }, [runPick]);
  const handlePickCamera = useCallback(() => {
    void runPick('camera');
  }, [runPick]);
  const handlePickFile = useCallback(() => {
    void runPick('file');
  }, [runPick]);

  const subtitle = running
    ? chat.kind === 'group'
      ? `群聊 · ${chat.memberCount ?? 0} 位成员 · 正在运行`
      : '对方正在思考…'
    : chat.kind === 'group'
      ? `群聊 · ${chat.memberCount ?? 0} 位成员`
      : `私聊 · ${chat.goalTitle || 'Agent'}`;

  const placeholder = !connected
    ? '未连接电脑，暂不可发送'
    : chat.kind === 'group'
      ? '发消息… 可用 @名字 + 空格 点名成员'
      : '发消息…';

  const hasInput = input.length > 0 || uploads.length > 0;
  const canSend = connected && (input.trim().length > 0 || uploads.length > 0);
  // The panel takes over the bottom area only after the IME has let go of it.
  const panelExpanded = panel !== null && !imeVisible;

  return (
    // `kbInset` is driven by our own keyboard tracking (iOS only) instead of KeyboardAvoidingView:
    // it can only be non-zero while no panel is open, so the IME inset can never lift an open
    // panel or leave stale padding behind after the hand-off.
    <View style={[styles.flex, kbInset > 0 ? { paddingBottom: kbInset } : null]}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable
            onPress={onBack}
            style={styles.backButton}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="返回消息列表"
          >
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.title} numberOfLines={1}>
              {chat.title}
            </Text>
            <Text style={[styles.subtitle, running && styles.subtitleRunning]} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        {!connected ? (
          <View style={styles.warnBar}>
            <Text style={styles.warnBarText}>
              {session
                ? '未连接电脑，正在尝试重新连接…聊天记录可能不是最新'
                : '已与电脑断开连接，请返回列表并前往「我的 › 设置」重新配对'}
            </Text>
          </View>
        ) : error ? (
          <View style={styles.errorBar}>
            <Text style={styles.errorBarText} numberOfLines={2}>
              同步失败：{error}
            </Text>
          </View>
        ) : null}

        {initialLoading && connected ? (
          <View style={styles.center}>
            <ActivityIndicator size="small" color={colors.chatGreen} />
            <Text style={styles.centerText}>正在加载聊天记录…</Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            style={styles.list}
            contentContainerStyle={[
              styles.listContent,
              renderItems.length === 0 && !hasLiveBubble && styles.listContentEmpty,
            ]}
            data={renderItems}
            keyExtractor={(item) => item.key}
            keyboardShouldPersistTaps="handled"
            onLayout={() => {
              if (Date.now() < initialBottomUntilRef.current) scrollToBottom(false);
            }}
            onContentSizeChange={handleContentSizeChange}
            onScroll={handleListScroll}
            scrollEventThrottle={16}
            maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
            ListHeaderComponent={
              renderItems.length > 0 ? (
                <View style={styles.olderWrap}>
                  {loadingOlder ? (
                    <View style={styles.olderRow}>
                      <ActivityIndicator size="small" color={colors.muted} />
                      <Text style={styles.olderHint}>正在加载更早消息…</Text>
                    </View>
                  ) : olderError ? (
                    <Pressable onPress={() => void loadOlder()} hitSlop={8}>
                      <Text style={styles.olderErrorText}>加载更早消息失败，点击重试</Text>
                    </Pressable>
                  ) : hasOlder ? (
                    <Pressable onPress={() => void loadOlder()} hitSlop={8}>
                      <Text style={styles.olderHint}>上滑或点击加载更早消息</Text>
                    </Pressable>
                  ) : (
                    <Text style={styles.olderEnd}>没有更多消息了</Text>
                  )}
                </View>
              ) : undefined
            }
            renderItem={({ item }) => (
              <View>
                {item.showTime ? (
                  <View style={styles.timeRow}>
                    <Text style={styles.timeLabel}>{item.timeLabel}</Text>
                  </View>
                ) : null}
                {item.deck.length > 1 ? (
                  <CardStack
                    messages={item.deck}
                    isGroup={chat.kind === 'group'}
                    showAvatar={item.showAvatar}
                    showName={item.showName}
                    avatarId={chat.avatarId}
                    interactive={connected}
                    onSuggestion={handleSuggestion}
                    onAskSubmit={connected ? handleAskSubmit : undefined}
                    onAskCancel={connected ? handleAskCancel : undefined}
                    onRetry={retryPending}
                  />
                ) : (
                  <MessageBubble
                    message={item.message}
                    isGroup={chat.kind === 'group'}
                    showAvatar={item.showAvatar}
                    showName={item.showName}
                    tight={item.tight}
                    interactive={connected}
                    avatarId={chat.avatarId}
                    userAvatarSrc={userAvatar}
                    onSuggestion={handleSuggestion}
                    onAskSubmit={connected ? handleAskSubmit : undefined}
                    onAskCancel={connected ? handleAskCancel : undefined}
                    onRetry={retryPending}
                  />
                )}
              </View>
            )}
            ListEmptyComponent={
              !hasLiveBubble ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyBoxText}>
                    {chat.kind === 'group'
                      ? '还没有群消息，发一条消息调度 Agent 团队吧'
                      : '还没有消息，发一条消息开始聊天吧'}
                  </Text>
                </View>
              ) : undefined
            }
            ListFooterComponent={
              hasLiveBubble ? (
                streamingMessage ? (
                  <View style={styles.streamingWrap}>
                    <MessageBubble
                      message={streamingMessage}
                      isGroup={chat.kind === 'group'}
                      showAvatar
                      showName={false}
                      interactive={false}
                    />
                  </View>
                ) : (
                  <ThinkingBubble chat={chat} />
                )
              ) : (
                <View style={styles.footerSpace} />
              )
            }
          />
        )}

        {/* While the iOS keyboard is up `kbInset` already covers the bottom of the screen down to
            the home indicator, so the safe-area bottom padding is only applied when it is not. */}
        <SafeAreaView edges={kbInset > 0 ? [] : ['bottom']} style={styles.inputSafe}>
          {sendError ? (
            <Text style={styles.sendError} numberOfLines={2}>
              {sendError}
            </Text>
          ) : null}
          <AttachmentTray items={uploads} onRemove={removeUpload} disabled={!connected} />
          <View style={styles.inputBar}>
            <View style={styles.inputWrap}>
              {hasInput ? null : (
                <View pointerEvents="none" style={styles.placeholderWrap}>
                  <Text style={styles.placeholderText} numberOfLines={1} ellipsizeMode="tail">
                    {placeholder}
                  </Text>
                </View>
              )}
              <TextInput
                ref={textInputRef}
                style={styles.input}
                value={input}
                onChangeText={handleInputChange}
                onSelectionChange={handleSelectionChange}
                selection={panel === 'emoji' && selection ? selection : undefined}
                showSoftInputOnFocus={panel === null}
                multiline
                editable={connected}
                maxLength={MAX_TEXT_LENGTH}
                textAlignVertical="center"
                accessibilityLabel="消息输入框"
              />
            </View>
            <Pressable
              onPress={toggleEmojiPanel}
              disabled={!connected}
              style={({ pressed }) => [
                styles.toolButton,
                !connected && styles.toolDisabled,
                pressed && connected ? styles.toolPressed : null,
              ]}
              accessibilityRole="button"
              accessibilityLabel="表情"
              accessibilityState={{ expanded: panel === 'emoji' }}
            >
              <SmileIcon size={27} color={colors.text} />
            </Pressable>
            {hasInput ? (
              <Pressable
                onPress={handleSend}
                disabled={!canSend}
                style={({ pressed }) => [
                  styles.sendButton,
                  !canSend && styles.sendButtonDisabled,
                  pressed && canSend ? styles.sendButtonPressed : null,
                ]}
                accessibilityRole="button"
                accessibilityLabel="发送"
              >
                <Text style={styles.sendButtonText}>发送</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={togglePlusPanel}
                disabled={!connected}
                style={({ pressed }) => [
                  styles.toolButton,
                  !connected && styles.toolDisabled,
                  pressed && connected ? styles.toolPressed : null,
                ]}
                accessibilityRole="button"
                accessibilityLabel="更多功能"
                accessibilityState={{ expanded: panel === 'plus' }}
              >
                <PlusCircleIcon size={27} color={colors.text} />
              </Pressable>
            )}
          </View>
          <ComposerPanelHost
            expanded={panelExpanded}
            shown={shownPanel}
            onPickEmoji={insertAtCursor}
            onCloseEmoji={handleEmojiCollapse}
            onPickAlbum={handlePickAlbum}
            onPickCamera={handlePickCamera}
            onPickFile={handlePickFile}
            busy={picking}
          />
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: colors.chatBg,
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.headerBg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
    paddingHorizontal: 4,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 32,
    lineHeight: 34,
    color: colors.text,
    fontWeight: '300',
    marginTop: -4,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    marginTop: 1,
    fontSize: 10.5,
    color: colors.muted,
  },
  subtitleRunning: {
    color: colors.chatGreen,
    fontWeight: '600',
  },
  headerRight: {
    width: 44,
  },
  warnBar: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: colors.accentSoft,
  },
  warnBarText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.accent,
  },
  errorBar: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: colors.dangerSoft,
  },
  errorBarText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.danger,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  centerText: {
    fontSize: 13,
    color: colors.muted,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingTop: 6,
    paddingBottom: 6,
  },
  olderWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  olderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  olderHint: {
    fontSize: 12,
    color: colors.muted,
  },
  olderErrorText: {
    fontSize: 12,
    color: colors.danger,
  },
  olderEnd: {
    fontSize: 11.5,
    color: '#A0A0A0',
  },
  listContentEmpty: {
    flexGrow: 1,
  },
  timeRow: {
    alignItems: 'center',
    marginTop: 3,
    marginBottom: 8,
    paddingHorizontal: 24,
  },
  timeLabel: {
    fontSize: 11,
    color: '#8C8C8C',
    backgroundColor: 'rgba(0,0,0,0.055)',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
  emptyBoxText: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
  },
  streamingWrap: {
    marginBottom: 4,
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  thinkingAvatar: {
    marginHorizontal: 4,
  },
  thinkingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.bubbleOther,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E2E2',
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 2,
  },
  thinkingText: {
    fontSize: 13,
    color: colors.muted,
  },
  footerSpace: {
    height: 6,
  },
  inputSafe: {
    backgroundColor: colors.headerBg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  sendError: {
    paddingHorizontal: 12,
    paddingTop: 6,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.danger,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingTop: 7,
    paddingBottom: 7,
    gap: 6,
    backgroundColor: colors.headerBg,
  },
  inputWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    position: 'relative',
  },
  placeholderWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingHorizontal: 11,
  },
  placeholderText: {
    fontSize: 15,
    lineHeight: 20,
    color: '#9B9B9B',
  },
  input: {
    minHeight: 38,
    maxHeight: 104,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15,
    lineHeight: 20,
    color: colors.text,
  },
  toolButton: {
    width: 34,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolDisabled: {
    opacity: 0.4,
  },
  toolPressed: {
    opacity: 0.55,
  },
  sendButton: {
    height: 36,
    minWidth: 56,
    borderRadius: 6,
    backgroundColor: colors.chatGreen,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginBottom: 1,
  },
  sendButtonDisabled: {
    backgroundColor: '#C9C9C9',
  },
  sendButtonPressed: {
    opacity: 0.78,
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
});