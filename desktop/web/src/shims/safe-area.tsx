import React, { createContext, useContext } from 'react';
import { View } from './react-native';

export interface Insets { top: number; right: number; bottom: number; left: number }
const ZERO: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export const SafeAreaInsetsContext = createContext<Insets>(ZERO);
export const SafeAreaFrameContext = createContext<{ x: number; y: number; width: number; height: number }>({ x: 0, y: 0, width: 0, height: 0 });
export const initialWindowMetrics = { insets: ZERO, frame: { x: 0, y: 0, width: 0, height: 0 } };

export function SafeAreaProvider({ children, style }: { children?: React.ReactNode; style?: unknown }) {
  return (
    <SafeAreaInsetsContext.Provider value={ZERO}>
      <View style={[{ flex: 1 }, style]}>{children}</View>
    </SafeAreaInsetsContext.Provider>
  );
}

export function useSafeAreaInsets(): Insets {
  return useContext(SafeAreaInsetsContext);
}

export const SafeAreaView = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
