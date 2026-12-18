import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {
  LinkChatAsk,
  LinkChatAskAnswer,
  LinkChatAskQuestion,
} from '../../link/chatProtocol';
import type { ChatAskAnswerPayload } from '../../link/chatClient';
import { colors } from '../../theme';

const OTHER_ID = '__other__';

interface Draft {
  picked: string[];
  other: string;
  text: string;
  value: string;
  low: string;
  high: string;
}

function defaultDraft(q: LinkChatAskQuestion): Draft {
  const min = q.min ?? 0;
  const max = q.max ?? 100;
  const dv = q.defaultValue;
  let value = String(min);
  let low = String(min);
  let high = String(max);
  if (q.type === 'slider') {
    value = String(typeof dv === 'number' ? dv : min);
  } else if (q.type === 'dual_slider') {
    if (Array.isArray(dv)) {
      low = String(dv[0]);
      high = String(dv[1]);
    }
  }
  return { picked: [], other: '', text: '', value, low, high };
}

function answerText(a: LinkChatAskAnswer, unit?: string): string {
  if (a.type === 'short') return a.text?.trim() || '';
  if (a.type === 'slider') return typeof a.value === 'number' ? `${a.value}${unit ?? ''}` : '';
  if (a.type === 'dual_slider') {
    return Array.isArray(a.rangeValue) ? `${a.rangeValue[0]}${unit ?? ''} ~ ${a.rangeValue[1]}${unit ?? ''}` : '';
  }
  if (a.type === 'upload') return a.files?.length ? a.files.map((f) => f.name).join('、') : '';
  const labels = [...(a.picked ?? [])];
  if (a.other?.trim()) labels.push(a.other.trim());
  return labels.join('、');
}

function optionRow(
  q: LinkChatAskQuestion,
  option: { id: string; label: string; other?: boolean },
  selected: boolean,
  onPress: () => void,
  disabled: boolean,
) {
  const multiple = q.type === 'multiple';
  return (
    <Pressable
      key={option.id}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.optionRow,
        selected && styles.optionRowSelected,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: selected, disabled }}
    >
      <View style={[styles.tick, multiple && styles.tickSquare, selected && styles.tickSelected]}>
        {selected ? <Text style={styles.tickMark}>✓</Text> : null}
      </View>
      <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{option.label}</Text>
    </Pressable>
  );
}

export function AskCard({
  ask,
  interactive,
  onSubmit,
  onCancel,
}: {
  ask: LinkChatAsk;
  interactive: boolean;
  onSubmit?: (answers: ChatAskAnswerPayload[]) => Promise<{ ok: boolean; error?: string }>;
  onCancel?: () => Promise<{ ok: boolean; error?: string }>;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState<'submit' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = ask.status === 'pending';
  const editable = pending && interactive && Boolean(onSubmit);

  const draftOf = (q: LinkChatAskQuestion): Draft => drafts[q.id] ?? defaultDraft(q);
  const patch = (q: LinkChatAskQuestion, next: Partial<Draft>) => {
    setDrafts((prev) => ({ ...prev, [q.id]: { ...(prev[q.id] ?? defaultDraft(q)), ...next } }));
  };

  const visible = useMemo(() => {
    if (!pending) return ask.questions;
    return ask.questions.filter((q) => {
      if (!q.when) return true;
      const prevQ = ask.questions.find((item) => item.id === q.when?.id);
      if (!prevQ) return true;
      const d = drafts[prevQ.id] ?? defaultDraft(prevQ);
      const values = new Set<string>();
      for (const id of d.picked) {
        if (id === OTHER_ID) continue;
        values.add(id);
        const opt = prevQ.options.find((o) => o.id === id);
        if (opt) values.add(opt.label);
      }
      if (d.picked.includes(OTHER_ID) && d.other.trim()) values.add(d.other.trim());
      return q.when.oneOf.some((v) => values.has(v));
    });
  }, [ask.questions, drafts, pending]);

  const toggleOption = (q: LinkChatAskQuestion, optionId: string) => {
    const d = draftOf(q);
    if (q.type === 'single') {
      patch(q, { picked: [optionId] });
    } else {
      patch(q, {
        picked: d.picked.includes(optionId)
          ? d.picked.filter((id) => id !== optionId)
          : [...d.picked, optionId],
      });
    }
  };

  const buildAnswers = (): ChatAskAnswerPayload[] => {
    return visible.map((q) => {
      const d = draftOf(q);
      const base = { id: q.id, type: q.type, prompt: q.prompt };
      if (q.type === 'short') {
        const text = d.text.trim();
        return { ...base, ...(text ? { text } : {}) };
      }
      if (q.type === 'slider') {
        const n = Number(d.value);
        const min = q.min ?? 0;
        const max = q.max ?? 100;
        const value = Number.isFinite(n) && d.value.trim() !== '' ? Math.min(max, Math.max(min, n)) : min;
        return { ...base, value };
      }
      if (q.type === 'dual_slider') {
        const min = q.min ?? 0;
        const max = q.max ?? 100;
        const lowN = Number(d.low);
        const highN = Number(d.high);
        const low = Number.isFinite(lowN) && d.low.trim() !== '' ? Math.min(max, Math.max(min, lowN)) : min;
        const high = Number.isFinite(highN) && d.high.trim() !== '' ? Math.min(max, Math.max(min, highN)) : max;
        return { ...base, rangeValue: [Math.min(low, high), Math.max(low, high)] };
      }
      if (q.type === 'upload') return { ...base, files: [] };
      const pickedIds = d.picked.filter((id) => id !== OTHER_ID);
      const picked = q.options.filter((o) => pickedIds.includes(o.id)).map((o) => o.label);
      const choseOther = d.picked.includes(OTHER_ID);
      const other = d.other.trim();
      return {
        ...base,
        ...(picked.length ? { picked } : {}),
        ...(pickedIds.length ? { pickedIds } : {}),
        ...(choseOther && other ? { other } : {}),
      };
    });
  };

  const handleSubmit = async () => {
    if (!onSubmit || busy) return;
    setBusy('submit');
    setError(null);
    try {
      const res = await onSubmit(buildAnswers());
      if (!res.ok) setError(res.error || '提交失败');
    } finally {
      setBusy(null);
    }
  };

  const handleCancel = async () => {
    if (!onCancel || busy) return;
    setBusy('cancel');
    setError(null);
    try {
      const res = await onCancel();
      if (!res.ok) setError(res.error || '操作失败');
    } finally {
      setBusy(null);
    }
  };

  if (!pending) {
    const answers = ask.answers ?? [];
    const byId = new Map(answers.map((a) => [a.id, a]));
    return (
      <View style={styles.readonly}>
        {ask.questions.map((q, index) => {
          const answer = byId.get(q.id);
          const text = answer ? answerText(answer, q.unit) : '';
          return (
            <View key={q.id} style={styles.readonlyRow}>
              <Text style={styles.readonlyPrompt}>
                {index + 1}. {q.prompt}
              </Text>
              {text ? (
                <Text style={styles.readonlyAnswer}>{text}</Text>
              ) : ask.status === 'answered' ? (
                <Text style={styles.readonlyBlank}>未回答</Text>
              ) : null}
            </View>
          );
        })}
        {answers.length === 0 && ask.status !== 'answered' ? (
          <Text style={styles.readonlyBlank}>
            {ask.status === 'cancelled' ? '你已取消这次确认' : '确认已过期，未提交回答'}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.form}>
      {visible.map((q, index) => {
        const d = draftOf(q);
        const disabled = !editable || busy !== null;
        return (
          <View key={q.id} style={styles.question}>
            <Text style={styles.prompt}>
              {index + 1}. {q.prompt}
            </Text>
            {q.type === 'single' || q.type === 'multiple' ? (
              <View style={styles.options}>
                {q.options.map((option) =>
                  optionRow(q, option, d.picked.includes(option.id), () => toggleOption(q, option.id), disabled),
                )}
                {optionRow(
                  q,
                  { id: OTHER_ID, label: '其他（自己填写）' },
                  d.picked.includes(OTHER_ID),
                  () => toggleOption(q, OTHER_ID),
                  disabled,
                )}
                {d.picked.includes(OTHER_ID) ? (
                  <TextInput
                    style={styles.shortInput}
                    value={d.other}
                    onChangeText={(text) => patch(q, { other: text })}
                    editable={!disabled}
                    placeholder="输入你的答案"
                    placeholderTextColor="#9B9B9B"
                    multiline
                  />
                ) : null}
              </View>
            ) : null}
            {q.type === 'short' ? (
              <TextInput
                style={styles.shortInput}
                value={d.text}
                onChangeText={(text) => patch(q, { text })}
                editable={!disabled}
                placeholder="输入回答…"
                placeholderTextColor="#9B9B9B"
                multiline
              />
            ) : null}
            {q.type === 'slider' ? (
              <View style={styles.rangeRow}>
                <TextInput
                  style={styles.numInput}
                  value={d.value}
                  onChangeText={(value) => patch(q, { value: value.replace(/[^0-9.-]/g, '') })}
                  editable={!disabled}
                  keyboardType="numeric"
                />
                <Text style={styles.rangeHint}>
                  {q.unit || ''}（{q.min ?? 0} ~ {q.max ?? 100}）
                </Text>
              </View>
            ) : null}
            {q.type === 'dual_slider' ? (
              <View style={styles.rangeRow}>
                <TextInput
                  style={styles.numInput}
                  value={d.low}
                  onChangeText={(low) => patch(q, { low: low.replace(/[^0-9.-]/g, '') })}
                  editable={!disabled}
                  keyboardType="numeric"
                />
                <Text style={styles.rangeSep}>~</Text>
                <TextInput
                  style={styles.numInput}
                  value={d.high}
                  onChangeText={(high) => patch(q, { high: high.replace(/[^0-9.-]/g, '') })}
                  editable={!disabled}
                  keyboardType="numeric"
                />
                <Text style={styles.rangeHint}>
                  {q.unit || ''}（{q.min ?? 0} ~ {q.max ?? 100}）
                </Text>
              </View>
            ) : null}
            {q.type === 'upload' ? (
              <Text style={styles.uploadHint}>文件选择与上传请在电脑端完成，手机上可先留空提交</Text>
            ) : null}
          </View>
        );
      })}

      {!interactive ? <Text style={styles.offlineHint}>连接电脑后可填写并提交</Text> : null}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {onSubmit || onCancel ? (
        <View style={styles.actionRow}>
          {onCancel ? (
            <Pressable
              onPress={() => void handleCancel()}
              disabled={!interactive || busy !== null}
              style={({ pressed }) => [
                styles.cancelButton,
                (!interactive || busy !== null) && styles.disabled,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              {busy === 'cancel' ? (
                <ActivityIndicator size="small" color={colors.muted} />
              ) : (
                <Text style={styles.cancelText}>暂不回答</Text>
              )}
            </Pressable>
          ) : null}
          {onSubmit ? (
            <Pressable
              onPress={() => void handleSubmit()}
              disabled={!interactive || busy !== null}
              style={({ pressed }) => [
                styles.submitButton,
                (!interactive || busy !== null) && styles.disabled,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              {busy === 'submit' ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>提交</Text>
              )}
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    marginTop: 6,
    gap: 12,
  },
  question: {
    gap: 6,
  },
  prompt: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.text,
  },
  options: {
    gap: 6,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#DADADA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#FAFAFA',
  },
  optionRowSelected: {
    borderColor: colors.chatGreen,
    backgroundColor: '#F0FAF3',
  },
  tick: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#B9B9B9',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  tickSquare: {
    borderRadius: 4,
  },
  tickSelected: {
    backgroundColor: colors.chatGreen,
    borderColor: colors.chatGreen,
  },
  tickMark: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 13,
  },
  optionLabel: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.text,
  },
  optionLabelSelected: {
    fontWeight: '600',
  },
  shortInput: {
    minHeight: 38,
    maxHeight: 100,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D6D6D6',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.text,
    textAlignVertical: 'top',
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  numInput: {
    width: 68,
    height: 36,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D6D6D6',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    fontSize: 13.5,
    color: colors.text,
    textAlign: 'center',
  },
  rangeSep: {
    fontSize: 13,
    color: colors.muted,
  },
  rangeHint: {
    fontSize: 11.5,
    color: colors.muted,
  },
  uploadHint: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    backgroundColor: 'rgba(0,0,0,0.04)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  offlineHint: {
    fontSize: 11.5,
    color: colors.faint,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.danger,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 2,
  },
  cancelButton: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#CFCFCF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 13,
    color: colors.muted,
    fontWeight: '600',
  },
  submitButton: {
    height: 34,
    minWidth: 68,
    paddingHorizontal: 16,
    borderRadius: 7,
    backgroundColor: colors.chatGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    fontSize: 13,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  readonly: {
    marginTop: 6,
    gap: 8,
  },
  readonlyRow: {
    gap: 2,
  },
  readonlyPrompt: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted,
  },
  readonlyAnswer: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
    fontWeight: '600',
  },
  readonlyBlank: {
    fontSize: 12.5,
    color: colors.faint,
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.72,
  },
});