import type React from 'react';

const UNITLESS = new Set([
  'opacity', 'zIndex', 'order', 'flexGrow', 'flexShrink', 'aspectRatio', 'fontWeight', 'shadowOpacity',
]);

export interface AnimatedLike {
  __isAnimatedValue: true;
  value: number;
  subscribe: (fn: () => void) => () => void;
  setValue: (v: number) => void;
}

function isAnimatedValue(v: unknown): v is AnimatedLike {
  return !!v && typeof v === 'object' && (v as AnimatedLike).__isAnimatedValue === true;
}

export function flattenStyle(style: unknown): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) {
    const out: Record<string, unknown> = {};
    for (const item of style) Object.assign(out, flattenStyle(item));
    return out;
  }
  if (typeof style === 'object') return { ...(style as Record<string, unknown>) };
  return {};
}

export function collectAnimatedValues(style: unknown, into: Set<AnimatedLike> = new Set()): Set<AnimatedLike> {
  if (!style) return into;
  if (Array.isArray(style)) {
    for (const s of style) collectAnimatedValues(s, into);
  } else if (typeof style === 'object') {
    for (const v of Object.values(style as Record<string, unknown>)) {
      if (isAnimatedValue(v)) into.add(v);
    }
  }
  return into;
}

function px(v: unknown): unknown {
  if (typeof v === 'number') return `${v}px`;
  return v;
}

function shadowToCss(raw: Record<string, unknown>): string | undefined {
  const hasShadow = 'shadowColor' in raw || 'shadowRadius' in raw || 'shadowOffset' in raw || 'shadowOpacity' in raw;
  if (!hasShadow) return undefined;
  const off = (raw.shadowOffset as { width?: number; height?: number } | undefined) ?? {};
  const ox = off.width ?? 0;
  const oy = off.height ?? 0;
  const radius = Number(raw.shadowRadius ?? 0);
  const color = raw.shadowColor ? String(raw.shadowColor) : '#000000';
  const opacity = raw.shadowOpacity !== undefined ? Number(raw.shadowOpacity) : 0.2;
  let c = color;
  if (/^#[0-9a-fA-F]{6}$/.test(color)) {
    const n = parseInt(color.slice(1), 16);
    c = `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${opacity})`;
  } else if (/^#[0-9a-fA-F]{3}$/.test(color)) {
    const r = color[1] + color[1], g = color[2] + color[2], b = color[3] + color[3];
    c = `rgba(${parseInt(r, 16)},${parseInt(g, 16)},${parseInt(b, 16)},${opacity})`;
  }
  return `${ox}px ${oy}px ${radius}px ${c}`;
}

export function toCss(style: unknown, base?: Record<string, unknown>): React.CSSProperties {
  const raw = flattenStyle(style);
  const out: Record<string, unknown> = { ...base };

  for (const [key, val] of Object.entries(raw)) {
    if (val === undefined || val === null) continue;
    if (isAnimatedValue(val)) {
      out[key] = val.value;
      continue;
    }
    if (key === 'shadowColor' || key === 'shadowOffset' || key === 'shadowRadius' || key === 'shadowOpacity' || key === 'elevation') {
      continue;
    }
    if (key === 'flex' && typeof val === 'number') {
      out.flexGrow = val;
      out.flexShrink = val > 0 ? 1 : 0;
      out.flexBasis = val > 0 ? '0%' : 'auto';
      continue;
    }
    if (key === 'transform' && Array.isArray(val)) {
      const parts = (val as Record<string, unknown>[]).map((t) => {
        const [k, v] = Object.entries(t)[0] ?? [];
        if (!k) return '';
        if (typeof v === 'number' && (k.startsWith('translate'))) return `${k}(${v}px)`;
        if (k === 'rotate' || k === 'skewX' || k === 'skewY') return `${k}(${typeof v === 'number' ? `${v}deg` : v})`;
        return `${k}(${v})`;
      }).filter(Boolean);
      out.transform = parts.join(' ');
      continue;
    }
    if (key === 'paddingVertical') {
      out.paddingTop = px(val);
      out.paddingBottom = px(val);
      continue;
    }
    if (key === 'paddingHorizontal') {
      out.paddingLeft = px(val);
      out.paddingRight = px(val);
      continue;
    }
    if (key === 'marginVertical') {
      out.marginTop = px(val);
      out.marginBottom = px(val);
      continue;
    }
    if (key === 'marginHorizontal') {
      out.marginLeft = px(val);
      out.marginRight = px(val);
      continue;
    }
    if (key === 'textDecorationLine') {
      out.textDecoration = val === 'line-through' || val === 'underline' || val === 'none' ? val : 'none';
      continue;
    }
    if (key === 'userSelect') {
      out.userSelect = val as React.CSSProperties['userSelect'];
      continue;
    }
    if (key === 'tintColor' || key === 'includeFontPadding' || key === 'fontVariant') continue;
    if (key.startsWith('border') && key.endsWith('Width')) {
      out[key] = px(val);
      continue;
    }
    if (key === 'lineHeight' || key === 'letterSpacing') {
      out[key] = px(val);
      continue;
    }
    if (typeof val === 'number' && !UNITLESS.has(key)) {
      out[key] = `${val}px`;
    } else {
      out[key] = val;
    }
  }
  if (!raw.borderStyle) {
    const nonZero = (v: unknown) => v !== undefined && v !== null && v !== 0 && v !== '0px' && v !== '0';
    if (nonZero(raw.borderWidth)) {
      out.borderStyle = 'solid';
    } else {
      for (const side of ['Top', 'Bottom', 'Left', 'Right'] as const) {
        const w = raw[`border${side}Width`];
        if (nonZero(w)) out[`border${side}Style`] = 'solid';
      }
    }
  }
  const boxShadow = shadowToCss(raw);
  if (boxShadow && !raw.boxShadow) out.boxShadow = boxShadow;
  return out as React.CSSProperties;
}
