import type { Setting } from '../grpc/types';

export interface DisplayPrefs {
  words: string[];
  foldThreads: boolean;
  foldPosts: boolean;
  dimRead: boolean;
  excludeCategoryIds: string[];
  excludeTagIds: string[];
}

export function parseWords(raw?: string): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value) && value.every((x) => typeof x === 'string')) return value;
    return [];
  } catch {
    return [];
  }
}

export function isValidWordsRaw(raw?: string): boolean {
  if (!raw) return true;
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) && value.every((x) => typeof x === 'string');
  } catch {
    return false;
  }
}

export function serializeWords(words: string[]): string {
  const cleaned = words.map((w) => w.trim()).filter(Boolean);
  return JSON.stringify(Array.from(new Set(cleaned)));
}

const ID_LIST_RE = /^\s*\[\s*(?:(?:0|[1-9]\d*)\s*(?:,\s*(?:0|[1-9]\d*)\s*)*)?\]\s*$/;

export function parseIdList(raw?: string): string[] {
  if (!raw) return [];
  if (!ID_LIST_RE.test(raw)) return [];
  return raw.match(/\d+/g) ?? [];
}

export function isValidIdListRaw(raw?: string): boolean {
  if (!raw) return true;
  return ID_LIST_RE.test(raw);
}

export function serializeIdList(ids: string[]): string {
  const cleaned = Array.from(new Set(ids.map((id) => String(id).trim()).filter((id) => /^\d+$/.test(id))));
  return `[${cleaned.join(',')}]`;
}

export function prefsFromSetting(setting?: Setting | null): DisplayPrefs {
  return {
    words: parseWords(setting?.filteredWords),
    foldThreads: setting?.hideBadThreads?.value === true,
    foldPosts: setting?.hideBadPosts?.value === true,
    dimRead: setting?.inactiveRead?.value === true,
    excludeCategoryIds: parseIdList(setting?.filteredCategoryIds),
    excludeTagIds: parseIdList(setting?.filteredTagIds),
  };
}
