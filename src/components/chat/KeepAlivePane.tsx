import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';

/**
 * Keeps a main tab mounted after its first activation (scroll position, list state and
 * subscriptions survive tab switches) while replaying the horizontal slide-in when re-activated.
 */
export function KeepAlivePane({
  active,
  direction = 'forward',
  children,
}: {
  active: boolean;
  direction?: 'forward' | 'back';
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(1));
  const wasActive = useRef(false);

  useEffect(() => {
    if (active && !wasActive.current) {
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: 230,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
    wasActive.current = active;
  }, [active, progress]);

  const offset = Math.max(64, Math.round(width * 0.24));
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [direction === 'forward' ? offset : -offset, 0],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.6, 1],
    outputRange: [0.45, 0.92, 1],
  });

  return (
    <Animated.View
      pointerEvents={active ? 'auto' : 'none'}
      style={[
        styles.fill,
        !active && styles.hidden,
        active ? { opacity, transform: [{ translateX }] } : null,
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
});