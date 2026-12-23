import '../src/polyfills';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ToastProvider } from '../src/components/Toast';
import { ApiError } from '../src/grpc/transport';
import { usePrefs, useTheme } from '../src/store/prefs';
import { useRsaKeys } from '../src/store/rsa';
import { useSession } from '../src/store/session';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Guest proxy degradation (503) / rate limiting (429) must not be
      // retried automatically; surface the dedicated copy immediately.
      retry: (failureCount, error) =>
        failureCount < 1 && !(error instanceof ApiError && (error.code === 429 || error.code === 503)),
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

// Routes a guest may open: public feeds, boards/categories/tags, read-only
// thread detail, and settings (theme only). Everything account-bound
// (compose, identities, my/*, rsa, search/notifications/profile tabs) is
// bounced back to the timeline even via deep link.
function isGuestAllowedRoute(segments: string[]): boolean {
  const [first, second] = segments;
  if (!first) return true;
  if (first === '(tabs)') return !second || second === 'index' || second === 'trend';
  return ['thread', 'category', 'tag', 'boards', 'settings', 'login'].includes(first);
}

function GuestBanner() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const exitGuest = useSession((s) => s.exitGuest);
  return (
    <Pressable
      onPress={() => {
        exitGuest();
        router.replace('/login');
      }}
      style={({ pressed }) => [
        styles.guestBanner,
        { paddingTop: insets.top + 8, backgroundColor: colors.badgeBg, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[styles.guestBannerText, { color: colors.primary }]}>
        游客预览模式，登录后可发帖互动 ›
      </Text>
    </Pressable>
  );
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const hydrated = useSession((s) => s.hydrated);
  const token = useSession((s) => s.token);
  const guest = useSession((s) => s.guest);
  const exitGuest = useSession((s) => s.exitGuest);
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    const onLogin = segments[0] === 'login';
    if (guest && onLogin) {
      // Login calls must go to the real backend, never the guest proxy.
      exitGuest();
      return;
    }
    if (!token && !guest && !onLogin) {
      router.replace('/login');
      return;
    }
    if (guest && !isGuestAllowedRoute(segments as string[])) {
      router.replace('/');
    }
  }, [hydrated, token, guest, segments, router, exitGuest]);

  if (!hydrated) return null;
  return (
    <View style={{ flex: 1 }}>
      {guest ? <GuestBanner /> : null}
      {/* Banner consumes the top inset; headers below must not add it again. */}
      <SafeAreaInsetsContext.Provider value={guest ? { ...insets, top: 0 } : insets}>
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  guestBanner: { paddingBottom: 8, paddingHorizontal: 16, alignItems: 'center' },
  guestBannerText: { fontSize: 13, fontWeight: '600' },
});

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
