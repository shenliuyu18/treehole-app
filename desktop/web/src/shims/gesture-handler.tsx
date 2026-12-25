import React from 'react';
import { View } from './react-native';

export function GestureHandlerRootView({ children, style }: { children?: React.ReactNode; style?: unknown }) {
  return <View style={style}>{children}</View>;
}
