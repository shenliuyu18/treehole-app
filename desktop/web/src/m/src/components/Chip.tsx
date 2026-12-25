import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../store/prefs';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
}

export function Chip({ label, selected, onPress }: ChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? colors.primary : colors.badgeBg, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[styles.text, { color: selected ? '#ffffff' : colors.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function CategoryChip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.catChip,
        { backgroundColor: selected ? colors.primary : colors.badgeBg, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[styles.catText, { color: selected ? '#ffffff' : colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

export function TagPill({ name, color }: { name: string; color?: string }) {
  const { colors } = useTheme();
  const tint = color ? `#${Number(color).toString(16).padStart(6, '0').slice(-6)}` : null;
  return (
    <View style={[styles.tag, { backgroundColor: colors.badgeBg, borderColor: tint ?? colors.cardBorder, borderWidth: tint ? 1 : 0 }]}>
      <Text style={[styles.tagText, { color: tint ?? colors.badgeText }]} numberOfLines={1}>
        #{name}
      </Text>
    </View>
  );
}

export function IdentityBadge({ code, isOwner }: { code?: string; isOwner?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.identityRow}>
      <Text style={[styles.identity, { color: colors.text }]} numberOfLines={1}>
        {code || '匿名'}
      </Text>
      {isOwner ? (
        <View style={[styles.owner, { backgroundColor: colors.badgeBg }]}>
          <Text style={[styles.ownerText, { color: colors.badgeText }]}>楼主</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 13, fontWeight: '600' },
  catChip: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  catText: { fontSize: 13, fontWeight: '600' },
  tag: { borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, marginRight: 6, marginTop: 4, alignSelf: 'flex-start' },
  tagText: { fontSize: 11, fontWeight: '600' },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  identity: { fontSize: 14, fontWeight: '600' },
  owner: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  ownerText: { fontSize: 11, fontWeight: '600' },
});
