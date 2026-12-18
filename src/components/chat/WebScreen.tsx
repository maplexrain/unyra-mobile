/**
 * In-app browser for web nodes (and pending web links) opened from the resource tree.
 *
 * The resource list used to hand web nodes to `Linking.openURL`, which leaves the app for the system
 * browser and loses the chat context. Everything web-ish now stays inside a WebView with its own
 * header: back button, title, host, reload.
 */
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';
import { WebView, type WebViewHandle } from './webview';

export function WebScreen({
  url,
  title,
  onBack,
}: {
  url: string;
  title: string;
  onBack: () => void;
}) {
  const webRef = useRef<WebViewHandle>(null);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);

  const hostOf = useCallback((value: string): string => {
    try {
      return new URL(value).host || value;
    } catch {
      return value;
    }
  }, []);

  const reload = () => {
    setFailed(false);
    webRef.current?.reload();
  };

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
        <View style={styles.headerText}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title || hostOf(url)}
          </Text>
          <Text style={styles.headerHost} numberOfLines={1}>
            {hostOf(url)}
          </Text>
        </View>
        <Pressable
          onPress={reload}
          style={({ pressed }) => [styles.reloadButton, pressed && styles.pressed]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="刷新"
        >
          <Text style={styles.reloadText}>刷新</Text>
        </Pressable>
      </View>

      {progress > 0 && progress < 1 ? (
        <View style={styles.progressTrack}>
          <View style={[styles.progressBar, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      ) : null}

      {failed ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>这个网页打不开</Text>
          <Text style={styles.emptyHint}>可能是网络不通，或站点不允许在应用内打开。</Text>
          <Pressable
            style={({ pressed }) => [styles.emptyButton, pressed && styles.pressed]}
            onPress={reload}
            accessibilityRole="button"
          >
            <Text style={styles.emptyButtonText}>重试</Text>
          </Pressable>
        </View>
      ) : (
        <WebView
          ref={webRef}
          style={styles.web}
          source={{ uri: url }}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          allowsBackForwardNavigationGestures
          setSupportMultipleWindows={false}
          onLoadProgress={(event) => setProgress(event.nativeEvent.progress)}
          onError={() => setFailed(true)}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.center}>
              <ActivityIndicator size="small" color={colors.chatGreen} />
              <Text style={styles.centerHint}>正在加载…</Text>
            </View>
          )}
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
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  headerHost: {
    marginTop: 1,
    fontSize: 11,
    color: colors.faint,
  },
  reloadButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  reloadText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.chatGreen,
  },
  progressTrack: {
    height: 2,
    backgroundColor: 'transparent',
  },
  progressBar: {
    height: 2,
    backgroundColor: colors.chatGreen,
  },
  web: {
    flex: 1,
    backgroundColor: colors.background,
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