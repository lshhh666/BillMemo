import React from 'react';
import {
  View,
  Text,
  Image,
  Modal,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import dayjs from 'dayjs';
import { categoryIconSource } from '../constants/categoryIcons';
import { listCategories } from '../database/categories';
import { billDueDateOfMonth } from '../database/recurringBills';
import { useTheme } from '../context/ThemeContext';
import type { RecurringBill } from '../types';

interface Props {
  /** 待确认的到期账单；为空时隐藏。打开 App 时由首页查库填充 */
  bills: RecurringBill[];
  onConfirm: (bill: RecurringBill) => void;
  onSkip: (bill: RecurringBill) => void;
  /** 「稍后」：本次关闭，下次进入首页再提醒 */
  onLater: () => void;
}

/** 固定账单到期确认弹层：确认入账（记在到期日）/ 本月跳过 / 稍后 */
export function DueBillsSheet({ bills, onConfirm, onSkip, onLater }: Props) {
  const { colors } = useTheme();
  const month = dayjs().format('YYYY-MM');
  const allCategories = listCategories();

  return (
    <Modal visible={bills.length > 0} transparent animationType="slide" onRequestClose={onLater}>
      <Pressable style={styles.backdrop} onPress={onLater} />
      <View style={[styles.sheet, { backgroundColor: colors.background }]}>
        <SafeAreaView edges={['bottom']} style={styles.safe}>
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
          </View>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>📅 固定账单到期</Text>
            <TouchableOpacity
              onPress={onLater}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="稍后处理"
            >
              <Text style={[styles.later, { color: colors.textHint }]}>稍后</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            {bills.map((bill) => {
              const dueDate = billDueDateOfMonth(bill.day_of_month, month);
              const isExpense = bill.type === 'expense';
              const accent = isExpense ? colors.expense : colors.income;
              const cat = allCategories.find((c) => c.name === bill.category_name);
              const iconSource = categoryIconSource(cat?.icon_key ?? bill.category_name);
              const emoji = cat?.icon ?? '📅';
              return (
                <View
                  key={bill.id}
                  style={[styles.billCard, { backgroundColor: colors.surface }]}
                >
                  <View style={styles.billRow}>
                    <View style={[styles.iconWrap, { backgroundColor: isExpense ? colors.expenseLight : colors.primaryLight }]}>
                      {iconSource ? (
                        <Image source={iconSource} style={[styles.icon, { tintColor: colors.primary }]} />
                      ) : (
                        <Text style={styles.emoji}>{emoji}</Text>
                      )}
                    </View>
                    <View style={styles.billInfo}>
                      <Text style={[styles.billName, { color: colors.textPrimary }]}>{bill.title}</Text>
                      <Text style={[styles.billSub, { color: colors.textHint }]}>
                        {bill.category_name} · 每月{bill.day_of_month}日
                      </Text>
                      <Text style={[styles.billNote, { color: colors.textPlaceholder }]}>
                        确认后记在 {dayjs(dueDate).format('M月D日')}，本月不再提醒
                      </Text>
                    </View>
                    <Text style={[styles.billAmount, { color: accent }]}>
                      {isExpense ? '' : '+'}¥{bill.amount.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      style={[styles.skipBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                      onPress={() => onSkip(bill)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={`跳过本月${bill.title}`}
                    >
                      <Text style={[styles.skipText, { color: colors.textSecondary }]}>本月跳过</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.confirmBtn, { backgroundColor: accent }]}
                      onPress={() => onConfirm(bill)}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel={`确认入账${bill.title}`}
                    >
                      <Text style={[styles.confirmText, { color: isExpense ? colors.onExpense : colors.onPrimary }]}>确认入账</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxWidth: 480,
    alignSelf: 'center',
    maxHeight: '86%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  safe: {
    maxHeight: '86%',
  },
  handleWrap: {
    paddingTop: 8,
    alignItems: 'center',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  later: {
    fontSize: 14,
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  billCard: {
    borderRadius: 14,
    padding: 14,
    marginTop: 10,
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },
  emoji: {
    fontSize: 18,
  },
  billInfo: {
    flex: 1,
    minWidth: 0,
  },
  billName: {
    fontSize: 15,
    fontWeight: '700',
  },
  billSub: {
    fontSize: 12,
    marginTop: 2,
  },
  billNote: {
    fontSize: 11,
    marginTop: 2,
  },
  billAmount: {
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  skipBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 2,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
