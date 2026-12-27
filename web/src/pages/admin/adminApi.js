import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'bo.adminKey';
const SKEY = 'bo.adminSession';
// Kept on this device (not just this tab) so the installed admin app opens straight in. The session proof still expires on the server.
const store = {
  get(k) { try { return localStorage.getItem(k) || sessionStorage.getItem(k) || ''; } catch { return ''; } },
  set(k, v) { try { if (v) localStorage.setItem(k, v); else { localStorage.removeItem(k); sessionStorage.removeItem(k); } } catch { /* ignore */ } },
};
export const adminKey = {
  get() { return store.get(KEY); },
  set(v) { store.set(KEY, v); if (!v) store.set(SKEY, ''); },
};

export const adminSession = {
  get() { return store.get(SKEY); },
  set(v) { store.set(SKEY, v); },
};

export class AdminError extends Error {
  constructor(status, code, message, fields) { super(message); this.status = status; this.code = code; this.fields = fields; }
}

let onAuthFail = () => {};
export const setAdminAuthFail = (fn) => { onAuthFail = fn; };

export async function adminApi(path, { method = 'GET', body, signal, key, session } = {}) {
  let res;
  try {
    res = await fetch(`/api/admin${path}`, {
      method, signal,
      headers: { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), 'x-admin-key': key ?? adminKey.get(), 'x-admin-session': session ?? adminSession.get() },
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new AdminError(0, 'network', 'مفيش اتصال بالسيرفر');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data?.error || {};
    if (res.status === 401) onAuthFail();
    throw new AdminError(res.status, err.code || 'error', err.message || 'حصل خطأ', err.fields);
  }
  return data;
}

/** multipart upload (admin) */
export async function adminUpload(path, file) {
  const fd = new FormData(); fd.append('file', file);
  let res;
  try { res = await fetch(`/api/admin${path}`, { method: 'POST', headers: { 'x-admin-key': adminKey.get(), 'x-admin-session': adminSession.get() }, body: fd }); } catch { throw new AdminError(0, 'network', 'مفيش اتصال بالسيرفر'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = data?.error || {}; if (res.status === 401) onAuthFail(); throw new AdminError(res.status, err.code || 'error', err.message || 'حصل خطأ', err.fields); }
  return data;
}

/** multipart upload of many files with extra fields (admin) */
export async function adminUploadMany(path, files, fields = {}) {
  const fd = new FormData();
  for (const f of files) fd.append('files', f, f.name);
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  let res;
  try { res = await fetch(`/api/admin${path}`, { method: 'POST', headers: { 'x-admin-key': adminKey.get(), 'x-admin-session': adminSession.get() }, body: fd }); } catch { throw new AdminError(0, 'network', 'مفيش اتصال بالسيرفر'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = data?.error || {}; if (res.status === 401) onAuthFail(); throw new AdminError(res.status, err.code || 'error', err.message || 'حصل خطأ', err.fields); }
  return data;
}
/** an admin-only image as a blob URL (generated-image preview) */
export async function adminBlobUrl(path) {
  const res = await fetch(`/api/admin${path}`, { headers: { 'x-admin-key': adminKey.get(), 'x-admin-session': adminSession.get() } });
  if (!res.ok) throw new AdminError(res.status, 'error', 'تعذر تحميل المعاينة');
  return URL.createObjectURL(await res.blob());
}

/** GET with loading/error/reload and optional polling. */
export function useAdminApi(path, { every = 0 } = {}) {
  const [state, setState] = useState({ data: undefined, error: null, loading: Boolean(path) });
  const [tick, setTick] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    if (!path) {
      setState({ data: undefined, error: null, loading: false });
      return undefined;
    }
    const ctrl = new AbortController();
    if (first.current || path) setState((s) => ({ ...s, loading: s.data === undefined, error: null }));
    first.current = false;
    adminApi(path, { signal: ctrl.signal })
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => { if (error.name !== 'AbortError') setState((s) => ({ ...s, error, loading: false })); });
    return () => ctrl.abort();
  }, [path, tick]);
  useEffect(() => {
    if (!every || !path) return undefined;
    const id = setInterval(() => setTick((x) => x + 1), every);
    return () => clearInterval(id);
  }, [every, path]);
  const reload = useCallback(() => setTick((x) => x + 1), []);
  return { ...state, reload };
}

export const fmtMoney = (n) => `${new Intl.NumberFormat('ar-EG').format(Math.round(n || 0))} ج.م`;
export const fmtNum = (n) => new Intl.NumberFormat('ar-EG').format(Math.round(n || 0));
export const fmtDateTime = (s) => {
  if (!s) return '—';
  const d = new Date(`${String(s).replace(' ', 'T').replace(/Z$/, '')}Z`); // both «2026-12-27 10:00:00» and the full ISO form
  return d.toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};
export const ORDER_STATUS_AR = { pending: 'جديد', confirmed: 'متأكد', processing: 'جاهز / قيد التجهيز', shipped: 'في الطريق', delivered: 'تم التسليم', cancelled: 'ملغي' };
/** Departments are managed in admin → الأقسام. */
export function useAdminDepartments() {
  const { data, reload, loading } = useAdminApi('/departments');
  const list = data?.departments || [];
  const by = new Map(list.map((d) => [d.slug, d]));
  const label = (slug) => { const parts = []; for (let s = slug, i = 0; s && i < 4; s = by.get(s)?.parent, i++) parts.unshift(by.get(s)?.name_ar || s); return parts.join(' › '); };
  return { list, label, reload, loading };
}
export const waLink = (phone, text) => {
  const d = String(phone || '').replace(/\D/g, '');
  const n = d.startsWith('20') ? d : `2${d}`;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};
