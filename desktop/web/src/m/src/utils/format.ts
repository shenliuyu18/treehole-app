import type { Timestamp } from '../grpc/types';

export function tsToMs(ts?: Timestamp | null): number {
  if (!ts?.seconds) return 0;
  return Number(ts.seconds) * 1000 + Math.floor((ts.nanos ?? 0) / 1e6);
}

export function safeBigInt(value?: string | number | null): bigint {
  if (value === undefined || value === null || value === '') return 0n;
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

export function num(value?: string | number | null): number {
  if (value === undefined || value === null || value === '') return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Fish balance is a proto double; show at most 2 decimals, no trailing zeros. */
export function formatFish(value?: number | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '0';
  return String(Math.round(value * 100) / 100);
}

export function formatCount(value?: string | number | null): string {
  const n = num(value);
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}w`;
  return String(n);
}

/** Accepts either nanoseconds (backend lastReplyAt / lastUpdateAt) or milliseconds and returns ms. */
export function fieldTimeToMs(value?: string | number | null): number {
  if (value === undefined || value === null || value === '') return 0;
  try {
    const v = BigInt(value);
    const abs = v < 0n ? -v : v;
    return Number(abs >= 100000000000000n ? v / 1000000n : v);
  } catch {
    return 0;
  }
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Release-style short time: HH:mm today, MM-DD HH:mm this year, else YYYY-MM-DD HH:mm. */
export function formatShortTime(ms: number, now = Date.now()): string {
  if (!ms) return '';
  const d = new Date(ms);
  const n = new Date(now);
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  if (d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()) return hm;
  if (d.getFullYear() === n.getFullYear()) return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}`;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}`;
}

export function formatDateTime(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatRelative(ms: number, now = Date.now()): string {
  if (!ms) return '';
  const diff = now - ms;
  if (diff < 60_000) return '刚刚';
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return formatShortTime(ms, now);
}

export function formatThreadId(id?: string | number | null): string {
  return `#${String(id ?? 0).padStart(6, '0')}`;
}

export function modelId(entity?: { model?: { id?: string } } | null): string {
  return entity?.model?.id ? String(entity.model.id) : '';
}
