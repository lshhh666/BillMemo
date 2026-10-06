import React, { useMemo } from 'react';
import { View, Text, Image, Pressable, ScrollView, StyleSheet } from 'react-native';import { useTheme } from '../context/ThemeContext';
import { categoryIconSource } from '../constants/categoryIcons';
import { listCategories } from '../database/categories';
import {
  quickItemAmount,
  quickItemCategory,
  quickItemType,
  type QuickItem,
} from '../utils/quickAdd';

interface Props {
  items: QuickItem[];
  /** 第一次出现自动推荐时展示一行小字说明，见过的用户不再显示 */
  showIntroHint: boolean;
  /** 被「不再推荐」的自动推荐条数；大于 0 时长按标题可恢复 */
  hiddenCount: number;
  onPressItem: (item: QuickItem) => void;
  onLongPressItem: (item: QuickItem) => void;
  onRestoreHidden: () => void;
}

/** 记一笔弹窗顶部的「一键记账」推荐条：点击直接入账，长按进入表单修改 */
export function QuickAddRow({
  items,
  showIntroHint,
  hiddenCount,
  onPressItem,
  onLongPressItem,
  onRestoreHidden,
}: Props) {
  const { colors } = useTheme();
  // 分类名 → 线条图标键（自定义分类用 icon_key，预设分类用名字），emoji 兜底
  const iconByName = useMemo(() => {
    const map: Record<string, string> = {};
    listCategories().forEach((c) => (map[c.name] = c.icon_key ?? c.name));
    return map;
  }, []);

  if (items.length === 0) return null;

  return (
    <View style={styles.container}>
      <View style={styles.headRow}>
        <Pressable
          onLongPress={hiddenCount > 0 ? onRestoreHidden : undefined}
          delayLongPress={400}
          accessibilityRole={hiddenCount > 0 ? 'button' : undefined}
          accessibilityLabel={hiddenCount > 0 ? '恢复被移除的推荐' : undefined}
        >
          <Text style={[styles.title, { color: colors.textPrimary }]}>⚡ 一键记账</Text>
        </Pressable>
        <Text style={[styles.hint, { color: colors.textHint }]}>点击入账 · 长按调整或移除</Text>
      </View>
      {showIntroHint && (
        <Text style={[styles.intro, { color: colors.textHint }]}>
          固定开销自动出现在这里，根据你的记账习惯推荐
        </Text>
      )}
      {hiddenCount > 0 && (
        <Text style={[styles.restoreHint, { color: colors.textPlaceholder }]}>
          已移除 {hiddenCount} 个推荐，长按标题可恢复
        </Text>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {items.map((item, index) => {
          const type = quickItemType(item);
          const amount = quickItemAmount(item);
          const category = quickItemCategory(item);
          const iconSource = categoryIconSource(iconByName[category] ?? category);
          const accent = type === 'expense' ? colors.expense : colors.income;
          return (
            <Pressable
              key={item.source === 'template' ? `t-${item.template.id}` : `a-${category}-${amount}-${index}`}
              style={({ pressed }) => [
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
                pressed && { borderColor: accent, opacity: 0.75 },
              ]}
              onPress={() => onPressItem(item)}
              onLongPress={() => onLongPressItem(item)}
              accessibilityRole="button"
              accessibilityLabel={`一键记账 ${category} ${amount != null ? `¥${amount}` : '自填金额'}`}
            >
              {item.source === 'template' && (
                <Text style={styles.pin} accessibilityLabel="手动模板">
                  📌
                </Text>
              )}
              <View style={styles.iconWrap}>
                {iconSource ? (
                  <Image source={iconSource} style={[styles.icon, { tintColor: colors.primary }]} />
                ) : (
                  <Text style={styles.emoji}>📌</Text>
                )}
              </View>
              <Text style={[styles.name, { color: colors.textSecondary }]} numberOfLines={1}>
                {category}
              </Text>
              {amount != null ? (
                <Text style={[styles.amount, { color: accent }]} numberOfLines={1}>
                  ¥{formatCardAmount(amount)}
                </Text>
              ) : (
                <Text style={[styles.amountHint, { color: colors.textHint }]}>自填金额</Text>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** 卡片上紧凑显示金额：去掉小数点后多余的 0（6.00 → 6，29.90 → 29.9） */
function formatCardAmount(amount: number): string {
  return String(Number(amount.toFixed(2)));
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  hint: {
    fontSize: 11,
  },
  intro: {
    fontSize: 11,
    marginBottom: 8,
  },
  restoreHint: {
    fontSize: 10.5,
    marginBottom: 6,
  },
  scroll: {
    gap: 8,
    paddingVertical: 2,
  },
  card: {
    width: 78,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  pin: {
    position: 'absolute',
    top: 3,
    right: 5,
    fontSize: 9,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  icon: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },
  emoji: {
    fontSize: 20,
  },
  name: {
    fontSize: 12,
    marginBottom: 2,
    alignSelf: 'stretch',
    textAlign: 'center',
  },
  amount: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  amountHint: {
    fontSize: 11,
    fontWeight: '500',
  },
});
