import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useQuickActionCallback } from 'expo-quick-actions/hooks';
import type { Action } from 'expo-quick-actions';
import dayjs from 'dayjs';
import { SummaryCard } from '../../src/components/SummaryCard';
import { TransactionItem } from '../../src/components/TransactionItem';
import { SwipeableRow } from '../../src/components/SwipeableRow';
import { AddRecordSheet } from '../../src/components/AddRecordSheet';
import { DueBillsSheet } from '../../src/components/DueBillsSheet';
import { Toast } from '../../src/components/Toast';
import { listCategories } from '../../src/database/categories';
import { getBudget } from '../../src/database/budgets';
import {
  deleteTransaction,
  insertTransaction,
  listTransactionsBetween,
  searchTransactions,
  sumTotalsBetween,
} from '../../src/database/transactions';
import {
  billDueDateOfMonth,
  getDueBills,
  markRecurringBillHandled,
} from '../../src/database/recurringBills';
import {
  findFixedTemplate,
  insertQuickTemplate,
  updateQuickTemplate,
} from '../../src/database/quickTemplates';
import {
  buildQuickItems,
  isOneShot,
  recordQuickItem,
} from '../../src/utils/quickAdd';
import { syncAppShortcuts } from '../../src/utils/appShortcuts';
import { requestEdit } from '../../src/state/editRequest';
import { useTheme } from '../../src/context/ThemeContext';
import { showAlert } from '../../src/utils/alert';
import { monthRange, weekComparisonAnchor, weekRange } from '../../src/utils/dateRange';
import { groupByDate, type DailyGroup } from '../../src/utils/grouping';
import type { Transaction, Category, MonthlySummary, Budget, RecurringBill } from '../../src/types';

export default function HomeScreen() {
  const { colors } = useTheme();
  const [groups, setGroups] = useState<DailyGroup[]>([]);
  const [summary, setSummary] = useState<MonthlySummary>({
    totalExpense: 0,
    totalIncome: 0,
    balance: 0,
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [budget, setBudget] = useState<Budget | null>(null);
  // 周报：本周与上周的收支合计，周日起止跟随中文习惯（周一为一周开始）
  const [weekReport, setWeekReport] = useState({
    expense: 0,
    income: 0,
    lastExpense: 0,
    lastIncome: 0,
  });
  const [searchText, setSearchText] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<DailyGroup[] | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetSeq, setSheetSeq] = useState(0);
  const [toast, setToast] = useState<{ message: string; undoId?: number } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoIdRef = useRef<number | null>(null);

  // 固定账单到期确认：进入首页时查一次，处理完或「稍后」后不再打扰
  const [dueBills, setDueBills] = useState<RecurringBill[]>([]);
  const [dueDismissed, setDueDismissed] = useState(false);

  // 每次打开都换 key 重挂载弹层，让它从编辑请求里重新初始化
  const openSheet = useCallback(() => {
    setSheetSeq((seq) => seq + 1);
    setSheetVisible(true);
  }, []);

  /** undoId 存在时 Toast 带「撤销」按钮并停留更久，点击即删除刚插入的记录 */
  const showToast = useCallback((message: string, undoId?: number) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    undoIdRef.current = undoId ?? null;
    setToast(undoId != null ? { message, undoId } : { message });
    toastTimer.current = setTimeout(() => setToast(null), undoId != null ? 5200 : 2000);
  }, []);
  const [selectedMonth, setSelectedMonth] = useState(dayjs());
  const isCurrentMonth = selectedMonth.isSame(dayjs(), 'month');
  const monthDisplay = selectedMonth.format('YYYY年M月');

  const prevMonth = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedMonth((prev) => prev.subtract(1, 'month'));
  }, []);

  const nextMonth = useCallback(() => {
    setSelectedMonth((prev) => {
      if (prev.isBefore(dayjs(), 'month')) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        return prev.add(1, 'month');
      }
      return prev;
    });
  }, []);

  const resetToCurrentMonth = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedMonth(dayjs());
  }, []);

  const loadData = useCallback(() => {
    setCategories(listCategories());
    setBudget(getBudget(selectedMonth.format('YYYY-MM')));

    const transactions = listTransactionsBetween(monthRange(selectedMonth));

    let totalExpense = 0;
    let totalIncome = 0;
    transactions.forEach((t) => {
      if (t.type === 'expense') {
        // 已报销的垫付不计入支出
        if (t.reimbursable !== 2) totalExpense += t.amount;
      } else {
        totalIncome += t.amount;
      }
    });

    setGroups(groupByDate(transactions));
    setSummary({ totalExpense, totalIncome, balance: totalIncome - totalExpense });

    // 周报：查看当月时比较本周 vs 上周；查看历史月份时以该月最后一天所在的周为基准
    const anchor = weekComparisonAnchor(selectedMonth);
    const thisWeek = sumTotalsBetween(weekRange(anchor));
    const lastWeek = sumTotalsBetween(weekRange(anchor.subtract(1, 'week')));
    setWeekReport({
      expense: thisWeek.expense,
      income: thisWeek.income,
      lastExpense: lastWeek.expense,
      lastIncome: lastWeek.income,
    });

    // 固定账单：查出到期待确认的（已启用、本月未处理、到期日已过）
    setDueBills(getDueBills(dayjs().format('YYYY-MM-DD')));

    // 数据变了，桌面图标的快捷记账菜单也跟着刷新
    syncAppShortcuts(buildQuickItems());
  }, [selectedMonth]);

  useFocusEffect(
    useCallback(() => {
      loadData();
      // 每次回到首页重置「稍后」，让没处理的到期账单重新出现
      setDueDismissed(false);
    }, [loadData]),
  );

  const undoLastInsert = useCallback(() => {
    const id = undoIdRef.current;
    if (id == null) return;
    undoIdRef.current = null;
    deleteTransaction(id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    loadData();
    showToast('已撤销刚才的记录');
  }, [loadData, showToast]);

  const handleDelete = useCallback(
    (transaction: Transaction) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      showAlert('删除记录', `确定要删除这笔${transaction.type === 'expense' ? '支出' : '收入'}记录吗？`, [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () => {
            deleteTransaction(transaction.id);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            loadData();
          },
        },
      ]);
    },
    [loadData],
  );

  const handleEdit = useCallback(
    (transaction: Transaction) => {
      requestEdit(transaction);
      openSheet();
    },
    [openSheet],
  );

  /** 长按账单 → 设为一键记账模板（固定金额或金额自填两种） */
  const handleSetQuickTemplate = useCallback(
    (transaction: Transaction) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const { type, amount, category_name, note } = transaction;
      const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
      const desc = `${type === 'expense' ? '支出' : '收入'} · ${category_name} · ¥${amount.toFixed(2)}${note ? ` · ${note}` : ''}`;

      const saveFixed = () => {
        const existing = findFixedTemplate(type, category_name, amount);
        if (existing) {
          updateQuickTemplate(
            existing.id,
            { type, amount, category_name, note },
            now,
          );
          showToast('已更新一键模板');
        } else {
          insertQuickTemplate({ type, amount, category_name, note }, now);
          showToast('已添加一键模板');
        }
        syncAppShortcuts(buildQuickItems());
      };
      const saveVariable = () => {
        insertQuickTemplate({ type, amount: null, category_name, note }, now);
        showToast('已添加金额自填模板');
        syncAppShortcuts(buildQuickItems());
      };

      showAlert('设为一键记账', desc, [
        { text: '取消', style: 'cancel' },
        { text: '金额自填', onPress: saveVariable },
        { text: `固定 ¥${amount.toFixed(2)}`, onPress: saveFixed },
      ]);
    },
    [showToast],
  );

  /** 固定账单到期确认：记在到期日当天，备注默认带账单名，可撤销 */
  const handleConfirmDueBill = useCallback(
    (bill: RecurringBill) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
      const month = dayjs().format('YYYY-MM');
      const id = insertTransaction(
        {
          type: bill.type,
          amount: bill.amount,
          category_name: bill.category_name,
          note: bill.note.trim() || bill.title,
          date: billDueDateOfMonth(bill.day_of_month, month),
        },
        now,
      );
      markRecurringBillHandled(bill.id, month, 'recorded', now);
      loadData();
      const label = bill.type === 'expense' ? '支出' : '收入';
      showToast(`已记${label} ¥${bill.amount.toFixed(2)} · ${bill.title}`, id);
    },
    [loadData, showToast],
  );

  const handleSkipDueBill = useCallback(
    (bill: RecurringBill) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      markRecurringBillHandled(bill.id, dayjs().format('YYYY-MM'), 'skipped', dayjs().format('YYYY-MM-DD HH:mm:ss'));
      loadData();
      showToast(`已跳过本月「${bill.title}」，下月再提醒`);
    },
    [loadData, showToast],
  );

  // 桌面图标快捷方式：点快捷项直接入账（和弹窗里的一键同一个通路），「记一笔」则打开弹窗。
  // 钩子对冷启动和前台事件都会回调，且依赖回调引用，这里全部用稳定引用 + 短时间去重防止重复入账。
  const lastShortcutTap = useRef({ key: '', at: 0 });
  const handleQuickAction = useCallback(
    (action: Action) => {
      const params = (action?.params ?? {}) as Record<string, unknown>;
      const key = String(params.purecashQuick ?? '') + String(params.index ?? '');
      const tappedAt = Date.now();
      if (
        key === lastShortcutTap.current.key &&
        tappedAt - lastShortcutTap.current.at < 1500
      ) {
        return;
      }
      lastShortcutTap.current = { key, at: tappedAt };

      if (params.purecashQuick === 'new') {
        openSheet();
        return;
      }
      if (params.purecashQuick === 'item') {
        const item = buildQuickItems()[Number(params.index ?? -1)];
        if (!item || !isOneShot(item)) return;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const { id, message } = recordQuickItem(item);
        loadData();
        showToast(message, id);
      }
    },
    [openSheet, loadData, showToast],
  );
  useQuickActionCallback(handleQuickAction);

  // 搜索：直接查库，覆盖所有月份（列表本身只展示当月）。
  // 停顿 200ms 再查，避免每敲一个字都触发一次同步查询；是否使用结果由渲染时的关键词决定。
  useEffect(() => {
    const keyword = searchText.trim();
    if (!keyword) return;

    const timer = setTimeout(() => {
      setSearchResults(groupByDate(searchTransactions(keyword)));
    }, 200);

    return () => clearTimeout(timer);
  }, [searchText, groups]);

  const filteredGroups = searchText.trim() ? (searchResults ?? groups) : groups;

  // 搜索统计
  const searchStats = useMemo(() => {
    if (!searchText.trim()) return null;

    let count = 0;
    let totalAmount = 0;
    filteredGroups.forEach((g) => {
      count += g.transactions.length;
      g.transactions.forEach((t) => {
        if (t.type === 'expense' && t.reimbursable !== 2) totalAmount += t.amount;
      });
    });

    return { count, totalAmount };
  }, [filteredGroups, searchText]);

  const expenseChange =
    weekReport.lastExpense > 0
      ? ((weekReport.expense - weekReport.lastExpense) / weekReport.lastExpense) * 100
      : null;
  const incomeChange =
    weekReport.lastIncome > 0
      ? ((weekReport.income - weekReport.lastIncome) / weekReport.lastIncome) * 100
      : null;

  const weekAnchor = weekComparisonAnchor(selectedMonth);

  const renderHeader = useCallback(
    () => (
      <>
        <SummaryCard
          summary={summary}
          month={monthDisplay}
          budget={budget}
          onBudgetPress={() => router.push('/profile')}
          isCurrentMonth={isCurrentMonth}
          onPrevMonth={prevMonth}
          onNextMonth={nextMonth}
          onResetMonth={resetToCurrentMonth}
        />
        {/* 本周概览：点击进入统计页看全貌 */}
        <TouchableOpacity
          style={[styles.weekCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => router.push('/statistics')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={isCurrentMonth ? '本周概览，查看统计' : `${selectedMonth.format('M月')}末周概览，查看统计`}
        >
          <View style={styles.weekCardHead}>
            <Text style={[styles.weekCardTitle, { color: colors.textPrimary }]}>
              {isCurrentMonth ? '本周概览' : `${selectedMonth.format('M月')}末周概览`}
            </Text>
            <Text style={[styles.weekCardDate, { color: colors.textHint }]}>
              {weekAnchor.startOf('week').format('M/D')} - {weekAnchor.endOf('week').format('M/D')}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textHint} />
          </View>
          <View style={styles.weekCardBody}>
            <View style={styles.weekCardItem}>
              <Text style={[styles.weekCardLabel, { color: colors.textHint }]}>支出</Text>
              <View style={styles.weekCardValueRow}>
                <Text style={[styles.weekCardValue, { color: colors.expense }]}>
                  ¥{weekReport.expense.toFixed(2)}
                </Text>
                {expenseChange != null && Math.round(expenseChange) !== 0 && (
                  <View style={styles.weekCardChange}>
                    <Ionicons
                      name={expenseChange > 0 ? 'arrow-up' : 'arrow-down'}
                      size={12}
                      color={expenseChange > 0 ? colors.expense : colors.income}
                    />
                    <Text
                      style={[
                        styles.weekCardChangeText,
                        { color: expenseChange > 0 ? colors.expense : colors.income },
                      ]}
                    >
                      {Math.abs(Math.round(expenseChange))}%
                    </Text>
                  </View>
                )}
              </View>
            </View>
            <View style={[styles.weekCardDivider, { backgroundColor: colors.border }]} />
            <View style={styles.weekCardItem}>
              <Text style={[styles.weekCardLabel, { color: colors.textHint }]}>收入</Text>
              <View style={styles.weekCardValueRow}>
                <Text style={[styles.weekCardValue, { color: colors.income }]}>
                  ¥{weekReport.income.toFixed(2)}
                </Text>
                {incomeChange != null && Math.round(incomeChange) !== 0 && (
                  <View style={styles.weekCardChange}>
                    <Ionicons
                      name={incomeChange > 0 ? 'arrow-up' : 'arrow-down'}
                      size={12}
                      color={incomeChange > 0 ? colors.income : colors.expense}
                    />
                    <Text
                      style={[
                        styles.weekCardChangeText,
                        { color: incomeChange > 0 ? colors.income : colors.expense },
                      ]}
                    >
                      {Math.abs(Math.round(incomeChange))}%
                    </Text>
                  </View>
                )}
              </View>
            </View>
            <View style={[styles.weekCardDivider, { backgroundColor: colors.border }]} />
            <View style={styles.weekCardItem}>
              <Text style={[styles.weekCardLabel, { color: colors.textHint }]}>结余</Text>
              <Text
                style={[
                  styles.weekCardValue,
                  {
                    color:
                      weekReport.income - weekReport.expense >= 0 ? colors.income : colors.expense,
                  },
                ]}
              >
                {weekReport.income - weekReport.expense >= 0 ? '+' : '-'}¥
                {Math.abs(weekReport.income - weekReport.expense).toFixed(0)}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
        {searchStats && (
          <View style={[styles.searchStats, { backgroundColor: colors.surfaceMuted }]}>
            <View style={styles.statItem}>
              <Text style={[styles.statLabel, { color: colors.textHint }]}>找到记录</Text>
              <Text style={[styles.statValue, { color: colors.textPrimary }]}>{searchStats.count} 笔</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statLabel, { color: colors.textHint }]}>支出合计</Text>
              <Text style={[styles.statValue, { color: colors.expense }]}>¥{searchStats.totalAmount.toFixed(2)}</Text>
            </View>
          </View>
        )}
      </>
    ),
    [
      summary,
      monthDisplay,
      budget,
      weekReport,
      expenseChange,
      incomeChange,
      searchStats,
      colors,
      isCurrentMonth,
      prevMonth,
      nextMonth,
      resetToCurrentMonth,
      selectedMonth,
      weekAnchor,
    ],
  );

  const renderItem = useCallback(
    ({ item }: { item: DailyGroup }) => (
      <View>
        <View style={[styles.dateHeader, { backgroundColor: colors.background }]}>
          <Text style={[styles.dateText, { color: colors.textPrimary }]}>{item.dayLabel}</Text>
          <View style={[styles.dayPill, { backgroundColor: colors.surface }]}>
            <Text style={styles.dayPillText}>
              {item.dayExpense > 0 && (
                <Text style={{ color: colors.expense }}>支出 ¥{item.dayExpense.toFixed(2)}</Text>
              )}
              {item.dayExpense > 0 && item.dayIncome > 0 && (
                <Text style={{ color: colors.textHint }}> · </Text>
              )}
              {item.dayIncome > 0 && (
                <Text style={{ color: colors.income }}>收入 ¥{item.dayIncome.toFixed(2)}</Text>
              )}
            </Text>
          </View>
        </View>
        {item.transactions.map((t) => (
          <SwipeableRow
            key={t.id}
            onDelete={() => handleDelete(t)}
            onEdit={() => handleEdit(t)}
          >
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => handleEdit(t)}
              onLongPress={() => handleSetQuickTemplate(t)}
              delayLongPress={400}
            >
              <TransactionItem transaction={t} categories={categories} />
            </TouchableOpacity>
          </SwipeableRow>
        ))}
      </View>
    ),
    [categories, handleDelete, handleEdit, handleSetQuickTemplate, colors],
  );

  const keyExtractor = useCallback((item: DailyGroup) => item.date, []);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={[styles.header, { backgroundColor: colors.background }]}>
        {isSearching ? (
          <View style={[styles.searchBar, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="search" size={18} color={colors.textHint} />
            <TextInput
              style={[styles.searchInput, { color: colors.textPrimary }]}
              value={searchText}
              onChangeText={setSearchText}
              placeholder="搜索备注、分类、金额..."
              placeholderTextColor={colors.textPlaceholder}
              autoFocus
            />
            {searchText.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchText('')}
                style={styles.clearBtn}
                accessibilityRole="button"
                accessibilityLabel="清空搜索"
              >
                <Ionicons name="close-circle" size={18} color={colors.textHint} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => {
                setIsSearching(false);
                setSearchText('');
              }}
            >
              <Text style={[styles.cancelBtn, { color: colors.primary }]}>取消</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>账单</Text>
            <TouchableOpacity
              onPress={() => setIsSearching(true)}
              style={styles.searchIcon}
              accessibilityRole="button"
              accessibilityLabel="搜索"
            >
              <Ionicons name="search" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        )}
      </View>
      <FlashList
        data={filteredGroups}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        ListHeaderComponent={renderHeader}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={[styles.emptyIconWrap, { backgroundColor: colors.primaryLight }]}>
              <Ionicons
                name={searchText ? 'search' : 'receipt-outline'}
                size={28}
                color={colors.primary}
              />
            </View>
            <Text style={[styles.emptyText, { color: colors.textHint }]}>
              {searchText
                ? '没有找到匹配的记录'
                : isCurrentMonth
                  ? '还没有账单记录'
                  : `${selectedMonth.format('M月')}暂无账单记录`}
            </Text>
            {!searchText && (
              <TouchableOpacity
                style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
                onPress={openSheet}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="去记一笔"
              >
                <Text style={[styles.emptyBtnText, { color: colors.onPrimary }]}>去记一笔</Text>
              </TouchableOpacity>
            )}
          </View>
        }
      />

      {/* 独立于滚动列表的操作区，保留原记账通路，不遮挡账单。 */}
      <View style={[styles.actionBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <Text style={[styles.actionHint, { color: colors.textSecondary }]}>
          {isCurrentMonth ? '本月' : selectedMonth.format('M月')}{' '}
          {groups.reduce((count, group) => count + group.transactions.length, 0)} 笔账单
        </Text>
        <TouchableOpacity
          style={[styles.addButton, { backgroundColor: colors.primary }]}
          onPress={openSheet}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="记一笔"
        >
          <Ionicons name="add" size={20} color={colors.onPrimary} />
          <Text style={[styles.addButtonText, { color: colors.onPrimary }]}>记一笔</Text>
        </TouchableOpacity>
      </View>

      <AddRecordSheet
        key={sheetSeq}
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        onSaved={(message, undoId) => {
          loadData();
          showToast(message, undoId);
        }}
      />
      <DueBillsSheet
        bills={dueDismissed ? [] : dueBills}
        onConfirm={handleConfirmDueBill}
        onSkip={handleSkipDueBill}
        onLater={() => setDueDismissed(true)}
      />
      <Toast
        message={toast?.message ?? null}
        duration={toast?.undoId != null ? 5200 : 1800}
        actionLabel={toast?.undoId != null ? '撤销' : undefined}
        onAction={toast?.undoId != null ? undoLastInsert : undefined}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
  },
  searchIcon: {
    padding: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    padding: 0,
  },
  clearBtn: {
    padding: 2,
  },
  cancelBtn: {
    fontSize: 15,
    fontWeight: '500',
    paddingLeft: 4,
  },
  searchStats: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    padding: 16,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    marginHorizontal: 16,
  },
  list: {
    paddingBottom: 24,
  },
  weekCard: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginHorizontal: 22,
    marginBottom: 8,
    paddingVertical: 13,
  },
  weekCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  weekCardTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  weekCardDate: {
    fontSize: 11,
    marginLeft: 8,
    flex: 1,
  },
  weekCardBody: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  weekCardItem: {
    flex: 1,
    alignItems: 'center',
  },
  weekCardLabel: {
    fontSize: 11,
    marginBottom: 4,
  },
  weekCardValueRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  weekCardValue: {
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  weekCardChange: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  weekCardChangeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  weekCardDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
  },
  dateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 17,
    paddingBottom: 7,
    flexWrap: 'wrap',
    gap: 4,
  },
  dateText: {
    fontSize: 13,
    fontWeight: '500',
  },
  dayPill: {
    paddingHorizontal: 0,
    paddingVertical: 3,
  },
  dayPillText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    alignItems: 'center',
    paddingTop: 80,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 15,
    marginBottom: 4,
  },
  emptyBtn: {
    marginTop: 16,
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 20,
  },
  emptyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  actionHint: { fontSize: 12, flexShrink: 1 },
  addButton: {
    minWidth: 124,
    minHeight: 44,
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: { fontSize: 14, fontWeight: '600' },
});
