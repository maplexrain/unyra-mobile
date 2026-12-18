import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { PairingRequestState } from '../link/protocol';
import { colors } from '../theme';

interface Props {
  request: PairingRequestState | null;
  busy: boolean;
  error: string | null;
  onSubmit: (code: string) => void;
  onCancel: () => void;
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function PairingModal({ request, busy, error, onSubmit, onCancel }: Props) {
  const sessionId = request?.sessionId;
  const expiresAt = request?.expiresAt ?? 0;
  const explicitlyExpired = Boolean(request?.expired);
  const [codeState, setCodeState] = useState<{ key?: string; value: string }>({
    key: sessionId,
    value: '',
  });
  const [now, setNow] = useState(() => Date.now());
  const code = codeState.key === sessionId ? codeState.value : '';
  const setCode = (value: string) => setCodeState({ key: sessionId, value });

  useEffect(() => {
    if (!sessionId) return;
    const kick = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => {
      clearTimeout(kick);
      clearInterval(timer);
    };
  }, [sessionId]);

  if (!request) return null;

  const secondsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const expired = explicitlyExpired || secondsLeft <= 0;
  const canSubmit = !busy && !expired && code.length === 4;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Text style={styles.iconText}>#</Text>
          </View>
          <Text style={styles.title}>连接到 {request.desktopName}</Text>
          <Text style={styles.subtitle}>请输入电脑端显示的 4 位数字验证码</Text>

          <TextInput
            value={code}
            onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            editable={!busy && !expired}
            placeholder="••••"
            placeholderTextColor={colors.faint}
            style={[styles.codeInput, expired && styles.codeInputDisabled]}
            accessibilityLabel="4 位数字验证码"
          />

          <View style={styles.metaRow}>
            <Text style={styles.hostText}>
              {request.host}:{request.port}
            </Text>
            {expired ? (
              <Text style={styles.expiredText}>验证码已过期</Text>
            ) : (
              <Text style={styles.countdownText}>剩余 {formatCountdown(secondsLeft)}</Text>
            )}
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {expired && !error ? (
            <Text style={styles.expiredHint}>请在电脑端重新发起连接，手机端会再次弹出验证页面。</Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              style={({ pressed }) => [styles.button, styles.cancelButton, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>{expired ? '关闭' : '取消'}</Text>
            </Pressable>
            <Pressable
              onPress={() => onSubmit(code)}
              disabled={!canSubmit}
              style={({ pressed }) => [
                styles.button,
                styles.confirmButton,
                !canSubmit && styles.buttonDisabled,
                pressed && canSubmit && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.confirmText}>确定并连接</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(31, 27, 23, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 26,
    paddingBottom: 22,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#1F1B17',
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  iconCircle: {
    alignSelf: 'center',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  iconText: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.accent,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    color: colors.muted,
  },
  codeInput: {
    marginTop: 20,
    height: 64,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.inputBg,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: 16,
    paddingLeft: 16,
    textAlign: 'center',
    color: colors.text,
  },
  codeInputDisabled: {
    opacity: 0.5,
  },
  metaRow: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  hostText: {
    fontSize: 12,
    color: colors.faint,
  },
  countdownText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
  },
  expiredText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.danger,
  },
  errorBox: {
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.danger,
  },
  expiredHint: {
    marginTop: 14,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  actions: {
    marginTop: 20,
    flexDirection: 'row',
    gap: 10,
  },
  button: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    flex: 1,
    backgroundColor: colors.inputBg,
  },
  confirmButton: {
    flex: 1.6,
    backgroundColor: colors.accent,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.78,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  confirmText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});