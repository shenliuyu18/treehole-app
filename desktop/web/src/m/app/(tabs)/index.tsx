import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { CategoryChip } from '../../src/components/Chip';
import { ThreadFeedList } from '../../src/components/ThreadFeedList';
import { useCategories, useDisplayPrefs, useGuest } from '../../src/hooks/queries';
import { useTheme } from '../../src/store/prefs';

export default function TimelineScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const prefs = useDisplayPrefs();
  const categories = useCategories();
  const guest = useGuest();
  const [categoryId, setCategoryId] = useState('');

  const header = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catBar}>
      <CategoryChip label="全部" selected={!categoryId} onPress={() => setCategoryId('')} />
      {(categories.data ?? []).map((cat) => (
        <CategoryChip
          key={cat.model?.id}
          label={cat.name ?? ''}
          selected={categoryId === cat.model?.id}
          onPress={() => setCategoryId(cat.model?.id ?? '')}
        />
      ))}
    </ScrollView>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ThreadFeedList
        key={categoryId}
        kind="latest"
        categoryId={categoryId || undefined}
        prefs={prefs}
        filterExcluded
        emptyTitle="还没有帖子"
        header={header}
      />
      {guest ? null : (
      <Pressable
        onPress={() => router.push('/compose')}
        style={({ pressed }) => [styles.fabWrap, { opacity: pressed ? 0.85 : 1 }]}
      >
        <LinearGradient
          colors={[colors.gradientStart, colors.gradientEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.fab}
        >
          <Ionicons name="create-outline" size={28} color="#ffffff" />
        </LinearGradient>
      </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  catBar: { gap: 8, paddingVertical: 4, paddingBottom: 10 },
  fabWrap: {
    position: 'absolute',
    right: 18,
    bottom: 18,
    borderRadius: 28,
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
