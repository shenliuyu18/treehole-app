import JSEncrypt from 'jsencrypt';

const PEM_BLOCK_RE = /-----BEGIN (?:RSA )?(?:PUBLIC|PRIVATE) KEY-----[\s\S]*?-----END (?:RSA )?(?:PUBLIC|PRIVATE) KEY-----/g;
const BASE64_RE = /^[A-Za-z0-9+/=]+$/;
export const CIPHER_CANDIDATE_MIN_LEN = 120;

export function normalizePem(input: string, kind: 'PUBLIC' | 'PRIVATE'): string | null {
  const trimmed = (input ?? '').trim();
  if (!trimmed) return null;
  if (/-----BEGIN (?:RSA )?(?:PUBLIC|PRIVATE) KEY-----/.test(trimmed)) {
    const match = trimmed.match(PEM_BLOCK_RE);
    return match ? match[0].trim() : null;
  }
  const compact = trimmed.replace(/\s+/g, '');
  if (!compact || !BASE64_RE.test(compact)) return null;
  const label = kind === 'PUBLIC' ? 'PUBLIC KEY' : 'RSA PRIVATE KEY';
  const body = (compact.match(/.{1,64}/g) ?? []).join('\n');
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----`;
}

export function generateKeyPair(bits = 2048): { publicKey: string; privateKey: string } {
  const encryptor = new JSEncrypt({ default_key_size: String(bits) });
  const publicKey = String(encryptor.getPublicKey() ?? '');
  const privateKey = String(encryptor.getPrivateKey() ?? '');
  if (!publicKey.includes('BEGIN PUBLIC KEY') || !privateKey.includes('PRIVATE KEY')) {
    throw new Error('密钥生成失败');
  }
  return { publicKey, privateKey };
}

export function publicKeyFromPrivate(privatePem: string): string | null {
  const pem = normalizePem(privatePem, 'PRIVATE');
  if (!pem) return null;
  try {
    const encryptor = new JSEncrypt();
    encryptor.setPrivateKey(pem);
    const publicKey = String(encryptor.getPublicKey() ?? '');
    return publicKey.includes('BEGIN PUBLIC KEY') ? publicKey : null;
  } catch {
    return null;
  }
}

export function encryptWithPublicKey(publicPem: string, plaintext: string): string {
  const pem = normalizePem(publicPem, 'PUBLIC');
  if (!pem) throw new Error('未识别到有效的 RSA 公钥。');
  if (!plaintext) throw new Error('请输入要加密的明文。');
  const encryptor = new JSEncrypt();
  encryptor.setPublicKey(pem);
  const cipher = encryptor.encrypt(plaintext);
  if (typeof cipher !== 'string' || !cipher) {
    throw new Error('加密失败，请检查公钥格式或明文长度。');
  }
  return cipher;
}

export function decryptWithPrivateKey(privatePem: string, cipherBase64: string): string | null {
  const pem = normalizePem(privatePem, 'PRIVATE');
  const compact = (cipherBase64 ?? '').replace(/\s+/g, '');
  if (!pem || !compact) return null;
  try {
    const encryptor = new JSEncrypt();
    encryptor.setPrivateKey(pem);
    const plain = encryptor.decrypt(compact);
    return typeof plain === 'string' ? plain : null;
  } catch {
    return null;
  }
}

export function findPemBlocks(text: string): string[] {
  const matches = (text ?? '').match(PEM_BLOCK_RE) ?? [];
  return Array.from(new Set(matches.map((m) => m.trim())));
}

export function findPublicKeyBlocks(text: string): string[] {
  return findPemBlocks(text).filter((block) => block.includes('PUBLIC KEY'));
}

export function findCipherCandidates(text: string): string[] {
  const stripped = (text ?? '').replace(PEM_BLOCK_RE, '\n');
  const matches = stripped.match(/[A-Za-z0-9+/=]{120,}/g) ?? [];
  return Array.from(new Set(matches));
}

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

export function loadKeyRecords(): RsaKeyRecord[] {
  try {
    return parseKeyRecords(localStorage.getItem(RSA_KEYS_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveKeyRecords(records: RsaKeyRecord[]): void {
  try {
    localStorage.setItem(RSA_KEYS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore persistence failure
  }
}

export interface RsaHintParams {
  cipher?: string;
  publicKey?: string;
}

export function contentRsaHint(content?: string): RsaHintParams | null {
  const ciphers = findCipherCandidates(content || '');
  const publicKeys = findPublicKeyBlocks(content || '');
  if (ciphers.length === 0 && publicKeys.length === 0) return null;
  return { cipher: ciphers[0], publicKey: publicKeys[0] };
}
