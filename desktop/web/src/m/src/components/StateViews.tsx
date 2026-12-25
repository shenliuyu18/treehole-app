import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../store/prefs';
import { Button } from './Button';

export function Loading({ label }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.spinner}>
      <ActivityIndicator color={colors.primary} />
      {label ? <Text style={[styles.text, { color: colors.textMuted }]}>{label}</Text> : null}
    </View>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyText, { color: colors.textMuted }]}>{title}</Text>
      {hint ? <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyText, { color: colors.danger }]}>加载失败：{message}</Text>
      {onRetry ? <Button title="重试" variant="ghost" size="sm" style={{ marginTop: 12 }} onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  spinner: { paddingVertical: 24, alignItems: 'center', gap: 8 },
  empty: { paddingVertical: 48, alignItems: 'center', paddingHorizontal: 24, gap: 6 },
  emptyText: { fontSize: 14, textAlign: 'center' },
  hint: { fontSize: 12, textAlign: 'center' },
  text: { fontSize: 12 },
});
