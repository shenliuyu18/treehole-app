// Per-thread reading position (highest floor seen), persisted locally so
// reopening a long thread resumes where the user left off instead of
// forcing a scroll from floor 1 every time.
export type ReadPositions = Record<string, string>;

const MAX_ENTRIES = 200;

export function parseReadPositions(raw: string | null | undefined): ReadPositions {
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw) as unknown;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    const out: ReadPositions = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (/^\d+$/.test(k) && typeof v === 'string' && /^\d+$/.test(v) && v !== '0') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function updateReadPosition(positions: ReadPositions, threadId: string, floor: string): ReadPositions {
  if (!/^\d+$/.test(threadId) || !/^\d+$/.test(floor) || floor === '0') return positions;
  const prev = positions[threadId];
  if (prev && BigInt(prev) >= BigInt(floor)) return positions;
  const next: ReadPositions = { ...positions, [threadId]: floor };
  const keys = Object.keys(next);
  if (keys.length > MAX_ENTRIES) {
    // Drop oldest-inserted entries (object key order) beyond the cap.
    for (const k of keys.slice(0, keys.length - MAX_ENTRIES)) delete next[k];
  }
  return next;
}

/** Floor to resume from, or '' when there is nothing worth resuming. */
export function resumeFloor(positions: ReadPositions, threadId: string): string {
  const floor = positions[threadId];
  if (!floor || !/^\d+$/.test(floor)) return '';
  return BigInt(floor) > 1n ? floor : '';
}
