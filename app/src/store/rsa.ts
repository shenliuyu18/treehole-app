import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { parseKeyRecords, serializeKeyRecords, type RsaKeyRecord } from '../rsa/keys';
import { RSA_KEYS_STORAGE_KEY } from '../rsa/keys';

interface RsaState {
  keys: RsaKeyRecord[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addKey: (record: RsaKeyRecord) => Promise<void>;
  removeKey: (id: string) => Promise<void>;
}

export const useRsaKeys = create<RsaState>((set, get) => ({
  keys: [],
  hydrated: false,
  async hydrate() {
    try {
      const raw = await AsyncStorage.getItem(RSA_KEYS_STORAGE_KEY);
      set({ keys: parseKeyRecords(raw), hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
  async addKey(record: RsaKeyRecord) {
    const next = [...get().keys, record];
    set({ keys: next });
    try {
      await AsyncStorage.setItem(RSA_KEYS_STORAGE_KEY, serializeKeyRecords(next));
    } catch {
      // ignore persistence failure
    }
  },
  async removeKey(id: string) {
    const next = get().keys.filter((k) => k.id !== id);
    set({ keys: next });
    try {
      await AsyncStorage.setItem(RSA_KEYS_STORAGE_KEY, serializeKeyRecords(next));
    } catch {
      // ignore persistence failure
    }
  },
}));
