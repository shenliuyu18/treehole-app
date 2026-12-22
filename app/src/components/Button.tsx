import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../store/prefs';

export type ButtonVariant = 'primary' | 'ghost' | 'soft' | 'danger' | 'gradient';

interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ title, onPress, variant = 'primary', size = 'md', loading, disabled, style }: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const isGradient = variant === 'gradient' || variant === 'primary';
  const heightPad = size === 'lg' ? 14 : size === 'sm' ? 8 : 11;
  const fontColor = isGradient ? '#ffffff' : variant === 'danger' ? '#ffffff' : variant === 'soft' ? colors.textSecondary : colors.text;
  const fontSize = size === 'sm' ? 13 : 15;

  const content = (
    <>
      {loading ? <ActivityIndicator size="small" color={isGradient ? '#ffffff' : colors.primary} /> : null}
      <Text style={[styles.text, { color: fontColor, fontSize, fontWeight: isGradient ? '700' : '600' }]}>{title}</Text>
    </>
  );

  if (isGradient) {
    return (
      <Pressable onPress={isDisabled ? undefined : onPress} disabled={isDisabled} style={[{ opacity: isDisabled ? 0.5 : 1 }, style]}>
        {({ pressed }) => (
          <LinearGradient
            colors={[colors.gradientStart, colors.gradientEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.base, { paddingVertical: heightPad, paddingHorizontal: size === 'sm' ? 12 : 16, opacity: pressed ? 0.85 : 1 }]}
          >
            {content}
          </LinearGradient>
        )}
      </Pressable>
    );
  }

  const border = variant === 'ghost' ? { borderWidth: 1, borderColor: colors.cardBorder } : null;
  const bg = variant === 'danger' ? { backgroundColor: colors.danger } : variant === 'soft' ? { backgroundColor: colors.inputBg } : null;
  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        border,
        bg,
        { paddingVertical: heightPad, paddingHorizontal: size === 'sm' ? 12 : 16, opacity: isDisabled ? 0.5 : pressed ? 0.7 : 1 },
        style,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  text: { textAlign: 'center' },
});
