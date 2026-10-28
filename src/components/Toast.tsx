import React, { useEffect, useMemo } from 'react';
import { Animated, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

interface Props {
  /** 显示的内容；为 null 时隐藏 */
  message: string | null;
  /** 停留时长（毫秒），默认 1800；带操作按钮时建议传 5000 左右 */
  duration?: number;
  /** 可选操作按钮文案（如「撤销」）；传入后停留期间可点击 */
  actionLabel?: string;
  onAction?: () => void;
}

/** 底部轻提示：保存成功等操作的即时反馈，自动消失；可携带一个操作按钮 */
export function Toast({ message, duration = 1800, actionLabel, onAction }: Props) {
  const { colors } = useTheme();
  const anim = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    if (message == null) return;
    anim.setValue(0);
    Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(Math.max(0, duration - 400)),
      Animated.timing(anim, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [message, anim, duration]);

  if (message == null) return null;

  return (
    <Animated.View
      pointerEvents={actionLabel ? 'auto' : 'none'}
      style={[
        styles.toast,
        { backgroundColor: colors.textPrimary },
        {
          opacity: anim,
          transform: [
            {
              translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }),
            },
          ],
        },
      ]}
    >
      <Ionicons name="checkmark-circle" size={18} color={colors.surface} />
      <Text style={[styles.text, { color: colors.surface }]}>{message}</Text>
      {actionLabel && onAction && (
        <TouchableOpacity
          style={styles.action}
          onPress={onAction}
          hitSlop={{ top: 8, bottom: 8, left: 12, right: 4 }}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={[styles.actionText, { color: colors.surface }]}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    bottom: 88,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 22,
    maxWidth: '86%',
  },
  text: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    flexShrink: 1,
  },
  action: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: 'rgba(255,255,255,0.25)',
    paddingLeft: 12,
    paddingVertical: 2,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
