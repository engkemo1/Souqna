import { useEffect, useState } from 'react';
import { api } from './api.js';
import { getRecentOrders } from './recentOrders.js';

/** Orders from this device that are still on their way (no account: private tokens kept in the browser). One shared fetch per page load. */
let cached = null; // { at, list }
let inflight = null;
const FINAL = ['delivered', 'cancelled'];

function load() {
  const tokens = getRecentOrders().slice(0, 12).map((o) => o.token);
  if (!tokens.length) return Promise.resolve([]);
  if (cached && Date.now() - cached.at < 60e3) return Promise.resolve(cached.list);
  if (!inflight) {
    inflight = api('/track/batch', { method: 'POST', body: { tokens } })
      .then((r) => { cached = { at: Date.now(), list: r.orders || [] }; return cached.list; })
      .catch(() => [])
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export function useActiveOrders() {
  const [list, setList] = useState(null);
  useEffect(() => {
    let alive = true;
    if (!getRecentOrders().length) { setList([]); return undefined; }
    load().then((l) => { if (alive) setList(l); });
    return () => { alive = false; };
  }, []);
  const active = (list || []).filter((o) => !FINAL.includes(o.status));
  // a multi-shop checkout counts once
  const groups = new Set(active.map((o) => o.deliveryGroup || o.token));
  return { active, count: groups.size, ready: list !== null };
}
