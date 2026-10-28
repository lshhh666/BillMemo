import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  Modal,
  Pressable,
  TouchableOpacity,
  Switch,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import dayjs from 'dayjs';
import { AmountInput } from '../src/components/AmountInput';
import { CategoryGrid } from '../src/components/CategoryGrid';
import { listCategories, listCategoriesByType } from '../src/database/categories';
import {
  billStatusThisMonth,
  deleteRecurringBill,
  insertRecurringBill,
  listRecurringBills,
  setRecurringBillEnabled,
  updateRecurringBill,
} from '../src/database/recurringBills';
import { categoryIconSource } from '../src/constants/categoryIcons';
import { useTheme } from '../src/context/ThemeContext';
import { showAlert } from '../src/utils/alert';
import type { RecurringBill, TransactionType } from '../src/types';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export default function RecurringBillsScreen() {
  const { colors } = useTheme();
  const [bills, setBills] = useState<RecurringBill[]>(() => listRecurringBills());
  const today = dayjs().format('YYYY-MM-DD');

  // 新建 / 编辑表单
  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [recordType, setRecordType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('0');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [dayOfMonth, setDayOfMonth] = useState(1);

  const [categoriesSeq, setCategoriesSeq] = useState(0);
  const categories = useMemo(
    () => listCategoriesByType(recordType),
    [recordType, categoriesSeq],
  );
  // 账单列表行的图标：自定义分类用 icon_key 映射线条图标
  const iconByName = useMemo(() => {
    const map: Record<string, string> = {};
    listCategories().forEach((c) => (map[c.name] = c.icon_key ?? c.name));
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoriesSeq]);
  const currentCategory = categories.some((c) => c.name === selectedCategory)
    ? selectedCategory
    : categories.length > 0
      ? categories[0].name
      : null;

  const refresh = useCallback(() => {
    setBills(listRecurringBills());
  }, []);

  const openCreate = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingId(null);
    setTitle('');
    setRecordType('expense');
    setAmount('0');
    setSelectedCategory(null);
    setDayOfMonth(1);
    setFormVisible(true);
  }, []);

  const openEdit = useCallback((bill: RecurringBill) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingId(bill.id);
    setTitle(bill.title);
    setRecordType(bill.type);
    setAmount(String(Number(bill.amount.toFixed(2))));
    setSelectedCategory(bill.category_name);
    setDayOfMonth(bill.day_of_month);
    setFormVisible(true);
  }, []);

  const handleSave = useCallback(() => {
    const numAmount = parseFloat(amount);
    if (!title.trim()) {
      showAlert('提示', '请填写账单名称');
      return;
    }
    if (numAmount <= 0) {
      showAlert('提示', '请输入金额');
      return;
    }
    if (!currentCategory) {
      showAlert('提示', '请选择分类');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const input = {
      title: title.trim(),
      type: recordType,
      amount: numAmount,
      category_name: currentCategory,
      note: '',
      day_of_month: dayOfMonth,
    };

    if (editingId !== null) {
      updateRecurringBill(editingId, input, now);
    } else {
      insertRecurringBill(input, now);
    }
    setFormVisible(false);
    refresh();
  }, [title, amount, currentCategory, recordType, dayOfMonth, editingId, refresh]);

  const handleDelete = useCallback(() => {
    if (editingId === null) return;
    showAlert('删除固定账单', `确定删除「${title.trim() || '未命名'}」吗？已记过的账单不受影响。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          deleteRecurringBill(editingId);
          setFormVisible(false);
          refresh();
        },
      },
    ]);
  }, [editingId, title, refresh]);

  const handleToggle = useCallback(
    (bill: RecurringBill, enabled: boolean) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setRecurringBillEnabled(bill.id, enabled, dayjs().format('YYYY-MM-DD HH:mm:ss'));
      refresh();
    },
    [refresh],
  );

  const accentColor = recordType === 'expense' ? colors.expense : colors.income;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="返回"
        >
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.textPrimary }]}>固定账单</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={[styles.pageHint, { color: colors.textHint }]}>
          每月固定日期的账单，到期后打开 App 会提醒确认入账
        </Text>

        {bills.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="calendar-outline" size={44} color={colors.textPlaceholder} />
            <Text style={[styles.emptyText, { color: colors.textHint }]}>
              还没有固定账单{'\n'}点右下角 ＋ 添加，如房租、话费、工资
            </Text>
          </View>
        ) : (
          bills.map((bill) => {
            const isExpense = bill.type === 'expense';
            const iconSource = categoryIconSource(iconByName[bill.category_name] ?? bill.category_name);
            const paused = bill.enabled !== 1;
            // 本月状态徽章：待记账（到期未处理）/ 已记账 / 本月跳过；未到期不显示
            const status = paused ? null : billStatusThisMonth(bill, today);
            return (
              <TouchableOpacity
                key={bill.id}
                style={[styles.billCard, { backgroundColor: colors.surface, borderBottomColor: colors.border }, paused && styles.pausedCard]}
                onPress={() => openEdit(bill)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`编辑固定账单${bill.title}`}
              >
                <View style={[styles.iconWrap, { backgroundColor: isExpense ? colors.expenseLight : colors.primaryLight }]}>
                  {iconSource ? (
                    <Image source={iconSource} style={[styles.icon, { tintColor: colors.primary }]} />
                  ) : (
                    <Text style={styles.emoji}>📅</Text>
                  )}
                </View>
                <View style={styles.billInfo}>
                  <Text style={[styles.billName, { color: colors.textPrimary }]}>{bill.title}</Text>
                  <Text style={[styles.billSub, { color: colors.textHint }]}>
                    {isExpense ? '支出' : '收入'} · {bill.category_name} · 每月{bill.day_of_month}日
                    {paused ? ' · 已暂停' : ''}
                  </Text>
                  {status === 'due' && (
                    <View style={[styles.statusChip, { backgroundColor: colors.warningLight }]}>
                      <Text style={[styles.statusText, { color: colors.warning }]}>待记账</Text>
                    </View>
                  )}
                  {status === 'recorded' && (
                    <View style={[styles.statusChip, { backgroundColor: colors.primaryLight }]}>
                      <Text style={[styles.statusText, { color: colors.income }]}>已记账</Text>
                    </View>
                  )}
                  {status === 'skipped' && (
                    <View style={[styles.statusChip, { backgroundColor: colors.border }]}>
                      <Text style={[styles.statusText, { color: colors.textHint }]}>本月跳过</Text>
                    </View>
                  )}
                </View>
                <Text
                  style={[styles.billAmount, { color: isExpense ? colors.expense : colors.income }]}
                >
                  {isExpense ? '' : '+'}¥{bill.amount.toFixed(2)}
                </Text>
                <Switch
                  value={bill.enabled === 1}
                  onValueChange={(value) => handleToggle(bill, value)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#FFFFFF"
                />
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary }]}
        onPress={openCreate}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="新建固定账单"
      >
        <Ionicons name="add" size={30} color={colors.onPrimary} />
      </TouchableOpacity>

      <Modal visible={formVisible} transparent animationType="slide" onRequestClose={() => setFormVisible(false)}>
        <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={styles.backdrop} onPress={() => setFormVisible(false)} />
          <View style={[styles.formSheet, { backgroundColor: colors.background }]}>
            <SafeAreaView edges={['bottom']} style={styles.formSafe}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formContent}>
                <Text style={[styles.formTitle, { color: colors.textPrimary }]}>
                  {editingId !== null ? '编辑固定账单' : '新建固定账单'}
                </Text>

                <Text style={[styles.fieldLabel, { color: colors.textHint }]}>名称</Text>
                <TextInput
                  style={[styles.titleInput, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border }]}
                  value={title}
                  onChangeText={setTitle}
                  placeholder="如：房租 / 话费 / 工资"
                  placeholderTextColor={colors.textPlaceholder}
                  maxLength={20}
                  returnKeyType="done"
                />

                <View style={[styles.typeToggle, { backgroundColor: colors.surface }]}>
                  <TouchableOpacity
                    style={[styles.typeBtn, recordType === 'expense' && { backgroundColor: colors.expense }]}
                    onPress={() => setRecordType('expense')}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[styles.typeText, { color: colors.textSecondary }, recordType === 'expense' && { color: colors.onExpense }]}
                    >
                      支出
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.typeBtn, recordType === 'income' && { backgroundColor: colors.income }]}
                    onPress={() => setRecordType('income')}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[styles.typeText, { color: colors.textSecondary }, recordType === 'income' && { color: colors.onPrimary }]}
                    >
                      收入
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.amountBlock}>
                  <AmountInput amount={amount} onChange={setAmount} type={recordType} />
                </View>

                <CategoryGrid
                  categories={categories}
                  selected={currentCategory}
                  onSelect={(cat) => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSelectedCategory(cat.name);
                  }}
                  type={recordType}
                  onCategoriesChanged={() => setCategoriesSeq((seq) => seq + 1)}
                  onCategoryCreated={(name) => setSelectedCategory(name)}
                />

                <Text style={[styles.fieldLabel, { color: colors.textHint }]}>每月几号提醒</Text>
                <View style={styles.dayGrid}>
                  {DAYS.map((day) => {
                    const selected = day === dayOfMonth;
                    return (
                      <TouchableOpacity
                        key={day}
                        style={[
                          styles.dayChip,
                          { backgroundColor: colors.surface, borderColor: selected ? accentColor : colors.border },
                          selected && { backgroundColor: accentColor },
                        ]}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setDayOfMonth(day);
                        }}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={`每月${day}日`}
                      >
                        <Text style={[styles.dayText, { color: selected ? (recordType === 'expense' ? colors.onExpense : colors.onPrimary) : colors.textSecondary }]}>{day}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={[styles.dayNote, { color: colors.textPlaceholder }]}>
                  选 29~31 时，小月自动按当月最后一天处理
                </Text>

                <View style={styles.btnRow}>
                  <TouchableOpacity
                    style={[styles.cancelBtn, { backgroundColor: colors.surface }]}
                    onPress={() => setFormVisible(false)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.cancelText, { color: colors.textSecondary }]}>取消</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.saveBtn, { backgroundColor: accentColor }]}
                    onPress={handleSave}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.saveText, { color: recordType === 'expense' ? colors.onExpense : colors.onPrimary }]}>保存</Text>
                  </TouchableOpacity>
                </View>

                {editingId !== null && (
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={handleDelete}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="删除固定账单"
                  >
                    <Text style={[styles.deleteText, { color: colors.expense }]}>删除这条固定账单</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            </SafeAreaView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  backBtn: {
    width: 40,
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 120,
  },
  pageHint: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 14,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 90,
    gap: 12,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  billCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 18,
    gap: 9,
    marginBottom: 0,
  },
  pausedCard: {
    opacity: 0.5,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 21,
    height: 21,
    resizeMode: 'contain',
  },
  emoji: {
    fontSize: 17,
  },
  billInfo: {
    flex: 1,
    minWidth: 0,
  },
  billName: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  billSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  statusChip: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    marginTop: 4,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '600',
  },
  billAmount: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 30,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  formSheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    maxHeight: '92%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  formSafe: {
    maxHeight: '92%',
  },
  formContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
  },
  formTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 10,
  },
  fieldLabel: {
    fontSize: 13,
    marginTop: 10,
    marginBottom: 8,
  },
  titleInput: {
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  typeToggle: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 4,
    marginTop: 12,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 8,
  },
  typeText: {
    fontSize: 14,
    fontWeight: '600',
  },
  typeTextActive: {
    color: '#FFFFFF',
  },
  amountBlock: {
    marginTop: 12,
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dayChip: {
    width: 42,
    height: 36,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  dayNote: {
    fontSize: 11,
    marginTop: 8,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  cancelBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: 12,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  saveBtn: {
    flex: 2,
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: 12,
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  deleteBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 6,
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
