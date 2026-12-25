import React from 'react';

export function makeIconComponent(fontFamily: string, glyphMap: Record<string, number>) {
  const Comp = ({ name, size = 24, color = '#000000', style }: {
    name: string; size?: number; color?: string; style?: React.CSSProperties;
  }) => {
    const code = glyphMap[name] ?? 0;
    return (
      <span
        style={{
          fontFamily: `${fontFamily}, sans-serif`,
          fontSize: `${size}px`,
          lineHeight: `${size}px`,
          width: `${size}px`,
          height: `${size}px`,
          color,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          userSelect: 'none',
          ...style,
        }}
      >
        {String.fromCodePoint(code)}
      </span>
    );
  };
  return Object.assign(Comp, { glyphMap });
}
