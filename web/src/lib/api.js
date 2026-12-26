import { journeyApiError } from './journey.js';
/** Thin fetch wrapper: JSON in/out, auth header, typed errors, upload progress. */
const TOKEN_KEY = 'souqna.token';

export const tokenStore = {
  get() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } },
};

export const buyerTokenStore = {
  get() { try { return localStorage.getItem('souqna.buyer'); } catch { return null; } },
  set(t) { try { t ? localStorage.setItem('souqna.buyer', t) : localStorage.removeItem('souqna.buyer'); } catch { /* ignore */ } },
};

export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/**
 * Admin scope: while the platform admin manages a store, every `/owner/...` call is sent to
 * `/admin/stores/<slug>/as/...` with the admin key instead of an owner token.
 */
let adminScope = null;
export const setAdminScope = (scope) => { adminScope = scope; };
function route(path, headers) {
  if (adminScope && path.startsWith('/owner/')) return { path: `/admin/stores/${encodeURIComponent(adminScope.slug)}/as${path.slice(6)}`, headers: { ...headers, 'x-admin-key': adminScope.key(), 'x-admin-session': adminScope.session?.() || '' }, scoped: true };
  return { path, headers, scoped: false };
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

let onPasswordChangeRequired = () => {};
export const setPasswordChangeRequiredHandler = (fn) => { onPasswordChangeRequired = fn; };

/** Identical GETs fired at the same moment (several components asking for the same list) share one request. */
const inflight = new Map();
export function api(rawPath, opts = {}) {
  const { method = 'GET', signal } = opts;
  if (method !== 'GET' || opts.body) return apiRaw(rawPath, opts);
  const key = `${rawPath}|${tokenStore.get() || ''}|${buyerTokenStore.get() || ''}|${adminScope ? adminScope.slug : ''}`;
  let p = inflight.get(key);
  if (!p) {
    p = apiRaw(rawPath, { ...opts, signal: undefined }).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  if (!signal) return p;
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Aborted', 'AbortError'));
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    p.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/** A GET that fails because the server was restarting (deploy) or the signal blipped is tried again 2 more times before the visitor sees an error. Never for writes (an order must not be sent twice). */
const wait = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
});
// These POSTs only ASK (prices, delivery fee, availability): sending them twice changes nothing, so they get the same second chance as a GET.
// Never the order itself, sign-in, or anything that writes.
const READ_ONLY_POST = /^\/api\/(stores\/[^/]+\/quote|marketplace\/(delivery-fee|cart-check|final-sale|returning|check-area|try-options)|track\/batch|stylist\/smart-look)$/;
async function fetchRetry(url, init, method) {
  const canRetry = method === 'GET' || method === 'HEAD' || (method === 'POST' && READ_ONLY_POST.test(url));
  const delays = canRetry ? [700, 1800] : [];
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, init);
      if (i < delays.length && [502, 503, 504].includes(res.status)) { await wait(delays[i], init.signal); continue; }
      return res;
    } catch (e) {
      if (e.name === 'AbortError' || i >= delays.length) throw e;
      await wait(delays[i], init.signal);
    }
  }
}

async function apiRaw(rawPath, { method = 'GET', body, signal, headers: rawHeaders = {} } = {}) {
  const { path, headers, scoped } = route(rawPath, rawHeaders);
  const token = scoped ? null : tokenStore.get();
  let res;
  try {
    res = await fetchRetry(`/api${path}`, {
      method,
      signal,
      headers: {
        ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(buyerTokenStore.get() && !path.startsWith('/owner') && !path.startsWith('/admin') ? { 'x-buyer-token': buyerTokenStore.get() } : {}),
        ...headers,
      },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    }, method);
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    journeyApiError(method, rawPath, 0, 'network', '');
    throw new ApiError(0, 'network', 'Network error');
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) {
    const err = data?.error || {};
    // a request that left before the password changed (or before a new sign-in) comes back 401 with the OLD token: that is not a reason to sign out
    if (res.status === 401 && path.startsWith('/owner') && !scoped && token === tokenStore.get()) onUnauthorized();
    if (res.status === 403 && err.code === 'password_change_required') onPasswordChangeRequired();
    if (!(res.status === 401 || res.status === 403)) journeyApiError(method, rawPath, res.status, err.code || '', `${err.message || ''}${err.fields ? ` [${Object.entries(err.fields).slice(0, 4).map(([k, v]) => `${k}:${v}`).join(', ')}]` : ''}`);
    throw new ApiError(res.status, err.code || 'server_error', err.message || 'Request failed', err.fields);
  }
  return data;
}

/** Multipart upload with progress (fetch has no upload progress yet). */
export function upload(rawPath, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const { path, headers, scoped } = route(rawPath, {});
    xhr.open('POST', `/api${path}`);
    const token = scoped ? null : tokenStore.get();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new ApiError(xhr.status, data?.error?.code || 'server_error', data?.error?.message || 'Upload failed'));
    };
    xhr.onerror = () => reject(new ApiError(0, 'network', 'Network error'));
    xhr.send(formData);
  });
}
