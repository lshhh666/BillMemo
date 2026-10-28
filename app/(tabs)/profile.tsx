import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { File as FSFile } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import dayjs from 'dayjs';
import * as Haptics from 'expo-haptics';
import { createBackup, parseBackup, restoreBackup } from '../../src/database/backup';
import { getBudget, upsertBudget } from '../../src/database/budgets';
import { listAllTransactions, sumExpenseBetween } from '../../src/database/transactions';
import { THEME_MODE_KEY } from '../../src/database/settings';
import { useTheme } from '../../src/context/ThemeContext';
import type { ThemeMode } from '../../src/constants/colors';
import { showAlert } from '../../src/utils/alert';
import { monthRange } from '../../src/utils/dateRange';
import { saveTextFile } from '../../src/utils/exportFile';
import { UpdateModal } from '../../src/components/UpdateModal';
import type { Budget } from '../../src/types';

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'auto', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
];

export default function ProfileScreen() {
  const { colors, isDark, setTheme, mode } = useTheme();
  const [budgetAmount, setBudgetAmount] = useState('');
  const [savedBudget, setSavedBudget] = useState<Budget | null>(null);
  const [monthExpense, setMonthExpense] = useState(0);
  const currentMonth = dayjs().format('YYYY-MM');

  const loadData = useCallback(() => {
    const budget = getBudget(currentMonth);
    setSavedBudget(budget);
    if (budget) {
      setBudgetAmount(String(budget.amount));
    }
    setMonthExpense(sumExpenseBetween(monthRange()));
  }, [currentMonth]);

  // 每次进入页面重新加载：应用跨月保持打开时预算也要跟着切到新月
  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const handleSaveBudget = useCallback(() => {
    const num = parseFloat(budgetAmount);
    if (isNaN(num) || num <= 0) {
      showAlert('提示', '请输入有效的预算金额');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

    upsertBudget(currentMonth, num, now);

    setSavedBudget({ id: 0, month: currentMonth, amount: num, created_at: now, updated_at: now });
    showAlert('保存成功', `本月预算已设为 ¥${num.toFixed(2)}`);
  }, [budgetAmount, currentMonth]);

  const handleExportCSV = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const transactions = listAllTransactions();

    if (transactions.length === 0) {
      showAlert('提示', '暂无数据可导出');
      return;
    }

    const header = '日期,类型,金额,分类,备注';
    const rows = transactions.map((t) =>
      [
        t.date,
        t.type === 'expense' ? '支出' : '收入',
        t.amount.toFixed(2),
        t.category_name,
        `"${t.note.replace(/"/g, '""')}"`,
      ].join(','),
    );

    const csv = '﻿' + [header, ...rows].join('\n');
    const filename = `账单全部记录_${dayjs().format('YYYY-MM-DD')}.csv`;

    try {
      const saved = await saveTextFile(filename, csv, 'text/csv');
      if (!saved) showAlert('提示', '当前设备不支持分享功能');
    } catch (e: any) {
      showAlert('导出失败', e?.message ?? String(e));
    }
  }, []);

  const handleBackup = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const backup = createBackup();
      const filename = `PureCash备份_${dayjs().format('YYYY-MM-DD')}.json`;
      const saved = await saveTextFile(filename, JSON.stringify(backup, null, 2), 'application/json');
      if (!saved) showAlert('提示', '当前设备不支持分享功能');
    } catch (e: any) {
      showAlert('备份失败', e?.message ?? String(e));
    }
  }, []);

  const handleRestore = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (result.canceled) return;

      const asset = result.assets[0];
      const text =
        Platform.OS === 'web' && asset.file ? await asset.file.text() : await new FSFile(asset.uri).text();
      const backup = parseBackup(text);

      showAlert(
        '恢复数据',
        `备份时间：${backup.exportedAt}\n包含 ${backup.transactions.length} 笔账单。\n\n恢复会覆盖当前全部数据，是否继续？`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '恢复',
            style: 'destructive',
            onPress: () => {
              try {
                const count = restoreBackup(backup);
                const theme = backup.settings.find((s) => s.key === THEME_MODE_KEY)?.value;
                if (theme === 'light' || theme === 'dark' || theme === 'auto') setTheme(theme);
                loadData();
                showAlert('恢复完成', `已恢复 ${count} 笔账单`);
              } catch (e: any) {
                showAlert('恢复失败', e?.message ?? String(e));
              }
            },
          },
        ],
      );
    } catch (e: any) {
      showAlert('恢复失败', e?.message ?? String(e));
    }
  }, [loadData, setTheme]);

  const budgetUsagePct =
    savedBudget && savedBudget.amount > 0
      ? Math.min((monthExpense / savedBudget.amount) * 100, 100)
      : 0;

  const [checking, setChecking] = useState(false);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const updateId = Updates.updateId?.slice(0, 8);

  const isOverBudget = savedBudget && monthExpense > savedBudget.amount;

  const isExpoGo = Constants.appOwnership === 'expo';

  // 更新弹窗状态
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateVersion, setUpdateVersion] = useState('');
  const [updateMessage, setUpdateMessage] = useState('');
  const [downloading, setDownloading] = useState(false);

  const handleCheckUpdate = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (isExpoGo) {
      showAlert('提示', 'Expo Go 中代码已实时生效，无需检查更新。\n如需在线更新，请使用 EAS 构建的独立版本。');
      return;
    }
    if (__DEV__) {
      showAlert('提示', '开发模式下不支持检查更新，请使用 EAS 发布构建测试在线更新。');
      return;
    }

    setChecking(true);
    // 更新服务器在境外，网络不佳时请求可能长时间无响应；15 秒未结果主动放弃并提示
    let checkTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const check = await Promise.race([
        Updates.checkForUpdateAsync(),
        new Promise<never>((_, reject) => {
          checkTimer = setTimeout(
            () => reject(new Error('检查超时：连接更新服务器太慢，可切换网络（WiFi/流量）后重试')),
            15000,
          );
        }),
      ]);
      if (check.isAvailable) {
        // 待下载更新的版本号和更新说明都在它的 manifest 里：
        // 版本号取 expoClient.version；更新说明取 app.json extra.releaseNotes
        //（Expo 不会把 eas update -m 的文字下发到客户端，说明只能随 app.json 配置走）
        const manifest: any = check.manifest;
        const nextVersion = manifest?.extra?.expoClient?.version;
        setUpdateVersion(typeof nextVersion === 'string' ? nextVersion : appVersion);
        const message: unknown =
          manifest?.extra?.expoClient?.extra?.releaseNotes ??
          manifest?.extra?.message ??
          manifest?.extra?.unifiedMap?.message;
        setUpdateMessage(typeof message === 'string' && message.trim() ? message : '');
        setShowUpdateModal(true);
      } else {
        showAlert('提示', '当前已是最新版本');
      }
    } catch (e: any) {
      showAlert('检查失败', e?.message ?? String(e));
    } finally {
      if (checkTimer) clearTimeout(checkTimer);
      setChecking(false);
    }
  }, [appVersion, isExpoGo]);

  const handleDownloadUpdate = useCallback(async () => {
    setDownloading(true);
    // 下载可能因网络慢而久等；120 秒仍未完成就明确提示，避免无限转圈
    let downloadTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        Updates.fetchUpdateAsync(),
        new Promise<never>((_, reject) => {
          downloadTimer = setTimeout(
            () => reject(new Error('下载超时：网络较慢，建议切换网络后重试')),
            120000,
          );
        }),
      ]);
      if (result.isNew) {
        setShowUpdateModal(false);
        showAlert(
          '下载完成',
          '是否立即重启应用以应用更新？',
          [
            { text: '稍后', style: 'cancel' },
            {
              text: '立即重启',
              onPress: () => {
                Updates.reloadAsync().catch(() => {});
              },
            },
          ],
        );
      } else {
        setShowUpdateModal(false);
        showAlert('提示', '当前已是最新版本');
      }
    } catch (e: any) {
      setShowUpdateModal(false);
      showAlert('下载失败', e?.message ?? String(e));
    } finally {
      if (downloadTimer) clearTimeout(downloadTimer);
      setDownloading(false);
    }
  }, []);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>我的</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 主题切换 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.menuItem}>
            <View style={styles.menuLeft}>
              <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={20} color={colors.textSecondary} />
              <Text style={[styles.menuText, { color: colors.textPrimary }]}>外观</Text>
            </View>
          </View>
          <View style={styles.themeOptions}>
            {THEME_OPTIONS.map((option) => {
              const active = mode === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.themeOption,
                    {
                      backgroundColor: active ? colors.primaryLight : colors.surfaceMuted,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setTheme(option.value);
                  }}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.themeOptionText,
                      { color: active ? colors.primary : colors.textSecondary },
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 固定账单 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => router.push('/recurring-bills')}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel="固定账单"
          >
            <View style={styles.menuLeft}>
              <Ionicons name="calendar-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.menuText, { color: colors.textPrimary }]}>固定账单</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textPlaceholder} />
          </TouchableOpacity>
        </View>

        {/* 预算设置 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <Ionicons name="wallet-outline" size={20} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>月度预算</Text>
          </View>
          <Text style={[styles.monthLabel, { color: colors.textHint }]}>{dayjs().format('YYYY年M月')}</Text>

          {savedBudget ? (
            <View style={styles.budgetStatus}>
              <View style={styles.budgetRow}>
                <Text style={[styles.budgetLabel, { color: colors.textSecondary }]}>预算</Text>
                <Text style={[styles.budgetValue, { color: colors.textPrimary }]}>¥{savedBudget.amount.toFixed(2)}</Text>
              </View>
              <View style={styles.budgetRow}>
                <Text style={[styles.budgetLabel, { color: colors.textSecondary }]}>已用</Text>
                <Text
                  style={[
                    styles.budgetValue,
                    { color: isOverBudget ? colors.expense : colors.textPrimary },
                  ]}
                >
                  ¥{monthExpense.toFixed(2)}
                </Text>
              </View>
              {/* 进度条 */}
              <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${budgetUsagePct}%`,
                      backgroundColor: isOverBudget
                        ? colors.expense
                        : budgetUsagePct > 80
                          ? colors.warning
                          : colors.primary,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.progressText, { color: colors.textHint }]}>
                已使用 {budgetUsagePct.toFixed(0)}%
                {isOverBudget ? '（已超支！）' : ''}
              </Text>
            </View>
          ) : (
            <Text style={[styles.noBudget, { color: colors.textPlaceholder }]}>暂无预算设置</Text>
          )}

          <View style={styles.inputRow}>
            <Text style={[styles.inputPrefix, { color: colors.textHint }]}>¥</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceMuted, color: colors.textPrimary }]}
              value={budgetAmount}
              onChangeText={setBudgetAmount}
              placeholder="输入月度预算"
              placeholderTextColor={colors.textPlaceholder}
              keyboardType="decimal-pad"
            />
            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary }]} onPress={handleSaveBudget} activeOpacity={0.7}>
              <Text style={[styles.saveBtnText, { color: colors.onPrimary }]}>保存</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 数据管理 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TouchableOpacity style={styles.menuItem} onPress={handleExportCSV} activeOpacity={0.6}>
            <View style={styles.menuLeft}>
              <Ionicons name="download-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.menuText, { color: colors.textPrimary }]}>导出账单 CSV</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textPlaceholder} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.menuItem, styles.menuItemDivider, { borderTopColor: colors.border }]}
            onPress={handleBackup}
            activeOpacity={0.6}
          >
            <View style={styles.menuLeft}>
              <Ionicons name="cloud-upload-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.menuText, { color: colors.textPrimary }]}>备份全部数据</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textPlaceholder} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.menuItem, styles.menuItemDivider, { borderTopColor: colors.border }]}
            onPress={handleRestore}
            activeOpacity={0.6}
          >
            <View style={styles.menuLeft}>
              <Ionicons name="folder-open-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.menuText, { color: colors.textPrimary }]}>从备份恢复</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textPlaceholder} />
          </TouchableOpacity>
        </View>

        {/* 检查更新 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleCheckUpdate}
            activeOpacity={0.6}
            disabled={checking}
          >
            <View style={styles.menuLeft}>
              {checking ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons name="cloud-download-outline" size={20} color={colors.textSecondary} />
              )}
              <Text style={[styles.menuText, { color: colors.textPrimary }]}>检查更新</Text>
            </View>
            <View style={styles.menuRight}>
              {checking ? (
                <Text style={[styles.menuHint, { color: colors.textPlaceholder }]}>检查中...</Text>
              ) : (
                <Text style={[styles.menuHint, { color: colors.textPlaceholder }]}>v{appVersion}{updateId ? ` (${updateId})` : ''}</Text>
              )}
              <Ionicons name="chevron-forward" size={18} color={colors.textPlaceholder} />
            </View>
          </TouchableOpacity>
        </View>

        {/* 关于 */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.menuItem}>
            <View style={styles.menuLeft}>
              <Ionicons name="information-circle-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.menuText, { color: colors.textPrimary }]}>关于 PureCash</Text>
            </View>
          </View>
          <View style={[styles.aboutContent, { borderTopColor: colors.border }]}>
            <Text style={[styles.aboutText, { color: colors.textHint }]}>
              记账、看账、管预算。{'\n'}数据只存在这台手机上，不注册，不联网。
            </Text>
          </View>
        </View>
      </ScrollView>

      <UpdateModal
        visible={showUpdateModal}
        version={updateVersion}
        updateMessage={updateMessage}
        downloading={downloading}
        onClose={() => setShowUpdateModal(false)}
        onDownload={handleDownloadUpdate}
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
    paddingVertical: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
  },
  scrollContent: {
    paddingBottom: 40,
  },
  card: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginHorizontal: 22,
    marginBottom: 8,
    paddingVertical: 22,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  monthLabel: {
    fontSize: 13,
    marginBottom: 12,
  },
  budgetStatus: {
    marginBottom: 16,
  },
  budgetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  budgetLabel: {
    fontSize: 14,
  },
  budgetValue: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  progressBar: {
    height: 6,
    borderRadius: 3,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
  },
  progressText: {
    fontSize: 12,
    marginTop: 6,
    textAlign: 'right',
  },
  noBudget: {
    fontSize: 14,
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputPrefix: {
    fontSize: 16,
    fontWeight: '600',
  },
  input: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  saveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  menuItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  menuItemDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  menuLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuText: {
    fontSize: 15,
  },
  menuHint: {
    fontSize: 12,
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  aboutContent: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
    paddingTop: 12,
  },
  aboutText: {
    fontSize: 13,
    lineHeight: 20,
  },
  themeOptions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  themeOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  themeOptionText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
