export interface TimestampLike {
  seconds?: string | number;
  nanos?: number;
}

/** protobuf Timestamp -> 毫秒 */
export function tsToMs(t?: TimestampLike | null): number {
  if (!t || t.seconds == null) return 0;
  return Number(t.seconds) * 1000;
}

/** 形如 lastReplyAt 的秒级字符串 -> 毫秒 */
export function fieldTimeToMs(v?: string | number | null): number {
  const n = Number(v);
  if (!n) return 0;
  return n > 1e12 ? n : n * 1000;
}

/** 时间展示：今天显示 HH:mm，否则 MM-DD */
export function fmtTime(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const pad = (n: number) => String(n).padStart(2, '0');
  if (sameDay) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 帖子号 #000024 */
export function formatThreadId(id?: string | number): string {
  const n = Number(id ?? 0);
  return `#${String(n).padStart(6, '0')}`;
}

/** 依据用户名生成稳定的头像颜色 */
const AVATAR_COLORS = ['#3fb35e', '#eab840', '#e06a6a', '#4c8dff', '#b06cf0', '#e8883d', '#38a89d'];
export function avatarColor(code?: string): string {
  const s = code || '匿名';
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function initialOf(code?: string): string {
  const s = (code || '匿').trim();
  return s ? s.slice(0, 1) : '匿';
}
