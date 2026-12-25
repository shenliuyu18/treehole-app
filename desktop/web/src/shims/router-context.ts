import React, { createContext } from 'react';

export interface RouteEntry {
  key: string;
  routeName: string;
  segments: string[];
  params: Record<string, string>;
}

export interface RouterApi {
  push: (to: unknown) => void;
  replace: (to: unknown) => void;
  back: () => void;
  canGoBack: () => boolean;
  navigate: (to: unknown) => void;
  switchTab: (name: string) => void;
  closeThreads: () => void;
  activeTab: string;
  entries: RouteEntry[];
}

export type OptionsOverride = Record<string, unknown>;
export type RouteOptionsApi = {
  setOptions: (routeKey: string, options: Record<string, unknown>) => void;
  getOverride: (k: string) => Record<string, unknown> | undefined;
};

export const RouterContext = createContext<RouterApi | null>(null);
export const RouteKeyContext = createContext<string>('');
export const RouteParamsContext = createContext<Record<string, string>>({});
export const FocusedContext = createContext<boolean>(true);
export const RouteOptionsContext = createContext<RouteOptionsApi | null>(null);
export const InScreenTreeContext = createContext<boolean>(false);

export const screenRegistry: Record<string, React.ComponentType<unknown>> = {};
export const tabRegistry: Record<string, React.ComponentType<unknown>> = {};

export function shallowEqualObj(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (a[k] !== b[k]) return false;
  return true;
}

export function registerMobileScreens(stack: Record<string, React.ComponentType<unknown>>, tabs: Record<string, React.ComponentType<unknown>>) {
  Object.assign(screenRegistry, stack);
  Object.assign(tabRegistry, tabs);
}

export const EMPTY_PARAMS: Record<string, string> = {};
