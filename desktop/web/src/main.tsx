import './global.css';
import React from 'react';
import { createRoot } from 'react-dom/client';
import RootLayout from './m/app/_layout';
import { registerMobileScreens, RouterProvider } from './shims/expo-router';
import { AlertHost } from './shims/react-native';
import { useTheme } from './m/src/store/prefs';

import TabsLayout from './m/app/(tabs)/_layout';
import TimelineScreen from './m/app/(tabs)/index';
import TrendScreen from './m/app/(tabs)/trend';
import SearchScreen from './m/app/(tabs)/search';
import NotificationsScreen from './m/app/(tabs)/notifications';
import ProfileScreen from './m/app/(tabs)/profile';
import LoginScreen from './m/app/login';
import ThreadScreen from './m/app/thread/[id]';
import CategoryScreen from './m/app/category/[id]';
import TagScreen from './m/app/tag/[id]';
import ComposeScreen from './m/app/compose';
import IdentitiesScreen from './m/app/identities';
import MyListScreen from './m/app/my/[type]';
import BoardsScreen from './m/app/boards';
import SettingsScreen from './m/app/settings';
import RsaScreen from './m/app/rsa';

registerMobileScreens(
  {
    '(tabs)': TabsLayout as React.ComponentType<unknown>,
    login: LoginScreen as React.ComponentType<unknown>,
    'thread/[id]': ThreadScreen as React.ComponentType<unknown>,
    'category/[id]': CategoryScreen as React.ComponentType<unknown>,
    'tag/[id]': TagScreen as React.ComponentType<unknown>,
    compose: ComposeScreen as React.ComponentType<unknown>,
    identities: IdentitiesScreen as React.ComponentType<unknown>,
    'my/[type]': MyListScreen as React.ComponentType<unknown>,
    boards: BoardsScreen as React.ComponentType<unknown>,
    settings: SettingsScreen as React.ComponentType<unknown>,
    rsa: RsaScreen as React.ComponentType<unknown>,
  },
  {
    index: TimelineScreen as React.ComponentType<unknown>,
    trend: TrendScreen as React.ComponentType<unknown>,
    search: SearchScreen as React.ComponentType<unknown>,
    notifications: NotificationsScreen as React.ComponentType<unknown>,
    profile: ProfileScreen as React.ComponentType<unknown>,
  },
);

function Shell() {
  const { colors } = useTheme();
  return (
    <div style={{ width: '100%', height: '100%', backgroundColor: colors.bg, position: 'relative' }}>
      <div
        id="th-viewport"
        style={{ width: '100%', height: '100%', position: 'relative', display: 'flex', flexDirection: 'column', backgroundColor: colors.bg, overflow: 'hidden' }}
      >
        <RouterProvider>
          <RootLayout />
        </RouterProvider>
        <div id="th-portal-root" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1000, overflow: 'hidden' }} />
        <AlertHost colors={{ card: colors.card, text: colors.text, textSecondary: colors.textSecondary, primary: colors.primary, danger: colors.danger, border: colors.cardBorder }} />
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Shell />);
