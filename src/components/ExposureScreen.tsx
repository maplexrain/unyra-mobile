import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { linkClient, type LinkClientState } from '../link/client';
import { getPlatform } from '../link/storage';
import { colors } from '../theme';

const PLATFORM_LABEL: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  web: 'Web 预览',
  unknown: '未知平台',
};

export function ExposureScreen({ state }: { state: LinkClientState }) {
  const [manualValue, setManualValue] = useState('');
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);

  const ackedCount = state.exposedDesktops.filter((d) => d.acked).length;

  let exposureSummary: string;
  if (ackedCount > 0) {
    exposureSummary = `已向 ${ackedCount} 台电脑暴露本机，请在电脑端点击「发起连接」。`;
  } else if (state.exposedDesktops.length > 0) {
    exposureSummary = '已发现电脑，正在向电脑暴露本机…';
  } else if (state.scanning) {
    exposureSummary = '正在搜索同一局域网内的 Unyra 电脑端，并暴露本机…';
  } else {
    exposureSummary = '等待搜索局域网内的 Unyra 电脑端。';
  }

  const handleAddManual = async () => {
    if (manualBusy) return;
    setManualError(null);
    setManualSuccess(null);
    setManualBusy(true);
    const result = await linkClient.addManualDesktop(manualValue);
    setManualBusy(false);
    if (result.ok) {
      setManualValue('');
      setManualSuccess('已添加电脑，正在暴露本机，等待电脑端发起连接。');
    } else {
      setManualError(result.error || '添加失败，请检查地址');
    }
  };

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionLabel}>本机</Text>
          <View style={styles.ipBadge}>
            <Text style={styles.ipBadgeText}>
              {state.localIp ? `局域网 IP ${state.localIp}` : '未获取到局域网 IP'}
            </Text>
          </View>
        </View>
        <Text style={styles.deviceName}>{state.deviceName || '正在读取设备名称…'}</Text>
        <Text style={styles.deviceMeta}>
          {PLATFORM_LABEL[getPlatform()] || '未知平台'}
          {state.deviceModel ? ` · ${state.deviceModel}` : ''}
        </Text>
        <View style={styles.divider} />
        <View style={styles.exposureRow}>
          <View style={styles.pulseDot} />
          <Text style={styles.exposureText}>{exposureSummary}</Text>
        </View>
        {!state.localIp ? (
          <Text style={styles.hintText}>
            当前环境无法自动获取局域网 IP（例如浏览器预览或未连接 Wi-Fi），可在下方手动输入电脑地址。
          </Text>
        ) : null}
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>局域网中的电脑</Text>
        <Pressable
          onPress={() => void linkClient.rescan()}
          disabled={state.scanning}
          style={({ pressed }) => [
            styles.rescanButton,
            state.scanning && styles.rescanDisabled,
            pressed && !state.scanning && styles.pressed,
          ]}
          accessibilityRole="button"
        >
          {state.scanning ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Text style={styles.rescanText}>重新搜索</Text>
          )}
        </Pressable>
      </View>

      {state.exposedDesktops.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>{state.scanning ? '正在搜索电脑…' : '未发现电脑'}</Text>
          <Text style={styles.emptyText}>请确认以下条件：</Text>
          <Text style={styles.emptyBullet}>• 电脑端 Unyra 已启动，且系统防火墙允许局域网访问</Text>
          <Text style={styles.emptyBullet}>• 手机与电脑连接在同一个 Wi-Fi / 局域网</Text>
          <Text style={styles.emptyBullet}>• 电脑端监听端口 51910 未被其他程序占用</Text>
          <Text style={styles.emptyFootnote}>
            发现电脑后会自动向它暴露本机。电脑端点「发起连接」后，手机会弹出 4 位验证码页面。
          </Text>
        </View>
      ) : (
        <View style={styles.desktopList}>
          {state.exposedDesktops.map((desktop) => (
            <View key={desktop.serverId} style={styles.desktopCard}>
              <View style={styles.desktopTopRow}>
                <View style={styles.flexShrink}>
                  <Text style={styles.desktopName}>{desktop.serverName || 'Unyra 电脑'}</Text>
                  <Text style={styles.desktopAddress}>
                    {desktop.host}:{desktop.port}
                    {desktop.version ? ` · v${desktop.version}` : ''}
                  </Text>
                </View>
                <View style={[styles.stateBadge, desktop.acked ? styles.stateBadgeReady : styles.stateBadgePending]}>
                  <Text style={[styles.stateBadgeText, desktop.acked ? styles.stateBadgeTextReady : styles.stateBadgeTextPending]}>
                    {desktop.acked ? '已暴露 · 待配对' : '连接中…'}
                  </Text>
                </View>
              </View>
              <Text style={styles.desktopHint}>
                {desktop.acked
                  ? '请在该电脑端的「局域网互联 → 设备配对」中点击「发起连接」。'
                  : '正在与电脑建立暴露通道…'}
              </Text>
            </View>
          ))}
          <Text style={styles.listFootnote}>
            电脑端发起连接后，手机会自动弹出数字验证页面，输入电脑端显示的 4 位验证码即可完成配对。
          </Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>手动输入电脑地址</Text>
        <Text style={styles.cardSubtitle}>
          自动发现失败，或在模拟器 / 浏览器中预览时使用。格式为「IP:端口」，端口默认 51910。
        </Text>
        <TextInput
          value={manualValue}
          onChangeText={(text) => {
            setManualValue(text);
            if (manualError) setManualError(null);
            if (manualSuccess) setManualSuccess(null);
          }}
          placeholder="例如 192.168.1.10:51910"
          placeholderTextColor={colors.faint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          editable={!manualBusy}
          onSubmitEditing={() => void handleAddManual()}
          style={styles.input}
          accessibilityLabel="电脑地址"
        />
        {manualError ? <Text style={styles.errorText}>{manualError}</Text> : null}
        {manualSuccess ? <Text style={styles.successText}>{manualSuccess}</Text> : null}
        <Pressable
          onPress={() => void handleAddManual()}
          disabled={manualBusy || !manualValue.trim()}
          style={({ pressed }) => [
            styles.addButton,
            (manualBusy || !manualValue.trim()) && styles.addButtonDisabled,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
        >
          {manualBusy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.addButtonText}>添加电脑并暴露本机</Text>
          )}
        </Pressable>
      </View>

      <Text style={styles.footerNote}>
        请保持 Unyra 在前台运行，应用切到后台后局域网暴露可能会被系统暂停。
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  flexShrink: {
    flex: 1,
    marginRight: 10,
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
  ipBadge: {
    borderRadius: 999,
    backgroundColor: colors.inputBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  ipBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.muted,
  },
  deviceName: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.3,
  },
  deviceMeta: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
  },
  exposureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    marginTop: 5,
  },
  exposureText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
    fontWeight: '500',
  },
  hintText: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  rescanButton: {
    minWidth: 84,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rescanDisabled: {
    opacity: 0.65,
  },
  rescanText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.accent,
  },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#D4CFC3',
    backgroundColor: 'rgba(255,255,255,0.55)',
    padding: 18,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 4,
  },
  emptyBullet: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  emptyFootnote: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 18,
    color: colors.faint,
  },
  desktopList: {
    gap: 10,
  },
  desktopCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  desktopTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  desktopName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  desktopAddress: {
    marginTop: 3,
    fontSize: 12,
    color: colors.muted,
  },
  stateBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stateBadgeReady: {
    backgroundColor: colors.successSoft,
  },
  stateBadgePending: {
    backgroundColor: colors.accentSoft,
  },
  stateBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  stateBadgeTextReady: {
    color: colors.success,
  },
  stateBadgeTextPending: {
    color: colors.accent,
  },
  desktopHint: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
  listFootnote: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.faint,
    paddingHorizontal: 2,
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
  input: {
    marginTop: 14,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.inputBg,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.text,
  },
  errorText: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 18,
    color: colors.danger,
  },
  successText: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 18,
    color: colors.success,
  },
  addButton: {
    marginTop: 14,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonDisabled: {
    opacity: 0.45,
  },
  addButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.78,
  },
  footerNote: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.faint,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
});