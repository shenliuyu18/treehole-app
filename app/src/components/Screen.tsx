import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../store/prefs';

interface ScreenProps {
  title?: string;
  showBack?: boolean;
  right?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  footer?: React.ReactNode;
}

export function Screen({ children, scroll = true, padded = true, footer }: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const content = scroll ? (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[
        padded && styles.padded,
        { paddingBottom: (footer ? 24 : 24) + insets.bottom },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, padded && styles.padded]}>{children}</View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {content}
      {footer ? (
        <View style={{ paddingBottom: insets.bottom, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.separator }}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  padded: { paddingHorizontal: 16, paddingTop: 12 },
});
