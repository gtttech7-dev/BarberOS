import { clearPosDraft } from '../../lib/pos-draft';
import { authorizeLocalCache, lockLocalCache, purgePrivateCache } from '../../lib/smart-local-storage';
import { sessionCheckDue, setPerformanceMode } from '../../lib/cache-policy';
import { clearPrivateDrafts } from '../../lib/onboarding-draft';
import { setQueryScope } from '../../lib/query-cache';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import type { Context, LoginResult } from '../../../shared/contracts';
import { api, ApiError, sessionLock } from '../../lib/api';
import { Brand, Button, Alert } from '../../components/ui';
interface Session {
  context: Context;
}
interface Auth {
  session: Session | null;
  login: (email: string, password: string) => Promise<Context>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  clear: () => void;
  notice: string;
}
const AuthContext = createContext<Auth | null>(null);
const pendingKey = 'barberos:logout-pending';
function pendingLogout() {
  try {
    return localStorage.getItem(pendingKey) === '1';
  } catch {
    return false;
  }
}
function markLogout(pending: boolean) {
  try {
    if (pending) localStorage.setItem(pendingKey, '1');
    else localStorage.removeItem(pendingKey);
  } catch {
    /* storage unavailable */
  }
}
const changeKey = 'barberos:auth-change';
type Change = 'signed-in' | 'signed-out' | 'logout-pending';
function lastChange() {
  try {
    return localStorage.getItem(changeKey);
  } catch {
    return null;
  }
}
type State = 'checking' | 'ready' | 'unavailable' | 'logoutPending';
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [state, setState] = useState<State>('checking'),
    [notice, setNotice] = useState('');
  const channel = useRef<BroadcastChannel | null>(null),
    signedOut = useRef(false),
    authEpoch = useRef(0);
  const refreshInFlight = useRef<Promise<void> | null>(null),
    lastAttempt = useRef(0),
    mounted = useRef(false);
  const seen = useRef(lastChange()),
    leaving = useRef<Promise<void> | null>(null);
  const announce = useCallback((event: Change) => {
    const value = event + '|' + crypto.randomUUID();
    try {
      localStorage.setItem(changeKey, value);
      seen.current = value;
      channel.current?.postMessage(value);
    } catch {
      channel.current?.postMessage(event);
    }
  }, []);
  const refresh = useCallback(() => {
    if (refreshInFlight.current) return refreshInFlight.current;
    lastAttempt.current = Date.now();
    const intention = authEpoch.current;
    const current = () =>
      mounted.current && intention === authEpoch.current && !signedOut.current && !pendingLogout();
    const request = sessionLock(async () => {
      if (!current()) return;
      try {
        const r = await api<LoginResult>('/auth/session', {});
        if (!current()) return;
        clearPrivateDrafts();
        setPerformanceMode(r.context.performanceMode);
        await authorizeLocalCache(r.localCache, r.context.user.id);
        if (!current()) {
          lockLocalCache();
          return;
        }
        setQueryScope(JSON.stringify(r.context));
        setSession({ context: r.context });
        setState('ready');
        setNotice('');
      } catch (e) {
        if (!current()) return;
        lockLocalCache();
        setQueryScope('');
        setSession(null);
        if (e instanceof ApiError && [401, 403].includes(e.status)) {
          clearPosDraft();
          void purgePrivateCache();
          signedOut.current = true;
          clearPrivateDrafts();
          setState('ready');
          if (e.status === 403) setNotice(e.message);
        } else {
          setState('unavailable');
          setNotice(
            e instanceof ApiError &&
              ['CONFIGURATION', 'UPSTREAM', 'DATABASE_VERSION', 'ADMIN_CONFIG'].includes(e.code)
              ? `${e.message} (${e.code}) Sua sessão não foi apagada.`
              : 'Não foi possível validar o acesso. Sua sessão não foi apagada.',
          );
        }
      }
    });
    refreshInFlight.current = request;
    return request.finally(() => {
      if (refreshInFlight.current === request) refreshInFlight.current = null;
    });
  }, []);
  const clear = useCallback(() => {
    clearPosDraft();
    authEpoch.current++;
    lockLocalCache(true);
    void purgePrivateCache();
    clearPrivateDrafts();
    markLogout(false);
    signedOut.current = true;
    setQueryScope('');
    setSession(null);
    setState('ready');
    announce('signed-out');
  }, [announce]);
  async function login(email: string, password: string) {
    clearPosDraft();
    const intention = ++authEpoch.current;
    return sessionLock(async () => {
      if (intention !== authEpoch.current || pendingLogout())
        throw new ApiError(409, 'A tentativa de acesso foi interrompida. Entre novamente.');
      const r = await api<LoginResult>('/auth/login', { email, password });
      const interrupted = async (): Promise<never> => {
        // A delayed login must not overwrite a newer logout from another tab. Its
        // cookies may just have been issued, so revoke them inside the existing lock.
        signedOut.current = true;
        markLogout(true);
        lockLocalCache(true);
        void purgePrivateCache();
        setQueryScope('');
        setSession(null);
        setState('logoutPending');
        announce('logout-pending');
        try {
          await api('/auth/logout', {});
          clear();
        } catch {
          /* pending flag requires retry before another session is opened. */
        }
        throw new ApiError(
          409,
          'A tentativa de acesso foi interrompida por uma alteração de sessão. Entre novamente.',
        );
      };
      if (!mounted.current || intention !== authEpoch.current || pendingLogout()) return interrupted();
      markLogout(false);
      signedOut.current = false;
      lastAttempt.current = Date.now();
      setNotice('');
      clearPrivateDrafts();
      setPerformanceMode(r.context.performanceMode);
      await authorizeLocalCache(r.localCache, r.context.user.id);
      if (!mounted.current || intention !== authEpoch.current || signedOut.current || pendingLogout())
        return interrupted();
      setQueryScope(JSON.stringify(r.context));
      setSession({ context: r.context });
      setState('ready');
      announce('signed-in');
      return r.context;
    });
  }
  const logout = useCallback(async () => {
    if (leaving.current) return leaving.current;
    clearPosDraft();
    authEpoch.current++;
    lockLocalCache(true);
    void purgePrivateCache();
    clearPrivateDrafts();
    signedOut.current = true;
    markLogout(true);
    setQueryScope('');
    setSession(null);
    setState('logoutPending');
    announce('logout-pending');
    const work = sessionLock(async () => {
      if (!pendingLogout() && lastChange()?.startsWith('signed-in|')) return;
      try {
        await api('/auth/logout', {});
        setNotice('');
        clear();
      } catch (e) {
        if (e instanceof ApiError && e.code === 'LOGOUT_REVOCATION') {
          clear();
          setNotice(e.message);
        } else {
          lockLocalCache();
          setQueryScope('');
          setSession(null);
          setState('logoutPending');
          setNotice(
            'Não foi possível comunicar com o servidor para encerrar a sessão. Tente novamente quando houver conexão.',
          );
        }
      }
    });
    leaving.current = work;
    try {
      await work;
    } finally {
      leaving.current = null;
    }
  }, [clear, announce]);
  useEffect(() => {
    mounted.current = true;
    clearPrivateDrafts();
    const scheduled = (reason: 'interval' | 'focus' | 'online') => {
      if (document.visibilityState === 'hidden' || navigator.onLine === false) return;
      if (pendingLogout()) {
        if (!refreshInFlight.current) void logout();
        return;
      }
      if (sessionCheckDue(Date.now(), lastAttempt.current, reason, true, true, signedOut.current))
        void refresh();
    };
    const reconcile = (signal: string | null) => {
      if (!signal || signal === seen.current) return;
      if (signal.includes('|')) {
        if (lastChange() !== signal) return;
        seen.current = signal;
      }
      const event = signal.split('|')[0];
      if (!['signed-in', 'signed-out', 'logout-pending'].includes(event ?? '')) return;
      clearPosDraft();
      authEpoch.current++;
      lockLocalCache();
      clearPrivateDrafts();
      setQueryScope('');
      setSession(null);
      setNotice('');
      signedOut.current = event !== 'signed-in';
      if (event === 'signed-out') {
        void purgePrivateCache();
        setState('ready');
        return;
      }
      if (event === 'logout-pending' || pendingLogout()) {
        setState('logoutPending');
        return;
      }
      setState('checking');
      const previous = refreshInFlight.current;
      if (previous)
        void previous.finally(() => {
          if (mounted.current && !signedOut.current) void refresh();
        });
      else void refresh();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === changeKey) reconcile(e.newValue);
    };
    const onFocus = () => {
        reconcile(lastChange());
        scheduled('focus');
      },
      onOnline = () => scheduled('online');
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onFocus);
    const onUnauthorized = () => {
      if (signedOut.current || pendingLogout() || refreshInFlight.current) return;
      lockLocalCache();
      setQueryScope('');
      setSession(null);
      setState('checking');
      void refresh();
    };
    if (pendingLogout()) void logout();
    else void refresh();
    document.addEventListener('visibilitychange', onFocus);
    const interval = window.setInterval(() => scheduled('interval'), 30_000);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('barberos-session-invalid', onUnauthorized);
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('barberos-session-events');
      channel.current = bc;
      bc.onmessage = (e) => {
        if (typeof e.data === 'string') reconcile(e.data);
      };
    }
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onFocus);
      mounted.current = false;
      lockLocalCache();
      setPerformanceMode();
      setQueryScope('');
      document.removeEventListener('visibilitychange', onFocus);
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('barberos-session-invalid', onUnauthorized);
      channel.current?.close();
      channel.current = null;
    };
  }, [refresh, logout]);
  return (
    <AuthContext.Provider value={{ session, login, logout, refresh, clear, notice }}>
      {state === 'ready' ? (
        children
      ) : (
        <main className="state-page">
          <Brand />
          <h1>
            {state === 'checking'
              ? 'Verificando sessão'
              : state === 'logoutPending'
                ? 'Encerrando sessão'
                : 'Acesso temporariamente indisponível'}
          </h1>
          {notice && <Alert>{notice}</Alert>}
          {state === 'checking' ? (
            <p role="status">Aguarde a validação segura do acesso.</p>
          ) : (
            <Button onClick={() => void (state === 'logoutPending' ? logout() : refresh())}>
              Tentar novamente
            </Button>
          )}
        </main>
      )}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider ausente');
  return value;
}
