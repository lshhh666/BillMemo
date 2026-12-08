import React, { useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { applyAmountKey, BACKSPACE_KEY } from '../utils/amountInput';
import { useTheme } from '../context/ThemeContext';

interface Props {
  amount: string;
  onChange: (value: string) => void;
  type: 'expense' | 'income';
  section?: 'both' | 'display' | 'keypad';
  compact?: boolean;
}

const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', BACKSPACE_KEY],
];

export function AmountInput({ amount, onChange, type, section = 'both', compact = false }: Props) {
  const { colors } = useTheme();
  const accentColor = type === 'expense' ? colors.expense : colors.income;

  const handlePress = useCallback(
    (key: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const next = applyAmountKey(amount, key);
      if (next !== amount) {
        onChange(next);
      }
    },
    [amount, onChange],
  );

  const handleLongPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onChange('0');
  }, [onChange]);

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      {section !== 'keypad' && <View style={[styles.display, compact && styles.compactDisplay, { borderBottomColor: colors.border }]}>
        <Text style={[styles.currency, { color: colors.textHint }]}>¥</Text>
        <Text style={[styles.amount, compact && styles.compactAmount, { color: accentColor }]} numberOfLines={1} adjustsFontSizeToFit>
          {amount}
        </Text>
      </View>}
      {section !== 'display' && <View style={styles.keypad}>
        {KEYS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.row}>
            {row.map((key) => (
              <Pressable
                key={key}
                style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.primaryLight }]}
                onPress={() => handlePress(key)}
                onLongPress={key === BACKSPACE_KEY ? handleLongPress : undefined}
                accessibilityRole="button"
                accessibilityLabel={key === BACKSPACE_KEY ? '退格，长按清空金额' : key}
              >
                <Text style={[styles.keyText, { color: colors.textPrimary }, key === BACKSPACE_KEY && { color: colors.textHint, fontSize: 18 }]}>
                  {key}
                </Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  display: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'flex-start',
    paddingVertical: 14,
    paddingHorizontal: 0,
  },
  compactDisplay: { paddingVertical: 6 },
  compactAmount: { fontSize: 34 },
  currency: {
    fontSize: 25,
    marginRight: 10,
  },
  amount: {
    fontSize: 44,
    fontWeight: '500',
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
    minWidth: 40,
  },
  keypad: {
    paddingVertical: 4,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  key: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  keyText: {
    fontSize: 26,
    fontWeight: '400',
  },
});
