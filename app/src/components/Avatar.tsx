import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export function stringToColour(input: string): { bg: string; color: string } {
  let hash = 0;
  const str = input || '?';
  for (let i = 0; i < str.length; i++) {
    hash = hash * 31 + str.charCodeAt(i);
    hash = hash & 0xffffff;
  }
  let hex = '#';
  let luminance = 0;
  const weights = [0.299, 0.587, 0.114];
  for (let i = 0; i < 3; i++) {
    const channel = (hash >> (i * 8)) & 0xff;
    luminance += channel * weights[i];
    hex += channel.toString(16).padStart(2, '0').slice(-2);
  }
  return { bg: hex, color: luminance > 186 ? '#000000' : '#ffffff' };
}

export function avatarInitials(code: string): string {
  const str = code || '?';
  const upper = str.match(/[A-Z]/g);
  if (upper && upper.length > 0) return upper.join('').slice(0, 2);
  return str.substring(0, 2);
}

interface AvatarProps {
  code?: string;
  isAlice?: boolean;
  size?: number;
}

export function Avatar({ code, isAlice, size = 40 }: AvatarProps) {
  const value = code || '?';
  const palette = useMemo(() => stringToColour(value), [value]);

  if (isAlice) {
    return (
      <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: '#002F51' }]}>
        <Ionicons name="settings-sharp" size={size * 0.5} color="#ffffff" />
      </View>
    );
  }

  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: palette.bg }]}>
      <Text style={{ color: palette.color, fontSize: size * 0.38, fontWeight: '600' }}>{avatarInitials(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
});
