import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { EmojiPanel, PlusPanel } from './ComposerPanels';

export type ComposerPanelKind = 'emoji' | 'plus';

const PANEL_HEIGHT: Record<ComposerPanelKind, number> = {
  emoji: 258,
  plus: 204,
};

/**
 * Animated bottom panel host (WeChat-style): keeps the last panel content mounted while
 * collapsing and pushes the composer up by animating height + opacity + translateY together.
 * The caller suppresses the soft keyboard with `showSoftInputOnFocus={false}` while the panel is
 * expanded, so the field may keep focus (caret + insertion position) without summoning the IME.
 */
export function ComposerPanelHost({
  expanded,
  shown,
  onPickEmoji,
  onCloseEmoji,
  onPickAlbum,
  onPickCamera,
  onPickFile,
  busy,
}: {
  expanded: boolean;
  shown: ComposerPanelKind;
  onPickEmoji: (emoji: string) => void;
  onCloseEmoji: () => void;
  onPickAlbum: () => void;
  onPickCamera: () => void;
  onPickFile: () => void;
  busy?: boolean;
}) {
  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));
  const [height] = useState(() => new Animated.Value(expanded ? PANEL_HEIGHT[shown] : 0));

  useEffect(() => {
    const targetHeight = expanded ? PANEL_HEIGHT[shown] : 0;
    const animation = Animated.parallel([
      Animated.timing(progress, {
        toValue: expanded ? 1 : 0,
        duration: expanded ? 190 : 160,
        easing: expanded ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(height, {
        toValue: targetHeight,
        duration: expanded ? 210 : 170,
        easing: expanded ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [expanded, shown, progress, height]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [16, 0],
  });

  return (
    <Animated.View
      pointerEvents={expanded ? 'auto' : 'none'}
      accessibilityElementsHidden={!expanded}
      importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
      style={[styles.host, { height, opacity: progress, transform: [{ translateY }] }]}
    >
      {shown === 'emoji' ? (
        <EmojiPanel onPick={onPickEmoji} onClose={onCloseEmoji} />
      ) : (
        <PlusPanel
          onPickAlbum={onPickAlbum}
          onPickCamera={onPickCamera}
          onPickFile={onPickFile}
          busy={busy}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    overflow: 'hidden',
    backgroundColor: '#F7F7F7',
  },
});