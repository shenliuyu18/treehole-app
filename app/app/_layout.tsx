import '../src/polyfills';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '../src/components/Toast';
import { usePrefs, useTheme } from '../src/store/prefs';
import { useRsaKeys } from '../src/store/rsa';
import { useSession } from '../src/store/session';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

function AuthGate({ children }: { children: React.ReactNode }) {
  const hydrated = useSession((s) => s.hydrated);
  const token = useSession((s) => s.token);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    const onLogin = segments[0] === 'login';
    if (!token && !onLogin) {
      router.replace('/login');
    }
  }, [hydrated, token, segments, router]);

  if (!hydrated) return null;
  return <>{children}</>;
}

export default function RootLayout() {
  const hydrateSession = useSession((s) => s.hydrate);
  const hydratePrefs = usePrefs((s) => s.hydrate);
  const hydrateRsa = useRsaKeys((s) => s.hydrate);
  const { mode, colors } = useTheme();

  useEffect(() => {
    hydrateSession();
    hydratePrefs();
    hydrateRsa();
  }, [hydrateSession, hydratePrefs, hydrateRsa]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <ToastProvider>
            <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
            <AuthGate>
              <Stack
                screenOptions={{
                  headerStyle: { backgroundColor: colors.headerBg },
                  headerTitleStyle: { color: colors.text },
                  headerTintColor: colors.primary,
                  contentStyle: { backgroundColor: colors.bg },
                  headerBackButtonDisplayMode: 'minimal',
                  headerBackTitle: '',
                }}
              >
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="login" options={{ headerShown: false }} />
                <Stack.Screen name="thread/[id]" options={{ title: '帖子' }} />
                <Stack.Screen name="category/[id]" options={{ title: '版块' }} />
                <Stack.Screen name="tag/[id]" options={{ title: '标签' }} />
                <Stack.Screen name="compose" options={{ title: '发布主题帖', presentation: 'modal' }} />
                <Stack.Screen name="identities" options={{ title: '身份列表' }} />
                <Stack.Screen name="my/[type]" options={{ title: '我的' }} />
                <Stack.Screen name="boards" options={{ title: '版块目录' }} />
                <Stack.Screen name="settings" options={{ title: '偏好设置' }} />
                <Stack.Screen name="rsa" options={{ title: 'RSA 工具' }} />
              </Stack>
            </AuthGate>
          </ToastProvider>
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
