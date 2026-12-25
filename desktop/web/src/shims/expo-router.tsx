import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  FocusedContext,
  RouteKeyContext,
  RouteOptionsContext,
  RouterContext,
  RouteParamsContext,
  registerMobileScreens as registerScreens,
  type RouteEntry,
  type RouterApi,
} from './router-context';
import DesktopShell from './DesktopShell';

export { registerScreens as registerMobileScreens };

const TAB_NAMES = ['index', 'trend', 'search', 'notifications', 'profile'] as const;

let uidCounter = 1;
const nextUid = () => `r${Date.now().toString(36)}-${uidCounter++}`;

function makeTabEntry(tab = 'index'): RouteEntry {
  return { key: nextUid(), routeName: '(tabs)', segments: ['(tabs)', tab], params: {} };
}

interface ParsedTarget {
  isTab: boolean;
  tabName: string;
  routeName: string;
  segments: string[];
  params: Record<string, string>;
}

function parseTarget(to: unknown): ParsedTarget {
  let pathname = '';
  const extraParams: Record<string, string> = {};
  if (typeof to === 'string') pathname = to;
  else if (to && typeof to === 'object') {
    const o = to as { pathname?: string; params?: Record<string, unknown> };
    pathname = String(o.pathname ?? '/');
    for (const [k, v] of Object.entries(o.params ?? {})) {
      if (v !== undefined && v !== null) extraParams[k] = String(v);
    }
  }
  const qIndex = pathname.indexOf('?');
  const query: Record<string, string> = {};
  const pathPart = (qIndex >= 0 ? pathname.slice(0, qIndex) : pathname).replace(/^\/+/, '');
  if (qIndex >= 0) {
    for (const pair of pathname.slice(qIndex + 1).split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const k = decodeURIComponent(eq < 0 ? pair : pair.slice(0, eq));
      const v = eq < 0 ? '' : decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, ' '));
      query[k] = v;
    }
  }
  const parts = pathPart.split('/').filter(Boolean).map((s) => decodeURIComponent(s));
  const params = { ...query, ...extraParams };

  if (parts.length === 0 || parts[0] === '(tabs)' || (parts.length === 1 && TAB_NAMES.includes(parts[0] as (typeof TAB_NAMES)[number]))) {
    const tab = parts.length === 1 && TAB_NAMES.includes(parts[0] as (typeof TAB_NAMES)[number]) ? parts[0] : 'index';
    return { isTab: true, tabName: tab, routeName: '(tabs)', segments: ['(tabs)', tab], params: tab === 'index' ? {} : params };
  }
  if (parts[0] === 'thread' && parts[1]) return { isTab: false, tabName: 'index', routeName: 'thread/[id]', segments: ['thread', parts[1]], params: { ...params, id: parts[1] } };
  if (parts[0] === 'category' && parts[1]) return { isTab: false, tabName: 'index', routeName: 'category/[id]', segments: ['category', parts[1]], params: { ...params, id: parts[1] } };
  if (parts[0] === 'tag' && parts[1]) return { isTab: false, tabName: 'index', routeName: 'tag/[id]', segments: ['tag', parts[1]], params: { ...params, id: parts[1] } };
  if (parts[0] === 'my' && parts[1]) return { isTab: false, tabName: 'index', routeName: 'my/[type]', segments: ['my', parts[1]], params: { ...params, type: parts[1] } };

  const name = parts[0] || '';
  return { isTab: false, tabName: 'index', routeName: name, segments: [name], params };
}

function targetToEntry(t: ParsedTarget): RouteEntry {
  return { key: nextUid(), routeName: t.routeName, segments: t.segments, params: t.params };
}

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(() => ({ entries: [makeTabEntry()], activeTab: 'index' }));
  const stateRef = useRef(state);
  stateRef.current = state;

  const push = useCallback((to: unknown) => {
    const t = parseTarget(to);
    setState((s) => {
      if (t.isTab) {
        const base = s.entries[0]?.routeName === '(tabs)' ? s.entries[0] : makeTabEntry(t.tabName);
        return { entries: [base], activeTab: t.tabName };
      }
      const entry = targetToEntry(t);
      if (entry.routeName === 'thread/[id]') {
        let idx = -1;
        for (let i = s.entries.length - 1; i >= 0; i--) {
          if (s.entries[i].routeName === 'thread/[id]') { idx = i; break; }
        }
        if (idx >= 0) {
          const next = [...s.entries];
          next[idx] = entry;
          return { ...s, entries: next };
        }
      }
      return { ...s, entries: [...s.entries, entry] };
    });
  }, []);

  const replace = useCallback((to: unknown) => {
    const t = parseTarget(to);
    setState((s) => {
      if (t.isTab) {
        const base = s.entries[0]?.routeName === '(tabs)' ? s.entries[0] : makeTabEntry(t.tabName);
        return { entries: [base], activeTab: t.tabName };
      }
      const next = [...s.entries];
      if (next.length === 0) next.push(targetToEntry(t));
      else next[next.length - 1] = targetToEntry(t);
      return { ...s, entries: next };
    });
  }, []);

  const back = useCallback(() => {
    setState((s) => {
      if (s.entries.length <= 1) return s;
      const last = s.entries[s.entries.length - 1];
      if (last.routeName === 'thread/[id]' && s.entries.some((e) => e.routeName === 'thread/[id]' && e.key !== last.key)) {
        return { ...s, entries: s.entries.filter((e) => e.routeName !== 'thread/[id]') };
      }
      return { ...s, entries: s.entries.slice(0, -1) };
    });
  }, []);
  const canGoBack = useCallback(() => stateRef.current.entries.length > 1, []);
  const switchTab = useCallback((name: string) => {
    setState((s) => {
      const base = s.entries[0]?.routeName === '(tabs)' ? s.entries[0] : makeTabEntry(name);
      return { entries: [base], activeTab: name };
    });
  }, []);
  const closeThreads = useCallback(() => {
    setState((s) => ({ ...s, entries: s.entries.filter((e) => e.routeName !== 'thread/[id]') }));
  }, []);

  const api = useMemo<RouterApi>(() => ({
    push, replace, back, canGoBack, navigate: push, switchTab, closeThreads,
    activeTab: state.activeTab, entries: state.entries,
  }), [push, replace, back, canGoBack, switchTab, closeThreads, state]);

  return <RouterContext.Provider value={api}>{children}</RouterContext.Provider>;
}

export function useRouter() {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter outside RouterProvider');
  return useMemo(() => ({ push: ctx.push, replace: ctx.replace, back: ctx.back, canGoBack: ctx.canGoBack, navigate: ctx.navigate }), [ctx]);
}

export function useLocalSearchParams<T extends Record<string, unknown> = Record<string, string>>(): T {
  return useContext(RouteParamsContext) as T;
}

export function useSegments(): string[] {
  const router = useContext(RouterContext);
  const activeTab = router ? router.activeTab : 'index';
  const tabSegs = useMemo(() => ['(tabs)', activeTab], [activeTab]);
  const top = router ? router.entries[router.entries.length - 1] : null;
  if (!top) return tabSegs;
  if (top.routeName === '(tabs)') return tabSegs;
  return top.segments;
}

export function useFocusEffect(callback: () => void | (() => void)) {
  const focused = useContext(FocusedContext);
  const cbRef = useRef(callback);
  cbRef.current = callback;
  useEffect(() => {
    if (!focused) return;
    const cleanup = cbRef.current();
    return typeof cleanup === 'function' ? cleanup : undefined;
  }, [focused]);
}

function Screen({ options }: { name?: string; options?: unknown }) {
  const routeKey = useContext(RouteKeyContext);
  const ctx = useContext(RouteOptionsContext);
  const optionsObj: Record<string, unknown> = options && typeof options === 'object' ? (options as Record<string, unknown>) : {};
  const ref = useRef(optionsObj);
  ref.current = optionsObj;
  useEffect(() => {
    if (!ctx || !routeKey || typeof options === 'function') return;
    ctx.setOptions(routeKey, ref.current);
  });
  return null;
}
Screen.displayName = 'Screen';

export function Stack(_props: { screenOptions?: Record<string, unknown>; children?: React.ReactNode }) {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 }}>
      <DesktopShell />
    </div>
  );
}
Stack.Screen = Screen;

export function Tabs(_props: { screenOptions?: Record<string, unknown>; children?: React.ReactNode }) {
  return <DesktopShell />;
}
Tabs.Screen = Screen;
