import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, authOpts } from '../api/client';
import { prefsFromSetting, type DisplayPrefs } from '../rules/prefs';
import { useSession } from '../store/session';

export function useToken(): string | null {
  return useSession((s) => s.token);
}

export function useGuest(): boolean {
  return useSession((s) => s.guest);
}

// Cache partition between guest-proxy data and logged-in data: the two must
// never serve each other's cached responses (guest payloads carry the proxy
// account's per-user flags such as isFav/hasRead).
export function useModeKey(): 'guest' | 'auth' {
  return useGuest() ? 'guest' : 'auth';
}

export function useProfile() {
  const token = useToken();
  return useQuery({
    queryKey: ['profile'],
    queryFn: async () => api.getProfile(authOpts(token)),
    enabled: !!token,
    staleTime: 30_000,
  });
}

// Unread notification count for the tab badge. Polls once a minute while
// the tabs are mounted; focus/foreground invalidation lives in the tabs
// layout, and mark-read actions invalidate ['unread'] directly.
export function useUnreadNotificationCount(): number {
  const token = useToken();
  const guest = useGuest();
  const query = useQuery({
    queryKey: ['unread'],
    queryFn: async () => {
      const res = await api.getUnreadNotificationCount(authOpts(token));
      const count = Number(res.count ?? '0');
      return Number.isFinite(count) && count > 0 ? count : 0;
    },
    enabled: !!token && !guest,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  return query.data ?? 0;
}

export function useDisplayPrefs(): DisplayPrefs {
  const { data } = useProfile();
  return useMemo(() => prefsFromSetting(data?.setting), [data?.setting]);
}

export function useCategories(enabled = true) {
  const token = useToken();
  const guest = useGuest();
  const mode = useModeKey();
  return useQuery({
    queryKey: ['categories', mode],
    queryFn: async () => (await api.getAllCategories(authOpts(token))).categories ?? [],
    enabled: enabled && (!!token || guest),
    staleTime: 300_000,
  });
}

export function useAllTags(enabled = true) {
  const token = useToken();
  const guest = useGuest();
  const mode = useModeKey();
  return useQuery({
    queryKey: ['tags', 'all', mode],
    queryFn: async () => (await api.getAllTags(true, authOpts(token))).tags ?? [],
    enabled: enabled && (!!token || guest),
    staleTime: 300_000,
  });
}

export function useBrowsableTags(enabled = true) {
  const token = useToken();
  const guest = useGuest();
  const mode = useModeKey();
  return useQuery({
    queryKey: ['tags', 'browsable', mode],
    queryFn: async () => (await api.getBrowsableTags(authOpts(token))).tags ?? [],
    enabled: enabled && (!!token || guest),
    staleTime: 300_000,
  });
}
