import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../store/prefs';
import { KeyboardAvoider } from './KeyboardAvoider';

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
    <KeyboardAvoider style={{ flex: 1, backgroundColor: colors.bg }} iosOffset={90}>
      {content}
      {footer ? (
        <View style={{ paddingBottom: insets.bottom, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.separator }}>
          {footer}
        </View>
      ) : null}
    </KeyboardAvoider>
  );
}

const styles = StyleSheet.create({
  padded: { paddingHorizontal: 16, paddingTop: 12 },
});
