import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../store/prefs';

interface SegmentedProps<T extends string | number> {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}

export function Segmented<T extends string | number>({ options, value, onChange }: SegmentedProps<T>) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [
              styles.item,
              { backgroundColor: active ? colors.primary : colors.badgeBg, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Text style={[styles.text, { color: active ? '#ffffff' : colors.textSecondary, fontWeight: active ? '600' : '500' }]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7 },
  text: { fontSize: 13 },
});
