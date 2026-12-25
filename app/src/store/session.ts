import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { setGuestMode } from '../api/client';
import { planTokenHydration } from '../utils/sessionStorage';
import { secureDelete, secureGet, secureSet } from './secureStorage';

export const SESSION_KEY = 'treehole_session';

interface SessionState {
  token: string | null;
  // Guest preview: read-only, mutually exclusive with token, and deliberately
  // not persisted — a cold start always returns to the login screen. The
  // guest token itself only exists in the proxy Worker's secret; the app
  // never receives or stores it.
  guest: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  enterGuest: () => void;
  exitGuest: () => void;
}

async function clearPersistedToken(): Promise<void> {
  await secureDelete(SESSION_KEY);
  // Legacy plaintext location (AsyncStorage / desktop localStorage).
  await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
}

export const useSession = create<SessionState>((set) => ({
  token: null,
  guest: false,
  hydrated: false,
  async hydrate() {
    try {
      const [secureToken, legacyToken] = await Promise.all([
        secureGet(SESSION_KEY),
        AsyncStorage.getItem(SESSION_KEY).catch(() => null),
      ]);
      const plan = planTokenHydration(secureToken, legacyToken);
      if (plan.migrateLegacy && plan.token) {
        // One-time move of the pre-secure-storage plaintext token.
        await secureSet(SESSION_KEY, plan.token);
      }
      if (plan.clearLegacy) {
        await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
      }
      set({ token: plan.token, guest: false, hydrated: true });
      setGuestMode(false);
    } catch {
      set({ hydrated: true });
    }
  },
  async signIn(token: string) {
    set({ token, guest: false });
    setGuestMode(false);
    // Secure storage only; on failure the session stays in-memory and the
    // user simply signs in again next cold start (no plaintext fallback).
    await secureSet(SESSION_KEY, token);
    await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
  },
  async signOut() {
    set({ token: null, guest: false });
    setGuestMode(false);
    await clearPersistedToken();
  },
  enterGuest() {
    set({ token: null, guest: true });
    setGuestMode(true);
    // Guest preview must not leave a usable login token behind on disk:
    // drop any persisted session so a cold start cannot silently restore
    // the account while the user believes they are browsing as a guest.
    void clearPersistedToken();
  },
  exitGuest() {
    set({ guest: false });
    setGuestMode(false);
  },
}));
