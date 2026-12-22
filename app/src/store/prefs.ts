import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { darkColors, lightColors, type ThemeColors } from '../theme/tokens';

export const THEME_MODE_KEY = 'treehole-theme-mode';

export type ThemePreference = 'light' | 'dark' | 'system';

export function parseThemePreference(value: string | null | undefined): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

interface PrefsState {
  preference: ThemePreference;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setPreference: (preference: ThemePreference) => Promise<void>;
}

export const usePrefs = create<PrefsState>((set) => ({
  preference: 'system',
  hydrated: false,
  async hydrate() {
    try {
      const stored = await AsyncStorage.getItem(THEME_MODE_KEY);
      set({ preference: parseThemePreference(stored), hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
  async setPreference(preference: ThemePreference) {
    set({ preference });
    try {
      await AsyncStorage.setItem(THEME_MODE_KEY, preference);
    } catch {
      // ignore persistence failure
    }
  },
}));

export interface Theme {
  colors: ThemeColors;
  mode: 'light' | 'dark';
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

export function useTheme(): Theme {
  const preference = usePrefs((s) => s.preference);
  const setPreference = usePrefs((s) => s.setPreference);
  const scheme = useColorScheme();
  const mode: 'light' | 'dark' = preference === 'system' ? (scheme === 'dark' ? 'dark' : 'light') : preference;
  return { colors: mode === 'dark' ? darkColors : lightColors, mode, preference, setPreference };
}
