import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { setGuestMode } from '../api/client';

export const SESSION_KEY = 'treehole_session';

interface SessionState {
  token: string | null;
  // Guest preview: read-only, mutually exclusive with token, and deliberately
  // not persisted — a cold start always returns to the login screen.
  guest: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  enterGuest: () => void;
  exitGuest: () => void;
}

export const useSession = create<SessionState>((set) => ({
  token: null,
  guest: false,
  hydrated: false,
  async hydrate() {
    try {
      const token = await AsyncStorage.getItem(SESSION_KEY);
      set({ token: token || null, guest: false, hydrated: true });
      setGuestMode(false);
    } catch {
      set({ hydrated: true });
    }
  },
  async signIn(token: string) {
    set({ token, guest: false });
    setGuestMode(false);
    try {
      await AsyncStorage.setItem(SESSION_KEY, token);
    } catch {
      // storage failure is non-fatal for the current session
    }
  },
  async signOut() {
    set({ token: null, guest: false });
    setGuestMode(false);
    try {
      await AsyncStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  },
  enterGuest() {
    set({ token: null, guest: true });
    setGuestMode(true);
  },
  exitGuest() {
    set({ guest: false });
    setGuestMode(false);
  },
}));
