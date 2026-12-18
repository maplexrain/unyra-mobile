import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { linkClient, type LinkClientState } from '../link/client';
import { colors } from '../theme';

function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '未知';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ConnectedScreen({ state }: { state: LinkClientState }) {
  const session = state.session;
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [confirmingUnpair, setConfirmingUnpair] = useState(false);
  const [unpairing, setUnpairing] = useState(false);

  if (!session) return null;

  const pingBusy = state.pingBusy || testing;

  const handleTest = async () => {
    if (pingBusy) return;
    setTestError(null);
    setTesting(true);
    try {
      const result = await linkClient.testConnection();
      if (!result.ok) setTestError(result.error || '测试连接失败');
    } finally {
      setTesting(false);
    }
  };

  const handleUnpair = async () => {
    if (unpairing) return;
    setUnpairing(true);
    try {
      await linkClient.unpair();
    } finally {
      setUnpairing(false);
      setConfirmingUnpair(false);
    }
  };

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionLabel}>已配对电脑</Text>
          <View style={[styles.onlineBadge, state.online ? styles.onlineBadgeOn : styles.onlineBadgeOff]}>
            <View style={[styles.onlineDot, state.online ? styles.onlineDotOn : styles.onlineDotOff]} />
            <Text style={[styles.onlineText, state.online ? styles.onlineTextOn : styles.onlineTextOff]}>
              {state.online ? '已连接' : '重连中'}
            </Text>
          </View>
        </View>
        <Text style={styles.desktopName}>{session.desktopName || 'Unyra 电脑'}</Text>
        <Text style={styles.desktopMeta}>
          {session.host}:{session.port}
          {session.desktopVersion ? ` · v${session.desktopVersion}` : ''}
        </Text>

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>配对时间</Text>
          <Text style={styles.infoValue}>{formatTimestamp(session.pairedAt)}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>本机名称</Text>
          <Text style={styles.infoValue}>{state.deviceName || 'Unyra 移动端'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>设备标识</Text>
          <Text style={styles.infoValue} numberOfLines={1}>
            {state.deviceId}
          </Text>
        </View>

        <View style={[styles.connectionNote, state.online ? styles.connectionNoteOn : styles.connectionNoteOff]}>
          <Text style={[styles.connectionNoteText, state.online ? styles.connectionNoteTextOn : styles.connectionNoteTextOff]}>
            {state.online
              ? '鉴权通道正常：移动端请求会自动携带 Bearer Token。'
              : '与电脑的连接中断，正在自动重连。请确认电脑端 Unyra 正在运行，且与本机处于同一局域网。'}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>连接测试</Text>
        <Text style={styles.cardSubtitle}>
          向电脑端发送需要鉴权的 POST /api/link/ping 请求，验证登录令牌仍然有效。
        </Text>
        <Pressable
          onPress={() => void handleTest()}
          disabled={pingBusy}
          style={({ pressed }) => [
            styles.primaryButton,
            pingBusy && styles.buttonDisabled,
            pressed && !pingBusy && styles.pressed,
          ]}
          accessibilityRole="button"
        >
          {pingBusy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryButtonText}>发送测试请求</Text>
          )}
        </Pressable>
        {state.pingResult ? (
          <View style={styles.resultBox}>
            <Text style={styles.resultText}>{state.pingResult}</Text>
          </View>
        ) : null}
        {testError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{testError}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>解除配对</Text>
        <Text style={styles.cardSubtitle}>
          解除后电脑端会立即撤销本机令牌，本机将回到暴露与搜索状态，需要重新输入验证码配对。
        </Text>
        {!confirmingUnpair ? (
          <Pressable
            onPress={() => setConfirmingUnpair(true)}
            style={({ pressed }) => [styles.outlineDangerButton, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.outlineDangerText}>解除配对</Text>
          </Pressable>
        ) : (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>确定解除与「{session.desktopName}」的配对？</Text>
            <View style={styles.confirmActions}>
              <Pressable
                onPress={() => setConfirmingUnpair(false)}
                disabled={unpairing}
                style={({ pressed }) => [styles.confirmButton, styles.confirmCancel, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.confirmCancelText}>取消</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleUnpair()}
                disabled={unpairing}
                style={({ pressed }) => [
                  styles.confirmButton,
                  styles.confirmDanger,
                  unpairing && styles.buttonDisabled,
                  pressed && !unpairing && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                {unpairing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmDangerText}>确定解除</Text>
                )}
              </Pressable>
            </View>
          </View>
        )}
      </View>

      <View style={styles.securityCard}>
        <Text style={styles.securityTitle}>通信安全</Text>
        <Text style={styles.securityItem}>• 电脑端只接受局域网内已暴露设备的配对请求</Text>
        <Text style={styles.securityItem}>• 4 位验证码只显示在电脑端，5 次错误后配对会话立即作废</Text>
        <Text style={styles.securityItem}>• 登录令牌保存在系统安全存储（Keychain / Keystore）</Text>
        <Text style={styles.securityItem}>• 后续请求使用 Authorization: Bearer 令牌鉴权</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 16,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: colors.faint,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  onlineBadgeOn: {
    backgroundColor: colors.successSoft,
  },
  onlineBadgeOff: {
    backgroundColor: colors.accentSoft,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  onlineDotOn: {
    backgroundColor: colors.success,
  },
  onlineDotOff: {
    backgroundColor: colors.accent,
  },
  onlineText: {
    fontSize: 11,
    fontWeight: '700',
  },
  onlineTextOn: {
    color: colors.success,
  },
  onlineTextOff: {
    color: colors.accent,
  },
  desktopName: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.3,
  },
  desktopMeta: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    gap: 12,
  },
  infoLabel: {
    fontSize: 13,
    color: colors.muted,
  },
  infoValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  connectionNote: {
    marginTop: 14,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  connectionNoteOn: {
    backgroundColor: colors.successSoft,
  },
  connectionNoteOff: {
    backgroundColor: colors.accentSoft,
  },
  connectionNoteText: {
    fontSize: 12,
    lineHeight: 18,
  },
  connectionNoteTextOn: {
    color: colors.success,
  },
  connectionNoteTextOff: {
    color: colors.accent,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  cardSubtitle: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
  primaryButton: {
    marginTop: 14,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.78,
  },
  resultBox: {
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: colors.successSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resultText: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.success,
  },
  errorBox: {
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.danger,
  },
  outlineDangerButton: {
    marginTop: 14,
    height: 44,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E7B4B4',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF8F8',
  },
  outlineDangerText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.danger,
  },
  confirmBox: {
    marginTop: 14,
    borderRadius: 14,
    backgroundColor: colors.dangerSoft,
    padding: 14,
  },
  confirmText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.danger,
    fontWeight: '600',
  },
  confirmActions: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 10,
  },
  confirmButton: {
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancel: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  confirmDanger: {
    flex: 1.4,
    backgroundColor: colors.danger,
  },
  confirmCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  confirmDangerText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  securityCard: {
    borderRadius: 18,
    backgroundColor: '#F1EEE7',
    padding: 16,
    gap: 6,
  },
  securityTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
    marginBottom: 2,
  },
  securityItem: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
});