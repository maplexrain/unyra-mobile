import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors } from '../../theme';
import { AlbumIcon, CameraIcon, FileIcon } from './ComposerIcons';

const EMOJI_GROUPS: { key: string; label: string; items: string[] }[] = [
  {
    key: 'faces',
    label: '笑脸',
    items: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
      '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰',
      '😘', '😗', '😋', '😛', '😜', '🤪', '🤨', '🧐',
      '🤓', '😎', '🥳', '😏', '😒', '😞', '😔', '😟',
      '😕', '🙁', '😣', '😖', '😫', '😩', '🥺', '😢',
      '😭', '😤', '😠', '😡', '🤯', '😳', '🥵', '🥶',
      '😱', '😨', '😰', '🤗', '🤔', '🤭', '🤫', '😴',
    ],
  },
  {
    key: 'gestures',
    label: '手势',
    items: [
      '👍', '👎', '👌', '✌️', '🤞', '🤟', '🤘', '🤙',
      '👈', '👉', '👆', '👇', '☝️', '👏', '🙌', '🤝',
      '🙏', '💪', '👋', '🤚', '🖐️', '✋', '🖖', '👊',
    ],
  },
  {
    key: 'nature',
    label: '自然',
    items: [
      '🐢', '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻',
      '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵',
      '🌸', '🌺', '🌻', '🌹', '🌱', '🌲', '🌳', '🍀',
      '🌈', '☀️', '🌙', '⭐', '✨', '⚡', '🔥', '❄️',
    ],
  },
  {
    key: 'food',
    label: '食物',
    items: [
      '🍎', '🍊', '🍋', '🍉', '🍇', '🍓', '🍒', '🍑',
      '🥑', '🍞', '🥐', '🍔', '🍟', '🍕', '🍜', '🍚',
      '🍰', '🍩', '🍪', '🍫', '🍬', '☕', '🍵', '🧋',
    ],
  },
  {
    key: 'symbols',
    label: '符号',
    items: [
      '✅', '❌', '❗', '❓', '💯', '🔥', '🎉', '🎊',
      '💡', '📌', '📝', '📚', '✏️', '⏰', '⏳', '🚀',
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '💔',
    ],
  },
];

/** Inline emoji panel rendered below the composer so it pushes the input upward. */
export function EmojiPanel({
  onPick,
  onClose,
}: {
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  const [groupIndex, setGroupIndex] = useState(0);
  const group = EMOJI_GROUPS[Math.min(groupIndex, EMOJI_GROUPS.length - 1)] ?? EMOJI_GROUPS[0]!;
  return (
    <View style={styles.emojiPanel}>
      <View style={styles.panelHeader}>
        <View style={styles.tabs}>
          {EMOJI_GROUPS.map((item, index) => {
            const active = index === groupIndex;
            return (
              <Pressable
                key={item.key}
                onPress={() => setGroupIndex(index)}
                style={[styles.tab, active && styles.tabActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="收起表情面板">
          <Text style={styles.collapseText}>收起</Text>
        </Pressable>
      </View>
      <ScrollView
        style={styles.emojiScroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.emojiScrollContent}
      >
        <View style={styles.emojiGrid}>
          {group.items.map((emoji, index) => (
            <Pressable
              key={`${emoji}-${index}`}
              onPress={() => onPick(emoji)}
              style={({ pressed }) => [styles.emojiCell, pressed && styles.emojiCellPressed]}
              accessibilityRole="button"
              accessibilityLabel={`表情 ${emoji}`}
            >
              <Text style={styles.emojiText}>{emoji}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const PLUS_SLOTS = 8;

/** Inline "more" panel below the composer: a 2×4 grid (currently album / camera / file). */
export function PlusPanel({
  onPickAlbum,
  onPickCamera,
  onPickFile,
  busy,
}: {
  onPickAlbum: () => void;
  onPickCamera: () => void;
  onPickFile: () => void;
  busy?: boolean;
}) {
  const actions = [
    { key: 'album', label: '相册', icon: AlbumIcon, bg: '#E7F5EC', color: '#1F7A48', onPress: onPickAlbum },
    { key: 'camera', label: '拍摄', icon: CameraIcon, bg: '#E9F0FC', color: '#2F62C4', onPress: onPickCamera },
    { key: 'file', label: '文件', icon: FileIcon, bg: '#FFF1E0', color: '#B4691D', onPress: onPickFile },
  ];
  return (
    <View style={styles.plusPanel}>
      <View style={styles.plusGrid}>
        {Array.from({ length: PLUS_SLOTS }, (_, index) => {
          const action = actions[index];
          if (!action) return <View key={`slot-${index}`} style={styles.plusSlot} />;
          const Icon = action.icon;
          return (
            <View key={action.key} style={styles.plusSlot}>
              <Pressable
                onPress={action.onPress}
                disabled={busy}
                style={({ pressed }) => [styles.plusAction, pressed && styles.plusActionPressed, busy && styles.disabled]}
                accessibilityRole="button"
                accessibilityLabel={action.label}
              >
                <View style={[styles.plusIcon, { backgroundColor: action.bg }]}>
                  {busy ? (
                    <ActivityIndicator size="small" color={action.color} />
                  ) : (
                    <Icon size={27} color={action.color} />
                  )}
                </View>
                <Text style={styles.plusLabel}>{action.label}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  emojiPanel: {
    height: 258,
    backgroundColor: '#F7F7F7',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 8,
  },
  tabs: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  tab: {
    paddingHorizontal: 9,
    height: 27,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAEAEA',
  },
  tabActive: {
    backgroundColor: '#E3F4EA',
  },
  tabText: {
    fontSize: 11.5,
    color: colors.muted,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#1F7A48',
  },
  collapseText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.chatGreen,
  },
  emojiScroll: {
    flex: 1,
  },
  emojiScrollContent: {
    paddingHorizontal: 6,
    paddingBottom: 8,
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  emojiCell: {
    width: '12.5%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  emojiCellPressed: {
    backgroundColor: '#E5E5E5',
  },
  emojiText: {
    fontSize: 25,
    lineHeight: 31,
  },
  plusPanel: {
    backgroundColor: '#F7F7F7',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    paddingTop: 10,
    paddingBottom: 10,
    paddingHorizontal: 6,
  },
  plusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  plusSlot: {
    width: '25%',
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusAction: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    width: 76,
    height: 84,
    borderRadius: 12,
  },
  plusActionPressed: {
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  disabled: {
    opacity: 0.5,
  },
  plusIcon: {
    width: 54,
    height: 54,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusLabel: {
    fontSize: 12.5,
    color: colors.muted,
  },
});