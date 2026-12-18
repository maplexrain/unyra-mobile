/**
 * 释义 tab: knowledge base entries for the currently selected goal. Mirrors the desktop
 * KnowledgeBasePage read model (word / sentence glosses, marks without glosses, follow-ups) in a
 * mobile single-column card layout with keyword search and kind filters.
 */
import { memo, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { LinkClientState } from '../../link/client';
import type { LinkGloss, LinkGlossEntry } from '../../link/chatProtocol';
import { useGlosses } from '../../chat/useGlosses';
import { colors } from '../../theme';
import { MarkdownText } from './MarkdownText';

type Filter = 'all' | 'word' | 'sentence' | 'none';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'word', label: '词释义' },
  { key: 'sentence', label: '句释义' },
  { key: 'none', label: '无释义' },
];

function hasKind(entry: LinkGlossEntry, kind: 'word' | 'sentence'): boolean {
  return entry.glosses.some((gloss) => gloss.kind === kind);
}

function primaryGlossOf(entry: LinkGlossEntry): LinkGloss | null {
  if (!entry.glosses.length) return null;
  return entry.glosses.find((gloss) => gloss.id === entry.primaryGlossId) ?? entry.glosses[0] ?? null;
}

function threadCountOf(entry: LinkGlossEntry): number {
  return entry.glosses.reduce((total, gloss) => total + (gloss.thread?.length ?? 0), 0);
}

function formatDate(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();
  const monthDay = `${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
  return sameYear ? `${monthDay} ${pad(date.getHours())}:${pad(date.getMinutes())}` : `${date.getFullYear()}/${monthDay}`;
}

function KindBadge({ kind }: { kind: 'word' | 'sentence' }) {
  return (
    <View style={[styles.badge, kind === 'word' ? styles.badgeWord : styles.badgeSentence]}>
      <Text style={[styles.badgeText, kind === 'word' ? styles.badgeTextWord : styles.badgeTextSentence]}>
        {kind === 'word' ? '词' : '句'}
      </Text>
    </View>
  );
}

function GlossDetail({ gloss, primary }: { gloss: LinkGloss; primary: boolean }) {
  const thread = gloss.thread ?? [];
  return (
    <View style={styles.detailItem}>
      <View style={styles.detailMeta}>
        <Text style={styles.detailKind}>
          {gloss.kind === 'word' ? '词释义' : '句释义'}
        </Text>
        <Text style={styles.detailSource}>{gloss.source === 'manual' ? '手动' : 'AI 生成'}</Text>
        {primary ? <Text style={styles.primaryTag}>当前</Text> : null}
        {thread.length > 0 ? <Text style={styles.threadTag}>{thread.length} 条追问</Text> : null}
      </View>
      {gloss.body.trim() ? (
        <View style={styles.bodyWrap}>
          <MarkdownText text={gloss.body} compact selectable />
        </View>
      ) : (
        <Text style={styles.emptyBody}>这条释义还没有正文。</Text>
      )}
      {thread.map((turn, index) => (
        <View
          key={`${turn.at}-${index}`}
          style={[styles.turn, turn.role === 'user' ? styles.turnUser : styles.turnAssistant]}
        >
          <Text style={styles.turnRole}>{turn.role === 'user' ? '你' : 'AI'}</Text>
          <MarkdownText text={turn.content} compact selectable />
        </View>
      ))}
    </View>
  );
}

const GlossCard = memo(function GlossCard({ entry }: { entry: LinkGlossEntry }) {
  const [expanded, setExpanded] = useState(false);
  const primary = primaryGlossOf(entry);
  const hasWord = hasKind(entry, 'word');
  const hasSentence = hasKind(entry, 'sentence');
  const threads = threadCountOf(entry);
  const hasMore = entry.glosses.length > 1 || threads > 0;
  const timeText = formatDate(entry.updatedAt || entry.createdAt);

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.term} numberOfLines={2}>
          {entry.term || '（未命名词条）'}
        </Text>
        <View style={styles.badgeRow}>
          {hasWord ? <KindBadge kind="word" /> : null}
          {hasSentence ? <KindBadge kind="sentence" /> : null}
          {!hasWord && !hasSentence ? (
            <View style={styles.noGlossBadge}>
              <Text style={styles.noGlossBadgeText}>无释义</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.metaRow}>
        {entry.sourceTitle ? (
          <>
            <Text style={styles.metaText} numberOfLines={1}>
              {entry.sourceTitle}
            </Text>
            <Text style={styles.metaDot}>·</Text>
          </>
        ) : null}
        {timeText ? <Text style={styles.metaText}>{timeText}</Text> : null}
        {entry.glosses.length > 1 ? (
          <Text style={styles.metaText}> · {entry.glosses.length} 条释义</Text>
        ) : null}
      </View>

      {expanded ? (
        <View style={styles.details}>
          {entry.glosses.map((gloss, index) => (
            <GlossDetail key={gloss.id || `gloss-${index}`} gloss={gloss} primary={gloss.id === primary?.id} />
          ))}
        </View>
      ) : primary ? (
        primary.body.trim() ? (
          <View style={styles.bodyWrap}>
            <MarkdownText text={primary.body} compact selectable />
          </View>
        ) : (
          <Text style={styles.emptyBody}>这条释义还没有正文。</Text>
        )
      ) : (
        <Text style={styles.emptyBody}>仅标记了词条，还没有写释义。</Text>
      )}

      {hasMore ? (
        <Pressable
          onPress={() => setExpanded((value) => !value)}
          hitSlop={8}
          style={({ pressed }) => [styles.detailToggle, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.detailToggleText}>
            {expanded
              ? '收起'
              : threads > 0
                ? `查看全部释义与追问（${entry.glosses.length} 条释义 · ${threads} 条追问）`
                : `查看全部释义（${entry.glosses.length} 条）`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
});

export function GlossScreen({
  linkState,
  goalId,
  goalTitle,
  active,
  onOpenGoals,
  onOpenSettings,
}: {
  linkState: LinkClientState;
  goalId: string | null;
  goalTitle: string | null;
  active: boolean;
  onOpenGoals: () => void;
  onOpenSettings: () => void;
}) {
  const { entries, loaded, refreshing, error, refresh } = useGlosses(linkState, goalId, active);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const counts = useMemo(() => {
    const out: Record<Filter, number> = { all: entries.length, word: 0, sentence: 0, none: 0 };
    for (const entry of entries) {
      if (entry.glosses.length === 0) out.none += 1;
      if (hasKind(entry, 'word')) out.word += 1;
      if (hasKind(entry, 'sentence')) out.sentence += 1;
    }
    return out;
  }, [entries]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filter === 'none' && entry.glosses.length > 0) return false;
      if ((filter === 'word' || filter === 'sentence') && !hasKind(entry, filter)) return false;
      if (!query) return true;
      const glossText = entry.glosses
        .map((gloss) => `${gloss.body}\n${(gloss.thread ?? []).map((turn) => turn.content).join('\n')}`)
        .join('\n');
      return [entry.term, glossText, entry.sourceTitle ?? ''].join('\n').toLowerCase().includes(query);
    });
  }, [entries, filter, search]);

  const session = linkState.session;
  const connected = Boolean(session && linkState.online);

  const emptyState = () => {
    if (!loaded) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.chatGreen} />
          <Text style={styles.centerHint}>正在同步释义…</Text>
        </View>
      );
    }
    if (error && entries.length === 0) {
      return (
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Text style={styles.emptyIconText}>释</Text>
          </View>
          <Text style={styles.emptyTitle}>同步释义失败</Text>
          <Text style={styles.emptyHint}>{error}</Text>
          <Pressable
            style={({ pressed }) => [styles.emptyButton, pressed && styles.pressed]}
            onPress={() => void refresh()}
            accessibilityRole="button"
          >
            <Text style={styles.emptyButtonText}>重试</Text>
          </Pressable>
        </View>
      );
    }
    if (entries.length === 0) {
      return (
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Text style={styles.emptyIconText}>释</Text>
          </View>
          <Text style={styles.emptyTitle}>
            {goalTitle ? `「${goalTitle}」还没有释义` : '这个目标还没有释义'}
          </Text>
          <Text style={styles.emptyHint}>
            在电脑端文档、网页或 PDF 中选中文字并添加标记 / 让 AI 生成释义，条目会汇总到这里。
          </Text>
          <Pressable
            style={({ pressed }) => [styles.emptyButton, pressed && styles.pressed]}
            onPress={() => void refresh()}
            accessibilityRole="button"
          >
            <Text style={styles.emptyButtonText}>刷新释义</Text>
          </Pressable>
        </View>
      );
    }
    if (filtered.length === 0) {
      return (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>{search.trim() ? '没有找到匹配的词条' : '这个分类下没有条目'}</Text>
          <Text style={styles.emptyHint}>
            {search.trim() ? '换个关键词，或清空搜索框。' : '切回「全部」或换一个分类看看。'}
          </Text>
          <Pressable
            style={({ pressed }) => [styles.emptyButton, pressed && styles.pressed]}
            onPress={() => {
              setSearch('');
              setFilter('all');
            }}
            accessibilityRole="button"
          >
            <Text style={styles.emptyButtonText}>查看全部</Text>
          </Pressable>
        </View>
      );
    }
    return null;
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>释义</Text>
          <Pressable
            style={({ pressed }) => [styles.goalChip, pressed && styles.goalChipPressed]}
            onPress={onOpenGoals}
            accessibilityRole="button"
            accessibilityLabel={`当前同步目标：${goalTitle || '未选择'}，点击管理目标`}
          >
            <Text style={styles.goalChipText} numberOfLines={1}>
              {goalTitle || '选择目标'}
            </Text>
            <Text style={styles.goalChipArrow}>▾</Text>
          </Pressable>
        </View>
        <Pressable
          style={({ pressed }) => [styles.refreshButton, pressed && styles.pressed]}
          onPress={() => void refresh()}
          disabled={!session || !goalId || refreshing}
          hitSlop={8}
          accessibilityRole="button"
        >
          <Text
            style={[
              styles.refreshText,
              (!session || !goalId || refreshing) && styles.refreshTextDisabled,
            ]}
          >
            {refreshing ? '同步中…' : '刷新'}
          </Text>
        </Pressable>
      </View>

      {session && goalId ? (
        <>
          <View style={styles.searchWrap}>
            <View style={styles.searchBox}>
              <TextInput
                style={styles.searchInput}
                placeholder="搜索词条或释义"
                placeholderTextColor={colors.faint}
                value={search}
                onChangeText={setSearch}
                returnKeyType="search"
                autoCorrect={false}
                autoCapitalize="none"
                accessibilityLabel="搜索释义"
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.searchClear}>✕</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
          <View style={styles.filterWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterContent}
            >
              {FILTERS.map((item) => {
                const selected = filter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setFilter(item.key)}
                    style={({ pressed }) => [
                      styles.filterChip,
                      selected && styles.filterChipSelected,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.filterText, selected && styles.filterTextSelected]}>
                      {item.label} {counts[item.key]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </>
      ) : null}

      {error && session && connected && entries.length > 0 ? (
        <View style={styles.errorBar}>
          <Text style={styles.errorBarText} numberOfLines={2}>
            同步失败：{error}
          </Text>
        </View>
      ) : null}
      {session && !connected && loaded && entries.length > 0 ? (
        <View style={styles.offlineBar}>
          <Text style={styles.offlineBarText} numberOfLines={2}>
            电脑端离线，当前显示上次同步的释义
          </Text>
        </View>
      ) : null}

      {!linkState.ready ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.chatGreen} />
          <Text style={styles.centerHint}>正在准备…</Text>
        </View>
      ) : !session ? (
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Text style={styles.emptyIconText}>释</Text>
          </View>
          <Text style={styles.emptyTitle}>还没有连接电脑</Text>
          <Text style={styles.emptyHint}>
            释义保存在电脑端的知识库中。请先在「我的 › 设置」连接局域网内的 Unyra 电脑，连接后这里会同步当前目标的词条与释义。
          </Text>
          <Pressable
            style={({ pressed }) => [styles.emptyButton, pressed && styles.pressed]}
            onPress={onOpenSettings}
            accessibilityRole="button"
          >
            <Text style={styles.emptyButtonText}>前往设置连接</Text>
          </Pressable>
        </View>
      ) : !goalId ? (
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Text style={styles.emptyIconText}>释</Text>
          </View>
          <Text style={styles.emptyTitle}>还没有选择目标</Text>
          <Text style={styles.emptyHint}>释义按学习目标归档，请先选择或创建一个目标。</Text>
          <Pressable
            style={({ pressed }) => [styles.emptyButton, pressed && styles.pressed]}
            onPress={onOpenGoals}
            accessibilityRole="button"
          >
            <Text style={styles.emptyButtonText}>管理目标</Text>
          </Pressable>
        </View>
      ) : !connected && !loaded ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.chatGreen} />
          <Text style={styles.emptyTitle}>正在连接电脑…</Text>
          <Text style={styles.emptyHint}>
            请确认电脑端 Unyra 正在运行，且手机与电脑连接在同一个 Wi-Fi / 局域网。
          </Text>
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <GlossCard entry={item} />}
          contentContainerStyle={filtered.length === 0 ? styles.listEmptyContent : styles.listContent}
          ListEmptyComponent={emptyState}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    height: 48,
    paddingLeft: 14,
    paddingRight: 12,
    backgroundColor: colors.headerBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    flexShrink: 0,
  },
  goalChip: {
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    backgroundColor: '#ECECEC',
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  goalChipPressed: {
    backgroundColor: '#E0E0E0',
  },
  goalChipText: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  goalChipArrow: {
    fontSize: 10,
    color: colors.muted,
  },
  refreshButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginLeft: 8,
  },
  refreshText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.chatGreen,
  },
  refreshTextDisabled: {
    opacity: 0.4,
  },
  searchWrap: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 10,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    padding: 0,
    fontSize: 13.5,
    color: colors.text,
  },
  searchClear: {
    fontSize: 13,
    color: colors.faint,
    paddingLeft: 8,
  },
  filterWrap: {
    paddingBottom: 8,
  },
  filterContent: {
    paddingHorizontal: 12,
    gap: 7,
  },
  filterChip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  filterChipSelected: {
    borderColor: colors.chatGreen,
    backgroundColor: colors.successSoft,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.muted,
  },
  filterTextSelected: {
    color: colors.success,
    fontWeight: '700',
  },
  errorBar: {
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  errorBarText: {
    fontSize: 11.5,
    color: colors.danger,
  },
  offlineBar: {
    backgroundColor: '#FFF7E6',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  offlineBarText: {
    fontSize: 11.5,
    color: '#8A5B00',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 12,
    paddingTop: 2,
    paddingBottom: 20,
    gap: 9,
  },
  listEmptyContent: {
    flexGrow: 1,
  },
  card: {
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  term: {
    flex: 1,
    minWidth: 0,
    fontSize: 15.5,
    fontWeight: '700',
    lineHeight: 21,
    color: colors.text,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    flexShrink: 0,
  },
  badge: {
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeWord: {
    backgroundColor: '#E6F4FB',
  },
  badgeSentence: {
    backgroundColor: '#F0EBFB',
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  badgeTextWord: {
    color: '#17658A',
  },
  badgeTextSentence: {
    color: '#5B3D9A',
  },
  noGlossBadge: {
    borderRadius: 5,
    backgroundColor: '#F0F0F0',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  noGlossBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.faint,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  metaText: {
    fontSize: 11,
    color: colors.faint,
    flexShrink: 1,
  },
  metaDot: {
    fontSize: 11,
    color: colors.faint,
    marginHorizontal: 4,
  },
  bodyWrap: {
    marginTop: 7,
  },
  emptyBody: {
    marginTop: 7,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.faint,
  },
  details: {
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    paddingTop: 8,
    gap: 10,
  },
  detailItem: {
    gap: 2,
  },
  detailMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: 3,
  },
  detailKind: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
  },
  detailSource: {
    fontSize: 10.5,
    color: colors.muted,
  },
  primaryTag: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.success,
    backgroundColor: colors.successSoft,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  threadTag: {
    fontSize: 10,
    color: colors.faint,
  },
  turn: {
    marginTop: 6,
    borderLeftWidth: 2,
    paddingLeft: 8,
    paddingVertical: 4,
    paddingRight: 6,
    borderRadius: 4,
  },
  turnUser: {
    borderLeftColor: colors.border,
    backgroundColor: '#FAFAF7',
  },
  turnAssistant: {
    borderLeftColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  turnRole: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.faint,
    marginBottom: 2,
  },
  detailToggle: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  detailToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.chatGreen,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 28,
  },
  centerHint: {
    marginTop: 9,
    fontSize: 12.5,
    color: colors.faint,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#EAE8E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyIconText: {
    fontSize: 21,
    fontWeight: '700',
    color: colors.muted,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  emptyHint: {
    marginTop: 6,
    fontSize: 12.5,
    lineHeight: 19,
    color: colors.faint,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: 16,
    borderRadius: 8,
    backgroundColor: colors.chatGreen,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  emptyButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.65,
  },
});