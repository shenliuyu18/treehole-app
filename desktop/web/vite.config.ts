import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const shims = path.resolve(import.meta.dirname, 'src/shims');
const exactAlias = (name: string, file: string) => ({ find: name, replacement: path.join(shims, file) });

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      exactAlias('react-native', 'react-native.tsx'),
      exactAlias('expo-router', 'expo-router.tsx'),
      exactAlias('react-native-safe-area-context', 'safe-area.tsx'),
      exactAlias('react-native-gesture-handler', 'gesture-handler.tsx'),
      exactAlias('react-native-markdown-display', 'markdown.tsx'),
      exactAlias('expo-linear-gradient', 'expo-linear-gradient.tsx'),
      exactAlias('expo-clipboard', 'expo-clipboard.ts'),
      exactAlias('expo-crypto', 'expo-crypto.ts'),
      exactAlias('expo-constants', 'expo-constants.ts'),
      exactAlias('expo-application', 'expo-application.ts'),
      exactAlias('expo-status-bar', 'expo-status-bar.tsx'),
      exactAlias('expo-web-browser', 'expo-web-browser.ts'),
      exactAlias('expo-secure-store', 'expo-secure-store.ts'),
      exactAlias('@expo/vector-icons/Ionicons', 'Ionicons.tsx'),
      exactAlias('@expo/vector-icons/MaterialCommunityIcons', 'MaterialCommunityIcons.tsx'),
      exactAlias('@react-native-async-storage/async-storage', 'async-storage.ts'),
    ],
  },
  define: {
    'process.env.EXPO_PUBLIC_API_BASE': JSON.stringify(process.env.VITE_API_BASE || process.env.EXPO_PUBLIC_API_BASE || ''),
    'process.env.EXPO_PUBLIC_GUEST_API_BASE': JSON.stringify(process.env.VITE_GUEST_API_BASE || process.env.EXPO_PUBLIC_GUEST_API_BASE || ''),
  },
  build: {
    chunkSizeWarningLimit: 1200,
  },
});
