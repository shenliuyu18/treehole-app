export async function openAuthSessionAsync(authUrl: string, redirectUrl: string): Promise<{ type: 'success' | 'cancel'; url?: string }> {
  const isTauri = typeof window !== 'undefined' && !!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  if (!isTauri) {
    window.open(authUrl, '_blank', 'noopener,noreferrer');
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve({ type: 'cancel' }), 120000);
      void t;
    });
  }

  const { openUrl } = await import('@tauri-apps/plugin-opener');
  const { onOpenUrl } = await import('@tauri-apps/plugin-deep-link');
  const scheme = redirectUrl.split(':')[0];

  let unlisten: (() => void) | undefined;
  let settled = false;

  const result = await new Promise<{ type: 'success' | 'cancel'; url?: string }>((resolve) => {
    const finish = (r: { type: 'success' | 'cancel'; url?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unlisten?.();
      resolve(r);
    };
    const timer = setTimeout(() => finish({ type: 'cancel' }), 240000);

    onOpenUrl((urls) => {
      const hit = urls.find((u) => u.startsWith(`${scheme}:`) || u.includes('code='));
      if (hit) finish({ type: 'success', url: hit });
    }).then((off) => {
      if (settled) off();
      else unlisten = off;
    }).catch(() => undefined);

    openUrl(authUrl).catch(() => finish({ type: 'cancel' }));
  });

  return result;
}

export async function maybeCompleteAuthSession(): Promise<void> {}
