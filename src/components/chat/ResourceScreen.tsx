/**
 * 资源 tab: the selected goal's topology, rebuilt from the desktop's flattened `parentId` list so
 * the nesting on mobile matches the desktop graph node-for-node. Browseable leaves (documents,
 * uploaded files, web nodes) open here; everything else is read-only context.
 */
import { memo, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';
import type { LinkResourceNode } from '../../link/chatProtocol';
import type { LinkClientState } from '../../link/client';
import { useResources } from '../../chat/useResources';
import { colors } from '../../theme';

const KIND_TINT: Record<string, string> = {
  doc: colors.accent,
  superdoc: colors.accent,
  exam: '#0E7490',
  classroom: '#B45309',
  video: '#7C3AED',
  web: colors.linkBlue,
  directory: '#8A7A5C',
  group: '#8A7A5C',
  file: colors.muted,
};

function KindIcon({ kind }: { kind: string }) {
  const tint = KIND_TINT[kind] ?? colors.muted;
  const common = { stroke: tint, strokeWidth: 1.6, fill: 'none' } as const;
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20">
      {kind === 'directory' || kind === 'group' ? (
        <Path
          d="M2.6 5.6c0-.9.7-1.6 1.6-1.6h3l1.6 1.8h7c.9 0 1.6.7 1.6 1.6v6.9c0 .9-.7 1.6-1.6 1.6H4.2c-.9 0-1.6-.7-1.6-1.6z"
          {...common}
          strokeLinejoin="round"
        />
      ) : kind === 'web' ? (
        <>
          <Circle cx={10} cy={10} r={7.2} {...common} />
          <Path d="M2.9 10h14.2M10 2.9c1.9 2 2.9 4.4 2.9 7.1s-1 5.1-2.9 7.1c-1.9-2-2.9-4.4-2.9-7.1s1-5.1 2.9-7.1z" {...common} />
        </>
      ) : kind === 'video' ? (
        <>
          <Rect x={2.6} y={4.4} width={14.8} height={11.2} rx={2} {...common} />
          <Polygon points="8.4,7.6 13,10 8.4,12.4" fill={tint} />
        </>
      ) : kind === 'exam' ? (
        <>
          <Rect x={4.4} y={2.6} width={11.2} height={14.8} rx={1.8} {...common} />
          <Path d="M7 10.4l2 2 4-4.4" {...common} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : kind === 'classroom' ? (
        <>
          <Rect x={2.6} y={4} width={14.8} height={9.4} rx={1.8} {...common} />
          <Path d="M7 16.4h6" {...common} strokeLinecap="round" />
        </>
      ) : (
        <>
          <Path
            d="M5 2.8h6.2l3.8 3.8v10.6c0 .6-.5 1-1 1H5c-.6 0-1-.4-1-1V3.8c0-.6.4-1 1-1z"
            {...common}
            strokeLinejoin="round"
          />
          <Path d="M11 2.9v3.9h3.9M6.6 10.6h6.8M6.6 13.6h4.6" {...common} strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}

interface Row {
  node: LinkResourceNode;
  depth: number;
  hasChildren: boolean;
  collapsed: boolean;
}

function buildRows(nodes: LinkResourceNode[], collapsed: Set<string>): Row[] {
  const ids = new Set(nodes.map((node) => node.id));
  const childrenOf = new Map<string | null, LinkResourceNode[]>();
  for (const node of nodes) {
    const parent = node.parentId && ids.has(node.parentId) ? node.parentId : null;
    const bucket = childrenOf.get(parent);
    if (bucket) bucket.push(node);
    else childrenOf.set(parent, [node]);
  }
  const rows: Row[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const node of childrenOf.get(parent) ?? []) {
      const kids = childrenOf.get(node.id) ?? [];
      const isCollapsed = collapsed.has(node.id);
      rows.push({
        node,
        depth,
        hasChildren: kids.length > 0,
        collapsed: isCollapsed,
      });
      if (kids.length && !isCollapsed) walk(node.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

function isOpenable(node: LinkResourceNode): boolean {
  return Boolean(node.format) || node.kind === 'web';
}

const ResourceRow = memo(function ResourceRow({
  row,
  onPress,
  onToggle,
}: {
  row: Row;
  onPress: (node: LinkResourceNode) => void;
  onToggle: (node: LinkResourceNode) => void;
}) {
  const { node, depth } = row;
  const openable = isOpenable(node);
  const detail =
    node.subtitle ||
    [node.ext ? node.ext.toUpperCase() : '', formatBytes(node.bytes)].filter(Boolean).join(' · ');

  return (
    <View style={[styles.row, { paddingLeft: Math.min(depth, 8) * 14 }]}>
      {/*
        The row body opens the resource itself — a node with children is still a document the user
        may want to read (a teaching doc that groups knowledge points, a directory-like group…).
        Expanding is therefore its own control on the right, not the whole row.
      */}
      <Pressable
        onPress={() => onPress(node)}
        style={({ pressed }) => [styles.rowMain, pressed && styles.rowPressed]}
        accessibilityRole="button"
        accessibilityLabel={`${node.title}${detail ? `，${detail}` : ''}`}
      >
        <View style={styles.rowIcon}>
          <KindIcon kind={node.kind} />
        </View>
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {node.title || '未命名'}
          </Text>
          {detail ? (
            <Text style={styles.rowSubtitle} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        {!row.hasChildren && openable ? <Text style={styles.openHint}>›</Text> : null}
      </Pressable>

      {row.hasChildren ? (
        <Pressable
          onPress={() => onToggle(node)}
          style={({ pressed }) => [styles.expander, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityState={{ expanded: !row.collapsed }}
          accessibilityLabel={row.collapsed ? '展开子级' : '收起子级'}
        >
          <Text style={[styles.expanderText, row.collapsed ? styles.expanderCollapsed : null]}>
            ⌄
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
});

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ResourceScreen({
  linkState,
  goalId,
  goalTitle,
  active,
  onOpenGoals,
  onOpenSettings,
  onOpenDocument,
  onOpenWeb,
}: {
  linkState: LinkClientState;
  goalId: string | null;
  goalTitle: string | null;
  active: boolean;
  onOpenGoals: () => void;
  onOpenSettings: () => void;
  onOpenDocument: (node: LinkResourceNode) => void;
  onOpenWeb: (node: LinkResourceNode) => void;
}) {
  const { nodes, loaded, refreshing, error, refresh } = useResources(linkState, goalId, active);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  const rows = useMemo(() => buildRows(nodes, collapsed), [nodes, collapsed]);
  const session = linkState.session;
  const connected = Boolean(session && linkState.online);

  const toggleCollapsed = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePress = (node: LinkResourceNode) => {
    if (node.format) {
      onOpenDocument(node);
      return;
    }
    const url = node.url ?? '';
    if (node.kind === 'web' || /^https?:\/\//i.test(url)) {
      if (!url) {
        Alert.alert('这个网页没有地址', '请回电脑端查看该节点。');
        return;
      }
      onOpenWeb(node);
      return;
    }
    const hasChildren = nodes.some((row) => row.parentId === node.id);
    if (hasChildren) {
      toggleCollapsed(node.id);
      return;
    }
    Alert.alert('暂不支持浏览', '这个类型的资源暂时只能在电脑端查看。');
  };

  const emptyState = () => {
    if (!loaded) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.chatGreen} />
          <Text style={styles.centerHint}>正在同步资源…</Text>
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Text style={styles.emptyIconText}>资</Text>
          </View>
          <Text style={styles.emptyTitle}>同步资源失败</Text>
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
    return (
      <View style={styles.center}>
        <View style={styles.emptyIcon}>
          <Text style={styles.emptyIconText}>资</Text>
        </View>
        <Text style={styles.emptyTitle}>
          {goalTitle ? `「${goalTitle}」还没有资源` : '这个目标还没有资源'}
        </Text>
        <Text style={styles.emptyHint}>
          在电脑端的拓扑图里加入文档、网页、试卷或上传文件，这里会按拓扑层级显示。
        </Text>
        <Pressable
          style={({ pressed }) => [styles.emptyButton, pressed && styles.pressed]}
          onPress={() => void refresh()}
          accessibilityRole="button"
        >
          <Text style={styles.emptyButtonText}>刷新资源</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>资源</Text>
          <Pressable
            style={({ pressed }) => [styles.goalChip, pressed && styles.goalChipPressed]}
            onPress={onOpenGoals}
            accessibilityRole="button"
            accessibilityLabel={`当前目标：${goalTitle || '未选择'}，点击管理目标`}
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

      {error && session && connected && nodes.length > 0 ? (
        <View style={styles.errorBar}>
          <Text style={styles.errorBarText} numberOfLines={2}>
            同步失败：{error}
          </Text>
        </View>
      ) : null}
      {session && !connected && loaded && nodes.length > 0 ? (
        <View style={styles.offlineBar}>
          <Text style={styles.offlineBarText} numberOfLines={2}>
            电脑端离线，当前显示上次同步的资源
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
            <Text style={styles.emptyIconText}>资</Text>
          </View>
          <Text style={styles.emptyTitle}>还没有连接电脑</Text>
          <Text style={styles.emptyHint}>
            目标里的资源存放在电脑端。请先在「我的 › 设置」连接局域网内的 Unyra 电脑，连接后这里会同步当前目标的拓扑资源。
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
            <Text style={styles.emptyIconText}>资</Text>
          </View>
          <Text style={styles.emptyTitle}>还没有选择目标</Text>
          <Text style={styles.emptyHint}>资源按学习目标归档，请先选择或创建一个目标。</Text>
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
          <Text style={styles.emptyHint}>请确认电脑端 Unyra 正在运行，且手机与电脑在同一个局域网。</Text>
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={rows}
          keyExtractor={(row) => row.node.id}
          renderItem={({ item }) => (
            <ResourceRow row={item} onPress={handlePress} onToggle={(node) => toggleCollapsed(node.id)} />
          )}
          contentContainerStyle={rows.length === 0 ? styles.listEmptyContent : styles.listContent}
          ListEmptyComponent={emptyState}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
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
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  goalChip: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    maxWidth: 190,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: colors.inputBg,
  },
  goalChipPressed: {
    opacity: 0.7,
  },
  goalChipText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  goalChipArrow: {
    fontSize: 10,
    color: colors.faint,
  },
  refreshButton: {
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  refreshText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.chatGreen,
  },
  refreshTextDisabled: {
    color: colors.faint,
  },
  errorBar: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.dangerSoft,
  },
  errorBarText: {
    fontSize: 12,
    color: colors.danger,
  },
  offlineBar: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.accentSoft,
  },
  offlineBarText: {
    fontSize: 12,
    color: colors.accent,
  },
  list: {
    flex: 1,
  },
  listContent: {
    backgroundColor: colors.card,
  },
  listEmptyContent: {
    flexGrow: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingRight: 4,
    backgroundColor: colors.card,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingRight: 4,
  },
  rowPressed: {
    backgroundColor: colors.rowPressed,
  },
  expander: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expanderText: {
    fontSize: 16,
    color: colors.faint,
  },
  expanderCollapsed: {
    transform: [{ rotate: '-90deg' }],
  },
  openHint: {
    marginLeft: 6,
    fontSize: 15,
    color: colors.faint,
  },
  rowIcon: {
    width: 34,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    paddingLeft: 2,
  },
  rowTitle: {
    fontSize: 15,
    color: colors.text,
  },
  rowSubtitle: {
    marginTop: 2,
    fontSize: 11,
    color: colors.faint,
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
  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.faint,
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