import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, authOpts } from '../api/client';
import { prefsFromSetting, type DisplayPrefs } from '../rules/prefs';
import { useSession } from '../store/session';

export function useToken(): string | null {
  return useSession((s) => s.token);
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

export function useDisplayPrefs(): DisplayPrefs {
  const { data } = useProfile();
  return useMemo(() => prefsFromSetting(data?.setting), [data?.setting]);
}

export function useCategories() {
  const token = useToken();
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.getAllCategories(authOpts(token))).categories ?? [],
    enabled: !!token,
    staleTime: 300_000,
  });
}

export function useAllTags() {
  const token = useToken();
  return useQuery({
    queryKey: ['tags', 'all'],
    queryFn: async () => (await api.getAllTags(true, authOpts(token))).tags ?? [],
    enabled: !!token,
    staleTime: 300_000,
  });
}

export function useBrowsableTags() {
  const token = useToken();
  return useQuery({
    queryKey: ['tags', 'browsable'],
    queryFn: async () => (await api.getBrowsableTags(authOpts(token))).tags ?? [],
    enabled: !!token,
    staleTime: 300_000,
  });
}
