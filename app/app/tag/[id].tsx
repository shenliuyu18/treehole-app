import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { ThreadFeedList } from '../../src/components/ThreadFeedList';
import { useDisplayPrefs } from '../../src/hooks/queries';
import { useTheme } from '../../src/store/prefs';

export default function TagScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = String(params.id ?? '');
  const prefs = useDisplayPrefs();
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ThreadFeedList kind="latest" tagId={id} prefs={prefs} emptyTitle="这个标签还没有帖子" />
    </View>
  );
}
