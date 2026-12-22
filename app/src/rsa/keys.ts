export const RSA_KEYS_STORAGE_KEY = 'treehole_rsa_keys_v1';

export interface RsaKeyRecord {
  id: string;
  label: string;
  publicKey: string;
  privateKey: string;
  createdAt: string;
}

export function newKeyId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createKeyRecord(input: {
  label: string;
  publicKey: string;
  privateKey?: string;
  createdAt?: string;
  id?: string;
}): RsaKeyRecord {
  return {
    id: input.id ?? newKeyId(),
    label: input.label.trim() || '未命名密钥',
    publicKey: input.publicKey,
    privateKey: input.privateKey ?? '',
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

export function parseKeyRecords(raw: string | null | undefined): RsaKeyRecord[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is RsaKeyRecord => {
      if (!item || typeof item !== 'object') return false;
      const k = item as Record<string, unknown>;
      return (
        typeof k.id === 'string' &&
        typeof k.label === 'string' &&
        typeof k.publicKey === 'string' &&
        typeof k.privateKey === 'string' &&
        typeof k.createdAt === 'string'
      );
    });
  } catch {
    return [];
  }
}

export function serializeKeyRecords(records: RsaKeyRecord[]): string {
  return JSON.stringify(records);
}
