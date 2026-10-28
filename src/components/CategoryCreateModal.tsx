import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  Modal,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { categoryIconSource } from '../constants/categoryIcons';
import { insertCustomCategory, listCategoriesByType } from '../database/categories';
import { useTheme } from '../context/ThemeContext';
import { showAlert } from '../utils/alert';
import type { TransactionType } from '../types';

interface Props {
  visible: boolean;
  type: TransactionType;
  onClose: () => void;
  /** 创建成功后回调新分类名，调用方用它自动选中 */
  onCreated: (name: string) => void;
}

/** 可选的线条图标：直接复用预设分类的 10 个 */
const ICON_CHOICES = ['餐饮', '交通', '购物', '娱乐', '居住', '医疗', '其他', '工资', '兼职', '理财'];

const COLS = 5;

/** 新增自定义分类：输入名称 + 从现有图标里挑一个 */
export function CategoryCreateModal({ visible, type, onClose, onCreated }: Props) {
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [iconKey, setIconKey] = useState('其他');

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      showAlert('提示', '请输入分类名称');
      return;
    }
    if (trimmed.length > 8) {
      showAlert('提示', '分类名称最多 8 个字');
      return;
    }
    if (listCategoriesByType(type).some((c) => c.name === trimmed)) {
      showAlert('提示', `「${trimmed}」分类已存在`);
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    insertCustomCategory(trimmed, type, iconKey);
    onCreated(trimmed);
    setName('');
    setIconKey('其他');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: colors.border }]} />
            </View>
            <Text style={[styles.title, { color: colors.textPrimary }]}>新增{type === 'expense' ? '支出' : '收入'}分类</Text>

            <Text style={[styles.label, { color: colors.textHint }]}>名称</Text>
            <TextInput
              style={[styles.nameInput, { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border }]}
              value={name}
              onChangeText={setName}
              placeholder="如：咖啡、宠物、房租补贴"
              placeholderTextColor={colors.textPlaceholder}
              maxLength={8}
              returnKeyType="done"
              autoFocus
            />

            <Text style={[styles.label, { color: colors.textHint }]}>选一个图标</Text>
            <View style={styles.grid}>
              {ICON_CHOICES.map((choice) => {
                const iconSource = categoryIconSource(choice);
                const selected = choice === iconKey;
                return (
                  <TouchableOpacity
                    key={choice}
                    style={[styles.item, selected && { backgroundColor: colors.primaryLight, borderRadius: 8 }]}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setIconKey(choice);
                    }}
                    activeOpacity={0.6}
                    accessibilityRole="button"
                    accessibilityLabel={`图标 ${choice}`}
                  >
                    <View
                      style={[
                        styles.iconWrap,
                        { backgroundColor: colors.primaryLight },
                        selected && { borderWidth: 2, borderColor: colors.primary },
                      ]}
                    >
                      {iconSource && (
                        <Image source={iconSource} style={[styles.icon, { tintColor: colors.primary }]} />
                      )}
                    </View>
                    <Text
                      style={[styles.name, { color: colors.textSecondary }, selected && { color: colors.primary, fontWeight: '600' }]}
                      numberOfLines={1}
                    >
                      {choice}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.cancelBtn, { backgroundColor: colors.surface }]}
                onPress={onClose}
                activeOpacity={0.7}
              >
                <Text style={[styles.cancelText, { color: colors.textSecondary }]}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                onPress={handleSave}
                activeOpacity={0.8}
              >
                <Text style={[styles.saveText, { color: colors.onPrimary }]}>保存</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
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
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  handleWrap: {
    paddingTop: 8,
    alignItems: 'center',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 6,
  },
  label: {
    fontSize: 13,
    marginTop: 10,
    marginBottom: 8,
  },
  nameInput: {
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  item: {
    width: `${100 / COLS}%`,
    alignItems: 'center',
    paddingVertical: 10,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  icon: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },
  name: {
    fontSize: 11,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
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
});
