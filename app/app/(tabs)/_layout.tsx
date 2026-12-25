import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { Tabs, useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useGuest, useUnreadNotificationCount } from '../../src/hooks/queries';
import { useTheme } from '../../src/store/prefs';
import { formatUnreadBadge } from '../../src/utils/notifications';

export default function TabsLayout() {
  const { colors } = useTheme();
  const guest = useGuest();
  const router = useRouter();
  const qc = useQueryClient();
  const unreadCount = useUnreadNotificationCount();

  // Coming back to the foreground is the moment a stale badge would show;
  // the minute poll in the hook covers the app staying open.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') qc.invalidateQueries({ queryKey: ['unread'] });
    });
    return () => sub.remove();
  }, [qc]);

  // Guests lose the profile tab (the usual boards/settings entry), so expose
  // boards + theme settings from the feed headers instead.
  const guestHeaderRight = guest
    ? () => (
        <View style={{ flexDirection: 'row', gap: 18, marginRight: 16 }}>
          <Pressable onPress={() => router.push('/boards')} hitSlop={8}>
            <Ionicons name="grid-outline" size={21} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => router.push('/settings')} hitSlop={8}>
            <Ionicons name="options-outline" size={21} color={colors.text} />
          </Pressable>
        </View>
      )
    : undefined;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.headerBg, borderTopColor: colors.separator },
        headerStyle: { backgroundColor: colors.headerBg },
        headerTitleStyle: { color: colors.text },
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: '时间线',
          headerRight: guestHeaderRight,
          tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="trend"
        options={{
          title: '热门',
          headerRight: guestHeaderRight,
          tabBarIcon: ({ color, size }) => <Ionicons name="flame-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: '搜索',
          // Guests search too: keyword local scan + thread-number jump run
          // over the read-only guest proxy (GetLatestThreads/GetThread).
          tabBarIcon: ({ color, size }) => <Ionicons name="search-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: '通知',
          href: guest ? null : undefined,
          tabBarBadge: guest ? undefined : formatUnreadBadge(unreadCount),
          tabBarBadgeStyle: { backgroundColor: colors.danger, color: '#ffffff' },
          tabBarIcon: ({ color, size }) => <Ionicons name="notifications-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: '我的',
          href: guest ? null : undefined,
          tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
