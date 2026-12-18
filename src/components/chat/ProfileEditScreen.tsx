import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { LinkProfileGender, LinkUserProfile } from '../../link/chatProtocol';
import type { ProfileUpdatePatch } from '../../link/chatClient';
import { colors } from '../../theme';
import { genderLabel } from './MeScreen';

const GENDERS: LinkProfileGender[] = ['male', 'female', 'other', 'undisclosed'];

function FormField({
  label,
  value,
  onChange,
  placeholder,
  multiline,
  keyboardType,
  maxLength,
  editable,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  maxLength?: number;
  editable: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.inputMultiline]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#A0A0A0"
        multiline={multiline}
        editable={editable}
        keyboardType={keyboardType}
        maxLength={maxLength}
        textAlignVertical={multiline ? 'top' : 'center'}
      />
    </View>
  );
}

export function ProfileEditScreen({
  profile,
  saving,
  onBack,
  onSave,
}: {
  profile: LinkUserProfile;
  saving: boolean;
  onBack: () => void;
  onSave: (patch: ProfileUpdatePatch) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [nickname, setNickname] = useState(profile.nickname ?? '');
  const [age, setAge] = useState(profile.age !== null && profile.age !== undefined ? String(profile.age) : '');
  const [gender, setGender] = useState<LinkProfileGender>(profile.gender || 'undisclosed');
  const [language, setLanguage] = useState(profile.language ?? '');
  const [education, setEducation] = useState(profile.education ?? '');
  const [major, setMajor] = useState(profile.major ?? '');
  const [role, setRole] = useState(profile.role ?? '');
  const [experience, setExperience] = useState(profile.experience ?? '');
  const [skills, setSkills] = useState(profile.skills ?? '');
  const [error, setError] = useState<string | null>(null);
  const disabled = saving;

  const save = async () => {
    if (saving) return;
    const name = nickname.trim();
    if (!name) {
      setError('昵称不能为空');
      return;
    }
    let ageValue: number | null = null;
    if (age.trim()) {
      const n = Number(age.trim());
      if (!Number.isFinite(n) || n < 1 || n > 150) {
        setError('请输入有效的年龄（1 ~ 150）');
        return;
      }
      ageValue = Math.round(n);
    }
    setError(null);
    const patch: ProfileUpdatePatch = {
      nickname: name,
      age: ageValue,
      gender,
      language: language.trim(),
      education: education.trim(),
      major: major.trim(),
      role: role.trim(),
      experience: experience.trim(),
      skills: skills.trim(),
    };
    const res = await onSave(patch);
    if (!res.ok) {
      setError(res.error || '保存失败');
      return;
    }
    onBack();
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          disabled={saving}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="返回我的"
        >
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>编辑资料</Text>
        <Pressable
          onPress={() => void save()}
          disabled={saving}
          style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, saving && styles.disabled]}
          accessibilityRole="button"
          accessibilityLabel="保存资料"
        >
          {saving ? <ActivityIndicator size="small" color={colors.chatGreen} /> : <Text style={styles.saveText}>保存</Text>}
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <Text style={styles.section}>基本信息</Text>
        <View style={styles.card}>
          <FormField label="昵称" value={nickname} onChange={setNickname} placeholder="怎么称呼你" maxLength={40} editable={!disabled} />
          <FormField label="年龄" value={age} onChange={setAge} placeholder="例如 22" keyboardType="numeric" maxLength={3} editable={!disabled} />
          <View style={styles.field}>
            <Text style={styles.label}>性别</Text>
            <View style={styles.chips}>
              {GENDERS.map((g) => {
                const selected = gender === g;
                return (
                  <Pressable
                    key={g}
                    onPress={() => setGender(g)}
                    disabled={disabled}
                    style={({ pressed }) => [
                      styles.chip,
                      selected && styles.chipSelected,
                      pressed && !disabled && styles.pressed,
                      disabled && styles.disabled,
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, disabled }}
                    accessibilityLabel={genderLabel(g)}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{genderLabel(g)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <FormField label="语言" value={language} onChange={setLanguage} placeholder="例如 中文" maxLength={40} editable={!disabled} />
          <FormField label="学历" value={education} onChange={setEducation} placeholder="例如 本科 / 硕士" maxLength={60} editable={!disabled} />
          <FormField label="专业" value={major} onChange={setMajor} placeholder="例如 计算机科学" maxLength={80} editable={!disabled} />
          <FormField label="身份 / 角色" value={role} onChange={setRole} placeholder="例如 学生 / 前端工程师" maxLength={80} editable={!disabled} />
        </View>

        <Text style={styles.section}>能力与经验</Text>
        <View style={styles.card}>
          <FormField
            label="技能"
            value={skills}
            onChange={setSkills}
            placeholder="例如 TypeScript、React、数据分析"
            multiline
            maxLength={600}
            editable={!disabled}
          />
          <FormField
            label="经验"
            value={experience}
            onChange={setExperience}
            placeholder="简单介绍你的学习或工作经历"
            multiline
            maxLength={600}
            editable={!disabled}
          />
        </View>
        <Text style={styles.footnote}>头像请在电脑端修改；其余资料会同步到电脑端，用于 Agent 个性化回答与确认表单预填。</Text>
      </ScrollView>
    </KeyboardAvoidingView>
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
  saveButton: {
    minWidth: 56,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  saveText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.chatGreen,
  },
  pressed: {
    opacity: 0.65,
  },
  disabled: {
    opacity: 0.45,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 30,
  },
  errorText: {
    marginBottom: 8,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.danger,
    paddingHorizontal: 4,
  },
  section: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    marginLeft: 4,
    marginBottom: 6,
    marginTop: 4,
  },
  card: {
    borderRadius: 10,
    backgroundColor: colors.rowBg,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 14,
  },
  field: {
    paddingVertical: 8,
    gap: 5,
  },
  label: {
    fontSize: 12.5,
    color: colors.muted,
    fontWeight: '600',
  },
  input: {
    minHeight: 38,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D6D6D6',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
  },
  inputMultiline: {
    minHeight: 84,
    maxHeight: 160,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    height: 31,
    paddingHorizontal: 13,
    borderRadius: 15.5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#CFCFCF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {
    borderColor: colors.chatGreen,
    backgroundColor: '#EAF7EF',
  },
  chipText: {
    fontSize: 13,
    color: colors.text,
  },
  chipTextSelected: {
    color: colors.chatGreen,
    fontWeight: '700',
  },
  footnote: {
    marginHorizontal: 4,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.faint,
  },
});