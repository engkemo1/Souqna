import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, tokenStore, setUnauthorizedHandler, setPasswordChangeRequiredHandler } from './api.js';
import { invalidate } from './hooks.js';
import { bioDisable } from './biometric.js';
import { keepStorage } from './pwa.js';

export const AuthContext = createContext(null);

/** Tell the server to forget this browser (alerts + sign-in cookie). Best effort: signing out never waits for the network. */
async function forgetThisBrowser(token) {
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  try {
    const reg = await navigator.serviceWorker?.getRegistration('/sw.js');
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) await fetch('/api/owner/push/unsubscribe', { method: 'POST', headers, body: JSON.stringify({ endpoint: sub.endpoint }), keepalive: true });
  } catch { /* no alerts on this browser */ }
  try { await fetch('/api/auth/logout', { method: 'POST', headers, body: '{}', keepalive: true }); } catch { /* offline: the cookie ends by itself */ }
}

export function AuthProvider({ children }) {
  // `offline`: there is a saved session but the server could not be reached, so it is neither signed in nor signed out.
  // `notice`: why the person is back on the sign-in page (session_expired, account_disabled, no_store).
  const [state, setState] = useState({ user: null, store: null, ready: !tokenStore.get(), mustChangePassword: false, offline: false, notice: '' });
  const lastRefreshedRef = useRef(Date.now());
  const userId = state.user?.id || null;

  const end = useCallback((notice = '') => {
    tokenStore.set(null);
    invalidate('/owner');
    setState({ user: null, store: null, ready: true, mustChangePassword: false, offline: false, notice });
  }, []);

  /** The person pressed «تسجيل خروج». */
  const logout = useCallback(() => {
    const token = tokenStore.get();
    if (token) forgetThisBrowser(token);
    bioDisable();
    end();
  }, [end]);

  const refreshSession = useCallback(async () => {
    const used = tokenStore.get();
    if (!used) return null;
    try {
      const { user, store, token } = await api('/auth/me');
      if (tokenStore.get() !== used) return null; // signed out, or the password changed, while this was on its way
      if (token) tokenStore.set(token);
      lastRefreshedRef.current = Date.now();
      keepStorage();
      setState((prev) => ({ ...prev, user, store, ready: true, offline: false, notice: '', mustChangePassword: !!user?.mustChangePassword }));
      return { user, store, token };
    } catch (e) {
      if (tokenStore.get() !== used) return null;
      if (e?.status === 401) end('session_expired');
      else if (e?.status === 403) end(e.code);
      else setState((prev) => ({ ...prev, ready: true, offline: !prev.user }));
      return null;
    }
  }, [end]);

  useEffect(() => {
    setUnauthorizedHandler(() => end('session_expired'));
    setPasswordChangeRequiredHandler(() => setState((s) => ({ ...s, mustChangePassword: true })));
    if (tokenStore.get()) refreshSession();
    // signing out (or in) in one tab applies to the others
    const onStorage = (e) => {
      if (e.key !== 'souqna.token') return;
      if (!e.newValue) end();
      else if (!e.oldValue) refreshSession();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [end, refreshSession]);

  // Keep the session fresh for as long as someone is signed in (also right after a sign-in, not only after a page load).
  useEffect(() => {
    if (!userId && !state.offline) return undefined;
    const interval = setInterval(refreshSession, state.offline ? 8000 : 30 * 60 * 1000);
    const onFocus = () => {
      if (document.visibilityState !== 'hidden' && (state.offline || Date.now() - lastRefreshedRef.current >= 5 * 60 * 1000)) refreshSession();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [userId, state.offline, refreshSession]);

  const login = useCallback(async (email, password) => {
    const r = await api('/auth/login', { method: 'POST', body: { email, password } });
    tokenStore.set(r.token);
    lastRefreshedRef.current = Date.now();
    invalidate('/owner'); // nothing of the account that was open before
    setState({ user: r.user, store: r.store, ready: true, mustChangePassword: !!r.user?.mustChangePassword, offline: false, notice: '' });
    return r;
  }, []);

  const register = useCallback(async (body) => {
    const r = await api('/auth/register', { method: 'POST', body });
    tokenStore.set(r.token);
    lastRefreshedRef.current = Date.now();
    setState({ user: r.user, store: r.store, ready: true, mustChangePassword: false, offline: false, notice: '' });
    return r;
  }, []);

  const changePassword = useCallback(async ({ current, password }) => {
    const r = await api('/auth/change-password', { method: 'POST', body: { current, password } });
    if (r.token) tokenStore.set(r.token);
    setState((s) => ({
      ...s,
      mustChangePassword: false,
      user: s.user ? { ...s.user, mustChangePassword: false } : s.user,
    }));
    return r;
  }, []);

  /** Every phone and browser is signed out, this one included. */
  const logoutEverywhere = useCallback(async () => {
    await api('/auth/logout-all', { method: 'POST', body: {} });
    bioDisable();
    end();
  }, [end]);

  const setStore = useCallback((store) => setState((s) => ({ ...s, store })), []);

  const value = useMemo(
    () => ({ ...state, login, logout, register, changePassword, refreshSession, logoutEverywhere, setStore }),
    [state, login, logout, register, changePassword, refreshSession, logoutEverywhere, setStore]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
