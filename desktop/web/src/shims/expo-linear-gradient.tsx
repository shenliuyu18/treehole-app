import React from 'react';
import { flattenStyle, toCss } from './style';

export function LinearGradient({ colors, start, end, style, children }: {
  colors: readonly string[]; start?: { x: number; y: number }; end?: { x: number; y: number }; style?: unknown; children?: React.ReactNode;
}) {
  const s = start ?? { x: 0, y: 0 };
  const e = end ?? { x: 1, y: 0 };
  const deg = Math.round((Math.atan2(e.x - s.x, -(e.y - s.y)) * 180) / Math.PI + 360) % 360;
  const css = toCss(flattenStyle(style), {
    display: 'flex', flexDirection: 'column', boxSizing: 'border-box', position: 'relative', flexShrink: 0,
    backgroundImage: `linear-gradient(${deg}deg, ${colors.join(', ')})`,
  });
  css.backgroundImage = `linear-gradient(${deg}deg, ${colors.join(', ')})`;
  return <div style={css}>{children}</div>;
}
