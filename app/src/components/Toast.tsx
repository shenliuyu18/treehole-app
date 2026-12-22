import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../store/prefs';

export type ToastStatus = 'info' | 'success' | 'warning' | 'error';

interface ToastContextValue {
  show: (message: string, status?: ToastStatus) => void;
}

const ToastContext = createContext<ToastContextValue>({ show: () => {} });

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

function inferStatus(message: string): ToastStatus {
  if (/失败|错误|无法|不存在|不能/.test(message) && !/成功/.test(message)) return 'error';
  if (/成功|已保存|已复制|已删除|已切换|已订阅|已取消|已举报|已生成|已导入|已领取|已全部|已登录|已退出|已加密/.test(message)) return 'success';
  if (/请先|请输入|请选择|超出|暂无|稍后|已取消/.test(message)) return 'warning';
  return 'info';
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ message: string; status: ToastStatus } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;

  const show = useCallback(
    (message: string, status?: ToastStatus) => {
      const next = status ?? inferStatus(message);
      setToast({ message, status: next });
      if (timer.current) clearTimeout(timer.current);
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
      timer.current = setTimeout(() => setToast(null), 2400);
    },
    [opacity],
  );

  const value = useMemo(() => ({ show }), [show]);
  const statusColor = toast
    ? { info: colors.info, success: colors.success, warning: colors.warning, error: '#e53e3e' }[toast.status]
    : colors.info;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <View pointerEvents="none" style={[styles.host, { bottom: insets.bottom + 88 }]}>
          <Animated.View style={[styles.bubble, { backgroundColor: statusColor, opacity }]}>
            <Text style={styles.text}>{toast.message}</Text>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 999 },
  bubble: { maxWidth: '90%', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10 },
  text: { color: '#ffffff', fontSize: 14, textAlign: 'center' },
});
