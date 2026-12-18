import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PendingUpload } from '../../chat/uploadPicker';
import { formatFileSize } from '../../chat/display';
import { colors } from '../../theme';
import { FileIcon } from './ComposerIcons';

/** Pending attachments above the composer input, each removable before sending. */
export function AttachmentTray({
  items,
  onRemove,
  disabled,
}: {
  items: PendingUpload[];
  onRemove: (id: string) => void;
  disabled?: boolean;
}) {
  if (!items.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.tray}
      contentContainerStyle={styles.trayContent}
    >
      {items.map((item) => {
        const isImage = /^image\//i.test(item.mime);
        return (
          <View key={item.id} style={styles.card}>
            <View style={styles.preview}>
              {isImage && item.previewUri ? (
                <Image source={{ uri: item.previewUri }} style={styles.thumb} resizeMode="cover" />
              ) : (
                <FileIcon size={27} color={isImage ? '#1F7A48' : '#5B6B7A'} />
              )}
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.size}>{formatFileSize(item.size)}</Text>
            <Pressable
              onPress={() => onRemove(item.id)}
              disabled={disabled}
              hitSlop={8}
              style={({ pressed }) => [styles.remove, pressed && styles.removePressed]}
              accessibilityRole="button"
              accessibilityLabel={`移除附件 ${item.name}`}
            >
              <Text style={styles.removeText}>×</Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tray: {
    flexGrow: 0,
    backgroundColor: colors.headerBg,
  },
  trayContent: {
    paddingHorizontal: 10,
    paddingTop: 8,
    gap: 8,
  },
  card: {
    width: 72,
    alignItems: 'center',
  },
  preview: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#EEF1F0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumb: {
    width: 64,
    height: 64,
  },
  name: {
    marginTop: 4,
    width: 68,
    fontSize: 10.5,
    color: colors.text,
    textAlign: 'center',
  },
  size: {
    marginTop: 1,
    fontSize: 9.5,
    color: colors.faint,
  },
  remove: {
    position: 'absolute',
    top: -5,
    right: -2,
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: '#5A5A5A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePressed: {
    opacity: 0.7,
  },
  removeText: {
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 15,
    fontWeight: '700',
    marginTop: -1,
  },
});