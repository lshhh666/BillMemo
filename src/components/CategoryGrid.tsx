import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../context/ThemeContext';
import { categoryIconSource } from '../constants/categoryIcons';
import { deleteCustomCategory } from '../database/categories';
import { showAlert } from '../utils/alert';
import { CategoryCreateModal } from './CategoryCreateModal';
import type { Category } from '../types';

interface Props {
  categories: Category[];
  selected: string | null;
  onSelect: (category: Category) => void;
  type: 'expense' | 'income';
  /** 新增 / 删除分类后通知父组件重新加载分类列表 */
  onCategoriesChanged?: () => void;
  /** 新建分类成功后回调名称，调用方用它自动选中新分类 */
  onCategoryCreated?: (name: string) => void;
  /** Item position within this component, for revealing a newly created category. */
  onCategoryLayout?: (name: string, y: number) => void;
}

const COLS = 5;

export function CategoryGrid({
  categories,
  selected,
  onSelect,
  type,
  onCategoriesChanged,
  onCategoryCreated,
  onCategoryLayout,
}: Props) {
  const { colors } = useTheme();
  const [createVisible, setCreateVisible] = useState(false);
  const [gridY, setGridY] = useState(0);
  const accentColor = type === 'expense' ? colors.expense : colors.income;

  const handleSelect = useCallback(
    (cat: Category) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onSelect(cat);
    },
    [onSelect],
  );

  /** 自定义分类长按删除；预设分类不可删 */
  const handleLongPress = useCallback(
    (cat: Category) => {
      if (cat.is_preset === 1) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      showAlert('删除分类', `确定删除「${cat.name}」吗？\n已记的账单不受影响，名称和金额都保留。`, [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () => {
            deleteCustomCategory(cat.id);
            onCategoriesChanged?.();
          },
        },
      ]);
    },
    [onCategoriesChanged],
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <Text style={[styles.label, { color: colors.textHint }]}>选择分类（长按自定义分类可删除）</Text>
      <View style={styles.grid} onLayout={(event) => setGridY(event.nativeEvent.layout.y)}>
        {categories.map((cat) => {
          const isSelected = selected === cat.name;
          const iconSource = categoryIconSource(cat.icon_key ?? cat.name);
          return (
            <TouchableOpacity
              key={cat.id}
              accessibilityRole="button"
              accessibilityLabel={`分类 ${cat.name}`}
              accessibilityState={{ selected: isSelected }}
              onLayout={(event) => onCategoryLayout?.(cat.name, gridY + event.nativeEvent.layout.y)}
              style={[
                styles.item,
                isSelected && {
                  backgroundColor:
                    type === 'expense' ? colors.expenseLight : colors.primaryLight,
                },
              ]}
              onPress={() => handleSelect(cat)}
              onLongPress={() => handleLongPress(cat)}
              activeOpacity={0.6}
            >
              <View
                style={[
                  styles.iconWrap,
                  { backgroundColor: 'transparent' },
                  isSelected && {
                    backgroundColor: 'transparent',
                  },
                ]}
              >
                {iconSource ? (
                  <Image source={iconSource} style={[styles.catIcon, { tintColor: isSelected ? accentColor : colors.textSecondary }]} />
                ) : (
                  <Text style={styles.icon}>{cat.icon}</Text>
                )}
              </View>
              <Text
                style={[
                  styles.name,
                  { color: colors.textSecondary },
                  isSelected && { color: accentColor, fontWeight: '600' },
                ]}
                numberOfLines={1}
              >
                {cat.name}
              </Text>
            </TouchableOpacity>
          );
        })}

        {/* 新增自定义分类入口 */}
        <TouchableOpacity
          style={styles.item}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setCreateVisible(true);
          }}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel="新增分类"
        >
          <View style={[styles.iconWrap, styles.addWrap, { borderColor: colors.border }]}>
            <Text style={[styles.addSign, { color: colors.textHint }]}>＋</Text>
          </View>
          <Text style={[styles.name, { color: colors.textHint }]} numberOfLines={1}>
            新增
          </Text>
        </TouchableOpacity>
      </View>

      <CategoryCreateModal
        visible={createVisible}
        type={type}
        onClose={() => setCreateVisible(false)}
        onCreated={(name) => {
          onCategoriesChanged?.();
          onCategoryCreated?.(name);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    paddingVertical: 8,
  },
  label: {
    fontSize: 12,
    marginBottom: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  item: {
    width: `${100 / COLS}%`,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 10,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  icon: {
    fontSize: 18,
  },
  catIcon: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },
  name: {
    fontSize: 12,
  },
  addWrap: {
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    backgroundColor: 'transparent',
  },
  addSign: {
    fontSize: 20,
    fontWeight: '600',
  },
});
