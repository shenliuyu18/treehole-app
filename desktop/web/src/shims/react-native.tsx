import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { flattenStyle, toCss, collectAnimatedValues, type AnimatedLike } from './style';

export type ViewStyle = Record<string, unknown>;
export type TextStyle = Record<string, unknown>;
export type ImageStyle = Record<string, unknown>;
export type StyleProp<T = ViewStyle> = T | T[] | null | undefined | false | { [key: string]: unknown };

export const Platform = { OS: 'android' as string, select<T>(obj: { android?: T; ios?: T; web?: T; default?: T }): T | undefined { return obj.android ?? obj.default ?? obj.web; } };

export const StyleSheet = {
  hairlineWidth: 1,
  absoluteFill: { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 },
  absoluteFillObject: { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 },
  create<T extends Record<string, Record<string, unknown>>>(styles: T): T { return styles; },
  flatten: flattenStyle,
};

export const View = forwardRef<HTMLDivElement, Record<string, unknown>>(function View(props, ref) {
  const { style, children, pointerEvents, testID, onLayout: _ol, ...rest } = props as Record<string, unknown>;
  const base = { display: 'flex', flexDirection: 'column', boxSizing: 'border-box', position: 'relative', flexShrink: 0, minWidth: 0, minHeight: 0 } as Record<string, unknown>;
  const css = toCss(style, base) as Record<string, unknown>;
  if (pointerEvents) css.pointerEvents = pointerEvents === 'box-none' ? 'none' : pointerEvents;
  const domProps: Record<string, unknown> = {};
  for (const k of Object.keys(rest)) {
    if (k.startsWith('data-') || k === 'aria-label' || k === 'id' || k === 'role') domProps[k] = rest[k];
  }
  if (testID) domProps['data-testid'] = testID;
  return (
    <div ref={ref} style={css as React.CSSProperties} {...domProps}>
      {children as React.ReactNode}
    </div>
  );
});

const InTextContext = createContext(false);

export const Text = forwardRef<HTMLDivElement, Record<string, unknown>>(function Text(props, ref) {
  const inText = useContext(InTextContext);
  const { style, children, numberOfLines, testID } = props as Record<string, unknown>;
  const base: Record<string, unknown> = {
    boxSizing: 'border-box', fontSize: 14, lineHeight: 'normal', margin: 0, padding: 0,
    flexShrink: 0, minWidth: 0, fontFamily: 'inherit', textAlign: 'left',
  };
  if (numberOfLines) {
    base.minWidth = 0;
    if (Number(numberOfLines) === 1) {
      base.overflow = 'hidden';
      base.whiteSpace = 'nowrap';
      base.textOverflow = 'ellipsis';
    } else {
      base.display = '-webkit-box';
      base.overflow = 'hidden';
    }
  }
  const css = toCss(style, base) as Record<string, unknown>;
  if (numberOfLines && Number(numberOfLines) > 1) {
    css.WebkitLineClamp = Number(numberOfLines);
    css.WebkitBoxOrient = 'vertical';
  }
  if (typeof css.flexGrow === 'number' && css.flexGrow > 0) css.minWidth = 0;
  const Tag = inText ? 'span' : 'div';
  return (
    <Tag ref={ref as never} style={css as React.CSSProperties} data-testid={testID as string | undefined}>
      <InTextContext.Provider value={true}>{children as React.ReactNode}</InTextContext.Provider>
    </Tag>
  );
});

interface PressableStateCallback {
  pressed: boolean;
}

export const Pressable = forwardRef<HTMLDivElement, Record<string, unknown>>(function Pressable(props, ref) {
  const { style, children, onPress, disabled, onClick, testID, accessibilityLabel } = props as Record<string, unknown>;
  const [pressed, setPressed] = useState(false);
  const enabled = !disabled && typeof onPress === 'function';
  const resolvedStyle = typeof style === 'function' ? (style as (s: PressableStateCallback) => unknown)({ pressed }) : style;
  const base = { display: 'flex', flexDirection: 'column', boxSizing: 'border-box', position: 'relative', flexShrink: 0, minWidth: 0, minHeight: 0, userSelect: 'none', outline: 'none' };
  const css = toCss(resolvedStyle, base) as Record<string, unknown>;
  if (enabled) css.cursor = 'pointer';
  if (disabled) css.cursor = 'default';
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!enabled) return;
    (onClick as ((e: React.MouseEvent) => void) | undefined)?.(e);
    (onPress as (() => void) | undefined)?.();
  };
  const content = typeof children === 'function' ? (children as (s: PressableStateCallback) => React.ReactNode)({ pressed }) : (children as React.ReactNode);
  return (
    <div
      ref={ref}
      role={enabled ? 'button' : undefined}
      tabIndex={enabled ? 0 : undefined}
      aria-label={accessibilityLabel as string | undefined}
      data-testid={testID as string | undefined}
      style={css as React.CSSProperties}
      onClick={handleClick}
      onMouseDown={enabled ? () => setPressed(true) : undefined}
      onMouseUp={() => setPressed(false)}
      onMouseLeave={() => setPressed(false)}
      onTouchStart={enabled ? () => setPressed(true) : undefined}
      onTouchEnd={() => setPressed(false)}
      onKeyDown={enabled ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          (onPress as () => void)();
        }
      } : undefined}
    >
      {content}
    </div>
  );
});

export const TouchableOpacity = Pressable;

export type TextInput = HTMLInputElement;
export const TextInput = forwardRef<HTMLInputElement, Record<string, unknown>>(function TextInput(props, ref) {
  const {
    style, value, defaultValue, onChangeText, placeholder, placeholderTextColor, multiline,
    editable = true, maxLength, keyboardType, returnKeyType, onSubmitEditing, autoCapitalize,
    autoCorrect, textAlignVertical, secureTextEntry, onFocus, onBlur, numberOfLines: _nl,
  } = props as Record<string, unknown>;
  const base: Record<string, unknown> = {
    boxSizing: 'border-box', fontSize: 14, fontFamily: 'inherit', border: 'none', outline: 'none',
    backgroundColor: 'transparent', flexShrink: 0, minWidth: 0, width: '100%', color: 'inherit',
  };
  const css = toCss(style, base) as React.CSSProperties;
  const common: Record<string, unknown> = {
    ref,
    className: 'th-input',
    style: { ...css, ...(placeholderTextColor ? ({ '--ph-color': placeholderTextColor } as Record<string, string>) : {}) },
    value: value as string | undefined,
    defaultValue: defaultValue as string | undefined,
    placeholder: placeholder as string | undefined,
    readOnly: editable === false,
    maxLength: maxLength as number | undefined,
    autoCapitalize: (autoCapitalize as string) || 'sentences',
    autoCorrect: autoCorrect === false ? 'off' : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => (onChangeText as ((t: string) => void) | undefined)?.(e.target.value),
    onFocus: onFocus as React.FocusEventHandler,
    onBlur: onBlur as React.FocusEventHandler,
  };
  if (keyboardType === 'number-pad' || keyboardType === 'numeric' || keyboardType === 'number') common.inputMode = 'numeric';
  if (keyboardType === 'email-address') common.inputMode = 'email';
  if (returnKeyType) {
    const map: Record<string, string> = { go: 'go', send: 'send', search: 'search', done: 'done', next: 'next', default: 'enter' };
    common.enterKeyHint = map[String(returnKeyType)] ?? 'enter';
  }
  if (secureTextEntry) common.type = 'password';
  if (multiline) {
    return (
      <textarea
        {...(common as React.TextareaHTMLAttributes<HTMLTextAreaElement>)}
        rows={3}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && onSubmitEditing) {
            e.preventDefault();
            (onSubmitEditing as () => void)();
          }
        }}
      />
    );
  }
  return (
    <input
      {...(common as React.InputHTMLAttributes<HTMLInputElement>)}
      type={secureTextEntry ? 'password' : 'text'}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onSubmitEditing) {
          e.preventDefault();
          (onSubmitEditing as () => void)();
        }
      }}
    />
  );
});

interface RefreshProps {
  refreshing?: boolean;
  onRefresh?: () => void;
  tintColor?: string;
  colors?: string[];
}
export function RefreshControl(_props: RefreshProps): React.ReactElement | null {
  return null;
}

function renderMaybe(component: unknown): React.ReactNode {
  if (!component) return null;
  if (React.isValidElement(component)) return component;
  if (typeof component === 'function') return React.createElement(component as React.ComponentType);
  return component as React.ReactNode;
}

export const ScrollView = forwardRef<HTMLDivElement, Record<string, unknown>>(function ScrollView(props, ref) {
  const { style, contentContainerStyle, horizontal, children, onScroll, refreshControl } = props as Record<string, unknown>;
  const css = toCss(style, {
    display: 'flex', flexDirection: 'column', boxSizing: 'border-box', position: 'relative',
    minHeight: 0, minWidth: 0, flexShrink: 0, flex: 1,
    overflowX: horizontal ? 'auto' : 'hidden', overflowY: horizontal ? 'hidden' : 'auto',
  });
  const innerBase: Record<string, unknown> = horizontal
    ? { display: 'flex', flexDirection: 'row', boxSizing: 'border-box', alignItems: 'center' }
    : { display: 'flex', flexDirection: 'column', boxSizing: 'border-box', position: 'relative', minHeight: '100%' };
  if (horizontal) innerBase.flexDirection = 'row';
  const innerCss = toCss(contentContainerStyle, innerBase) as React.CSSProperties;
  if (horizontal) innerCss.flexDirection = 'row';
  const rc = React.isValidElement(refreshControl) ? (refreshControl as React.ReactElement<RefreshProps>).props : null;
  return (
    <div ref={ref} style={css} onScroll={onScroll as React.UIEventHandler<HTMLDivElement>}>
      {rc?.refreshing ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 8 }}>
          <ActivityIndicator color={rc.tintColor} />
        </div>
      ) : null}
      <div style={innerCss}>{children as React.ReactNode}</div>
    </div>
  );
});

export function ActivityIndicator({ size = 'small', color = '#818cf8' }: { size?: number | string; color?: string }) {
  const dim = typeof size === 'number' ? size : size === 'large' ? 28 : 18;
  return (
    <div
      style={{
        width: dim, height: dim, boxSizing: 'border-box', borderRadius: dim,
        border: '2px solid rgba(128,128,128,0.25)', borderTopColor: color,
        animation: 'th-spin 0.8s linear infinite', display: 'block', flexShrink: 0,
      }}
    />
  );
}

export function Switch({ value, onValueChange, disabled, trackColor, thumbColor }: {
  value?: boolean; onValueChange?: (v: boolean) => void; disabled?: boolean;
  trackColor?: { true?: string; false?: string }; thumbColor?: string;
}) {
  return (
    <div
      role="switch"
      aria-checked={!!value}
      onClick={() => { if (!disabled) onValueChange?.(!value); }}
      style={{
        width: 46, height: 26, borderRadius: 13, position: 'relative', boxSizing: 'border-box',
        backgroundColor: value ? (trackColor?.true ?? '#6366f1') : (trackColor?.false ?? '#cbd5e0'),
        opacity: disabled ? 0.5 : 1, cursor: disabled ? 'default' : 'pointer', flexShrink: 0, transition: 'background-color 0.15s',
      }}
    >
      <div style={{
        position: 'absolute', top: 2, left: value ? 18 : 2, width: 22, height: 22, borderRadius: 11,
        backgroundColor: thumbColor ?? '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.3)', transition: 'left 0.15s',
      }} />
    </div>
  );
}

export const Image = ({ source, style }: { source?: unknown; style?: unknown }) => {
  let src = '';
  if (typeof source === 'string') src = source;
  else if (source && typeof source === 'object' && 'uri' in (source as Record<string, unknown>)) src = String((source as Record<string, unknown>).uri);
  const css = toCss(style, { boxSizing: 'border-box', objectFit: 'cover', display: 'block' });
  return <img src={src} alt="" style={css} />;
};

export function Modal({ visible, transparent, onRequestClose, children }: {
  visible?: boolean; transparent?: boolean; animationType?: string; onRequestClose?: () => void; children?: React.ReactNode;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHost(document.getElementById('th-portal-root'));
  }, []);
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onRequestClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onRequestClose]);
  if (!visible || !host) return null;
  const node = (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 1000, pointerEvents: 'auto',
      backgroundColor: transparent ? 'rgba(0,0,0,0.5)' : undefined,
    }}>
      {children}
    </div>
  );
  return createPortal(node, host);
}

interface AlertButton { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void }
type AlertListener = (title: string, message: string, buttons: AlertButton[]) => void;
const alertListeners = new Set<AlertListener>();

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    const btns = buttons && buttons.length ? buttons : [{ text: '确定' }];
    for (const fn of alertListeners) fn(title, message ?? '', btns);
  },
};

export function AlertHost({ colors }: { colors: { card: string; text: string; textSecondary: string; primary: string; danger: string; border: string } }) {
  const [state, setState] = useState<{ title: string; message: string; buttons: AlertButton[] } | null>(null);
  useEffect(() => {
    const listener: AlertListener = (title, message, buttons) => setState({ title, message, buttons });
    alertListeners.add(listener);
    return () => { alertListeners.delete(listener); };
  }, []);
  if (!state) return null;
  const close = () => setState(null);
  return (
    <Modal visible={true} transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        <View style={{ width: '100%', maxWidth: 320, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, padding: 20 }}>
          {state.title ? <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{state.title}</Text> : null}
          {state.message ? <Text style={{ fontSize: 14, lineHeight: 21, marginTop: state.title ? 8 : 0, color: colors.textSecondary }}>{state.message}</Text> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
            {state.buttons.map((b, i) => (
              <Pressable
                key={i}
                onPress={() => { close(); b.onPress?.(); }}
                style={({ pressed }) => ({ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8, opacity: pressed ? 0.7 : 1 })}
              >
                <Text style={{
                  fontSize: 14, fontWeight: '600',
                  color: b.style === 'destructive' ? colors.danger : b.style === 'cancel' ? colors.textSecondary : colors.primary,
                }}>{b.text || '确定'}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function KeyboardAvoidingView({ style, children }: { style?: unknown; children?: React.ReactNode; behavior?: string; keyboardVerticalOffset?: number }) {
  return <View style={style}>{children}</View>;
}

export const Keyboard = { addListener: (_event: string, _cb: (e: { endCoordinates: { height: number } }) => void) => ({ remove: () => {} }) };

export const Dimensions = {
  get(_key: string) { return { width: window.innerWidth, height: window.innerHeight, scale: 1, fontScale: 1 }; },
  addEventListener(_type: string, cb: (e: { window: { width: number; height: number } }) => void) {
    const handler = () => cb({ window: { width: window.innerWidth, height: window.innerHeight } });
    window.addEventListener('resize', handler);
    return { remove: () => window.removeEventListener('resize', handler) };
  },
};

export const AppState = {
  currentState: 'active',
  addEventListener(type: string, cb: (state: string) => void) {
    if (type !== 'change') return { remove: () => {} };
    const handler = () => cb(document.hidden ? 'background' : 'active');
    document.addEventListener('visibilitychange', handler);
    return { remove: () => document.removeEventListener('visibilitychange', handler) };
  },
};

export const Linking = {
  async openURL(url: string): Promise<void> {
    try {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      if ((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
        await openUrl(url);
        return;
      }
    } catch {
      // fall through to browser open
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  },
};

export function useColorScheme(): 'light' | 'dark' {
  const [scheme, setScheme] = useState<'light' | 'dark'>(() =>
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setScheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return scheme;
}

class AnimatedValue implements AnimatedLike {
  __isAnimatedValue: true = true as const;
  value: number;
  private listeners = new Set<() => void>();
  constructor(initial: number) { this.value = initial; }
  setValue(v: number) {
    this.value = v;
    for (const fn of this.listeners) fn();
  }
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
}

const AnimatedView = forwardRef<HTMLDivElement, Record<string, unknown>>(function AnimatedView(props, ref) {
  const [, tick] = useState(0);
  const values = useMemo(() => Array.from(collectAnimatedValues(props.style)), [props.style]);
  useEffect(() => {
    const unsubs = values.map((v) => v.subscribe(() => tick((n) => n + 1)));
    return () => unsubs.forEach((u) => u());
  }, [values]);
  return <View ref={ref} {...props} />;
});

export const Animated = {
  Value: AnimatedValue,
  View: AnimatedView,
  timing(val: AnimatedValue, config: { toValue: number; duration?: number; useNativeDriver?: boolean }) {
    return {
      start(cb?: (r: { finished: boolean }) => void) {
        const from = val.value;
        const to = config.toValue;
        const duration = config.duration ?? 200;
        const start = performance.now();
        const step = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          val.setValue(from + (to - from) * t);
          if (t < 1) requestAnimationFrame(step);
          else cb?.({ finished: true });
        };
        requestAnimationFrame(step);
      },
    };
  },
};

export type FlatList<T = unknown> = FlatListHandle;
export interface FlatListHandle {
  scrollToIndex: (opts: { index: number; viewPosition?: number; animated?: boolean }) => void;
  scrollToOffset: (opts: { offset: number; animated?: boolean }) => void;
}

interface FlatListProps {
  data?: unknown[];
  renderItem?: (info: { item: unknown; index: number }) => React.ReactNode;
  keyExtractor?: (item: unknown, index: number) => string;
  contentContainerStyle?: unknown;
  style?: unknown;
  ListHeaderComponent?: unknown;
  ListEmptyComponent?: unknown;
  ListFooterComponent?: unknown;
  refreshControl?: React.ReactElement | null;
  onEndReached?: () => void;
  onEndReachedThreshold?: number;
  onScroll?: (e: React.UIEvent<HTMLDivElement>) => void;
  onScrollBeginDrag?: () => void;
  onViewableItemsChanged?: (info: { viewableItems: { item: unknown; index: number | null; isViewable: boolean }[] }) => void;
  viewabilityConfig?: { itemVisiblePercentThreshold?: number; minimumViewTime?: number };
  maintainVisibleContentPosition?: { minIndexForVisible?: number };
  onScrollToIndexFailed?: (info: { index: number; highestMeasuredFrameIndex: number; averageItemLength: number }) => void;
  keyboardShouldPersistTaps?: string;
  initialNumToRender?: number;
}

export const FlatList = forwardRef<FlatListHandle, FlatListProps>(function FlatList(props, ref) {
  const {
    data = [], renderItem, keyExtractor, contentContainerStyle, style, ListHeaderComponent, ListEmptyComponent,
    ListFooterComponent, refreshControl, onEndReached, onEndReachedThreshold = 0, onScroll, onScrollBeginDrag,
    onViewableItemsChanged, viewabilityConfig, maintainVisibleContentPosition, onScrollToIndexFailed,
  } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemEls = useRef<Map<number, HTMLDivElement>>(new Map());
  const lastTriggerKeyRef = useRef<string>('');
  const awayFromEndRef = useRef(false);
  const prevScrollRef = useRef({ firstKey: '', height: 0, top: 0 });
  const viewTimerRef = useRef<number | null>(null);
  const lastViewSigRef = useRef<string>('');

  useImperativeHandle(ref, () => ({
    scrollToIndex({ index, viewPosition = 0, animated = false }) {
      const container = containerRef.current;
      if (!container) return;
      const el = itemEls.current.get(index);
      if (!el) {
        onScrollToIndexFailed?.({ index, highestMeasuredFrameIndex: itemEls.current.size - 1, averageItemLength: 80 });
        return;
      }
      const top = el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
      const target = Math.max(0, top - container.clientHeight * (viewPosition ?? 0));
      container.scrollTo({ top: target, behavior: animated ? 'smooth' : 'auto' });
    },
    scrollToOffset({ offset, animated = false }) {
      containerRef.current?.scrollTo({ top: offset, behavior: animated ? 'smooth' : 'auto' });
    },
  }), [onScrollToIndexFailed]);

  const computeViewable = useCallback(() => {
    const container = containerRef.current;
    if (!container || !onViewableItemsChanged) return;
    const cRect = container.getBoundingClientRect();
    const visible: { item: unknown; index: number | null; isViewable: boolean }[] = [];
    const threshold = viewabilityConfig?.itemVisiblePercentThreshold ?? 50;
    for (const [idx, el] of itemEls.current.entries()) {
      const r = el.getBoundingClientRect();
      const overlap = Math.max(0, Math.min(r.bottom, cRect.bottom) - Math.max(r.top, cRect.top));
      if (r.height > 0 && (overlap / r.height) * 100 >= threshold) {
        visible.push({ item: data[idx], index: idx, isViewable: true });
      }
    }
    visible.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    const sig = visible.map((v) => v.index).join(',');
    if (sig === lastViewSigRef.current) return;
    lastViewSigRef.current = sig;
    if (viewTimerRef.current) window.clearTimeout(viewTimerRef.current);
    const minTime = viewabilityConfig?.minimumViewTime ?? 0;
    if (minTime <= 0) onViewableItemsChanged({ viewableItems: visible });
    else {
      viewTimerRef.current = window.setTimeout(() => onViewableItemsChanged({ viewableItems: visible }), minTime);
    }
  }, [data, onViewableItemsChanged, viewabilityConfig]);

  const checkEnd = useCallback(() => {
    const el = containerRef.current;
    if (!el || !onEndReached) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distance > el.clientHeight * (onEndReachedThreshold || 0) + 20) {
      awayFromEndRef.current = true;
      if (el.scrollTop > 20) lastTriggerKeyRef.current = '';
      return;
    }
    const firstKey = data.length && keyExtractor ? keyExtractor(data[0], 0) : '';
    const lastKey = data.length && keyExtractor ? keyExtractor(data[data.length - 1], data.length - 1) : '';
    const sig = `${data.length}:${firstKey}:${lastKey}`;
    if (lastTriggerKeyRef.current === sig) return;
    lastTriggerKeyRef.current = sig;
    awayFromEndRef.current = false;
    onEndReached();
  }, [data, keyExtractor, onEndReached, onEndReachedThreshold]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (maintainVisibleContentPosition) {
      const prevFirst = prevScrollRef.current.firstKey;
      const newFirst = data.length && keyExtractor ? keyExtractor(data[0], 0) : '';
      if (prevFirst && newFirst && prevFirst !== newFirst) {
        const heightDelta = el.scrollHeight - prevScrollRef.current.height;
        if (heightDelta > 0) el.scrollTop = prevScrollRef.current.top + heightDelta;
      }
    }
    prevScrollRef.current = {
      firstKey: data.length && keyExtractor ? keyExtractor(data[0], 0) : '',
      height: el.scrollHeight,
      top: el.scrollTop,
    };
    checkEnd();
    computeViewable();
  }, [data, checkEnd, computeViewable, keyExtractor, maintainVisibleContentPosition]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { checkEnd(); computeViewable(); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [checkEnd, computeViewable]);

  const css = toCss(style, {
    display: 'flex', flexDirection: 'column', boxSizing: 'border-box', position: 'relative',
    flexGrow: 1, flexShrink: 1, flexBasis: '0%', minHeight: 0, minWidth: 0, overflowY: 'auto', overflowX: 'hidden',
  }) as React.CSSProperties;
  const innerCss = toCss(contentContainerStyle, { boxSizing: 'border-box' }) as React.CSSProperties;
  const rc = React.isValidElement(refreshControl) ? (refreshControl as React.ReactElement<RefreshProps>).props : null;
  const dragRef = useRef(false);

  return (
    <div
      ref={containerRef}
      style={css}
      onScroll={(e) => {
        onScroll?.(e);
        checkEnd();
        computeViewable();
        if (containerRef.current) {
          prevScrollRef.current = {
            firstKey: prevScrollRef.current.firstKey,
            height: containerRef.current.scrollHeight,
            top: containerRef.current.scrollTop,
          };
        }
      }}
      onWheel={(e) => {
        onScrollBeginDrag?.();
        if (rc?.onRefresh && !rc.refreshing && containerRef.current && containerRef.current.scrollTop <= 0 && e.deltaY < 0) {
          if (dragRef.current) return;
          dragRef.current = true;
          rc.onRefresh();
          setTimeout(() => { dragRef.current = false; }, 1200);
        }
      }}
      onTouchStart={() => onScrollBeginDrag?.()}
      onMouseDown={() => onScrollBeginDrag?.()}
    >
      <div style={innerCss}>
        {renderMaybe(ListHeaderComponent)}
        {data.length === 0 ? renderMaybe(ListEmptyComponent) : data.map((item, index) => {
          const key = keyExtractor ? keyExtractor(item, index) : String(index);
          return (
            <div
              key={key}
              data-fl-index={index}
              ref={(node) => {
                if (node) itemEls.current.set(index, node);
                else itemEls.current.delete(index);
              }}
            >
              {renderItem?.({ item, index })}
            </div>
          );
        })}
        {renderMaybe(ListFooterComponent)}
      </div>
    </div>
  );
}) as unknown as (<T = unknown>(props: FlatListProps & { data?: T[]; renderItem?: (info: { item: T; index: number }) => React.ReactNode; keyExtractor?: (item: T, index: number) => string } & React.RefAttributes<FlatListHandle>) => React.ReactElement);
