import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';

/**
 * Next-step suggestions attached to a delivery / agent message. They are rendered outside the
 * bubble / card shell so they read as user-side quick replies rather than part of the message.
 */
export function MessageSuggestions({
  suggestions,
  onSuggestion,
  interactive = true,
  align = 'left',
}: {
  suggestions?: string[];
  onSuggestion?: (text: string) => void;
  interactive?: boolean;
  align?: 'left' | 'right';
}) {
  const list = (suggestions ?? []).map((item) => item.trim()).filter(Boolean);
  if (!list.length) return null;
  const disabled = !interactive || !onSuggestion;
  return (
    <View style={[styles.wrap, align === 'right' && styles.wrapRight]}>
      {list.map((suggestion, index) => (
        <Pressable
          key={`${suggestion}-${index}`}
          onPress={() => onSuggestion?.(suggestion)}
          disabled={disabled}
          style={({ pressed }) => [
            styles.chip,
            disabled && styles.disabled,
            pressed && !disabled && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={`快捷回复：${suggestion}`}
        >
          <Text style={styles.arrow}>↳</Text>
          <Text style={styles.text}>{suggestion}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 6,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: 6,
  },
  wrapRight: {
    justifyContent: 'flex-end',
  },
  chip: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#BFDCCB',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    backgroundColor: '#EAF7EF',
  },
  arrow: {
    fontSize: 11,
    lineHeight: 17,
    color: colors.chatGreen,
    opacity: 0.7,
  },
  text: {
    flexShrink: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#2C6B45',
    fontWeight: '600',
  },
});