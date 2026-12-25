async function getItem(key: string): Promise<string | null> {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
async function setItem(key: string, value: string): Promise<void> {
  window.localStorage.setItem(key, value);
}
async function removeItem(key: string): Promise<void> {
  try { window.localStorage.removeItem(key); } catch { /* ignore */ }
}
async function multiGet(keys: string[]): Promise<[string, string | null][]> {
  return keys.map((k) => [k, window.localStorage.getItem(k)] as [string, string | null]);
}
async function multiSet(pairs: [string, string][]): Promise<void> {
  for (const [k, v] of pairs) window.localStorage.setItem(k, v);
}
async function multiRemove(keys: string[]): Promise<void> {
  for (const k of keys) window.localStorage.removeItem(k);
}
async function clear(): Promise<void> {
  try { window.localStorage.clear(); } catch { /* ignore */ }
}

export default { getItem, setItem, removeItem, multiGet, multiSet, multiRemove, clear };
