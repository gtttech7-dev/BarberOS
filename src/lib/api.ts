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
export function sessionLock<T>(operation: () => Promise<T>, logout = false): Promise<T> {
  // A frozen tab can hold a Web Lock past the lifetime of a fetch. Cancel
  // the queued request before falling back, so it can never execute twice.
  const deadline = AbortSignal.timeout(logout ? 1500 : 8000);
  const timeout = new ApiError(503, 'Outra aba está atualizando o acesso. Tente novamente.');
  let started = false;
  const start = () => {
    if (deadline.aborted) throw timeout;
    started = true;
    return operation();
  };
  const run = async () => {
    if (deadline.aborted) throw timeout;
    if (typeof navigator === 'undefined' || !navigator.locks) return start();
    try {
      return await navigator.locks.request('barberos-session-v2', { signal: deadline }, start);
    } catch (error) {
      if (!started && deadline.aborted) throw timeout;
      if (!started && error instanceof DOMException && error.name === 'SecurityError') return start();
      throw error;
    }
  };
  const next = pending.then(run, run);
  pending = next.catch(() => {});
  return new Promise<T>((resolve, reject) => {
    const expire = () => {
      if (!started) {
        if (logout) resolve(operation());
        else reject(timeout);
      }
    };
    deadline.addEventListener('abort', expire, { once: true });
    next.then(resolve, reject).finally(() => deadline.removeEventListener('abort', expire));
  });
}
let privateAccess = new AbortController();
export function cancelPrivateRequests() {
  const previous = privateAccess;
  privateAccess = new AbortController();
  previous.abort();
}
export function privateSignal() {
  return privateAccess.signal;
}
export async function api<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const privateRoute =
    !path.startsWith('/commands/public') &&
    path !== '/legal/public' &&
    !['/marketing/public', '/marketing/lead'].includes(path);
  const bound = privateRoute && !['/auth/logout', '/auth/login'].includes(path);
  const signals = signal ? [signal] : [];
  const lifetime = bound ? privateSignal() : undefined;
  // Never interrupt an already submitted command on a read cancellation.
  // A session change still invalidates its result before any caller can use it.
  if (lifetime && (!path.startsWith('/commands/') || signal)) signals.push(lifetime);
  if (path.startsWith('/auth/') || path === '/marketing/admin')
    signals.push(AbortSignal.timeout(25000));
  if (signals.length) signal = AbortSignal.any(signals);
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
      throw new ApiError(
        504,
        'O servidor demorou para responder. Confira a conexão e tente novamente.',
      );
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
  lifetime?.throwIfAborted();
  signal?.throwIfAborted();
  const denial = privateRoute && [401, 403, 428].includes(response.status);
  const result = await response.json().catch((error) => {
    if (!denial) {
      if (signal?.aborted) throw signal.reason ?? error;
      if (isAbortError(error)) throw error;
    }
    return null;
  });
  lifetime?.throwIfAborted();
  if (!denial) signal?.throwIfAborted();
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
      (response.status === 401 || error.code === 'SESSION_INVALID') &&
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
