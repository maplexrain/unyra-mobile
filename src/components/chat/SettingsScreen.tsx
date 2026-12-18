import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { LinkClientState } from '../../link/client';
import {
  clearMessageCache,
  getMessageCacheStats,
  type MessageCacheStats,
} from '../../chat/messageCache';
import type { MessagePushController } from '../../push/useMessagePush';
import { ConnectedScreen } from '../ConnectedScreen';
import { ExposureScreen } from '../ExposureScreen';
import { colors } from '../../theme';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Settings screen opened from "我的" (or the Home connection banner): LAN connection workflow,
 * chat push switch plus local message cache management.
 */
export function SettingsScreen({
  state,
  push,
  onBack,
}: {
  state: LinkClientState;
  push: MessagePushController;
  onBack: () => void;
}) {
  const [stats, setStats] = useState<MessageCacheStats | null>(null);
  const [clearing, setClearing] = useState(false);
  const [clearedHint, setClearedHint] = useState(false);
  const [pushHint, setPushHint] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void getMessageCacheStats().then((next) => {
      if (alive) setStats(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  const handleClearCache = async () => {
    if (clearing) return;
    setClearing(true);
    setClearedHint(false);
    try {
      await clearMessageCache();
      const next = await getMessageCacheStats();
      setStats(next);
      setClearedHint(true);
    } finally {
      setClearing(false);
    }
  };

  const hasCache = Boolean(stats && stats.entries > 0);

  const pushSubtitle = () => {
    if (!push.supported) return '当前平台不支持系统通知';
    if (pushHint) return pushHint;
    if (!push.enabled) return '已关闭，不会在后台提醒新消息';
    if (push.permission === 'denied') return '系统已禁止通知，点下方按钮去系统设置开启';
    if (push.permission === 'granted') return '不在前台时，收到新消息会弹出通知';
    return '开启后，切到后台也能收到新消息提醒';
  };

  const handleTogglePush = async (next: boolean) => {
    setPushHint(null);
    const res = await push.toggle(next);
    if (!res.ok && res.error) setPushHint(res.error);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          onPress={onBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="返回"
        >
          <Text style={styles.backText}>‹ 返回</Text>
        </Pressable>
        <Text style={styles.headerTitle}>设置</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.sectionBar}>
        <Text style={styles.sectionLabel}>连接与设备</Text>
      </View>
      <View style={styles.flex}>
        {!state.ready ? (
          <View style={styles.loading}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={styles.loadingText}>正在初始化局域网连接…</Text>
          </View>
        ) : state.session ? (
          <ConnectedScreen state={state} />
        ) : (
          <ExposureScreen state={state} />
        )}
      </View>

      <SafeAreaView edges={['bottom']} style={styles.cacheSafe}>
        <View style={styles.cacheCard}>
          <View style={styles.cacheInfo}>
            <Text style={styles.cacheTitle}>消息推送</Text>
            <Text style={styles.cacheSub}>{pushSubtitle()}</Text>
          </View>
          {push.busy ? (
            <ActivityIndicator size="small" color={colors.chatGreen} />
          ) : (
            <Switch
              value={push.enabled}
              onValueChange={(next) => void handleTogglePush(next)}
              disabled={!push.supported}
              trackColor={{ false: '#D9D5CC', true: colors.chatGreen }}
              thumbColor="#FFFFFF"
              accessibilityLabel="消息推送开关"
            />
          )}
        </View>
        {push.supported && push.permission === 'denied' && push.enabled ? (
          <Pressable
            style={({ pressed }) => [styles.pushLink, pressed && styles.pressed]}
            onPress={push.openSystemSettings}
            accessibilityRole="button"
          >
            <Text style={styles.pushLinkText}>去系统设置允许通知</Text>
          </Pressable>
        ) : null}
        <View style={styles.cacheDivider} />
        <View style={styles.cacheCard}>
          <View style={styles.cacheInfo}>
            <Text style={styles.cacheTitle}>消息缓存</Text>
            <Text style={styles.cacheSub}>
              {stats
                ? stats.entries > 0
                  ? `已缓存 ${stats.entries} 个会话${stats.bytes > 0 ? ` · ${formatBytes(stats.bytes)}` : ''}`
                  : '暂无本地缓存'
                : '正在统计…'}
              {clearedHint ? ' · 已清理' : ''}
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => [
              styles.clearButton,
              (!hasCache || clearing) && styles.clearDisabled,
              pressed && hasCache && !clearing ? styles.pressed : null,
            ]}
            onPress={() => void handleClearCache()}
            disabled={clearing || !hasCache}
            accessibilityRole="button"
            accessibilityLabel="清理消息缓存"
          >
            {clearing ? (
              <ActivityIndicator size="small" color={colors.danger} />
            ) : (
              <Text style={styles.clearText}>清理缓存</Text>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    backgroundColor: colors.background,
  },
  backButton: {
    minWidth: 68,
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  backText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.chatGreen,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: colors.text,
  },
  headerSpacer: {
    minWidth: 68,
  },
  sectionBar: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: colors.faint,
  },
  flex: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    color: colors.muted,
  },
  cacheSafe: {
    backgroundColor: colors.headerBg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  cacheCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  cacheDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
    backgroundColor: colors.divider,
  },
  pushLink: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  pushLinkText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.linkBlue,
  },
  cacheInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  cacheTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text,
  },
  cacheSub: {
    fontSize: 11.5,
    color: colors.muted,
  },
  clearButton: {
    height: 34,
    minWidth: 78,
    paddingHorizontal: 12,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E3B4B4',
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearDisabled: {
    opacity: 0.45,
  },
  clearText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger,
  },
  pressed: {
    opacity: 0.7,
  },
});