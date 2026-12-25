// Per-thread reading position, persisted locally so reopening a long thread
// resumes where the user left off instead of forcing a scroll from floor 1.
//
// The stored floor is an *anchor*: the topmost floor on screen when the user
// settled there. Anchoring to the top of the viewport (rather than the
// highest floor that flashed past) means resuming re-shows the screenful the
// user was actually reading, and a fast fling to the bottom does not mark
// everything in between as read. Positions only move forward, so re-reading
// earlier floors never loses progress.
//
// `order` tracks recency explicitly (least recent first) because JS orders
// integer-like object keys numerically, not by insertion — thread ids are
// numeric, so key order cannot be used for eviction.
export interface ReadPositions {
  floors: Record<string, string>;
  order: string[];
}

const MAX_ENTRIES = 200;

export const EMPTY_READ_POSITIONS: ReadPositions = { floors: {}, order: [] };

function isFloor(v: unknown): v is string {
  return typeof v === 'string' && /^\d+$/.test(v) && v !== '0';
}

function isThreadId(v: unknown): v is string {
  return typeof v === 'string' && /^\d+$/.test(v);
}

export function parseReadPositions(raw: string | null | undefined): ReadPositions {
  if (!raw) return EMPTY_READ_POSITIONS;
  try {
    const obj = JSON.parse(raw) as unknown;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return EMPTY_READ_POSITIONS;
    const rec = obj as Record<string, unknown>;
    // Current format: { floors, order }. Legacy format: flat id -> floor map.
    const rawFloors =
      rec.floors && typeof rec.floors === 'object' && !Array.isArray(rec.floors)
        ? (rec.floors as Record<string, unknown>)
        : rec;
    const floors: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawFloors)) {
      if (isThreadId(k) && isFloor(v)) floors[k] = v;
    }
    const seen = new Set<string>();
    const order: string[] = [];
    if (Array.isArray(rec.order)) {
      for (const id of rec.order) {
        if (isThreadId(id) && floors[id] && !seen.has(id)) {
          seen.add(id);
          order.push(id);
        }
      }
    }
    for (const id of Object.keys(floors)) {
      if (!seen.has(id)) order.push(id);
    }
    return { floors, order: order.slice(-MAX_ENTRIES) };
  } catch {
    return EMPTY_READ_POSITIONS;
  }
}

export function serializeReadPositions(positions: ReadPositions): string {
  return JSON.stringify(positions);
}

export function updateReadPosition(positions: ReadPositions, threadId: string, floor: string): ReadPositions {
  if (!isThreadId(threadId) || !isFloor(floor)) return positions;
  const prev = positions.floors[threadId];
  if (prev && BigInt(prev) >= BigInt(floor)) return positions;
  const floors = { ...positions.floors, [threadId]: floor };
  const order = positions.order.filter((id) => id !== threadId);
  order.push(threadId);
  while (order.length > MAX_ENTRIES) {
    const evicted = order.shift();
    if (evicted) delete floors[evicted];
  }
  return { floors, order };
}

/** Floor to resume from, or '' when there is nothing worth resuming. */
export function resumeFloor(positions: ReadPositions, threadId: string): string {
  const floor = positions.floors[threadId];
  if (!isFloor(floor)) return '';
  return BigInt(floor) > 1n ? floor : '';
}

/**
 * Anchor floor for a set of currently viewable floors: the smallest one,
 * i.e. the top of the screen the user settled on. '' when none are valid.
 */
export function anchorFloor(viewableFloors: readonly (string | undefined)[]): string {
  let best = '';
  for (const f of viewableFloors) {
    if (!isFloor(f)) continue;
    if (!best || BigInt(f) < BigInt(best)) best = f;
  }
  return best;
}

/**
 * Approximate number of floors after the resume anchor, from the thread's
 * reply count. Floor numbers can have gaps (deleted posts), so this is a
 * hint for the resume banner, not an exact count. 0 when unknown/caught up.
 */
export function floorsAfter(resumed: string, replyCount: string | undefined): number {
  if (!isFloor(resumed) || !replyCount || !/^\d+$/.test(replyCount)) return 0;
  const diff = BigInt(replyCount) - BigInt(resumed);
  return diff > 0n ? Number(diff) : 0;
}
