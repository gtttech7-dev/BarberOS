import { retryAfterSeconds } from '../../shared/retry-after.ts';
import { clearOnDenied } from './query-cache.ts';
export class ApiError extends Error {
  status: number;
  code: string;
  retryAfter?: number;
  constructor(status: number, message: string, code = '', retryAfter?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}
export function isAbortError(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'name' in error && error.name === 'AbortError';
}
// Serialize credential operations in this tab and across tabs on secure contexts (Web Locks).
let pending: Promise<unknown> = Promise.resolve();
export function sessionLock<T>(operation: () => Promise<T>): Promise<T> {
  const run = () =>
    typeof navigator !== 'undefined' && navigator.locks
      ? navigator.locks.request('barberos-session-v2', operation)
      : operation();
  const next = pending.then(run, run);
  pending = next.catch(() => {});
  return next;
}
export async function api<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  // Credentials and editor requests must release the UI even when the network hangs.
  if (!signal && (path.startsWith('/auth/') || path === '/marketing/admin'))
    signal = AbortSignal.timeout(25000);
  let response: Response;
  try {
    response = await fetch('/api/v1' + path, {
      method: data === undefined ? 'GET' : 'POST',
      headers: { ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
      ...(signal ? { signal } : {}),
      cache: 'no-store',
      credentials: 'same-origin',
    });
  } catch (error) {
    if (signal?.reason?.name === 'TimeoutError')
      throw new ApiError(504, 'O servidor demorou para responder. Confira a conexão e tente novamente.');
    if (error instanceof TypeError && path.startsWith('/auth/'))
      throw new ApiError(503, 'Sem comunicação com o servidor. Confira a conexão e tente novamente.');
    if (error instanceof TypeError && !signal?.aborted)
      throw new ApiError(
        0,
        'A conexão foi interrompida. Confira se a operação foi registrada antes de tentar novamente.',
      );
    throw error;
  }
  // Read the error before invalidation aborts shared reads. If the body was
  // already cancelled, a known denial still takes precedence over cancellation.
  const privateRoute = !path.startsWith('/commands/public') && path !== '/legal/public';
  const denial = privateRoute && [401, 403, 428].includes(response.status);
  const result = await response.json().catch((error) => {
    if (!denial) {
      if (signal?.aborted) throw signal.reason ?? error;
      if (isAbortError(error)) throw error;
    }
    return null;
  });
  if (!response.ok) {
    const error = new ApiError(
      response.status,
      result?.error?.message ?? 'Não foi possível comunicar com o servidor.',
      result?.error?.code,
      retryAfterSeconds(response.headers.get('retry-after')),
    );
    if (denial) clearOnDenied(error);
    if (
      privateRoute &&
      !path.startsWith('/auth/') &&
      response.status === 401 &&
      typeof window !== 'undefined'
    )
      window.dispatchEvent(new Event('barberos-session-invalid'));
    if (response.status === 428 && typeof window !== 'undefined')
      window.dispatchEvent(new Event('barberos-legal-required'));
    throw error;
  }
  if (result === null) throw new ApiError(502, 'Resposta inesperada do servidor.');
  return result as T;
}
