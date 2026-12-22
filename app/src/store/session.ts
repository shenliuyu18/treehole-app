import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export const SESSION_KEY = 'treehole_session';

interface SessionState {
  token: string | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useSession = create<SessionState>((set) => ({
  token: null,
  hydrated: false,
  async hydrate() {
    try {
      const token = await AsyncStorage.getItem(SESSION_KEY);
      set({ token: token || null, hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
  async signIn(token: string) {
    set({ token });
    try {
      await AsyncStorage.setItem(SESSION_KEY, token);
    } catch {
      // storage failure is non-fatal for the current session
    }
  },
  async signOut() {
    set({ token: null });
    try {
      await AsyncStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  },
}));
