import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { LinkClientState } from '../../link/client';
import type { LinkChatSummary } from '../../link/chatProtocol';
import { formatListTime } from '../../chat/display';
import { colors } from '../../theme';
import { ChatActionSheet, type ChatActionSheetTarget } from './ChatActionSheet';
import { ChatAvatar } from './ChatAvatar';

function ScanIcon() {
  return (
    <View style={styles.scanIcon}>
      <View style={[styles.scanCorner, styles.scanTL]} />
      <View style={[styles.scanCorner, styles.scanTR]} />
      <View style={[styles.scanCorner, styles.scanBL]} />
      <View style={[styles.scanCorner, styles.scanBR]} />
      <View style={styles.scanLine} />
    </View>
  );
}

export function ChatListScreen({
  linkState,
  chats,
  unreadByChat,
  totalUnread,
  pinnedIds,
  selectedGoalTitle,
  loading,
  refreshing,
  error,
  showConnectedNotice,
  onRefresh,
  onOpenChat,
  onOpenSettings,
  onOpenGoals,
  onOpenScanner,
  onMarkUnread,
  onTogglePin,
}: {
  linkState: LinkClientState;
  chats: LinkChatSummary[];
  unreadByChat: Record<string, number>;
  totalUnread: number;
  pinnedIds: string[];
  selectedGoalTitle: string | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  /** True only briefly after an actual disconnected → connected transition (owned by App). */
  showConnectedNotice: boolean;
  onRefresh: () => void;
  onOpenChat: (chat: LinkChatSummary) => void;
  onOpenSettings: () => void;
  onOpenGoals: () => void;
  onOpenScanner: () => void;
  onMarkUnread: (chatId: string) => void;
  onTogglePin: (chatId: string) => void;
}) {
  const session = linkState.session;
  const connected = Boolean(session && linkState.online);
  const pinnedSet = new Set(pinnedIds);
  const [actionTarget, setActionTarget] = useState<ChatActionSheetTarget | null>(null);
  const lastLongPressRef = useRef(0);

  const statusVisible = !connected || showConnectedNotice;

  let statusText = '未连接电脑 · 点击前往设置连接';
  let statusTone: 'on' | 'warn' = 'warn';
  if (!linkState.ready) {
    statusText = '正在初始化局域网连接…';
    statusTone = 'warn';
  } else if (session && connected) {
    statusText = `已连接 · ${session.desktopName || 'Unyra 电脑'}`;
    statusTone = 'on';
  } else if (session) {
    statusText = `正在重新连接 ${session.desktopName || 'Unyra 电脑'}…`;
    statusTone = 'warn';
  }

  const renderRow = ({ item }: { item: LinkChatSummary }) => {
    const unread = unreadByChat[item.id] ?? 0;
    const pinned = pinnedSet.has(item.id);
    const preview = item.running
      ? item.kind === 'group'
        ? '群成员正在思考…'
        : '正在思考…'
      : item.previewSender
        ? `${item.previewSender}：${item.preview}`
        : item.preview;
    return (
      <Pressable
        style={({ pressed }) => [styles.row, pinned && styles.rowPinned, pressed && styles.rowPressed]}
        onPress={() => {
          if (Date.now() - lastLongPressRef.current < 600) return;
          onOpenChat(item);
        }}
        onLongPress={() => {
          lastLongPressRef.current = Date.now();
          setActionTarget({ id: item.id, title: item.title, pinned, unread: unread > 0 });
        }}
        delayLongPress={320}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}${unread > 0 ? `，${unread} 条未读` : ''}`}
      >
        <ChatAvatar chat={item} size={46} />
        <View style={styles.rowBody}>
          <View style={styles.topLine}>
            <View style={styles.titleWrap}>
              {pinned ? (
                <View style={styles.pinTag}>
                  <Text style={styles.pinTagText}>置顶</Text>
                </View>
              ) : null}
              <Text style={styles.title} numberOfLines={1}>
                {item.title}
              </Text>
            </View>
            <Text style={styles.time}>{formatListTime(item.lastMessageAt)}</Text>
          </View>
          <View style={styles.bottomLine}>
            <Text
              style={[styles.preview, item.running && styles.previewRunning]}
              numberOfLines={1}
            >
              {preview}
            </Text>
            {unread > 0 ? (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadText}>{unread > 99 ? '99+' : String(unread)}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Unyra{totalUnread > 0 ? `(${totalUnread > 99 ? '99+' : totalUnread})` : ''}
          </Text>
          <Pressable
            style={({ pressed }) => [styles.goalChip, pressed && styles.goalChipPressed]}
            onPress={onOpenGoals}
            accessibilityRole="button"
            accessibilityLabel={`当前同步目标：${selectedGoalTitle || '未选择'}，点击管理目标`}
          >
            <Text style={styles.goalChipText} numberOfLines={1}>
              {selectedGoalTitle || '选择目标'}
            </Text>
            <Text style={styles.goalChipArrow}>▾</Text>
          </Pressable>
        </View>
        <Pressable
          style={({ pressed }) => [styles.scanButton, pressed && styles.headerButtonPressed]}
          onPress={onOpenScanner}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="扫码连接"
        >
          <ScanIcon />
        </Pressable>
      </View>

      {statusVisible ? (
        <Pressable
          style={({ pressed }) => [styles.statusOverlay, pressed && styles.statusPressed]}
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel="连接状态，点击打开设置"
        >
          <View
            style={[
              styles.statusDot,
              statusTone === 'on' && styles.statusDotOn,
              statusTone === 'warn' && styles.statusDotWarn,
            ]}
          />
          <Text style={styles.statusText} numberOfLines={1}>
            {statusText}
          </Text>
          <Text style={styles.statusArrow}>›</Text>
        </Pressable>
      ) : null}

      {error && session && connected ? (
        <View style={styles.errorBar}>
          <Text style={styles.errorBarText} numberOfLines={2}>
            同步失败：{error}
          </Text>
        </View>
      ) : null}

      {!linkState.ready || loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.chatGreen} />
          <Text style={styles.centerHint}>正在加载会话…</Text>
        </View>
      ) : !session ? (
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Text style={styles.emptyIconText}>聊</Text>
          </View>
          <Text style={styles.emptyTitle}>还没有连接电脑</Text>
          <Text style={styles.emptyHint}>
            请前往「我的 › 设置」连接局域网内的 Unyra 电脑，或点击右上角扫码快速连接。Agent 在电脑端运行，会话与消息会同步到这里。
          </Text>
          <Pressable
            style={({ pressed }) => [styles.emptyButton, pressed && styles.buttonPressed]}
            onPress={onOpenSettings}
            accessibilityRole="button"
          >
            <Text style={styles.emptyButtonText}>前往设置连接</Text>
          </Pressable>
        </View>
      ) : chats.length === 0 ? (
        <View style={styles.center}>
          {session && !linkState.online ? (
            <>
              <ActivityIndicator size="small" color={colors.chatGreen} />
              <Text style={styles.emptyTitle}>正在连接电脑…</Text>
              <Text style={styles.emptyHint}>
                请确认电脑端 Unyra 正在运行，且手机与电脑连接在同一个 Wi-Fi / 局域网。
              </Text>
            </>
          ) : (
            <>
              <View style={styles.emptyIcon}>
                <Text style={styles.emptyIconText}>聊</Text>
              </View>
              <Text style={styles.emptyTitle}>
                {selectedGoalTitle ? `「${selectedGoalTitle}」还没有会话` : '还没有会话'}
              </Text>
              <Text style={styles.emptyHint}>
                仅同步当前选择目标下的群聊与私聊。可在左上角切换目标，或在电脑端创建学习目标 / 与 Agent 对话。
              </Text>
              <Pressable
                style={({ pressed }) => [styles.emptyButton, pressed && styles.buttonPressed]}
                onPress={onRefresh}
                accessibilityRole="button"
              >
                <Text style={styles.emptyButtonText}>刷新会话</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={chats}
          keyExtractor={(item) => item.id}
          renderItem={renderRow}
          refreshing={refreshing}
          onRefresh={onRefresh}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}

      <ChatActionSheet
        target={actionTarget}
        onClose={() => setActionTarget(null)}
        onMarkUnread={onMarkUnread}
        onTogglePin={onTogglePin}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.chatBg,
  },
  header: {
    height: 48,
    paddingLeft: 14,
    paddingRight: 4,
    backgroundColor: colors.headerBg,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: colors.text,
    flexShrink: 0,
  },
  goalChip: {
    marginLeft: 8,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 26,
    paddingHorizontal: 7,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.055)',
  },
  goalChipPressed: {
    backgroundColor: 'rgba(0,0,0,0.1)',
  },
  goalChipText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  goalChipArrow: {
    fontSize: 10,
    color: colors.muted,
    marginTop: 1,
  },
  scanButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButtonPressed: {
    opacity: 0.55,
  },
  scanIcon: {
    width: 23,
    height: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCorner: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderColor: colors.text,
  },
  scanTL: {
    top: 0,
    left: 0,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 2,
  },
  scanTR: {
    top: 0,
    right: 0,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 2,
  },
  scanBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderBottomLeftRadius: 2,
  },
  scanBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 2,
  },
  scanLine: {
    width: 19,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.text,
  },
  statusOverlay: {
    position: 'absolute',
    top: 54,
    left: 10,
    right: 10,
    zIndex: 30,
    elevation: 4,
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.98)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#DCDCDC',
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  statusPressed: {
    backgroundColor: '#F2F2F2',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 7,
  },
  statusDotOn: {
    backgroundColor: colors.chatGreen,
  },
  statusDotOff: {
    backgroundColor: colors.faint,
  },
  statusDotWarn: {
    backgroundColor: '#E68A3E',
  },
  statusText: {
    flex: 1,
    fontSize: 12,
    color: colors.muted,
  },
  statusArrow: {
    fontSize: 18,
    lineHeight: 20,
    color: colors.faint,
    marginLeft: 6,
  },
  errorBar: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: colors.dangerSoft,
  },
  errorBarText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.danger,
  },
  list: {
    flex: 1,
    backgroundColor: colors.rowBg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.rowBg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowPinned: {
    backgroundColor: '#F3F3F3',
  },
  rowPressed: {
    backgroundColor: colors.rowPressed,
  },
  rowBody: {
    flex: 1,
    marginLeft: 10,
    minWidth: 0,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
    minWidth: 0,
  },
  pinTag: {
    marginRight: 5,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    backgroundColor: 'rgba(7,193,96,0.12)',
  },
  pinTagText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: colors.chatGreen,
  },
  title: {
    flexShrink: 1,
    fontSize: 15.5,
    fontWeight: '600',
    color: colors.text,
  },
  time: {
    fontSize: 11,
    color: colors.faint,
  },
  bottomLine: {
    marginTop: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  preview: {
    flex: 1,
    fontSize: 13,
    color: colors.muted,
    marginRight: 8,
  },
  previewRunning: {
    color: colors.chatGreen,
    fontWeight: '600',
  },
  unreadBadge: {
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    paddingHorizontal: 5,
    backgroundColor: colors.badge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginLeft: 68,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 38,
    backgroundColor: colors.chatBg,
  },
  centerHint: {
    fontSize: 14,
    color: colors.muted,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#DCDCDC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyIconText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  emptyHint: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: 18,
    height: 42,
    paddingHorizontal: 26,
    borderRadius: 6,
    backgroundColor: colors.chatGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  buttonPressed: {
    opacity: 0.78,
  },
});