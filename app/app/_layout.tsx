import '../src/polyfills';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { gateAction } from '../src/auth/gate';
import { ToastProvider } from '../src/components/Toast';
import { UpdatePrompt } from '../src/components/UpdatePrompt';
import { ApiError } from '../src/grpc/transport';
import { usePrefs, useTheme } from '../src/store/prefs';
import { useRsaKeys } from '../src/store/rsa';
import { useSession } from '../src/store/session';
import { myListTitle } from '../src/utils/myList';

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
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const action = gateAction({
      hydrated,
      hasToken: !!token,
      guest,
      segments: segments as string[],
    });
    if (action === 'to-login') router.replace('/login');
    else if (action === 'to-home') router.replace('/');
  }, [hydrated, token, guest, segments, router]);

  if (!hydrated) return null;
  return (
    <View style={{ flex: 1 }}>
      {guest ? <GuestBanner /> : null}
      <SafeAreaInsetsContext.Provider value={insets}>
        {/*
          The banner already consumes the top inset, but the native stack
          header reserves status-bar height again (no headerStatusBarHeight
          equivalent on native-stack), doubling the gap on secondary screens
          like thread detail. Shift the stack up by the inset so the header
          title row lands right below the banner; the banner stays on top
          (zIndex/elevation) covering the header's blank inset area. JS
          headers (tabs) add the inset themselves, which exactly compensates
          the shift there.
        */}
        <View style={{ flex: 1, marginTop: guest ? -insets.top : 0 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  guestBanner: { paddingBottom: 8, paddingHorizontal: 16, alignItems: 'center', zIndex: 1, elevation: 1 },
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
                <Stack.Screen
                  name="my/[type]"
                  options={({ route }) => ({
                    title: myListTitle((route.params as { type?: string } | undefined)?.type),
                  })}
                />
                <Stack.Screen name="boards" options={{ title: '版块目录' }} />
                <Stack.Screen name="settings" options={{ title: '偏好设置' }} />
                <Stack.Screen name="rsa" options={{ title: 'RSA 工具' }} />
              </Stack>
              <UpdatePrompt />
            </AuthGate>
          </ToastProvider>
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
