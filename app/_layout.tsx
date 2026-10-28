import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useUpdates, reloadAsync } from 'expo-updates';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { warmUpDatabase } from '../src/database';
import { showAlert } from '../src/utils/alert';

dayjs.locale('zh-cn');

// Web 端要等数据库 worker 预热完成再渲染，否则首次同步查询会死锁超时；原生端直接放行
function DatabaseGate({ children }: { children: ReactNode }) {
  // SharedArrayBuffer 的可用性在页面生命周期内不会变化，直接在渲染期判断
  const unsupported = Platform.OS === 'web' && typeof SharedArrayBuffer === 'undefined';
  const [ready, setReady] = useState(Platform.OS !== 'web');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready || unsupported) return;
    warmUpDatabase()
      .then(() => setReady(true))
      .catch((e) =>
        setError(
          `数据库初始化失败：${e?.message ?? String(e)}\n\n浏览器同一时间只允许一个标签页打开本应用，请关闭其他标签页后刷新。`,
        ),
      );
  }, [ready, unsupported]);

  if (unsupported) {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const localMetro = __DEV__ && typeof window !== 'undefined'
      && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
      && window.location.port === '8081';
    const previewUrl = localMetro ? url.replace(':8081', ':8082') : null;
    const isolated = typeof window !== 'undefined' && window.crossOriginIsolated;
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ fontSize: 15, textAlign: 'center', lineHeight: 22 }}>
          {previewUrl
            ? '请通过 Web 预览入口打开应用。\n\n8081 是开发服务器；8082 的预览代理提供本地数据库所需的跨域隔离响应头。'
            : !isolated
              ? '当前页面未启用数据库所需的跨域隔离。请使用配置了 COOP / COEP 响应头的预览入口，并通过 localhost 或 HTTPS 访问。'
              : '当前浏览器不支持本地数据库所需的 SharedArrayBuffer，请使用最新的 Chrome 或 Edge 打开。'}
        </Text>
        {previewUrl && <TouchableOpacity
          onPress={() => { void Linking.openURL(previewUrl); }}
          accessibilityRole="link"
          accessibilityLabel="打开正确的 Web 预览入口"
          style={{ marginTop: 24, borderRadius: 10, backgroundColor: '#078450', paddingHorizontal: 20, paddingVertical: 14 }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 15 }}>打开 {previewUrl}</Text>
        </TouchableOpacity>}
      </View>
    );
  }
  if (error) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ fontSize: 15, textAlign: 'center', lineHeight: 22 }}>{error}</Text>
      </View>
    );
  }
  if (!ready) return null;
  return <>{children}</>;
}

function RootLayoutInner() {
  const { isUpdatePending } = useUpdates();
  const { colors, isDark } = useTheme();
  const hasPrompted = useRef(false);

  useEffect(() => {
    if (isUpdatePending && !hasPrompted.current) {
      hasPrompted.current = true;
      showAlert(
        '发现新版本',
        '是否立即重启应用以应用更新？',
        [
          { text: '稍后', style: 'cancel' },
          {
            text: '立即重启',
            onPress: () => {
              reloadAsync().catch(() => {});
            },
          },
        ],
      );
    }
  }, [isUpdatePending]);

  const content = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
    </GestureHandlerRootView>
  );

  // 桌面浏览器里按手机宽度居中显示，避免整个界面被拉成全屏宽
  if (Platform.OS === 'web') {
    return (
      <View style={[styles.webShell, { backgroundColor: colors.background }]}>
        <View style={styles.webFrame}>{content}</View>
      </View>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  webShell: {
    flex: 1,
    alignItems: 'center',
  },
  webFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
  },
});

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <DatabaseGate>
        <ThemeProvider>
          <RootLayoutInner />
        </ThemeProvider>
      </DatabaseGate>
    </ErrorBoundary>
  );
}
