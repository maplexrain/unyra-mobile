import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../../theme';

export interface ChatActionSheetTarget {
  id: string;
  title: string;
  pinned: boolean;
  unread: boolean;
}

export function ChatActionSheet({
  target,
  onClose,
  onMarkUnread,
  onTogglePin,
}: {
  target: ChatActionSheetTarget | null;
  onClose: () => void;
  onMarkUnread: (chatId: string) => void;
  onTogglePin: (chatId: string) => void;
}) {
  return (
    <Modal
      visible={Boolean(target)}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="关闭操作菜单">
        <Pressable style={styles.sheetWrap} onPress={(e) => e.stopPropagation()}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.titleBox}>
              <Text style={styles.titleText} numberOfLines={1}>
                {target?.title ?? ''}
              </Text>
            </View>
            <View style={styles.group}>
              <Pressable
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                onPress={() => {
                  if (target) onMarkUnread(target.id);
                  onClose();
                }}
                accessibilityRole="button"
              >
                <Text style={styles.rowText}>{target?.unread ? '标记为未读（已未读）' : '标为未读'}</Text>
              </Pressable>
              <View style={styles.divider} />
              <Pressable
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                onPress={() => {
                  if (target) onTogglePin(target.id);
                  onClose();
                }}
                accessibilityRole="button"
              >
                <Text style={styles.rowText}>{target?.pinned ? '取消置顶该聊天' : '置顶该聊天'}</Text>
              </Pressable>
            </View>
            <View style={styles.group}>
              <Pressable
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                onPress={onClose}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>取消</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.42)',
    justifyContent: 'flex-end',
  },
  sheetWrap: {
    backgroundColor: '#F2F2F2',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 10,
    paddingTop: 8,
  },
  titleBox: {
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  titleText: {
    fontSize: 12.5,
    color: colors.faint,
  },
  group: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 8,
  },
  row: {
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowPressed: {
    backgroundColor: '#EEEEEE',
  },
  rowText: {
    fontSize: 16,
    color: colors.text,
    fontWeight: '500',
  },
  cancelText: {
    fontSize: 16,
    color: colors.muted,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E5E5',
    marginHorizontal: 14,
  },
});