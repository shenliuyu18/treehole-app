import React from 'react';
import { View } from 'react-native';
import { ThreadFeedList } from '../../src/components/ThreadFeedList';
import { useDisplayPrefs } from '../../src/hooks/queries';
import { useTheme } from '../../src/store/prefs';

export default function TrendScreen() {
  const { colors } = useTheme();
  const prefs = useDisplayPrefs();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ThreadFeedList kind="hottest" prefs={prefs} emptyTitle="暂无热门帖子" />
    </View>
  );
}
