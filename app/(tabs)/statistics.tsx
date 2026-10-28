import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import dayjs from 'dayjs';
import { PieChart, PIE_COLORS } from '../../src/components/PieChart';
import {
  listPendingReimbursements,
  listReimbursed,
  markReimbursed,
  revertReimbursement,
  sumExpenseByCategoryBetween,
  sumTotalsBetween,
  sumTotalsByRecentMonths,
  type MonthlyTotals,
} from '../../src/database/transactions';
import { useTheme } from '../../src/context/ThemeContext';
import { showAlert } from '../../src/utils/alert';
import { monthRange, weekComparisonAnchor, weekRange } from '../../src/utils/dateRange';
import type { Transaction } from '../../src/types';

interface CategoryStat {
  label: string;
  value: number;
  cnt: number;
}

interface WeekCompareItem {
  label: string;
  color: string;
  thisWeek: number;
  lastWeek: number;
}

export default function StatisticsScreen() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [currentMonth, setCurrentMonth] = useState(dayjs());
  const [totalExpense, setTotalExpense] = useState(0);
  const [totalIncome, setTotalIncome] = useState(0);
  const [categoryStats, setCategoryStats] = useState<CategoryStat[]>([]);
  const [weekCompare, setWeekCompare] = useState<WeekCompareItem[]>([]);
  const [pendingList, setPendingList] = useState<Transaction[]>([]);
  const [reimbursedList, setReimbursedList] = useState<Transaction[]>([]);
  const [showReimbursed, setShowReimbursed] = useState(false);
  const [monthlyTotals, setMonthlyTotals] = useState<MonthlyTotals[]>([]);

  const loadData = useCallback(() => {
    const month = monthRange(currentMonth);

    const totals = sumTotalsBetween(month);
    setTotalExpense(totals.expense);
    setTotalIncome(totals.income);

    // 待报销（垫付中）跨月累计 + 已报销历史；月度报告取近 12 个月（图只用最近 6 个月）
    setPendingList(listPendingReimbursements());
    setReimbursedList(listReimbursed());
    setMonthlyTotals(sumTotalsByRecentMonths(12, currentMonth));

    const cats: CategoryStat[] = sumExpenseByCategoryBetween(month)
      .map((row) => ({ label: row.category_name, value: row.total, cnt: row.cnt }))
      .sort((a, b) => b.value - a.value);
    setCategoryStats(cats);

    // 分类周趋势：查看当月时比较本周 vs 上周；查看历史月份时以该月最后一天所在的周为基准
    const anchor = weekComparisonAnchor(currentMonth);
    const thisWeekMap: Record<string, number> = {};
    const lastWeekMap: Record<string, number> = {};
    sumExpenseByCategoryBetween(weekRange(anchor)).forEach(
      (row) => (thisWeekMap[row.category_name] = row.total),
    );
    sumExpenseByCategoryBetween(weekRange(anchor.subtract(1, 'week'))).forEach(
      (row) => (lastWeekMap[row.category_name] = row.total),
    );

    const allCats = new Set([...Object.keys(thisWeekMap), ...Object.keys(lastWeekMap)]);
    const compare: WeekCompareItem[] = [];
    const sortedCats = [...allCats].sort((a, b) => {
      const twA = thisWeekMap[a] || 0;
      const twB = thisWeekMap[b] || 0;
      return twB - twA;
    });

    sortedCats.forEach((cat, i) => {
      const tw = thisWeekMap[cat] || 0;
      const lw = lastWeekMap[cat] || 0;
      if (tw > 0 || lw > 0) {
        compare.push({
          label: cat,
          thisWeek: tw,
          lastWeek: lw,
          color: PIE_COLORS[i % PIE_COLORS.length],
        });
      }
    });

    setWeekCompare(compare);
  }, [currentMonth]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const prevMonth = () => setCurrentMonth(currentMonth.subtract(1, 'month'));
  const nextMonth = () => {
    if (currentMonth.isBefore(dayjs(), 'month')) {
      setCurrentMonth(currentMonth.add(1, 'month'));
    }
  };

  const handleMarkReimbursed = useCallback(
    (transaction: Transaction) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      markReimbursed(transaction.id, dayjs().format('YYYY-MM-DD HH:mm:ss'));
      loadData();
    },
    [loadData],
  );

  const handleRevertReimbursement = useCallback(
    (transaction: Transaction) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      showAlert(
        '恢复为待报销',
        `把「${transaction.category_name} ¥${transaction.amount.toFixed(2)}」恢复成待报销？`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '恢复',
            onPress: () => {
              revertReimbursement(transaction.id, dayjs().format('YYYY-MM-DD HH:mm:ss'));
              loadData();
            },
          },
        ],
      );
    },
    [loadData],
  );

  // 月度报告的派生数据：环比、近 6 月结余、近 12 月累计
  const thisMonthTotals = monthlyTotals[monthlyTotals.length - 1];
  const lastMonthTotals = monthlyTotals[monthlyTotals.length - 2];
  const months6 = monthlyTotals.slice(-6);
  const yearTotals = monthlyTotals.reduce(
    (acc, m) => ({ expense: acc.expense + m.expense, income: acc.income + m.income }),
    { expense: 0, income: 0 },
  );
  const momExpense =
    lastMonthTotals && lastMonthTotals.expense > 0 && thisMonthTotals
      ? ((thisMonthTotals.expense - lastMonthTotals.expense) / lastMonthTotals.expense) * 100
      : null;
  const momIncome =
    lastMonthTotals && lastMonthTotals.income > 0 && thisMonthTotals
      ? ((thisMonthTotals.income - lastMonthTotals.income) / lastMonthTotals.income) * 100
      : null;
  const maxAbsBalance = Math.max(...months6.map((m) => Math.abs(m.income - m.expense)), 1);
  const pendingTotal = pendingList.reduce((sum, t) => sum + t.amount, 0);
  const monthTxCount = categoryStats.reduce((sum, c) => sum + c.cnt, 0);
  const thisMonthStr = dayjs().format('YYYY-MM');
  const reimbursedThisMonth = reimbursedList
    .filter((t) => (t.updated_at ?? '').slice(0, 7) === thisMonthStr)
    .reduce((sum, t) => sum + t.amount, 0);

  const isCurrentMonth = currentMonth.isSame(dayjs(), 'month');
  const weekAnchor = weekComparisonAnchor(currentMonth);
  const [thisWeekLabel, lastWeekLabel] = isCurrentMonth ? ['本周', '上周'] : ['月末周', '前一周'];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>统计</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 月份切换 */}
        <View style={styles.monthRow}>
          <TouchableOpacity
            onPress={prevMonth}
            style={styles.monthBtn}
            accessibilityRole="button"
            accessibilityLabel="上一个月"
          >
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={[styles.monthText, { color: colors.textPrimary }]}>{currentMonth.format('YYYY年M月')}</Text>
          <TouchableOpacity
            onPress={nextMonth}
            style={[styles.monthBtn, isCurrentMonth && styles.monthBtnDisabled]}
            disabled={isCurrentMonth}
            accessibilityRole="button"
            accessibilityLabel="下一个月"
            accessibilityState={{ disabled: isCurrentMonth }}
          >
            <Ionicons
              name="chevron-forward"
              size={20}
              color={isCurrentMonth ? colors.textPlaceholder : colors.textPrimary}
            />
          </TouchableOpacity>
        </View>

        {/* 收支总览 */}
        <View style={styles.summaryRow}>
          <View style={[styles.summaryItem, { backgroundColor: colors.surfaceMuted }]}>
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>支出</Text>
            <Text style={[styles.summaryValue, { color: colors.expense }]}>
              ¥{totalExpense.toFixed(2)}
            </Text>
          </View>
          <View style={[styles.summaryItem, { backgroundColor: colors.surfaceMuted }]}>
            <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>收入</Text>
            <Text style={[styles.summaryValue, { color: colors.income }]}>
              ¥{totalIncome.toFixed(2)}
            </Text>
          </View>
        </View>

        {/* 月度报告 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>月度报告</Text>

          <View style={styles.momRow}>
            <View style={styles.momItem}>
              <Text style={[styles.momLabel, { color: colors.textHint }]}>支出较上月</Text>
              <Text
                style={[
                  styles.momValue,
                  {
                    color:
                      momExpense == null
                        ? colors.textHint
                        : momExpense > 0
                          ? colors.expense
                          : colors.income,
                  },
                ]}
              >
                {momExpense == null ? '—' : `${momExpense > 0 ? '+' : ''}${momExpense.toFixed(0)}%`}
              </Text>
            </View>
            <View style={[styles.momDivider, { backgroundColor: colors.border }]} />
            <View style={styles.momItem}>
              <Text style={[styles.momLabel, { color: colors.textHint }]}>收入较上月</Text>
              <Text
                style={[
                  styles.momValue,
                  {
                    color:
                      momIncome == null
                        ? colors.textHint
                        : momIncome >= 0
                          ? colors.income
                          : colors.expense,
                  },
                ]}
              >
                {momIncome == null ? '—' : `${momIncome > 0 ? '+' : ''}${momIncome.toFixed(0)}%`}
              </Text>
            </View>
          </View>

          <Text style={[styles.chartTitle, { color: colors.textHint }]}>近 6 个月结余（收入 − 支出）</Text>
          <View style={styles.chartRow}>
            {months6.map((m) => {
              const balance = m.income - m.expense;
              const positive = balance >= 0;
              // 高度按像素计算（避免百分比在不同容器下的取基准歧义），小值保底 4px、贴着底边
              const barHeight =
                balance === 0 ? 0 : Math.max(4, Math.round((Math.abs(balance) / maxAbsBalance) * 84));
              return (
                <View key={m.month} style={styles.barCol}>
                  <Text
                    style={[
                      styles.barVal,
                      { color: balance === 0 ? colors.textHint : positive ? colors.income : colors.expense },
                    ]}
                  >
                    {positive ? '+' : '-'}
                    {Math.abs(Math.round(balance))}
                  </Text>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: barHeight,
                        backgroundColor:
                          balance === 0 ? 'transparent' : positive ? colors.income : colors.expense,
                      },
                    ]}
                  />
                  <Text style={[styles.barMonth, { color: colors.textSecondary }]}>
                    {dayjs(`${m.month}-01`).format('M月')}
                  </Text>
                </View>
              );
            })}
          </View>

          <Text style={[styles.yearText, { color: colors.textHint }]}>
            近12个月 · 支出 ¥{yearTotals.expense.toFixed(0)} · 收入 ¥{yearTotals.income.toFixed(0)} · 结余 ¥
            {(yearTotals.income - yearTotals.expense).toFixed(0)}
          </Text>
        </View>

        {/* 报销与垫付 */}
        {(pendingList.length > 0 || reimbursedList.length > 0) && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.pendHeader}>
              <Text style={[styles.cardTitle, { color: colors.textPrimary, marginBottom: 0 }]}>报销与垫付</Text>
              {pendingList.length > 0 ? (
                <Text style={[styles.pendTotal, { color: colors.warning }]}>
                  待报销 {pendingList.length} 笔 · ¥{pendingTotal.toFixed(2)}
                </Text>
              ) : (
                <Text style={[styles.pendTotal, { color: colors.textHint }]}>无待报销</Text>
              )}
            </View>
            {pendingList.map((t) => (
              <View key={t.id} style={[styles.pendRow, { borderBottomColor: colors.border }]}>
                <View style={styles.pendInfo}>
                  <Text style={[styles.pendMain, { color: colors.textPrimary }]} numberOfLines={1}>
                    {t.category_name}
                    {t.note ? ` · ${t.note}` : ''}
                  </Text>
                  <Text style={[styles.pendSub, { color: colors.textHint }]}>
                    {dayjs(t.date).format('M月D日')}
                  </Text>
                </View>
                <Text style={[styles.pendAmount, { color: colors.expense }]}>¥{t.amount.toFixed(2)}</Text>
                <TouchableOpacity
                  style={[styles.pendBtn, { backgroundColor: colors.primaryLight }]}
                  onPress={() => handleMarkReimbursed(t)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`标记${t.category_name}已到账`}
                >
                  <Text style={[styles.pendBtnText, { color: colors.primary }]}>已到账</Text>
                </TouchableOpacity>
              </View>
            ))}

            {reimbursedList.length > 0 && (
              <>
                <TouchableOpacity
                  style={styles.reimbSection}
                  onPress={() => setShowReimbursed((visible) => !visible)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={showReimbursed ? '收起已报销记录' : '展开已报销记录'}
                >
                  <Text style={[styles.reimbSectionText, { color: colors.textHint }]}>
                    已报销 {reimbursedList.length} 笔 · 本月 ¥{reimbursedThisMonth.toFixed(2)}{' '}
                    {showReimbursed ? '▴ 收起' : '▾ 展开'}
                  </Text>
                </TouchableOpacity>
                {showReimbursed &&
                  reimbursedList.map((t) => (
                    <View
                      key={t.id}
                      style={[styles.pendRow, styles.reimbRow, { borderBottomColor: colors.border }]}
                    >
                      <View style={styles.pendInfo}>
                        <Text style={[styles.pendMain, { color: colors.textSecondary }]} numberOfLines={1}>
                          {t.category_name}
                          {t.note ? ` · ${t.note}` : ''}
                        </Text>
                        <Text style={[styles.pendSub, { color: colors.textHint }]}>
                          记于 {dayjs(t.date).format('M月D日')} · 已报销
                        </Text>
                      </View>
                      <Text style={[styles.pendAmount, { color: colors.textHint }]}>¥{t.amount.toFixed(2)}</Text>
                      <TouchableOpacity
                        style={[styles.pendBtn, { backgroundColor: colors.border }]}
                        onPress={() => handleRevertReimbursement(t)}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={`把${t.category_name}恢复为待报销`}
                      >
                        <Text style={[styles.pendBtnText, { color: colors.textSecondary }]}>恢复</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
              </>
            )}
          </View>
        )}

        {/* 分类饼图 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>支出分类分布</Text>
          <PieChart data={categoryStats} size={Math.min(width - 80, 240)} />
          {/* 图例 */}
          <View style={styles.legend}>
            {categoryStats.slice(0, 6).map((cat, i) => (
              <View key={cat.label} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]} numberOfLines={1}>
                  {cat.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* 分类周趋势 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>分类周趋势</Text>
          <Text style={[styles.weekRange, { color: colors.textHint }]}>
            {weekAnchor.startOf('week').format('M/D')} - {weekAnchor.endOf('week').format('M/D')} vs{' '}
            {weekAnchor.subtract(1, 'week').startOf('week').format('M/D')} - {weekAnchor.subtract(1, 'week').endOf('week').format('M/D')}
          </Text>
          {weekCompare.length === 0 ? (
            <Text style={[styles.noData, { color: colors.textHint }]}>近两周暂无支出</Text>
          ) : (
            <>
              <View style={[styles.weekHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.weekHeaderLabel, { color: colors.textHint }, { flex: 1 }]}>分类</Text>
                <Text style={[styles.weekHeaderLabel, { color: colors.textHint }, styles.weekAmt]}>{thisWeekLabel}</Text>
                <Text style={[styles.weekHeaderLabel, { color: colors.textHint }, styles.weekAmt]}>{lastWeekLabel}</Text>
                <Text style={[styles.weekHeaderLabel, { color: colors.textHint }, styles.weekChange]}>变化</Text>
              </View>
              {weekCompare.map((item) => {
                const change = item.lastWeek > 0
                  ? ((item.thisWeek - item.lastWeek) / item.lastWeek) * 100
                  : item.thisWeek > 0 ? 100 : 0;
                const isUp = change > 0;
                const maxVal = Math.max(
                  ...weekCompare.map((c) => Math.max(c.thisWeek, c.lastWeek)),
                  1,
                );
                return (
                  <View key={item.label} style={[styles.weekRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.weekCat}>
                      <View style={[styles.weekDot, { backgroundColor: item.color }]} />
                      <Text style={[styles.weekCatText, { color: colors.textPrimary }]} numberOfLines={1}>{item.label}</Text>
                    </View>
                    <View style={styles.weekAmt}>
                      <Text style={[styles.weekVal, { color: colors.textPrimary }]}>¥{item.thisWeek.toFixed(0)}</Text>
                      <View style={[styles.weekBarBg, { backgroundColor: colors.border }]}>
                        <View style={[styles.weekBar, { width: `${(item.thisWeek / maxVal) * 100}%`, backgroundColor: item.color }]} />
                      </View>
                    </View>
                    <View style={styles.weekAmt}>
                      <Text style={[styles.weekVal, styles.weekValOld, { color: colors.textHint }]}>¥{item.lastWeek.toFixed(0)}</Text>
                      <View style={[styles.weekBarBg, { backgroundColor: colors.border }]}>
                        <View style={[styles.weekBar, { width: `${(item.lastWeek / maxVal) * 100}%`, backgroundColor: colors.textHint }]} />
                      </View>
                    </View>
                    <View style={styles.weekChange}>
                      <Ionicons
                        name={isUp ? 'arrow-up' : change < 0 ? 'arrow-down' : 'remove'}
                        size={12}
                        color={isUp ? colors.expense : change < 0 ? colors.income : colors.textHint}
                      />
                      <Text style={[
                        styles.weekChangeText,
                        { color: isUp ? colors.expense : change < 0 ? colors.income : colors.textHint },
                      ]}>
                        {Math.abs(change).toFixed(0)}%
                      </Text>
                    </View>
                  </View>
                );
              })}
            </>
          )}
        </View>

        {/* 本月总结 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>本月总结</Text>
          <View style={[styles.monthSummaryHeader, { borderBottomColor: colors.border }]}>
            <View style={styles.monthSummaryItem}>
              <Text style={[styles.monthSummaryLabel, { color: colors.textHint }]}>总支出</Text>
              <Text style={[styles.monthSummaryValue, { color: colors.expense }]}>
                ¥{totalExpense.toFixed(2)}
              </Text>
              <Text style={[styles.monthSummarySub, { color: colors.textHint }]}>{monthTxCount} 笔</Text>
            </View>
            <View style={styles.monthSummaryItem}>
              <Text style={[styles.monthSummaryLabel, { color: colors.textHint }]}>总收入</Text>
              <Text style={[styles.monthSummaryValue, { color: colors.income }]}>
                ¥{totalIncome.toFixed(2)}
              </Text>
              <Text style={[styles.monthSummarySub, { color: colors.textHint }]}>结余 {totalIncome - totalExpense >= 0 ? '+' : '-'}¥{Math.abs(totalIncome - totalExpense).toFixed(0)}</Text>
            </View>
          </View>
          {categoryStats.length === 0 ? (
            <Text style={[styles.noData, { color: colors.textHint }]}>本月暂无支出</Text>
          ) : (
            categoryStats.map((cat, i) => {
              const percent = totalExpense > 0 ? (cat.value / totalExpense) * 100 : 0;
              return (
                <View key={cat.label} style={[styles.rankItem, { borderBottomColor: colors.border }]}>
                  <View style={styles.rankLeft}>
                    <Text style={[styles.rankNum, { color: colors.textHint }]}>{i + 1}</Text>
                    <View style={styles.rankNameCol}>
                      <Text style={[styles.rankLabel, { color: colors.textPrimary }]} numberOfLines={1}>
                        {cat.label}
                      </Text>
                      <Text style={[styles.rankCount, { color: colors.textHint }]}>{cat.cnt} 笔</Text>
                    </View>
                  </View>
                  <View style={styles.rankRight}>
                    <View style={styles.rankAmountRow}>
                      <Text style={[styles.rankValue, { color: colors.textPrimary }]}>¥{cat.value.toFixed(2)}</Text>
                      <Text style={[styles.rankPercent, { color: colors.textHint }]}>{percent.toFixed(0)}%</Text>
                    </View>
                    <View style={[styles.rankBarWrap, { backgroundColor: colors.border }]}>
                      <View
                        style={[
                          styles.rankBar,
                          {
                            width: `${percent}%`,
                            backgroundColor: PIE_COLORS[i % PIE_COLORS.length],
                          },
                        ]}
                      />
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 22,
    paddingVertical: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
  },
  scrollContent: {
    paddingBottom: 40,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    marginBottom: 12,
  },
  monthBtn: {
    padding: 8,
  },
  monthBtnDisabled: {
    opacity: 0.4,
  },
  monthText: {
    fontSize: 16,
    fontWeight: '600',
    marginHorizontal: 16,
    minWidth: 100,
    textAlign: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 12,
    marginBottom: 16,
  },
  summaryItem: {
    flex: 1,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 13,
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 24,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginHorizontal: 22,
    marginBottom: 8,
    paddingVertical: 22,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 12,
  },
  momRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  momItem: {
    flex: 1,
    alignItems: 'center',
  },
  momLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  momValue: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  momDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  chartTitle: {
    fontSize: 12,
    marginBottom: 10,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 120,
    marginTop: 4,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bar: {
    width: 18,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  barMonth: {
    fontSize: 11,
    marginTop: 4,
  },
  barVal: {
    fontSize: 10,
    marginBottom: 3,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  yearText: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 12,
  },
  pendHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  pendTotal: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  pendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  pendInfo: {
    flex: 1,
    minWidth: 0,
  },
  pendMain: {
    fontSize: 13,
  },
  pendSub: {
    fontSize: 11,
    marginTop: 2,
  },
  pendAmount: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  pendBtn: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pendBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  reimbSection: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  reimbSectionText: {
    fontSize: 12,
  },
  reimbRow: {
    opacity: 0.75,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
  },
  weekRange: {
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 12,
  },
  weekHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  weekHeaderLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  weekCat: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  weekDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  weekCatText: {
    fontSize: 12,
    flexShrink: 1,
  },
  weekAmt: {
    width: '23%',
    marginRight: 4,
  },
  weekVal: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 3,
  },
  weekValOld: {
    fontWeight: '400',
  },
  weekBarBg: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  weekBar: {
    height: 3,
    borderRadius: 2,
  },
  weekChange: {
    width: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
  },
  weekChangeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  noData: {
    textAlign: 'center',
    fontSize: 14,
    paddingVertical: 20,
  },
  rankItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  monthSummaryHeader: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  monthSummaryItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
  },
  monthSummaryLabel: {
    fontSize: 11,
    marginBottom: 3,
  },
  monthSummaryValue: {
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  monthSummarySub: {
    fontSize: 10.5,
    marginTop: 2,
  },
  rankNameCol: {
    flexShrink: 1,
  },
  rankCount: {
    fontSize: 10.5,
    marginTop: 1,
  },
  rankAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  rankPercent: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  rankLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 72,
    marginRight: 8,
  },
  rankNum: {
    fontSize: 14,
    fontWeight: '700',
    width: 22,
  },
  rankLabel: {
    fontSize: 14,
    flexShrink: 1,
  },
  rankRight: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  rankValue: {
    fontSize: 14,
    fontWeight: '600',
    marginRight: 10,
    minWidth: 80,
  },
  rankBarWrap: {
    width: '100%',
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  rankBar: {
    height: 5,
    borderRadius: 3,
  },
});
