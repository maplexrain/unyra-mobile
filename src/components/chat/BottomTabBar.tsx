import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';

export type MainTab = 'chats' | 'gloss' | 'resource' | 'me';

function TabIcon({ type, color }: { type: MainTab; color: string }) {
  if (type === 'chats') {
    return (
      <View style={styles.iconBox}>
        <View style={[styles.bubbleIcon, { borderColor: color }]}>
          <View style={styles.bubbleDots}>
            <View style={[styles.bubbleDot, { backgroundColor: color }]} />
            <View style={[styles.bubbleDot, { backgroundColor: color }]} />
            <View style={[styles.bubbleDot, { backgroundColor: color }]} />
          </View>
        </View>
        <View style={[styles.bubbleTail, { borderTopColor: color }]} />
      </View>
    );
  }
  if (type === 'gloss') {
    return (
      <View style={styles.iconBox}>
        <View style={[styles.bookIcon, { borderColor: color }]}>
          <View style={[styles.bookSpine, { backgroundColor: color }]} />
          <View style={styles.bookLines}>
            <View style={[styles.bookLine, { backgroundColor: color }]} />
            <View style={[styles.bookLine, { backgroundColor: color }]} />
            <View style={[styles.bookLineShort, { backgroundColor: color }]} />
          </View>
        </View>
      </View>
    );
  }
  if (type === 'resource') {
    return (
      <View style={styles.iconBox}>
        <View style={styles.stackLayers}>
          <View style={[styles.stackLayer, styles.stackLayerBack, { borderColor: color }]} />
          <View style={[styles.stackLayer, styles.stackLayerMid, { borderColor: color }]} />
          <View style={[styles.stackLayer, styles.stackLayerFront, { borderColor: color }]} />
        </View>
      </View>
    );
  }
  if (type === 'me') {
    return (
      <View style={styles.iconBox}>
        <View style={[styles.personHead, { borderColor: color }]} />
        <View style={[styles.personShoulders, { borderColor: color }]} />
      </View>
    );
  }
  return null;
}

export function BottomTabBar({
  active,
  unreadTotal,
  onChange,
}: {
  active: MainTab;
  unreadTotal: number;
  onChange: (tab: MainTab) => void;
}) {
  const renderTab = (tab: MainTab, label: string) => {
    const selected = active === tab;
    const tint = selected ? colors.chatGreen : colors.tabText;
    return (
      <Pressable
        key={tab}
        style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
        onPress={() => onChange(tab)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
      >
        <View style={styles.iconWrap}>
          <TabIcon type={tab} color={tint} />
          {tab === 'chats' && unreadTotal > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unreadTotal > 99 ? '99+' : String(unreadTotal)}</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.label, { color: tint }, selected && styles.labelActive]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.bar}>
      {renderTab('chats', '消息')}
      {renderTab('gloss', '释义')}
      {renderTab('resource', '资源')}
      {renderTab('me', '我的')}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 54,
    flexDirection: 'row',
    backgroundColor: colors.headerBg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabPressed: {
    opacity: 0.65,
  },
  iconWrap: {
    width: 30,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleIcon: {
    width: 24,
    height: 19,
    borderWidth: 1.8,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  bubbleDots: {
    flexDirection: 'row',
    gap: 3,
  },
  bubbleDot: {
    width: 3.2,
    height: 3.2,
    borderRadius: 1.6,
  },
  bubbleTail: {
    position: 'absolute',
    bottom: 1,
    left: 5,
    width: 0,
    height: 0,
    borderLeftWidth: 3,
    borderRightWidth: 3,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  bookIcon: {
    width: 22,
    height: 21,
    borderWidth: 1.8,
    borderRadius: 5,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 3,
  },
  bookSpine: {
    width: 1.8,
    height: 16,
    borderRadius: 1,
  },
  bookLines: {
    flex: 1,
    gap: 3,
  },
  bookLine: {
    height: 1.8,
    borderRadius: 1,
  },
  bookLineShort: {
    height: 1.8,
    width: '65%',
    borderRadius: 1,
  },
  stackLayers: {
    width: 24,
    height: 22,
  },
  stackLayer: {
    position: 'absolute',
    width: 17,
    height: 9,
    borderRadius: 3,
    borderWidth: 1.6,
    backgroundColor: 'transparent',
  },
  stackLayerBack: {
    top: 0,
    left: 6,
    opacity: 0.45,
  },
  stackLayerMid: {
    top: 4.5,
    left: 3,
    opacity: 0.7,
  },
  stackLayerFront: {
    top: 9,
    left: 0,
  },
  personHead: {
    position: 'absolute',
    top: 2,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.8,
  },
  personShoulders: {
    position: 'absolute',
    bottom: 2,
    width: 20,
    height: 11,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    borderWidth: 1.8,
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
  },
  labelActive: {
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -12,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: colors.badge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});