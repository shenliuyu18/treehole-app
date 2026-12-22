import { useSyncExternalStore } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';

const THEME_MODE_KEY = 'treehole-theme-mode';

function readPreference(): ThemePreference {
  try {
    const value = localStorage.getItem(THEME_MODE_KEY);
    return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
  } catch {
    return 'system';
  }
}

let current: ThemePreference = readPreference();
const listeners = new Set<() => void>();

export function getThemePreference(): ThemePreference {
  return current;
}

export function setThemePreference(next: ThemePreference): void {
  current = next;
  try {
    localStorage.setItem(THEME_MODE_KEY, next);
  } catch {
    // ignore persistence failure
  }
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getThemePreference, getThemePreference);
}

export function resolveThemeMode(preference: ThemePreference, systemDark: boolean): 'light' | 'dark' {
  if (preference === 'system') return systemDark ? 'dark' : 'light';
  return preference;
}
