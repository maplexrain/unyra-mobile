/**
 * Document viewer for one resource node. The desktop side already normalizes every browseable
 * node to `{ format, text }` (docx → Markdown, doc → Markdown, txt → plain text, tex → source),
 * so this screen only has to pick a renderer: Markdown for md/docx, monospace for tex/txt.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from './webview';
import { fetchResourceContent } from '../../link/chatClient';
import type { LinkResourceFormat } from '../../link/chatProtocol';
import { colors } from '../../theme';
import { MarkdownText } from './MarkdownText';
import { splitMarkdownChunks } from './markdownChunks';

interface DocState {
  key: string;
  text: string;
  format: LinkResourceFormat | null;
  truncated: boolean;
  loading: boolean;
  error: string | null;
}

export function DocumentScreen({
  goalId,
  nodeId,
  title,
  onBack,
}: {
  goalId: string;
  nodeId: string;
  title: string;
  onBack: () => void;
}) {
  const key = `${goalId}|${nodeId}`;
  const [state, setState] = useState<DocState>({
    key,
    text: '',
    format: null,
    truncated: false,
    loading: true,
    error: null,
  });
  const inFlightRef = useRef(false);

  const load = useCallback(async (): Promise<void> => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const snapshot = key;
    setState((prev) =>
      prev.key === snapshot
        ? { ...prev, loading: true, error: null }
        : { key: snapshot, text: '', format: null, truncated: false, loading: true, error: null },
    );
    try {
      const result = await fetchResourceContent(goalId, nodeId);
      if (!result.ok || !result.data) {
        setState((prev) =>
          prev.key === snapshot
            ? { ...prev, loading: false, error: result.error || '读取失败' }
            : prev,
        );
        return;
      }
      const next: DocState = {
        key: snapshot,
        text: result.data.text ?? '',
        format: result.data.format ?? null,
        truncated: Boolean(result.data.truncated),
        loading: false,
        error: null,
      };
      setState((prev) => (prev.key === snapshot ? next : prev));
    } finally {
      inFlightRef.current = false;
    }
  }, [goalId, nodeId, key]);

  useEffect(() => {
    void load();
  }, [load]);

  const mono = state.format === 'tex' || state.format === 'text';
  const isHtml = state.format === 'html';
  const bodyText = state.text.trim();
  /*
   * Progressive paint: a teaching document can be tens of thousands of characters, and one
   * `<MarkdownText>` over the whole thing blocks the thread for seconds. Render the first chunk,
   * then append one chunk per frame (see markdownChunks) — the reader shows readable content almost
   * immediately and the rest streams in. `chunkStep` carries the document key so switching
   * documents starts over without a setState-in-effect.
   */
  const chunks = useMemo(() => (mono || isHtml ? [] : splitMarkdownChunks(state.text)), [mono, isHtml, state.text]);
  const [chunkStep, setChunkStep] = useState({ key: state.key, shown: 1 });
  const shownCount = chunkStep.key === state.key ? Math.min(chunkStep.shown, chunks.length) : 1;

  useEffect(() => {
    if (mono || isHtml || chunks.length <= 1) return;
    // `shown` is derived, not stored: a fresh document key restarts at one chunk without writing
    // state during the effect (that pattern is a lint error and a needless extra render).
    const shown = chunkStep.key === state.key ? chunkStep.shown : 1;
    if (shown >= chunks.length) return;
    const timer = setTimeout(
      () => setChunkStep({ key: state.key, shown: shown + 1 }),
      24,
    );
    return () => clearTimeout(timer);
  }, [chunkStep, state.key, chunks.length, mono, isHtml]);

  const visibleChunks = shownCount > 0 ? chunks.slice(0, shownCount) : chunks.slice(0, 1);
  const pendingChunks = !mono && !isHtml && shownCount < chunks.length;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="返回"
        >
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title || '文档'}
        </Text>
        <View style={styles.headerTag}>
          <Text style={styles.headerTagText}>{labelOf(state.format)}</Text>
        </View>
      </View>

      {state.loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.chatGreen} />
          <Text style={styles.centerHint}>正在从电脑读取…</Text>
        </View>
      ) : state.error ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>打开失败</Text>
          <Text style={styles.emptyHint}>{state.error}</Text>
          <Pressable
            style={({ pressed }) => [styles.emptyButton, pressed && styles.pressed]}
            onPress={() => void load()}
            accessibilityRole="button"
          >
            <Text style={styles.emptyButtonText}>重试</Text>
          </Pressable>
        </View>
      ) : !bodyText ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>这个文档没有可显示的正文</Text>
          <Text style={styles.emptyHint}>可能是空文件，或内容只包含图片 / 表格，请回电脑端查看。</Text>
        </View>
      ) : isHtml ? (
        /*
         * HTML files and their preview: render in the built-in WebView instead of flattening to
         * text. Relative assets (same-folder images/CSS) cannot be resolved on the phone — those
         * still live on the desktop — so the page shows with inline styles only.
         */
        <WebView
          style={styles.web}
          originWhitelist={['*']}
          source={{ html: state.text }}
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState
          renderLoading={() => (
            <View style={styles.center}>
              <ActivityIndicator size="small" color={colors.chatGreen} />
              <Text style={styles.centerHint}>正在渲染页面…</Text>
            </View>
          )}
        />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {state.truncated ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>内容较长，这里只显示前一部分，完整内容请在电脑端查看。</Text>
            </View>
          ) : null}
          {mono ? (
            <Text style={styles.mono} selectable>
              {state.text}
            </Text>
          ) : (
            <>
              {visibleChunks.map((chunk, index) => (
                <MarkdownText key={`doc-${state.key}-${index}`} text={chunk} selectable />
              ))}
              {pendingChunks ? (
                <View style={styles.moreRow}>
                  <ActivityIndicator size="small" color={colors.faint} />
                  <Text style={styles.moreText}>正在排版剩余内容…</Text>
                </View>
              ) : null}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

function labelOf(format: LinkResourceFormat | null): string {
  if (format === 'tex') return 'TeX';
  if (format === 'docx') return 'Word';
  if (format === 'markdown') return 'Markdown';
  if (format === 'text') return '文本';
  if (format === 'html') return 'HTML';
  return '文档';
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 12,
    backgroundColor: colors.headerBg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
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
  headerTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  headerTag: {
    marginLeft: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: colors.accentSoft,
  },
  headerTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.accent,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 40,
  },
  mono: {
    fontFamily: 'monospace',
    fontSize: 13,
    lineHeight: 20,
    color: colors.text,
  },
  web: {
    flex: 1,
    backgroundColor: colors.background,
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  moreText: {
    fontSize: 12,
    color: colors.faint,
  },
  notice: {
    marginBottom: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.accentSoft,
  },
  noticeText: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.accent,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 10,
  },
  centerHint: {
    fontSize: 13,
    color: colors.muted,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
  emptyHint: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.chatGreen,
  },
  emptyButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.7,
  },
});