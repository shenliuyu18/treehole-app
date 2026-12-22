import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, authOpts } from '../api/client';
import { prefsFromSetting, type DisplayPrefs } from './prefs';

export function useProfile(token: string) {
  return useQuery({
    queryKey: ['profile', token],
    queryFn: () => api.getProfile(authOpts(token)),
    enabled: !!token,
    staleTime: 30_000,
  });
}

export function useDisplayPrefs(token: string): DisplayPrefs {
  const { data } = useProfile(token);
  return useMemo(() => prefsFromSetting(data?.setting), [data?.setting]);
}

export function useCategories(token: string) {
  return useQuery({
    queryKey: ['cats', token],
    queryFn: () => api.getAllCategories(authOpts(token)),
    enabled: !!token,
    staleTime: 300_000,
  });
}

export function useAllTags(token: string) {
  return useQuery({
    queryKey: ['tags', 'all', token],
    queryFn: () => api.getAllTags(true, authOpts(token)),
    enabled: !!token,
    staleTime: 300_000,
  });
}

export function useBrowsableTags(token: string) {
  return useQuery({
    queryKey: ['tags', 'browsable', token],
    queryFn: () => api.getBrowsableTags(authOpts(token)),
    enabled: !!token,
    staleTime: 300_000,
  });
}
