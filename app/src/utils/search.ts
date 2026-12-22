export interface ThreadJump {
  threadId: string;
  floor?: number;
}

const THREAD_HOSTS = new Set(['treehole.jovianix.com', 'treehole.space']);

function parseUrl(input: string): URL | null {
  let candidate = input;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    candidate = /^[^\s/]+\.[a-z]{2,}(?::\d+)?\//i.test(candidate) ? `https://${candidate}` : candidate;
  }
  try {
    return new URL(candidate, 'https://treehole.jovianix.com');
  } catch {
    return null;
  }
}

export function parseThreadJump(input: string): ThreadJump | null {
  const q = input.trim();
  if (!q) return null;

  const idMatch = /^#?(\d{1,6})$/.exec(q);
  if (idMatch) return { threadId: String(Number(idMatch[1])) };

  if (!/^https?:\/\//i.test(q) && !/^[^\s/]+\.[a-z]{2,}\//i.test(q) && !q.startsWith('/thread/')) return null;
  const url = parseUrl(q);
  if (!url || !THREAD_HOSTS.has(url.hostname)) return null;

  const pathMatch = /^\/thread\/(\d{1,20})$/.exec(url.pathname);
  if (!pathMatch) return null;
  const floorRaw = url.searchParams.get('floor');
  const floor = floorRaw && /^\d{1,20}$/.test(floorRaw) ? Number(floorRaw) : undefined;
  return {
    threadId: String(BigInt(pathMatch[1])),
    ...(floor !== undefined && Number.isSafeInteger(floor) ? { floor } : {}),
  };
}
