import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatClockTime } from '../../chat/display';
import { colors } from '../../theme';
import { SenderAvatar } from './ChatAvatar';
import {
  MessageCard,
  type AskCancelHandler,
  type AskSubmitHandler,
  type BubbleMessage,
} from './MessageBubble';
import { MessageSuggestions } from './MessageSuggestions';

const LAYER_OFFSET = 5;

function ordinalOf(index: number): string {
  return String(index + 1).padStart(2, '0');
}

function titleOf(message: BubbleMessage | undefined): string {
  if (!message) return '';
  return message.title?.trim() || (message.kind === 'ask' ? message.ask?.title?.trim() ?? '' : '');
}

/**
 * PC-style stacked card deck: groups consecutive messages from the same agent into a full-width
 * pile whose front card is the active (latest by default) message. Layout mirrors the desktop
 * MessageCardStack: header bar (count + flip controls + expand) above the deck, ordinal/title/time
 * on the card face, upward-peeking layers behind, and suggestions rendered outside the card.
 */
export const CardStack = memo(function CardStack({
  messages,
  isGroup,
  showAvatar,
  showName,
  interactive = true,
  avatarId,
  onSuggestion,
  onAskSubmit,
  onAskCancel,
  onRetry,
}: {
  messages: BubbleMessage[];
  isGroup: boolean;
  showAvatar: boolean;
  showName: boolean;
  interactive?: boolean;
  avatarId?: string;
  onSuggestion?: (text: string) => void;
  onAskSubmit?: AskSubmitHandler;
  onAskCancel?: AskCancelHandler;
  onRetry?: (localId: string) => void;
}) {
  const count = messages.length;
  const [index, setIndex] = useState(Math.max(0, count - 1));
  const [expanded, setExpanded] = useState(false);
  const [tx] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(1));
  const [maxCardHeight, setMaxCardHeight] = useState(0);
  const heightsRef = useRef<Record<string, number>>({});
  const keys = useMemo(() => messages.map((m, i) => m.id || `deck-${i}`), [messages]);
  const onMeasureCard = useCallback(
    (key: string, height: number) => {
      if (height > 0) heightsRef.current[key] = height;
      const max = keys.reduce((acc, k) => Math.max(acc, heightsRef.current[k] ?? 0), 0);
      setMaxCardHeight((prev) => (Math.abs(prev - max) > 0.5 ? max : prev));
    },
    [keys],
  );

  // ChatScreen keys this component by the deck message ids, so a new message remounts it on the latest card.
  const activeIndex = Math.min(Math.max(0, index), Math.max(0, count - 1));
  const active = messages[activeIndex] ?? messages[0];
  const layers = useMemo(() => {
    const depth = Math.min(3, Math.max(0, count - 1));
    return Array.from({ length: depth }, (_, i) => i + 1);
  }, [count]);

  const flipTo = (next: number, direction: 1 | -1) => {
    if (count < 2 || next === activeIndex) return;
    const wrapped = (next + count) % count;
    tx.setValue(direction * 16);
    opacity.setValue(0.35);
    setIndex(wrapped);
    Animated.parallel([
      Animated.timing(tx, {
        toValue: 0,
        duration: 170,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 170,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const sender = messages[0];
  if (!sender || !active) return null;
  const avatar = active.avatarId || avatarId || sender.avatarId;
  const pendingAsk = active.kind === 'ask' && active.ask?.status === 'pending';
  const activeTitle = titleOf(active);

  const avatarNode = showAvatar ? (
    <View style={styles.avatarSlot}>
      <SenderAvatar
        sender="agent"
        senderId={sender.roleId || sender.senderId}
        name={sender.senderName}
        avatarId={avatar}
      />
    </View>
  ) : (
    <View style={styles.avatarSpacer} />
  );

  if (expanded) {
    return (
      <View style={styles.row}>
        {avatarNode}
        <View style={styles.col}>
          {isGroup ? (
            <Text style={styles.senderName} numberOfLines={1}>
              {sender.senderName}
            </Text>
          ) : null}
          <View style={styles.expandedHeader}>
            <Text style={styles.expandedMeta}>卡牌组 · 共 {count} 条</Text>
            <Pressable onPress={() => setExpanded(false)} hitSlop={8} accessibilityRole="button">
              <Text style={styles.linkText}>收起卡牌</Text>
            </Pressable>
          </View>
          {messages.map((message, i) => {
            const title = titleOf(message);
            return (
              <View key={message.id || `expanded-${i}`} style={styles.expandedItem}>
                <View style={styles.cardFace}>
                  <View style={styles.cardHead}>
                    <View style={styles.ordinalPill}>
                      <Text style={styles.ordinalText}>{ordinalOf(i)}</Text>
                    </View>
                    {title ? (
                      <Text style={styles.cardHeadTitle} numberOfLines={1}>
                        {title}
                      </Text>
                    ) : (
                      <View style={styles.cardHeadSpacer} />
                    )}
                    <Text style={styles.cardHeadTime}>{formatClockTime(message.ts)}</Text>
                  </View>
                  <MessageCard
                    message={message}
                    interactive={interactive}
                    onAskSubmit={onAskSubmit}
                    onAskCancel={onAskCancel}
                    suppressTitle
                  />
                  {message.localStatus === 'failed' ? (
                    <Pressable
                      onPress={() => {
                        if (message.localId) onRetry?.(message.localId);
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.failedText}>
                        发送失败{message.localError ? `：${message.localError}` : ''} · 点击重试
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <MessageSuggestions
                  suggestions={message.suggestions}
                  onSuggestion={onSuggestion}
                  interactive={interactive}
                />
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.row}>
      {avatarNode}
      <View style={styles.col}>
        {isGroup && showName ? (
          <Text style={styles.senderName} numberOfLines={1}>
            {sender.senderName}
          </Text>
        ) : null}
        <View style={styles.stackHeader}>
          <View style={styles.countPill}>
            <Text style={styles.countText}>{count} 条消息</Text>
          </View>
          <View style={styles.stackControls}>
            <Pressable
              onPress={() => flipTo(activeIndex - 1, -1)}
              disabled={count < 2}
              hitSlop={6}
              style={({ pressed }) => [
                styles.stepButton,
                count < 2 && styles.stepDisabled,
                pressed && count >= 2 ? styles.pressed : null,
              ]}
              accessibilityRole="button"
              accessibilityLabel="上一张卡牌"
            >
              <Text style={styles.stepText}>‹</Text>
            </Pressable>
            <Text style={styles.counterText}>
              {activeIndex + 1}/{count}
            </Text>
            <Pressable
              onPress={() => flipTo(activeIndex + 1, 1)}
              disabled={count < 2}
              hitSlop={6}
              style={({ pressed }) => [
                styles.stepButton,
                count < 2 && styles.stepDisabled,
                pressed && count >= 2 ? styles.pressed : null,
              ]}
              accessibilityRole="button"
              accessibilityLabel="下一张卡牌"
            >
              <Text style={styles.stepText}>›</Text>
            </Pressable>
            <Pressable
              onPress={() => setExpanded(true)}
              hitSlop={6}
              style={({ pressed }) => [styles.expandButton, pressed ? styles.pressed : null]}
              accessibilityRole="button"
            >
              <Text style={styles.expandText}>展开全部 ({count} 条)</Text>
            </Pressable>
          </View>
        </View>
        <View
          style={[
            styles.deck,
            maxCardHeight > 0 ? { minHeight: maxCardHeight + layers.length * LAYER_OFFSET } : null,
          ]}
        >
          {/* Off-screen measurement copies keep the deck at the tallest card's height so flipping
              between short and tall cards never changes the list placeholder. */}
          <View
            style={styles.measureLayer}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {messages.map((message, i) => {
              const key = keys[i]!;
              const title = titleOf(message);
              return (
                <View
                  key={`measure-${key}`}
                  style={styles.cardFace}
                  onLayout={(e) => onMeasureCard(key, e.nativeEvent.layout.height)}
                >
                  <View style={styles.cardHead}>
                    <View style={styles.ordinalPill}>
                      <Text style={styles.ordinalText}>{ordinalOf(i)}</Text>
                    </View>
                    {title ? (
                      <Text style={styles.cardHeadTitle} numberOfLines={1}>
                        {title}
                      </Text>
                    ) : (
                      <View style={styles.cardHeadSpacer} />
                    )}
                    <Text style={styles.cardHeadTime}>{formatClockTime(message.ts)}</Text>
                  </View>
                  <MessageCard
                    message={message}
                    interactive={interactive}
                    onAskSubmit={onAskSubmit}
                    onAskCancel={onAskCancel}
                    suppressTitle
                  />
                </View>
              );
            })}
          </View>
          <View style={styles.visualWrap}>
            {layers.map((depth) => (
              <View
                key={depth}
                pointerEvents="none"
                style={[
                  styles.layer,
                  {
                    top: (layers.length - depth) * LAYER_OFFSET,
                    zIndex: layers.length - depth + 1,
                    backgroundColor: depth === layers.length ? '#F1F1F1' : '#FAFAFA',
                  },
                ]}
              />
            ))}
            <View style={[styles.frontLayer, { marginTop: layers.length * LAYER_OFFSET }]}>
            <Animated.View style={{ opacity, transform: [{ translateX: tx }] }}>
              <Pressable
                onPress={() => flipTo(activeIndex + 1, 1)}
                disabled={count < 2 || pendingAsk}
                style={({ pressed }) => [
                  styles.cardFace,
                  styles.frontCard,
                  pressed && !pendingAsk && count >= 2 ? styles.frontCardPressed : null,
                ]}
                accessibilityRole="button"
                accessibilityLabel={count >= 2 ? '切换下一张卡牌' : undefined}
              >
                <View style={styles.cardHead}>
                  <View style={styles.ordinalPill}>
                    <Text style={styles.ordinalText}>{ordinalOf(activeIndex)}</Text>
                  </View>
                  {activeTitle ? (
                    <Text style={styles.cardHeadTitle} numberOfLines={1}>
                      {activeTitle}
                    </Text>
                  ) : (
                    <View style={styles.cardHeadSpacer} />
                  )}
                  <Text style={styles.cardHeadTime}>{formatClockTime(active.ts)}</Text>
                </View>
                <MessageCard
                  message={active}
                  interactive={interactive}
                  onAskSubmit={onAskSubmit}
                  onAskCancel={onAskCancel}
                  suppressTitle
                />
              </Pressable>
            </Animated.View>
            </View>
          </View>
        </View>
        <MessageSuggestions
          suggestions={active.suggestions}
          onSuggestion={onSuggestion}
          interactive={interactive}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  avatarSlot: {
    marginHorizontal: 4,
  },
  avatarSpacer: {
    width: 36,
    marginHorizontal: 4,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
  senderName: {
    fontSize: 11,
    color: colors.muted,
    marginBottom: 3,
    marginLeft: 2,
  },
  stackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 5,
  },
  countPill: {
    borderRadius: 999,
    backgroundColor: '#F0F0F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  countText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.muted,
  },
  stackControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepButton: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2F2F2',
  },
  stepDisabled: {
    opacity: 0.4,
  },
  stepText: {
    fontSize: 14,
    lineHeight: 16,
    fontWeight: '700',
    color: colors.muted,
  },
  counterText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.faint,
    minWidth: 22,
    textAlign: 'center',
  },
  expandButton: {
    borderRadius: 6,
    backgroundColor: '#F0FAF3',
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  expandText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.chatGreen,
  },
  deck: {
    width: '100%',
    alignSelf: 'stretch',
    position: 'relative',
  },
  measureLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    opacity: 0,
    zIndex: -1,
  },
  visualWrap: {
    width: '100%',
    position: 'relative',
  },
  frontLayer: {
    zIndex: 20,
    width: '100%',
  },
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D8D8D8',
    elevation: 0,
  },
  cardFace: {
    width: '100%',
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D9D9D9',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  frontCard: {
    shadowColor: '#000000',
    shadowOpacity: 0.09,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  frontCardPressed: {
    backgroundColor: '#FCFCFC',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  ordinalPill: {
    minWidth: 24,
    height: 19,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAF7EF',
    paddingHorizontal: 6,
  },
  ordinalText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1F7A48',
  },
  cardHeadTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.text,
  },
  cardHeadSpacer: {
    flex: 1,
  },
  cardHeadTime: {
    fontSize: 10,
    color: colors.faint,
  },
  pressed: {
    opacity: 0.65,
  },
  expandedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  expandedMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.muted,
  },
  linkText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.chatGreen,
  },
  expandedItem: {
    marginBottom: 7,
  },
  failedText: {
    fontSize: 11.5,
    color: colors.danger,
    marginTop: 4,
  },
});