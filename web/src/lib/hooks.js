import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/* Tiny stale-while-revalidate cache: instant back-navigation, fresh data after. */
const cache = new Map();
export const invalidate = (prefix = '') => { for (const k of cache.keys()) if (k.startsWith(prefix)) cache.delete(k); };
export const primeCache = (key, data) => cache.set(key, data);
// Two components asking for the same address at the same moment (the home page and the stylist button both want /marketplace) share ONE request.
// The shared request is never aborted by one of them leaving; each caller just ignores the answer if it has already gone.
const inflight = new Map();
const shared = (path) => {
  let p = inflight.get(path);
  if (!p) { p = api(path).finally(() => inflight.delete(path)); inflight.set(path, p); }
  return p;
};

export function useApi(path, { enabled = true, keepPrevious = true } = {}) {
  const [state, setState] = useState(() => ({
    path,
    data: path ? cache.get(path) : undefined,
    error: null,
    loading: !!path && enabled && !cache.has(path),
  }));
  const [tick, setTick] = useState(0);
  const prev = useRef(state.data);

  if (state.path !== path) {
    const cached = path ? cache.get(path) : undefined;
    setState({
      path,
      data: cached !== undefined ? cached : (keepPrevious ? state.data : undefined),
      error: null,
      loading: !!path && enabled && cached === undefined,
    });
  }

  useEffect(() => {
    if (!path || !enabled) return undefined;
    const ctrl = new AbortController();
    const cached = cache.get(path);
    setState((s) => ({
      path,
      data: cached !== undefined ? cached : (keepPrevious && s.path === path ? s.data : undefined),
      error: null,
      loading: cached === undefined,
    }));
    shared(path)
      .then((data) => {
        if (ctrl.signal.aborted) { cache.set(path, data); return; }
        cache.set(path, data);
        prev.current = data;
        setState({ path, data, error: null, loading: false });
      })
      .catch((error) => {
        if (!ctrl.signal.aborted && error.name !== 'AbortError') {
          setState((s) => ({ ...s, path, error, loading: false }));
        }
      });
    return () => ctrl.abort();
  }, [path, enabled, tick, keepPrevious]);

  const reload = useCallback(() => { if (path) cache.delete(path); setTick((x) => x + 1); }, [path]);
  const mutate = useCallback((updater) => setState((s) => {
    const data = typeof updater === 'function' ? updater(s.data) : updater;
    if (path) cache.set(path, data);
    return { ...s, data };
  }), [path]);

  const isSamePath = state.path === path;
  const currentCached = path ? cache.get(path) : undefined;
  const data = isSamePath ? state.data : (currentCached !== undefined ? currentCached : (keepPrevious ? state.data : undefined));
  const loading = isSamePath ? state.loading : (!!path && enabled && currentCached === undefined);
  const error = isSamePath ? state.error : null;

  return { data, error, loading, reload, mutate, isRefreshing: loading && data !== undefined };
}

export function useMediaQuery(query) {
  const get = () => typeof window !== 'undefined' && window.matchMedia(query).matches;
  const [match, setMatch] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setMatch(mq.matches);
    fn();
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [query]);
  return match;
}

export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)');
export const useCanHover = () => useMediaQuery('(hover: hover) and (pointer: fine)');

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return v;
}

export function useLockBody(locked) {
  useEffect(() => {
    if (!locked) return undefined;
    const { overflow, paddingRight } = document.body.style;
    const sw = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (sw) document.body.style.paddingRight = `${sw}px`;
    return () => { document.body.style.overflow = overflow; document.body.style.paddingRight = paddingRight; };
  }, [locked]);
}

export function useLocalState(key, initial) {
  const [v, setV] = useState(() => {
    try {
      const s = localStorage.getItem(key);
      if (!s) return initial;
      const parsed = JSON.parse(s);
      // A stored object can be older/partial (another page saved fewer fields): keep every default key so readers never meet undefined.
      const plain = (x) => x && typeof x === 'object' && !Array.isArray(x);
      return plain(initial) ? (plain(parsed) ? { ...initial, ...parsed } : initial) : parsed;
    } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ } }, [key, v]);
  return [v, setV];
}

/** true while the shopper scrolls DOWN past `after` px (so a sticky header can slide away), false as soon as they scroll up or are near the top. */
export function useScrollingDown(after = 160) {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let last = window.scrollY; let ticking = false;
    const fn = () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY; const dy = y - last;
        if (y < after) setDown(false); else if (dy > 6) setDown(true); else if (dy < -6) setDown(false);
        if (Math.abs(dy) > 6) last = y; ticking = false;
      });
    };
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, [after]);
  return down;
}

export function useScrolled(offset = 8) {
  const [s, setS] = useState(false);
  useEffect(() => {
    const fn = () => setS(window.scrollY > offset);
    fn();
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, [offset]);
  return s;
}

/** Hides on scroll down, shows on scroll up — for sticky mobile headers. */
export function useScrollDirection() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let ticking = false;
    const fn = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        if (Math.abs(y - last) > 6) { setHidden(y > last && y > 120); last = y; }
        ticking = false;
      });
    };
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);
  return hidden;
}
