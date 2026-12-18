import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { LinkClientState } from '../../link/client';
import type { LinkGoal } from '../../link/chatProtocol';
import { formatListTime } from '../../chat/display';
import { colors } from '../../theme';

export function GoalsScreen({
  linkState,
  goals,
  activeGoalId,
  selectedGoalId,
  loaded,
  error,
  busy,
  onBack,
  onRefresh,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: {
  linkState: LinkClientState;
  goals: LinkGoal[];
  activeGoalId: string | null;
  selectedGoalId: string | null;
  loaded: boolean;
  error: string | null;
  busy: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onSelect: (goalId: string) => void;
  onCreate: (title: string) => Promise<{ ok: boolean; error?: string }>;
  onRename: (goalId: string, title: string) => Promise<{ ok: boolean; error?: string }>;
  onDelete: (goalId: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const connected = Boolean(linkState.session && linkState.online);
  const [editor, setEditor] = useState<{ mode: 'create' } | { mode: 'rename'; goal: LinkGoal } | null>(null);
  const [editorText, setEditorText] = useState('');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditor({ mode: 'create' });
    setEditorText('');
    setEditorError(null);
  };

  const openRename = (goal: LinkGoal) => {
    setEditor({ mode: 'rename', goal });
    setEditorText(goal.title);
    setEditorError(null);
  };

  const submitEditor = async () => {
    if (!editor || saving) return;
    const title = editorText.trim();
    if (!title) {
      setEditorError('目标名称不能为空');
      return;
    }
    setSaving(true);
    setEditorError(null);
    const res = editor.mode === 'create' ? await onCreate(title) : await onRename(editor.goal.id, title);
    setSaving(false);
    if (!res.ok) {
      setEditorError(res.error || (editor.mode === 'create' ? '创建失败' : '重命名失败'));
      return;
    }
    setEditor(null);
  };

  const confirmDelete = (goal: LinkGoal) => {
    Alert.alert('删除目标', `确定删除「${goal.title}」吗？该操作会同步到电脑端，且无法撤销。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          void onDelete(goal.id).then((res) => {
            if (!res.ok) Alert.alert('删除失败', res.error || '操作失败');
          });
        },
      },
    ]);
  };

  const renderGoal = ({ item }: { item: LinkGoal }) => {
    const selected = item.id === selectedGoalId;
    return (
      <Pressable
        style={({ pressed }) => [styles.row, selected && styles.rowSelected, pressed && styles.rowPressed]}
        onPress={() => {
          onSelect(item.id);
          onBack();
        }}
        accessibilityRole="button"
        accessibilityLabel={`同步目标 ${item.title}${selected ? '，当前同步' : ''}`}
      >
        <View style={styles.rowTop}>
          <Text style={styles.rowTitle} numberOfLines={2}>
            {item.title || '未命名目标'}
          </Text>
          {selected ? (
            <View style={[styles.pill, styles.pillSelected]}>
              <Text style={[styles.pillText, styles.pillTextSelected]}>当前同步</Text>
            </View>
          ) : null}
          {item.active || item.id === activeGoalId ? (
            <View style={[styles.pill, styles.pillActive]}>
              <Text style={[styles.pillText, styles.pillTextActive]}>电脑端当前</Text>
            </View>
          ) : null}
        </View>
        {item.question ? (
          <Text style={styles.rowQuestion} numberOfLines={2}>
            {item.question}
          </Text>
        ) : null}
        <View style={styles.rowMetaLine}>
          <Text style={styles.rowMeta}>
            {item.nodeCount} 个节点 · 更新于 {formatListTime(item.updatedAt)}
          </Text>
          <View style={styles.rowActions}>
            <Pressable
              onPress={() => openRename(item)}
              disabled={busy}
              hitSlop={6}
              style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed, busy && styles.disabled]}
              accessibilityRole="button"
            >
              <Text style={styles.actionText}>重命名</Text>
            </Pressable>
            <Pressable
              onPress={() => confirmDelete(item)}
              disabled={busy}
              hitSlop={6}
              style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed, busy && styles.disabled]}
              accessibilityRole="button"
            >
              <Text style={[styles.actionText, styles.actionDanger]}>删除</Text>
            </Pressable>
          </View>
        </View>
      </Pressable>
    );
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
        <Text style={styles.headerTitle}>目标管理</Text>
        <Pressable
          onPress={openCreate}
          disabled={!connected || busy}
          style={({ pressed }) => [
            styles.headerAction,
            pressed && styles.headerPressed,
            (!connected || busy) && styles.disabled,
          ]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="新建目标"
        >
          <Text style={styles.refreshText}>＋ 新建</Text>
        </Pressable>
        <Pressable
          onPress={onRefresh}
          style={({ pressed }) => [styles.refreshButton, pressed && styles.headerPressed]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="刷新目标"
        >
          <Text style={styles.refreshSecondary}>{busy ? '处理中' : '刷新'}</Text>
        </Pressable>
      </View>

      <View style={styles.tipBar}>
        <Text style={styles.tipText}>
          仅同步当前选择目标下的会话与消息；点击目标即可切换同步范围。
        </Text>
      </View>

      {!connected ? (
        <View style={styles.center}>
          <Text style={styles.centerTitle}>尚未连接电脑</Text>
          <Text style={styles.centerHint}>连接电脑后才能读取并管理学习目标。</Text>
        </View>
      ) : !loaded && !goals.length ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.chatGreen} />
          <Text style={styles.centerHint}>正在读取目标…</Text>
        </View>
      ) : error && !goals.length ? (
        <View style={styles.center}>
          <Text style={styles.centerTitle}>读取目标失败</Text>
          <Text style={styles.centerHint}>{error}</Text>
          <Pressable style={styles.retryButton} onPress={onRefresh} accessibilityRole="button">
            <Text style={styles.retryText}>重试</Text>
          </Pressable>
        </View>
      ) : goals.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.centerTitle}>还没有学习目标</Text>
          <Text style={styles.centerHint}>在移动端或电脑端创建学习目标，然后选择要同步的目标。</Text>
          <Pressable style={styles.retryButton} onPress={openCreate} accessibilityRole="button">
            <Text style={styles.retryText}>创建目标</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {error ? (
            <View style={styles.errorBar}>
              <Text style={styles.errorText} numberOfLines={2}>
                {error}
              </Text>
            </View>
          ) : null}
          <FlatList
            data={goals}
            keyExtractor={(item) => item.id}
            renderItem={renderGoal}
            contentContainerStyle={styles.listContent}
            refreshing={busy}
            onRefresh={onRefresh}
          />
        </>
      )}

      <Modal
        visible={Boolean(editor)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saving) setEditor(null);
        }}
        statusBarTranslucent
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{editor?.mode === 'create' ? '新建目标' : '重命名目标'}</Text>
            <TextInput
              style={styles.modalInput}
              value={editorText}
              onChangeText={(text) => {
                setEditorText(text);
                if (editorError) setEditorError(null);
              }}
              placeholder="输入目标名称"
              placeholderTextColor="#9B9B9B"
              maxLength={80}
              autoFocus
              editable={!saving}
              returnKeyType="done"
              onSubmitEditing={() => void submitEditor()}
            />
            {editorError ? <Text style={styles.modalError}>{editorError}</Text> : null}
            <View style={styles.modalActions}>
              <Pressable
                style={({ pressed }) => [styles.modalButton, pressed && styles.actionPressed]}
                onPress={() => setEditor(null)}
                disabled={saving}
                accessibilityRole="button"
              >
                <Text style={styles.modalCancel}>取消</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.modalButton,
                  styles.modalPrimary,
                  pressed && styles.actionPressed,
                  saving && styles.disabled,
                ]}
                onPress={() => void submitEditor()}
                disabled={saving}
                accessibilityRole="button"
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalPrimaryText}>{editor?.mode === 'create' ? '创建' : '保存'}</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.chatBg,
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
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
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  refreshButton: {
    paddingHorizontal: 10,
    height: 44,
    justifyContent: 'center',
  },
  refreshText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.chatGreen,
  },
  refreshSecondary: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  headerAction: {
    paddingHorizontal: 6,
    height: 44,
    justifyContent: 'center',
  },
  headerPressed: {
    opacity: 0.55,
  },
  tipBar: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: '#F6F8F6',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  tipText: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
  listContent: {
    padding: 10,
    gap: 8,
  },
  row: {
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#DEDEDE',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  rowSelected: {
    borderColor: colors.chatGreen,
    backgroundColor: '#F4FBF6',
  },
  rowPressed: {
    opacity: 0.78,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  rowTitle: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    marginRight: 2,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  pillSelected: {
    backgroundColor: '#DDF3E5',
  },
  pillActive: {
    backgroundColor: '#E6EEFB',
  },
  pillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  pillTextSelected: {
    color: colors.chatGreen,
  },
  pillTextActive: {
    color: '#2B5FBF',
  },
  rowQuestion: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted,
  },
  rowMetaLine: {
    marginTop: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowMeta: {
    flex: 1,
    fontSize: 11,
    color: colors.faint,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 6,
  },
  actionButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  actionPressed: {
    opacity: 0.6,
  },
  actionText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.text,
  },
  actionDanger: {
    color: colors.danger,
  },
  disabled: {
    opacity: 0.45,
  },
  errorBar: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: colors.dangerSoft,
  },
  errorText: {
    fontSize: 12,
    color: colors.danger,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 8,
  },
  centerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  centerHint: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 6,
    paddingHorizontal: 22,
    height: 38,
    borderRadius: 6,
    backgroundColor: colors.chatGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  modalCard: {
    width: '100%',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 16,
    gap: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  modalInput: {
    height: 40,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#CFCFCF',
    paddingHorizontal: 10,
    fontSize: 14,
    color: colors.text,
  },
  modalError: {
    fontSize: 12,
    color: colors.danger,
  },
  modalActions: {
    marginTop: 2,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  modalButton: {
    height: 36,
    minWidth: 68,
    paddingHorizontal: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.muted,
  },
  modalPrimary: {
    backgroundColor: colors.chatGreen,
  },
  modalPrimaryText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});