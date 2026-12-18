import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { LinkClientState } from '../../link/client';
import type { LinkProfileGender, LinkUserProfile } from '../../link/chatProtocol';
import { avatarInitial, colorForKey } from '../../chat/display';
import { colors } from '../../theme';

export function genderLabel(gender: LinkProfileGender | '' | undefined): string {
  if (gender === 'male') return '男';
  if (gender === 'female') return '女';
  if (gender === 'other') return '其他';
  if (gender === 'undisclosed') return '不愿透露';
  return '';
}

export function ProfileAvatar({
  profile,
  size = 58,
}: {
  profile: Pick<LinkUserProfile, 'id' | 'nickname' | 'avatar'> | null;
  size?: number;
}) {
  const avatar = profile?.avatar?.trim();
  const radius = size / 2;
  if (avatar) {
    return (
      <Image
        source={{ uri: avatar }}
        style={{ width: size, height: size, borderRadius: radius, backgroundColor: '#E3E3E3' }}
      />
    );
  }
  const name = profile?.nickname || '用户';
  const bg = colorForKey(profile?.id || name);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: size * 0.4, fontWeight: '700' }}>
        {avatarInitial(name)}
      </Text>
    </View>
  );
}

function FieldRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fieldRow}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={[styles.fieldValue, !value && styles.fieldEmpty]}>{value || '未填写'}</Text>
    </View>
  );
}

export function MeScreen({
  linkState,
  profiles,
  activeUserId,
  activeProfile,
  loaded,
  error,
  switching,
  onRefresh,
  onSwitchAccount,
  onEdit,
  onOpenSettings,
}: {
  linkState: LinkClientState;
  profiles: LinkUserProfile[];
  activeUserId: string | null;
  activeProfile: LinkUserProfile | null;
  loaded: boolean;
  error: string | null;
  switching: boolean;
  onRefresh: () => Promise<void>;
  onSwitchAccount: (userId: string) => Promise<{ ok: boolean; error?: string }>;
  onEdit: () => void;
  onOpenSettings: () => void;
}) {
  const connected = Boolean(linkState.session && linkState.online);
  const [refreshing, setRefreshing] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const doRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSwitch = async (userId: string) => {
    if (switching) return;
    setSwitchError(null);
    const res = await onSwitchAccount(userId);
    if (!res.ok) {
      setSwitchError(res.error || '切换用户失败');
      return;
    }
    setSwitchOpen(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>我的</Text>
        <Pressable
          style={({ pressed }) => [styles.headerRight, pressed && styles.pressed]}
          onPress={onOpenSettings}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="设置"
        >
          <Text style={styles.headerRightIcon}>⚙</Text>
          <Text style={styles.headerRightText}>设置</Text>
        </Pressable>
      </View>

      {!connected && !activeProfile ? (
        <View style={styles.center}>
          <Text style={styles.centerTitle}>尚未连接电脑</Text>
          <Text style={styles.centerHint}>连接电脑后可查看和修改用户画像，也可以在电脑端账号之间切换。</Text>
          <Pressable
            style={({ pressed }) => [styles.centerButton, pressed && styles.pressed]}
            onPress={onOpenSettings}
            accessibilityRole="button"
          >
            <Text style={styles.centerButtonText}>前往设置连接</Text>
          </Pressable>
        </View>
      ) : !loaded && !activeProfile ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.chatGreen} />
          <Text style={styles.centerHint}>正在读取用户画像…</Text>
        </View>
      ) : !activeProfile ? (
        <View style={styles.center}>
          <Text style={styles.centerTitle}>{error ? '读取用户资料失败' : '还没有用户资料'}</Text>
          <Text style={styles.centerHint}>{error || '请先在电脑端完成用户创建，再回到这里查看。'}</Text>
          <Pressable style={styles.retryButton} onPress={() => void doRefresh()} accessibilityRole="button">
            <Text style={styles.retryText}>重试</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void doRefresh()} tintColor={colors.chatGreen} />}
        >
          {!connected ? (
            <View style={styles.offlineBar}>
              <Text style={styles.offlineText}>当前未连接电脑，显示的是上次同步的资料</Text>
            </View>
          ) : null}
          {error ? (
            <View style={styles.errorBar}>
              <Text style={styles.errorText} numberOfLines={2}>
                {error}
              </Text>
            </View>
          ) : null}

          <View style={styles.profileCard}>
            <ProfileAvatar profile={activeProfile} size={62} />
            <View style={styles.profileInfo}>
              <Text style={styles.nickname} numberOfLines={1}>
                {activeProfile.nickname || '未命名用户'}
              </Text>
              <Text style={styles.profileSub} numberOfLines={1}>
                {activeProfile.role ? `${activeProfile.role}` : 'Unyra 用户'}
                {profiles.length > 1 ? ` · 共 ${profiles.length} 个账号` : ''}
              </Text>
            </View>
          </View>

          <View style={styles.buttonRow}>
            <Pressable
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              onPress={onEdit}
              accessibilityRole="button"
            >
              <Text style={styles.primaryButtonText}>编辑资料</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              onPress={() => {
                setSwitchError(null);
                setSwitchOpen(true);
              }}
              disabled={!connected || profiles.length === 0}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>切换用户</Text>
            </Pressable>
          </View>

          <Text style={styles.sectionLabel}>用户画像</Text>
          <View style={styles.card}>
            <FieldRow label="昵称" value={activeProfile.nickname} />
            <FieldRow label="年龄" value={activeProfile.age !== null && activeProfile.age !== undefined ? `${activeProfile.age} 岁` : ''} />
            <FieldRow label="性别" value={genderLabel(activeProfile.gender)} />
            <FieldRow label="语言" value={activeProfile.language} />
            <FieldRow label="学历" value={activeProfile.education} />
            <FieldRow label="专业" value={activeProfile.major} />
            <FieldRow label="身份 / 角色" value={activeProfile.role} />
            <FieldRow label="技能" value={activeProfile.skills} />
            <FieldRow label="经验" value={activeProfile.experience} />
          </View>
          <Text style={styles.sectionLabel}>其他</Text>
          <View style={styles.card}>
            <Pressable
              style={({ pressed }) => [styles.settingsRow, pressed && styles.settingsRowPressed]}
              onPress={onOpenSettings}
              accessibilityRole="button"
              accessibilityLabel="设置，连接与设备、消息缓存"
            >
              <View style={styles.settingsInfo}>
                <Text style={styles.settingsLabel}>设置</Text>
                <Text style={styles.settingsSub}>连接与设备 · 消息缓存</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          </View>
          <Text style={styles.footnote}>修改资料会同步到电脑端，用于 Agent 个性化回答与确认表单预填。</Text>
        </ScrollView>
      )}

      <Modal
        visible={switchOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!switching) setSwitchOpen(false);
        }}
        statusBarTranslucent
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            if (!switching) setSwitchOpen(false);
          }}
        >
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>切换用户</Text>
            <Text style={styles.modalHint}>切换后电脑端会同步进入该用户的工作区。</Text>
            {profiles.map((p) => {
              const isCurrent = p.id === activeUserId;
              return (
                <Pressable
                  key={p.id}
                  style={({ pressed }) => [styles.accountRow, pressed && !isCurrent && styles.accountRowPressed]}
                  onPress={() => {
                    if (!isCurrent) void handleSwitch(p.id);
                  }}
                  disabled={isCurrent || switching}
                  accessibilityRole="button"
                  accessibilityLabel={`切换到 ${p.nickname || '未命名用户'}${isCurrent ? '（当前用户）' : ''}`}
                >
                  <ProfileAvatar profile={p} size={38} />
                  <View style={styles.accountInfo}>
                    <Text style={styles.accountName} numberOfLines={1}>
                      {p.nickname || '未命名用户'}
                    </Text>
                    <Text style={styles.accountSub} numberOfLines={1}>
                      {[p.role, p.age ? `${p.age} 岁` : '', genderLabel(p.gender)].filter(Boolean).join(' · ') || '未填写资料'}
                    </Text>
                  </View>
                  {isCurrent ? (
                    <Text style={styles.currentBadge}>当前</Text>
                  ) : switching ? (
                    <ActivityIndicator size="small" color={colors.muted} />
                  ) : null}
                </Pressable>
              );
            })}
            {switchError ? <Text style={styles.switchError}>{switchError}</Text> : null}
            <Pressable
              style={({ pressed }) => [styles.modalCancel, pressed && styles.pressed]}
              onPress={() => {
                if (!switching) setSwitchOpen(false);
              }}
              disabled={switching}
              accessibilityRole="button"
            >
              <Text style={styles.modalCancelText}>取消</Text>
            </Pressable>
          </Pressable>
        </Pressable>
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
    height: 48,
    backgroundColor: colors.headerBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  headerRight: {
    position: 'absolute',
    right: 10,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 4,
  },
  headerRightIcon: {
    fontSize: 16,
    color: colors.text,
  },
  headerRightText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 26,
  },
  offlineBar: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: colors.accentSoft,
  },
  offlineText: {
    fontSize: 12,
    color: colors.accent,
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
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.headerBg,
    paddingHorizontal: 16,
    paddingVertical: 18,
    marginBottom: 10,
  },
  profileInfo: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  nickname: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },
  profileSub: {
    fontSize: 12.5,
    color: colors.muted,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  primaryButton: {
    flex: 1,
    height: 40,
    borderRadius: 7,
    backgroundColor: colors.chatGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryButton: {
    flex: 1,
    height: 40,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#CFCFCF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text,
  },
  pressed: {
    opacity: 0.7,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    marginLeft: 14,
    marginBottom: 6,
  },
  card: {
    marginHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.rowBg,
    overflow: 'hidden',
  },
  fieldRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
    gap: 12,
  },
  fieldLabel: {
    width: 72,
    fontSize: 13.5,
    color: colors.muted,
  },
  fieldValue: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.text,
  },
  fieldEmpty: {
    color: colors.faint,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  settingsRowPressed: {
    backgroundColor: colors.rowPressed,
  },
  settingsInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  settingsLabel: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text,
  },
  settingsSub: {
    fontSize: 11.5,
    color: colors.faint,
  },
  chevron: {
    fontSize: 19,
    lineHeight: 21,
    color: colors.faint,
  },
  footnote: {
    marginTop: 10,
    marginHorizontal: 16,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.faint,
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
  centerButton: {
    marginTop: 12,
    height: 40,
    paddingHorizontal: 24,
    borderRadius: 7,
    backgroundColor: colors.chatGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerButtonText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#FFFFFF',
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
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 22,
    gap: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  modalHint: {
    fontSize: 12,
    color: colors.muted,
    marginBottom: 2,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  accountRowPressed: {
    backgroundColor: '#F2F2F2',
  },
  accountInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  accountName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text,
  },
  accountSub: {
    fontSize: 12,
    color: colors.muted,
  },
  currentBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.chatGreen,
    backgroundColor: '#E7F6ED',
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  switchError: {
    fontSize: 12.5,
    color: colors.danger,
    paddingHorizontal: 4,
  },
  modalCancel: {
    marginTop: 4,
    height: 42,
    borderRadius: 8,
    backgroundColor: '#F2F2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
});