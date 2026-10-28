import React, { memo } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { categoryIconSource } from '../constants/categoryIcons';
import type { Transaction, Category } from '../types';

interface Props {
  transaction: Transaction;
  categories: Category[];
}

export const TransactionItem = memo(function TransactionItem({
  transaction,
  categories,
}: Props) {
  const { colors } = useTheme();
  const cat = categories.find((c) => c.name === transaction.category_name);
  const isExpense = transaction.type === 'expense';
  // 自定义分类存的是 icon_key（预设分类名），按它映射线条图标；分类已被删除时回退 emoji
  const iconSource = categoryIconSource(cat?.icon_key ?? transaction.category_name);

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
      <View style={[styles.iconWrap, { backgroundColor: isExpense ? colors.surfaceMuted : colors.primaryLight }]}>
        {iconSource ? (
          <Image source={iconSource} style={[styles.catIcon, { tintColor: isExpense ? colors.textSecondary : colors.income }]} />
        ) : (
          <Text style={styles.icon}>{cat?.icon ?? '📌'}</Text>
        )}
      </View>
      <View style={styles.info}>
        <Text style={[styles.category, { color: colors.textPrimary }]} numberOfLines={1}>{transaction.category_name}</Text>
        {(transaction.reimbursable === 1 || transaction.reimbursable === 2) && (
          <View
            style={[
              styles.badge,
              { backgroundColor: transaction.reimbursable === 1 ? colors.warningLight : colors.primaryLight },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: transaction.reimbursable === 1 ? colors.warning : colors.income },
              ]}
            >
              {transaction.reimbursable === 1 ? '待报销' : '已报销'}
            </Text>
          </View>
        )}
        {transaction.note ? (
          <Text style={[styles.note, { color: colors.textHint }]} numberOfLines={1}>
            {transaction.note}
          </Text>
        ) : null}
      </View>
      <View style={styles.right}>
        <Text
          style={[
            styles.amount,
            { color: isExpense ? colors.expense : colors.income },
          ]}
        >
          {isExpense ? '-' : '+'}
          {transaction.amount.toFixed(2)}
        </Text>
        <Text style={[styles.time, { color: colors.textHint }]}>
          {transaction.created_at.split(' ')[1]?.slice(0, 5) ?? ''}
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 22,
    minHeight: 74,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  icon: {
    fontSize: 18,
  },
  catIcon: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  category: {
    fontSize: 15,
    fontWeight: '500',
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    marginTop: 3,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  note: {
    fontSize: 12,
    marginTop: 2,
  },
  right: {
    alignItems: 'flex-end',
  },
  amount: {
    fontSize: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  time: {
    fontSize: 11,
    marginTop: 2,
  },
});
