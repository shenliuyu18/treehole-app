import { createClient, type CallOptions, type TreeHoleClient } from '../grpc/client';
import { ApiError } from '../grpc/transport';

export const api: TreeHoleClient = createClient();

export function authOpts(token: string | null | undefined, signal?: AbortSignal): CallOptions {
  return token ? { token, signal } : { signal };
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return '操作失败';
}

// Server reports "already checked in today" as gRPC UNKNOWN / ALREADY_EXISTS / FAILED_PRECONDITION
// on an HTTP 200 response; the web client treats those codes as a successful check-in.
export function isAlreadyCheckedInError(err: unknown): boolean {
  return err instanceof ApiError && (err.code === 2 || err.code === 6 || err.code === 9);
}
