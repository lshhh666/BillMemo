import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useCountUp } from '../hooks/useCountUp';
import type { MonthlySummary, Budget } from '../types';

interface Props {
  summary: MonthlySummary;
  month: string;
  budget?: Budget | null;
  onBudgetPress?: () => void;
  isCurrentMonth?: boolean;
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
  onResetMonth?: () => void;
}

export function SummaryCard({
  summary,
  month,
  budget,
  onBudgetPress,
  isCurrentMonth = true,
  onPrevMonth,
  onNextMonth,
  onResetMonth,
}: Props) {
  const { colors } = useTheme();
  const expenseText = useCountUp(summary.totalExpense);
  const incomeText = useCountUp(summary.totalIncome);
  const balanceText = useCountUp(summary.balance);
  const budgetAmount = budget?.amount ?? 0;
  const remaining = budgetAmount - summary.totalExpense;
  const overBudget = budgetAmount > 0 && remaining < 0;
  const usagePct = budgetAmount > 0 ? Math.min((summary.totalExpense / budgetAmount) * 100, 100) : 0;

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {isCurrentMonth ? '本月支出' : '月度支出'}
        </Text>
        <View style={styles.monthControl}>
          {onPrevMonth && (
            <TouchableOpacity
              onPress={onPrevMonth}
              style={styles.monthArrow}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="上一个月"
            >
              <Ionicons name="chevron-back" size={15} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
          <Text
            style={[
              styles.month,
              {
                color: isCurrentMonth ? colors.textHint : colors.textPrimary,
                fontWeight: isCurrentMonth ? '400' : '600',
              },
            ]}
          >
            {month}
          </Text>
          {onNextMonth && (
            <TouchableOpacity
              onPress={onNextMonth}
              disabled={isCurrentMonth}
              style={[styles.monthArrow, isCurrentMonth && styles.monthArrowDisabled]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="下一个月"
              accessibilityState={{ disabled: isCurrentMonth }}
            >
              <Ionicons
                name="chevron-forward"
                size={15}
                color={isCurrentMonth ? colors.textPlaceholder : colors.textSecondary}
              />
            </TouchableOpacity>
          )}
          {!isCurrentMonth && onResetMonth && (
            <TouchableOpacity
              onPress={onResetMonth}
              style={[styles.resetBadge, { backgroundColor: colors.primaryLight }]}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="回到当月"
            >
              <Text style={[styles.resetText, { color: colors.primary }]}>回到当月</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
      <Text style={[styles.expenseValue, { color: colors.textPrimary }]} adjustsFontSizeToFit numberOfLines={1}>
        <Text style={styles.currency}>¥ </Text>{expenseText}
      </Text>
      <View style={styles.secondaryRow}>
        <View style={styles.secondaryItem}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>收入</Text>
          <Text style={[styles.secondaryValue, { color: colors.income }]} numberOfLines={1} adjustsFontSizeToFit>¥{incomeText}</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <View style={styles.secondaryItem}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>结余</Text>
          <Text style={[styles.secondaryValue, { color: summary.balance < 0 ? colors.expense : colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>¥{balanceText}</Text>
        </View>
      </View>
      <TouchableOpacity
        style={[styles.budgetRow, { backgroundColor: colors.surfaceMuted }]}
        onPress={onBudgetPress}
        activeOpacity={0.7}
        disabled={!onBudgetPress}
        accessibilityRole="button"
        accessibilityLabel={budgetAmount > 0 ? `月度预算，${overBudget ? '已超支' : '剩余'}${Math.abs(remaining).toFixed(2)}元，调整预算` : '未设置月度预算，去设置'}
      >
        <Ionicons name="wallet-outline" size={16} color={colors.textSecondary} />
        <Text style={[styles.budgetLabel, { color: colors.textSecondary }]}>{budgetAmount > 0 ? (overBudget ? '已超支' : '预算还剩') : '未设置月度预算'}</Text>
        <Text style={[styles.budgetValue, { color: overBudget ? colors.expense : colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
          {budgetAmount > 0 ? `¥${Math.abs(remaining).toFixed(2)}` : '去设置'}
        </Text>
        {budgetAmount > 0 && <View style={[styles.budgetTrack, { backgroundColor: colors.border }]}>
          <View style={[styles.budgetFill, { width: `${usagePct}%`, backgroundColor: overBudget ? colors.expense : colors.primary }]} />
        </View>}
        <Ionicons name="chevron-forward" size={13} color={colors.textHint} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 18 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 12 },
  month: { fontSize: 12 },
  monthControl: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  monthArrow: { padding: 3 },
  monthArrowDisabled: { opacity: 0.3 },
  resetBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginLeft: 2 },
  resetText: { fontSize: 11, fontWeight: '600' },
  expenseValue: { fontSize: 48, lineHeight: 64, fontWeight: '500', letterSpacing: -1.8, fontVariant: ['tabular-nums'], marginTop: 4, marginBottom: 8 },
  currency: { fontSize: 25, letterSpacing: 0 },
  secondaryRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  secondaryItem: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  secondaryValue: { flexShrink: 1, fontSize: 14, fontWeight: '500', fontVariant: ['tabular-nums'] },
  divider: { height: 14, width: StyleSheet.hairlineWidth },
  budgetRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 18, minHeight: 44, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 10 },
  budgetLabel: { fontSize: 12 },
  budgetValue: { flex: 1, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  budgetTrack: { height: 4, width: 36, borderRadius: 2, overflow: 'hidden' },
  budgetFill: { height: 4, borderRadius: 2 },
});
