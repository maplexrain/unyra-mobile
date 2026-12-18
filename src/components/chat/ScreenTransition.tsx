import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';

/**
 * Lightweight screen transition used by App's custom stack/tab navigation.
 * Forward screens slide in from the right; back/previous screens slide in from the left.
 */
export function ScreenTransition({
  direction = 'forward',
  children,
}: {
  direction?: 'forward' | 'back';
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 230,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress]);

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
    <Animated.View style={[styles.fill, { opacity, transform: [{ translateX }] }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});