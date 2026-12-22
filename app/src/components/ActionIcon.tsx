import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../store/prefs';

interface ActionIconProps {
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon?: keyof typeof Ionicons.glyphMap;
  value?: string | number;
  isActive?: boolean;
  disabled?: boolean;
  activeColor?: string;
  needConfirm?: boolean;
  confirmText?: string;
  onPress?: () => void;
}

export function ActionIcon({
  icon,
  activeIcon,
  value,
  isActive,
  disabled,
  activeColor,
  needConfirm,
  confirmText,
  onPress,
}: ActionIconProps) {
  const { colors } = useTheme();
  const color = isActive ? activeColor ?? colors.primary : colors.textMuted;

  const handlePress = () => {
    if (disabled || !onPress) return;
    if (needConfirm) {
      Alert.alert('', confirmText ?? '确定继续吗？', [
        { text: '取消', style: 'cancel' },
        { text: '确定', onPress },
      ]);
      return;
    }
    onPress();
  };

  const showValue = value !== undefined && value !== null && String(value) !== '' && (String(value) !== '0' || isActive);
  return (
    <Pressable onPress={handlePress} hitSlop={8} style={({ pressed }) => [styles.row, { opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }]}>
      <Ionicons name={isActive && activeIcon ? activeIcon : icon} size={17} color={color} />
      {showValue ? <Text style={[styles.value, { color }]}>{value}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  value: { fontSize: 13 },
});
