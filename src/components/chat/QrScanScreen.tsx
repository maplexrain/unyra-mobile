import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { linkClient } from '../../link/client';
import { colors } from '../../theme';

type Phase = 'scan' | 'pairing' | 'error';

function ScanFrame() {
  return (
    <View style={styles.frame}>
      <View style={[styles.corner, styles.cornerTL]} />
      <View style={[styles.corner, styles.cornerTR]} />
      <View style={[styles.corner, styles.cornerBL]} />
      <View style={[styles.corner, styles.cornerBR]} />
      <View style={styles.scanLine} />
    </View>
  );
}

export function QrScanScreen({
  onBack,
  onConnected,
}: {
  onBack: () => void;
  onConnected: () => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>('scan');
  const [error, setError] = useState<string | null>(null);
  const scannedRef = useRef(false);
  const requestedRef = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted && !requestedRef.current) {
      requestedRef.current = true;
      void requestPermission();
    }
  }, [permission, requestPermission]);

  const handleScan = async (data: string) => {
    if (scannedRef.current || phase !== 'scan' || !data) return;
    scannedRef.current = true;
    setError(null);
    setPhase('pairing');
    const res = await linkClient.pairWithQr(data);
    if (res.ok) {
      onConnected();
      return;
    }
    setError(res.error || '扫码连接失败');
    setPhase('error');
  };

  const retry = () => {
    scannedRef.current = false;
    setError(null);
    setPhase('scan');
  };

  const granted = Boolean(permission?.granted);

  return (
    <View style={styles.container}>
      {granted && phase === 'scan' ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={(result) => {
            if (typeof result?.data === 'string') void handleScan(result.data);
          }}
        />
      ) : null}

      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Pressable
            onPress={onBack}
            style={styles.backButton}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="返回首页"
          >
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>
          <Text style={styles.title}>扫码连接</Text>
          <View style={styles.topRightSpacer} />
        </View>

        <View style={styles.body}>
          {!permission ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color="#FFFFFF" />
              <Text style={styles.hintText}>正在准备相机…</Text>
            </View>
          ) : !granted ? (
            <View style={styles.centerBox}>
              <View style={styles.permIcon}>
                <Text style={styles.permIconText}>扫</Text>
              </View>
              <Text style={styles.permTitle}>需要相机权限</Text>
              <Text style={styles.hintText}>
                Unyra 需要使用相机扫描电脑端配对二维码，仅在扫码时使用相机。
              </Text>
              {permission.canAskAgain ? (
                <Pressable
                  style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  onPress={() => void requestPermission()}
                  accessibilityRole="button"
                >
                  <Text style={styles.primaryButtonText}>允许使用相机</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  onPress={() => void Linking.openSettings().catch(() => {})}
                  accessibilityRole="button"
                >
                  <Text style={styles.primaryButtonText}>打开系统设置</Text>
                </Pressable>
              )}
              <Text style={styles.smallHint}>也可以在「设置」中通过 4 位验证码连接电脑</Text>
            </View>
          ) : phase === 'pairing' ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color="#FFFFFF" />
              <Text style={styles.permTitle}>正在连接电脑…</Text>
              <Text style={styles.hintText}>正在校验二维码并完成配对，请稍候</Text>
            </View>
          ) : phase === 'error' ? (
            <View style={styles.centerBox}>
              <View style={[styles.permIcon, styles.errorIcon]}>
                <Text style={styles.permIconText}>!</Text>
              </View>
              <Text style={styles.permTitle}>连接失败</Text>
              <Text style={styles.hintText}>{error || '扫码连接失败'}</Text>
              <Pressable
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                onPress={retry}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>重新扫描</Text>
              </Pressable>
              <Pressable onPress={onBack} style={styles.textButton} accessibilityRole="button">
                <Text style={styles.textButtonLabel}>返回首页</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.centerBox}>
              <ScanFrame />
              <Text style={styles.permTitle}>对准电脑端 Unyra 的配对二维码</Text>
              <Text style={styles.hintText}>
                在电脑端打开「局域网连接」即可看到二维码，手机与电脑需连接同一个 Wi-Fi。
              </Text>
              <Text style={styles.smallHint}>二维码一次性有效，扫码成功后会自动刷新</Text>
              <Pressable onPress={onBack} style={styles.textButton} accessibilityRole="button">
                <Text style={styles.textButtonLabel}>取消</Text>
              </Pressable>
            </View>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const CORNER = 28;
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  safe: {
    flex: 1,
  },
  topBar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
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
    color: '#FFFFFF',
    fontWeight: '300',
    marginTop: -4,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  topRightSpacer: {
    width: 44,
  },
  body: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: 'center',
  },
  centerBox: {
    alignItems: 'center',
    gap: 12,
  },
  frame: {
    width: 248,
    height: 248,
    marginBottom: 14,
    position: 'relative',
    backgroundColor: 'transparent',
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderColor: colors.chatGreen,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 8,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 8,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 8,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 8,
  },
  scanLine: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: '50%',
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(7,193,96,0.85)',
  },
  permIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  errorIcon: {
    backgroundColor: 'rgba(220,38,38,0.3)',
  },
  permIconText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
  },
  permTitle: {
    marginTop: 8,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  hintText: {
    fontSize: 13,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.76)',
    textAlign: 'center',
  },
  smallHint: {
    fontSize: 11.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.5)',
    textAlign: 'center',
  },
  primaryButton: {
    marginTop: 10,
    height: 42,
    paddingHorizontal: 26,
    borderRadius: 7,
    backgroundColor: colors.chatGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  textButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  textButtonLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
  },
});