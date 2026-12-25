import { Root, Type } from 'protobufjs/light';
import schema from './schema.json';

const root = Root.fromJSON(schema as unknown as Parameters<typeof Root.fromJSON>[0]);

const typeCache = new Map<string, Type>();

function getType(name: string): Type {
  let type = typeCache.get(name);
  if (!type) {
    type = root.lookupType(name);
    typeCache.set(name, type);
  }
  return type;
}

function stripEmpty(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripEmpty);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined || v === null) continue;
      out[k] = stripEmpty(v);
    }
    return out;
  }
  return value;
}

export function encodeMessage(name: string, value: Record<string, unknown>): Uint8Array {
  const type = getType(name);
  const msg = type.fromObject(stripEmpty(value) as Record<string, unknown>);
  const error = type.verify(msg);
  if (error) throw new Error(`invalid ${name}: ${error}`);
  return type.encode(msg).finish();
}

export function decodeMessage<T = Record<string, unknown>>(name: string, bytes: Uint8Array): T {
  const type = getType(name);
  const msg = type.decode(bytes);
  return type.toObject(msg, {
    longs: String,
    enums: Number,
    bytes: String,
    defaults: false,
    arrays: true,
    objects: true,
  }) as T;
}
