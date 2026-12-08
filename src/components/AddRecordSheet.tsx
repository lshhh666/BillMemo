import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
  Animated,
  PanResponder,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import dayjs from 'dayjs';
import { AmountInput } from './AmountInput';
import { CategoryGrid } from './CategoryGrid';
import { DatePickerModal } from './DatePickerModal';
import { QuickAddRow } from './QuickAddRow';
import { listCategoriesByType } from '../database/categories';
import { countCategoryUsageSince, insertTransaction, updateTransaction } from '../database/transactions';
import { deleteQuickTemplate, updateQuickTemplate } from '../database/quickTemplates';
import { getSetting, setSetting, QUICK_INTRO_KEY } from '../database/settings';
import { rankCategories } from '../utils/categoryRanking';
import {
  buildQuickItems,
  clearHiddenQuickItems,
  hideQuickItem,
  hiddenQuickCount,
  isOneShot,
  quickItemAmount,
  quickItemCategory,
  quickItemNote,
  quickItemType,
  recordQuickItem,
  type QuickItem,
} from '../utils/quickAdd';
import { takeEditRequest } from '../state/editRequest';
import { useTheme } from '../context/ThemeContext';
import { showAlert } from '../utils/alert';
import type { Category, TransactionType } from '../types';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** undoId 存在时，首页的 Toast 会带「撤销」按钮，点了直接删掉刚插入的记录 */
  onSaved: (message: string, undoId?: number) => void;
}

/** 底部弹出的记账层：首页中央 "+" 新建，点记录或滑动"编辑"进入编辑模式 */
export function AddRecordSheet({ visible, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const compact = useWindowDimensions().height < 700;
  // 编辑请求在挂载时取一次；父组件每次打开都会用不同 key 重挂载本组件
  const [editRequest] = useState(() => takeEditRequest());
  const [recordType, setRecordType] = useState<TransactionType>(editRequest?.type ?? 'expense');
  const [amount, setAmount] = useState(editRequest ? String(editRequest.amount) : '0');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(
    editRequest?.category_name ?? null,
  );
  const [note, setNote] = useState(editRequest?.note ?? '');
  const [date, setDate] = useState(editRequest?.date ?? dayjs().format('YYYY-MM-DD'));
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const noteInputRef = useRef<TextInput>(null);
  const categoryScrollRef = useRef<ScrollView>(null);
  const categorySectionY = useRef(0);
  const pendingCategory = useRef<string | null>(null);
  const pendingCategoryY = useRef<number | null>(null);
  const revealCreatedCategory = useCallback(() => {
    if (pendingCategoryY.current === null) return;
    const y = pendingCategoryY.current;
    pendingCategoryY.current = null;
    pendingCategory.current = null;
    requestAnimationFrame(() => categoryScrollRef.current?.scrollTo({ y, animated: true }));
  }, []);
  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidHide', () => {
      // Android Back may dismiss the keyboard without blurring TextInput.
      // Release focus so the next note tap emits onFocus and hides our keypad again.
      noteInputRef.current?.blur();
      setNoteFocused(false);
    });
    return () => subscription.remove();
  }, []);
  const [editingId, setEditingId] = useState<number | null>(editRequest?.id ?? null);
  // 待报销标记（仅支出可用）：报销到账后在统计页一键冲销
  const [reimbursable, setReimbursable] = useState(editRequest?.reimbursable === 1);

  // 一键记账：挂载（即每次打开弹窗）时重建一次推荐内容
  const [quickItems, setQuickItems] = useState<QuickItem[]>(() => buildQuickItems());
  const [hiddenCount, setHiddenCount] = useState(() => hiddenQuickCount());
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);
  // 首次看到自动推荐时展示一行小字说明，展示过一次就写入 settings 不再出现
  const [needsQuickIntro] = useState(
    () => getSetting(QUICK_INTRO_KEY) === null && quickItems.some((item) => item.source === 'auto'),
  );

  // 分类按最近 30 天使用次数排前（次数相同保持原顺序），默认选中的就是最常用分类；
  // categoriesSeq 在新增/删除自定义分类后自增，触发重新读库
  const [categoriesSeq, setCategoriesSeq] = useState(0);
  const categories = useMemo(() => {
    const all = listCategoriesByType(recordType);
    const usage = countCategoryUsageSince(
      recordType,
      dayjs().subtract(29, 'day').format('YYYY-MM-DD'),
    );
    return rankCategories(all, usage);
  }, [recordType, categoriesSeq]);
  const currentCategory = categories.some((c) => c.name === selectedCategory)
    ? selectedCategory
    : categories.length > 0
      ? categories[0].name
      : null;

  const resetForm = useCallback(() => {
    setAmount('0');
    setNote('');
    setDate(dayjs().format('YYYY-MM-DD'));
    setEditingId(null);
    setEditingTemplateId(null);
    setReimbursable(false);
  }, []);

  const handleTypeChange = useCallback(
    (type: TransactionType) => {
      if (type === recordType) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setRecordType(type);
    },
    [recordType],
  );

  const closeSheet = useCallback(() => {
    resetForm();
    onClose();
  }, [resetForm, onClose]);

  // 顶部把手支持下拉关闭
  const dragY = useMemo(() => new Animated.Value(0), []);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dy > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) => {
          dragY.setValue(Math.max(0, gesture.dy));
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 90 || gesture.vy > 1.2) {
            closeSheet();
          }
          Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [closeSheet, dragY],
  );

  /** 把一键条目填进表单（长按自动推荐、金额自填模板、编辑模板共用） */
  const prefillFromItem = useCallback((item: QuickItem) => {
    const itemAmount = quickItemAmount(item);
    setRecordType(quickItemType(item));
    setSelectedCategory(quickItemCategory(item));
    setNote(quickItemNote(item));
    setAmount(itemAmount != null ? String(Number(itemAmount.toFixed(2))) : '0');
    setEditingId(null);
    setReimbursable(false);
  }, []);

  const handleQuickPress = useCallback(
    (item: QuickItem) => {
      if (isOneShot(item)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const { id, message } = recordQuickItem(item);
        onSaved(message, id);
        closeSheet();
        return;
      }
      // 金额自填模板：预填分类和备注，金额留给用户输入
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      prefillFromItem(item);
    },
    [onSaved, closeSheet, prefillFromItem],
  );

  const handleQuickLongPress = useCallback(
    (item: QuickItem) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (item.source === 'template') {
        const { template } = item;
        const amountText =
          template.amount != null ? `¥${template.amount.toFixed(2)}` : '金额自填';
        showAlert(
          `一键记账 · ${template.category_name}`,
          `${amountText}${template.note ? ` · ${template.note}` : ''}`,
          [
            { text: '取消', style: 'cancel' },
            {
              text: '删除模板',
              style: 'destructive',
              onPress: () => {
                deleteQuickTemplate(template.id);
                setQuickItems(buildQuickItems());
                onSaved('已删除一键模板');
              },
            },
            {
              text: '编辑',
              onPress: () => {
                prefillFromItem(item);
                setEditingTemplateId(template.id);
              },
            },
          ],
        );
        return;
      }
      // 自动推荐：长按可预填表单修改，也可「不再推荐」直接移除
      showAlert(
        `一键推荐 · ${quickItemCategory(item)}`,
        `¥${(quickItemAmount(item) ?? 0).toFixed(2)}${quickItemNote(item) ? ` · ${quickItemNote(item)}` : ''}`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '不再推荐',
            style: 'destructive',
            onPress: () => {
              hideQuickItem(quickItemType(item), quickItemCategory(item), quickItemAmount(item) ?? 0);
              setQuickItems(buildQuickItems());
              setHiddenCount(hiddenQuickCount());
              onSaved('已从推荐中移除，长按「一键记账」标题可恢复');
            },
          },
          {
            text: '预填修改',
            onPress: () => {
              prefillFromItem(item);
            },
          },
        ],
      );
      return;
    },
    [prefillFromItem, onSaved],
  );

  /** 恢复全部被「不再推荐」的自动推荐 */
  const handleRestoreHidden = useCallback(() => {
    if (hiddenCount === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    showAlert('恢复推荐', `有 ${hiddenCount} 个被移除的自动推荐，是否全部恢复？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '全部恢复',
        onPress: () => {
          clearHiddenQuickItems();
          setQuickItems(buildQuickItems());
          setHiddenCount(0);
          onSaved('已恢复全部推荐');
        },
      },
    ]);
  }, [hiddenCount, onSaved]);

  const handleSave = useCallback(() => {
    const numAmount = parseFloat(amount);
    if (!currentCategory) {
      showAlert('提示', '请选择分类');
      return;
    }

    // 编辑一键模板：金额清零保存即改为「金额自填」型模板
    if (editingTemplateId !== null) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
      updateQuickTemplate(
        editingTemplateId,
        {
          type: recordType,
          amount: numAmount > 0 ? numAmount : null,
          category_name: currentCategory,
          note: note.trim(),
        },
        now,
      );
      setQuickItems(buildQuickItems());
      resetForm();
      onSaved('已更新一键模板');
      onClose();
      return;
    }

    if (numAmount <= 0) {
      showAlert('提示', '请输入金额');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const input = {
      type: recordType,
      amount: numAmount,
      category_name: currentCategory,
      note: note.trim(),
      date,
      // 支出才可能有报销标记；编辑一条已报销的记录且未重新打开开关时，保留已报销状态
      reimbursable:
        recordType !== 'expense'
          ? 0
          : reimbursable
            ? 1
            : editingId !== null && editRequest?.reimbursable === 2
              ? 2
              : 0,
    };

    if (editingId !== null) {
      const changes = updateTransaction(editingId, input, now);
      resetForm();
      if (changes === 0) {
        showAlert('保存失败', '这条记录已经被删除了');
        return;
      }
      onSaved('已更新记录');
    } else {
      const newId = insertTransaction(input, now);
      resetForm();
      onSaved(`已记${input.type === 'expense' ? '支出' : '收入'} ¥${numAmount.toFixed(2)}`, newId);
    }
    onClose();
  }, [
    amount,
    currentCategory,
    note,
    date,
    recordType,
    editingId,
    editingTemplateId,
    reimbursable,
    editRequest,
    resetForm,
    onSaved,
    onClose,
  ]);

  // 编辑记录/编辑模板时不展示一键推荐，避免误触
  const quickRowVisible = quickItems.length > 0 && editingId === null && editingTemplateId === null;
  useEffect(() => {
    if (visible && needsQuickIntro && quickRowVisible) {
      setSetting(QUICK_INTRO_KEY, '1');
    }
  }, [visible, needsQuickIntro, quickRowVisible]);

  const accentColor = recordType === 'expense' ? colors.expense : colors.income;
  const isToday = date === dayjs().format('YYYY-MM-DD');
  const isEditing = editingId !== null || editingTemplateId !== null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={closeSheet}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={closeSheet} />
        <Animated.View
          style={[
            styles.sheet,
            compact && styles.compactSheet,
            { backgroundColor: colors.surface, transform: [{ translateY: dragY }] },
          ]}
        >
          <SafeAreaView edges={['bottom']} style={styles.safe}>
            <View {...pan.panHandlers} style={styles.grabZone}>
              <View style={[styles.handle, { backgroundColor: colors.border }]} />
              <View style={styles.headerRow}>
                <Text style={[styles.title, { color: colors.textPrimary }]}>
                  {editingId !== null ? '编辑记录' : editingTemplateId !== null ? '编辑模板' : '记一笔'}
                </Text>
                {isEditing && (
                  <TouchableOpacity onPress={resetForm} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={[styles.cancelEdit, { color: colors.primary }]}>取消编辑</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={closeSheet} style={[styles.closeButton, { backgroundColor: colors.surfaceMuted }]} accessibilityRole="button" accessibilityLabel="关闭记账面板">
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.amountHeader}>
              <View style={styles.typeToggle}>
                <TouchableOpacity
                  style={[styles.typeBtn, { borderBottomColor: recordType === 'expense' ? colors.expense : 'transparent' }]}
                  onPress={() => handleTypeChange('expense')}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.typeText,
                      { color: colors.textSecondary },
                      recordType === 'expense' && { color: colors.expense },
                    ]}
                  >
                    支出
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.typeBtn, { borderBottomColor: recordType === 'income' ? colors.income : 'transparent' }]}
                  onPress={() => handleTypeChange('income')}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.typeText,
                      { color: colors.textSecondary },
                      recordType === 'income' && { color: colors.income },
                    ]}
                  >
                    收入
                  </Text>
                </TouchableOpacity>
              </View>

              <Pressable style={styles.amountBlock} accessibilityRole="button" accessibilityLabel="输入金额"
                onPress={() => { noteInputRef.current?.blur(); Keyboard.dismiss(); setNoteFocused(false); }}>
                <AmountInput amount={amount} onChange={setAmount} type={recordType} section="display" compact={compact} />
              </Pressable>

            </View>

            <ScrollView
              ref={categoryScrollRef}
              testID="record-category-scroll"
              nestedScrollEnabled
              onContentSizeChange={revealCreatedCategory}
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
            >
              {quickRowVisible && (
                <QuickAddRow
                  items={quickItems}
                  showIntroHint={needsQuickIntro}
                  hiddenCount={hiddenCount}
                  onPressItem={handleQuickPress}
                  onLongPressItem={handleQuickLongPress}
                  onRestoreHidden={handleRestoreHidden}
                />
              )}


              <View onLayout={(event) => { categorySectionY.current = event.nativeEvent.layout.y; }}>
              <CategoryGrid
                onCategoryLayout={(name, y) => {
                  if (pendingCategory.current !== name) return;
                  pendingCategoryY.current = Math.max(0, categorySectionY.current + y - 8);
                  revealCreatedCategory();
                }}
                categories={categories}
                selected={currentCategory}
                onSelect={(cat: Category) => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedCategory(cat.name);
                }}
                type={recordType}
                onCategoriesChanged={() => setCategoriesSeq((seq) => seq + 1)}
                onCategoryCreated={(name) => {
                  pendingCategory.current = name;
                  setSelectedCategory(name);
                }}
              />
              </View>

              {recordType === 'expense' && (
                <TouchableOpacity
                  style={[
                    styles.reimbChip,
                    { borderColor: reimbursable ? colors.warning : colors.border, backgroundColor: reimbursable ? colors.warningLight : colors.surface },
                  ]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setReimbursable((prev) => !prev);
                  }}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={reimbursable ? '取消待报销标记' : '标记为待报销'}
                >
                  <Text style={[styles.reimbChipText, { color: reimbursable ? colors.warning : colors.textHint }]}>
                    🧾 待报销{reimbursable ? ' ✓' : ''}
                  </Text>
                </TouchableOpacity>
              )}

              <View style={[styles.detailRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <TextInput
                  ref={noteInputRef}
                  style={[styles.noteInput, { color: colors.textPrimary }]}
                  value={note}
                  onChangeText={setNote}
                  onFocus={() => setNoteFocused(true)}
                  onBlur={() => setNoteFocused(false)}
                  placeholder="备注（选填）"
                  placeholderTextColor={colors.textPlaceholder}
                  maxLength={50}
                  returnKeyType="done"
                />
                <TouchableOpacity
                  style={styles.dateChip}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setDatePickerVisible(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="选择日期"
                >
                  <Text style={[styles.dateText, { color: colors.textPrimary }]}>
                    {dayjs(date).format('M月D日')}
                    {isToday ? '（今天）' : ''}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={colors.textHint} />
                </TouchableOpacity>
              </View>
            </ScrollView>

            {!noteFocused && <View style={styles.keypadBlock}>
              <AmountInput amount={amount} onChange={setAmount} type={recordType} section="keypad" />
            </View>}

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: accentColor }]}
              onPress={handleSave}
              activeOpacity={0.8}
            >
              <Text style={[styles.saveText, { color: recordType === 'expense' ? colors.onExpense : colors.onPrimary }]}>
                {editingTemplateId !== null ? '保存模板' : editingId !== null ? '保存修改' : '保存'}
              </Text>
            </TouchableOpacity>
          </SafeAreaView>
        </Animated.View>

        <DatePickerModal
          key={datePickerVisible ? 'sheet-picker-open' : 'sheet-picker-closed'}
          visible={datePickerVisible}
          value={date}
          onClose={() => setDatePickerVisible(false)}
          onSelect={(d) => {
            setDate(d);
            setDatePickerVisible(false);
          }}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    // Modal 挂在页面根节点、不受外层桌面限宽框架约束，这里自行限制为手机宽度
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    height: '92%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  compactSheet: { height: '96%' },
  safe: {
    flex: 1,
    minHeight: 0,
  },
  grabZone: {
    paddingTop: 8,
    paddingHorizontal: 20,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    flex: 1,
  },
  closeButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  keypadBlock: { paddingHorizontal: 20, flexShrink: 0 },
  cancelEdit: {
    fontSize: 14,
    fontWeight: '500',
  },
  body: {
    flex: 1,
    minHeight: 0,
  },
  bodyContent: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  typeToggle: {
    flexDirection: 'row',
    gap: 24,
    marginBottom: 4,
  },
  typeBtn: {
    paddingVertical: 10,
    minWidth: 44,
    alignItems: 'center',
    borderBottomWidth: 2,
  },
  typeText: {
    fontSize: 14,
    fontWeight: '600',
  },
  amountBlock: {
    marginBottom: 4,
  },
  amountHeader: { paddingHorizontal: 20, flexShrink: 0 },
  reimbChip: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 10,
  },
  reimbChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 14,
    marginVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  noteInput: {
    flex: 1,
    height: 44,
    fontSize: 14,
  },
  dateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 10,
    paddingLeft: 12,
  },
  dateText: {
    fontSize: 14,
  },
  saveBtn: {
    flexShrink: 0,
    marginHorizontal: 20,
    marginBottom: 12,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
