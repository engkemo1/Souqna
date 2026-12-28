/**
 * More on top of the visitor journeys: hottest visitors, why orders were lost, offer comparison, returning visitors,
 * per-shop performance, day / campaign comparison, and the optional automatic reminder for abandoned carts.
 * The automatic reminder is OFF until the admin turns it on, only reaches people who allowed notifications, and never runs 23:00–09:00 Cairo.
 */
import { q, db } from '../db/index.js';
import { cairoNow } from './sameDay.js';
import { rangeOf, kindOf } from './journey-insights.js';
import { scoreOf, LEFT_REASONS } from './journey-score.js';
import { sendOffer } from './journey-offers.js';
import { silentOn, setSilentOn, pruneMessages } from './site-messages.js';

db.exec('CREATE TABLE IF NOT EXISTS journey_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
const shift = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
const money = (n) => Math.round(Number(n) || 0);
const AFTER = (type, value) => (type === 'percentage' ? `خصم ${value}%` : type === 'fixed' ? `خصم ${value} ج.م` : type === 'free_shipping' ? 'شحن مجاني' : 'رسالة بس');

/* ───────── settings ───────── */
const DEFAULTS = { auto_on: 0, auto1_min: 60, auto2_on: 0, auto2_hours: 24, auto2_kind: 'percentage', auto2_value: 10, auto2_days: 3 };
export function autoSettings() {
  const out = { ...DEFAULTS };
  for (const r of q.all('SELECT k, v FROM journey_settings')) if (r.k in DEFAULTS) out[r.k] = typeof DEFAULTS[r.k] === 'number' ? Number(r.v) : r.v;
  out.silent_on = silentOn() ? 1 : 0; // the on-site card for people without notifications
  return out;
}
export function saveAutoSettings(b = {}) {
  const clamp = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const cur = autoSettings();
  const kind = ['percentage', 'fixed', 'free_shipping'].includes(b.auto2_kind) ? b.auto2_kind : cur.auto2_kind;
  const next = {
    auto_on: b.auto_on === undefined ? cur.auto_on : b.auto_on ? 1 : 0,
    auto1_min: b.auto1_min === undefined ? cur.auto1_min : clamp(b.auto1_min, 20, 720, 60),
    auto2_on: b.auto2_on === undefined ? cur.auto2_on : b.auto2_on ? 1 : 0,
    auto2_hours: b.auto2_hours === undefined ? cur.auto2_hours : clamp(b.auto2_hours, 6, 72, 24),
    auto2_kind: kind,
    auto2_value: b.auto2_value === undefined && kind === cur.auto2_kind ? cur.auto2_value : clamp(b.auto2_value ?? cur.auto2_value, 1, kind === 'fixed' ? 5000 : 90, 10),
    auto2_days: b.auto2_days === undefined ? cur.auto2_days : clamp(b.auto2_days, 1, 30, 3),
  };
  for (const [k, v] of Object.entries(next)) q.run('INSERT INTO journey_settings (k, v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', [k, String(v)]);
  if (b.silent_on !== undefined) setSilentOn(!!b.silent_on);
  return autoSettings();
}

/* ───────── automatic reminder ───────── */
const DAILY_CAP = 60;
const HAS_PUSH = `(EXISTS (SELECT 1 FROM visitor_push vp WHERE vp.vid = s.vid) OR (s.buyer_id IS NOT NULL AND EXISTS (SELECT 1 FROM buyer_push bp WHERE bp.buyer_id = s.buyer_id)))`;
const NOT_BOUGHT = `NOT EXISTS (SELECT 1 FROM visit_sessions y WHERE y.vid = s.vid AND y.orders > 0 AND y.last_seen >= s.started_at)`;
const itemsOf = (sid) => q.all("SELECT DISTINCT label FROM visit_events WHERE sid=? AND type='cart' AND label IS NOT NULL ORDER BY id LIMIT 2", [sid]).map((x) => x.label).join(' و');

export function sweepAuto(nowMs = Date.now(), { ignoreHours = false } = {}) {
  const st = autoSettings();
  if (!st.auto_on || process.env.JOURNEY_AUTO === '0') return { sent: 0 };
  const c = cairoNow(new Date(nowMs));
  const hour = Number(c.hm.slice(0, 2));
  if (!ignoreHours && (hour < 9 || hour >= 23)) return { sent: 0, quiet: true };
  const doneToday = q.val("SELECT COUNT(*) FROM visit_sessions WHERE offer_channel LIKE '%auto%' AND substr(offer_at,1,10)=?", [new Date(nowMs).toISOString().slice(0, 10)]) || 0;
  let room = DAILY_CAP - doneToday; let sent = 0;
  if (room <= 0) return { sent: 0, capped: true };
  const iso = (ms) => new Date(ms).toISOString();
  // step 1: a plain reminder (no discount)
  const first = q.all(`SELECT s.id FROM visit_sessions s WHERE s.orders=0 AND s.carts>0 AND s.cart_value>0 AND s.offer_at IS NULL AND COALESCE(s.alerted,'') NOT LIKE '%auto1%'
      AND s.last_seen <= ? AND s.last_seen >= ? AND ${HAS_PUSH} AND ${NOT_BOUGHT} ORDER BY s.last_seen DESC LIMIT ?`, [iso(nowMs - st.auto1_min * 60e3), iso(nowMs - 48 * 3600e3), Math.min(10, room)]);
  for (const r of first) {
    q.run("UPDATE visit_sessions SET alerted = COALESCE(alerted,'') || 'auto1,' WHERE id=?", [r.id]);
    try {
      const it = itemsOf(r.id);
      sendOffer(r.id, { kind: 'none', message: `سلتك لسه مستنياك${it ? `: ${it}` : ''}. كمّل طلبك من تويست في أقل من دقيقة.`, push: true, channel: 'auto' }); sent++; room--;
    } catch (e) { console.error(`[journey-auto] ${e.message}`); }
  }
  // step 2 (optional): a discount code for those who still did not buy
  if (st.auto2_on && room > 0) {
    const second = q.all(`SELECT s.id FROM visit_sessions s WHERE s.orders=0 AND s.cart_value>0 AND s.offer_code IS NULL AND COALESCE(s.alerted,'') LIKE '%auto1%' AND COALESCE(s.alerted,'') NOT LIKE '%auto2%'
        AND s.last_seen <= ? AND s.last_seen >= ? AND ${HAS_PUSH} AND ${NOT_BOUGHT} LIMIT ?`, [iso(nowMs - st.auto2_hours * 3600e3), iso(nowMs - 96 * 3600e3), Math.min(10, room)]);
    for (const r of second) {
      q.run("UPDATE visit_sessions SET alerted = COALESCE(alerted,'') || 'auto2,' WHERE id=?", [r.id]);
      try { sendOffer(r.id, { kind: st.auto2_kind, value: st.auto2_value, days: st.auto2_days, message: 'هدية رجوعك: {discount} على سلتك بكود {code}، صالح {days} أيام. كمّل طلبك دلوقتي.', push: true, channel: 'auto' }); sent++; } catch (e) { console.error(`[journey-auto] ${e.message}`); }
    }
  }
  return { sent };
}
export function startAutoRecovery() {
  setInterval(() => { try { pruneMessages(); } catch { /* next day */ } }, 24 * 3600e3).unref?.();
  setInterval(() => { try { sweepAuto(); } catch (e) { console.error(`[journey-auto] ${e.message}`); } }, 5 * 60e3).unref?.();
}

/* ───────── analytics ───────── */
export function extras({ range = '7d' } = {}) {
  const { from, to } = rangeOf(range);
  const W = 's.day BETWEEN ? AND ?'; const P = [from, to];
  const out = {};

  // hottest visitors still to win
  const hot = q.all(`SELECT s.*, (SELECT COUNT(*) FROM visit_sessions x WHERE x.vid = s.vid AND x.started_at < s.started_at) AS prior,
      (SELECT group_concat(label, ' ، ') FROM (SELECT label FROM visit_events WHERE sid=s.id AND type='cart' AND label IS NOT NULL ORDER BY id LIMIT 3)) AS items
    FROM visit_sessions s WHERE ${W} AND s.orders=0 AND (s.carts>0 OR s.product_views>0) ORDER BY s.last_seen DESC LIMIT 300`, P)
    .map((r) => ({ ...r, ...scoreOf(r) })).filter((r) => r.score >= 30).sort((a, b) => b.score - a.score).slice(0, 10)
    .map((r) => ({ id: r.id, vid: r.vid, score: r.score, heat: r.heat, last_seen: r.last_seen, cart_value: r.cart_value, items: r.items, place: r.declared_place || [r.city, r.region].filter(Boolean).join('، '), phone: r.contact_phone || null, name: r.contact_name || null, prior: r.prior, product_views: r.product_views, checkouts: r.checkouts }));
  out.hot = hot;

  // why orders were lost
  const lostRows = q.all(`SELECT s.id, s.carts, s.checkouts, s.errors, s.zero_searches, s.cart_value, s.contact_phone, s.buyer_id FROM visit_sessions s WHERE ${W} AND s.orders=0`, P);
  const R = { pay_error: { n: 0, value: 0 }, left_cart: { n: 0, value: 0 }, checkout_nophone: { n: 0, value: 0 }, checkout_phone: { n: 0, value: 0 }, zero_search: { n: 0, value: 0 } };
  for (const r of lostRows) {
    const k = r.checkouts > 0 && r.errors > 0 ? 'pay_error' : r.checkouts > 0 ? (r.contact_phone || r.buyer_id ? 'checkout_phone' : 'checkout_nophone') : r.carts > 0 ? 'left_cart' : r.zero_searches > 0 ? 'zero_search' : null;
    if (k) { R[k].n++; R[k].value += r.cart_value || 0; }
  }
  const FIX = {
    pay_error: ['وصلوا للدفع وحصلت مشكلة', 'راجع «المشاكل اللي حصلت» تحت وصلّحها فورًا: دي أغلى خسارة لأنهم كانوا هيشتروا.'],
    checkout_phone: ['كتبوا رقمهم وقفلوا في الدفع', 'غالبًا السعر أو الشحن أو الدفع عند الاستلام مقلقهم. كلمهم أو ابعتلهم عرض (السلات المتروكة فوق).'],
    checkout_nophone: ['دخلوا الدفع وقفلوا قبل ما يكتبوا رقمهم', 'الفورم طويل أو مصاريف الشحن ظهرتلهم متأخر. وضّح الشحن في السلة من الأول وبسّط الفورم.'],
    left_cart: ['ضافوا للسلة ومدخلوش الدفع', 'عادة بيقارنوا أو بيفكروا. الإشعارات والتذكير التلقائي هما أنسب حل.'],
    zero_search: ['بحثوا ومالقوش حاجة ومشيوا', 'راجع «بيدوّروا على إيه» وضيف المنتجات اللي الناس بتدوّر عليها.'],
  };
  out.lost = Object.entries(R).filter(([, v]) => v.n).map(([key, v]) => ({ key, label: FIX[key][0], fix: FIX[key][1], n: v.n, value: money(v.value) })).sort((a, b) => b.value - a.value || b.n - a.n);
  out.lostProducts = q.all(`SELECT e.label AS label, COUNT(DISTINCT e.sid) AS carts, COALESCE(SUM(e.n),0) AS value FROM visit_events e JOIN visit_sessions s ON s.id=e.sid
    WHERE e.type='cart' AND e.label IS NOT NULL AND ${W} AND s.orders=0 GROUP BY e.label ORDER BY value DESC LIMIT 8`, P).map((r) => ({ ...r, value: money(r.value) }));

  // offers compared
  const offers = q.all(`SELECT s.id, s.vid, s.offer_code, s.offer_at, s.offer_channel, c.type, c.value,
      (SELECT COUNT(*) FROM orders o WHERE s.offer_code IS NOT NULL AND UPPER(o.coupon_code)=UPPER(s.offer_code) AND o.status<>'cancelled') AS used,
      (SELECT COALESCE(SUM(o.total),0) FROM orders o WHERE s.offer_code IS NOT NULL AND UPPER(o.coupon_code)=UPPER(s.offer_code) AND o.status<>'cancelled') AS revenue,
      EXISTS (SELECT 1 FROM visit_sessions y WHERE y.vid=s.vid AND y.orders>0 AND y.last_seen >= s.offer_at) AS bought
    FROM visit_sessions s LEFT JOIN platform_coupons c ON UPPER(c.code)=UPPER(s.offer_code)
    WHERE s.offer_at IS NOT NULL AND substr(s.offer_at,1,10) BETWEEN ? AND ?`, P);
  const og = new Map();
  for (const r of offers) {
    const key = r.offer_code ? AFTER(r.type, r.value) : 'رسالة بس';
    const o = og.get(key) || { label: key, sent: 0, auto: 0, used: 0, bought: 0, revenue: 0 };
    o.sent++; if (String(r.offer_channel || '').includes('auto')) o.auto++; o.used += r.used > 0 ? 1 : 0; o.bought += r.bought ? 1 : 0; o.revenue += r.revenue || 0;
    og.set(key, o);
  }
  out.offers = [...og.values()].map((o) => ({ ...o, revenue: money(o.revenue), rate: pct(o.bought, o.sent) })).sort((a, b) => b.sent - a.sent);

  // returning visitors who still did not buy (last 30 days)
  const since = shift(cairoNow().date, -29);
  out.returning = q.all(`SELECT x.vid AS vid, COUNT(*) AS visits, MAX(x.last_seen) AS last_seen, SUM(x.product_views) AS pv, MAX(x.cart_value) AS cart_value, SUM(x.orders) AS o,
      MAX(x.contact_phone) AS phone, MAX(x.contact_name) AS name, (SELECT y.id FROM visit_sessions y WHERE y.vid=x.vid ORDER BY y.last_seen DESC LIMIT 1) AS sid
    FROM visit_sessions x WHERE x.day >= ? GROUP BY x.vid HAVING COUNT(*) >= 2 AND SUM(x.orders) = 0 ORDER BY (MAX(x.cart_value) > 0) DESC, COUNT(*) DESC, MAX(x.last_seen) DESC LIMIT 12`, [since])
    .map((r) => {
      const top = q.get(`SELECT e.path AS path, MAX(e.label) AS title, COUNT(*) AS c FROM visit_events e JOIN visit_sessions s ON s.id=e.sid WHERE s.vid=? AND e.type='page' AND e.path GLOB '/s/*/p/*' GROUP BY e.path ORDER BY c DESC LIMIT 1`, [r.vid]);
      return { vid: r.vid, sid: r.sid, visits: r.visits, last_seen: r.last_seen, cart_value: r.cart_value, phone: r.phone, name: r.name, top: top ? { path: top.path, title: top.title, times: top.c } : null };
    });

  // per shop
  const ev = q.all(`SELECT e.sid, e.type, e.path, e.n FROM visit_events e JOIN visit_sessions s ON s.id=e.sid WHERE e.type IN ('page','cart') AND e.path GLOB '/s/*' AND ${W} LIMIT 60000`, P);
  const ords = new Map(q.all(`SELECT s.id, s.orders FROM visit_sessions s WHERE ${W}`, P).map((r) => [r.id, r.orders]));
  const shops = new Map();
  for (const e of ev) {
    const m = /^\/s\/([^/]+)/.exec(e.path); if (!m) continue;
    const o = shops.get(m[1]) || { slug: m[1], v: new Set(), pv: new Set(), c: new Set(), lost: new Map() };
    if (e.type === 'page') { o.v.add(e.sid); if (/^\/s\/[^/]+\/p\//.test(e.path)) o.pv.add(e.sid); }
    else { o.c.add(e.sid); o.v.add(e.sid); if (!ords.get(e.sid)) o.lost.set(e.sid, (o.lost.get(e.sid) || 0) + (e.n || 0)); }
    shops.set(m[1], o);
  }
  let names = new Map(); try { names = new Map(q.all('SELECT slug, name_ar FROM stores').map((r) => [r.slug, r.name_ar])); } catch { /* ignore */ }
  out.shops = [...shops.values()].map((o) => { const ordered = [...o.c].filter((sid) => ords.get(sid) > 0).length; return { slug: o.slug, name: names.get(o.slug) || o.slug, visitors: o.v.size, viewers: o.pv.size, carted: o.c.size, ordered, rate: pct(ordered, o.v.size), lost: money([...o.lost.values()].reduce((a, b) => a + b, 0)) }; })
    .filter((x) => x.visitors >= 2).sort((a, b) => b.visitors - a.visitors).slice(0, 15);

  // days + campaigns
  const today = cairoNow().date;
  const dayRows = new Map(q.all(`SELECT day, COUNT(*) AS visits, SUM(CASE WHEN carts>0 THEN 1 ELSE 0 END) AS carts, SUM(CASE WHEN orders>0 THEN 1 ELSE 0 END) AS orders FROM visit_sessions WHERE day BETWEEN ? AND ? GROUP BY day`, [shift(today, -13), today]).map((r) => [r.day, r]));
  out.days = Array.from({ length: 14 }, (_, i) => { const d = shift(today, i - 13); const r = dayRows.get(d) || {}; return { day: d, visits: r.visits || 0, carts: r.carts || 0, orders: r.orders || 0 }; });
  const last = out.days[13]; const week = out.days[6];
  out.compare = { today: last, lastWeek: week };
  out.campaigns = q.all(`SELECT COALESCE(NULLIF(s.camp,''),'') AS camp, s.source AS source, COUNT(*) AS visits, SUM(CASE WHEN s.carts>0 THEN 1 ELSE 0 END) AS carts, SUM(CASE WHEN s.orders>0 THEN 1 ELSE 0 END) AS orders
    FROM visit_sessions s WHERE ${W} AND s.camp IS NOT NULL AND s.camp<>'' GROUP BY s.camp, s.source ORDER BY orders DESC, visits DESC LIMIT 10`, P).map((r) => ({ ...r, rate: pct(r.orders, r.visits) }));
  // where shoppers stop inside the checkout form
  const FIELD_AR = { name: 'الاسم', phone: 'رقم الموبايل', governorate: 'المحافظة', city: 'المنطقة', address: 'العنوان بالتفصيل', map: 'الخريطة', coupon: 'كود الخصم', notes: 'الملاحظات' };
  const co = q.get(`SELECT COUNT(*) AS n, SUM(CASE WHEN orders>0 THEN 1 ELSE 0 END) AS ordered FROM visit_sessions s WHERE ${W} AND s.checkouts>0`, P);
  const fe = q.all(`SELECT e.sid, e.label, e.n, s.orders FROM visit_events e JOIN visit_sessions s ON s.id=e.sid WHERE e.type='field' AND ${W} ORDER BY e.sid, e.id LIMIT 60000`, P);
  const F = new Map(Object.keys(FIELD_AR).map((k) => [k, { key: k, label: FIELD_AR[k], touched: new Set(), filled: new Map(), leftHere: 0 }]));
  const lastBy = new Map();
  for (const e of fe) { const f = F.get(e.label); if (!f) continue; f.touched.add(e.sid); f.filled.set(e.sid, e.n); lastBy.set(e.sid, { key: e.label, orders: e.orders }); }
  for (const { key, orders } of lastBy.values()) if (!orders) F.get(key).leftHere++;
  const touchedAny = lastBy.size;
  out.fields = {
    checkouts: co.n || 0, ordered: co.ordered || 0, untouched: Math.max(0, (co.n || 0) - touchedAny),
    items: [...F.values()].map((f) => ({ key: f.key, label: f.label, touched: f.touched.size, filled: [...f.filled.values()].filter(Boolean).length, leftHere: f.leftHere })).filter((f) => f.touched > 0 || f.leftHere > 0),
  };

  // what shoppers themselves said stopped them
  const said = new Map(q.all(`SELECT e.label AS k, COUNT(DISTINCT e.sid) AS n FROM visit_events e JOIN visit_sessions s ON s.id=e.sid WHERE e.type='reason' AND ${W} GROUP BY e.label`, P).map((r) => [r.k, r.n]));
  out.leftReasons = Object.entries(LEFT_REASONS).map(([key, label]) => ({ key, label, n: said.get(key) || 0 })).filter((r) => r.n).sort((a, b) => b.n - a.n);

  // first-load speed
  const pf = q.all(`SELECT e.path AS path, e.n AS ms, s.device AS device FROM visit_events e JOIN visit_sessions s ON s.id=e.sid WHERE e.type='perf' AND ${W} LIMIT 20000`, P);
  const agg = (rows, keyOf) => { const m = new Map(); for (const r of rows) { const k = keyOf(r); const o = m.get(k) || { key: k, v: [] }; o.v.push(r.ms); m.set(k, o); } return [...m.values()].map((o) => { const v = o.v.sort((a, b) => a - b); return { key: o.key, n: v.length, median: v[Math.floor(v.length / 2)], p90: v[Math.min(v.length - 1, Math.floor(v.length * 0.9))], slow: pct(v.filter((x) => x > 3000).length, v.length) }; }).filter((x) => x.n >= 2).sort((a, b) => b.median - a.median); };
  out.speed = { total: pf.length, byPage: agg(pf, (r) => kindOf(r.path)).slice(0, 8), byDevice: agg(pf, (r) => r.device || '—') };

  // when shoppers come back from a push notification (Cairo hour)
  const pushRows = q.all(`SELECT started_at FROM visit_sessions s WHERE ${W} AND s.source='push'`, P);
  const hf = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', hour: 'numeric', hourCycle: 'h23' });
  const hours = Array(24).fill(0);
  for (const r of pushRows) hours[Number(hf.format(new Date(r.started_at))) % 24]++;
  out.pushHours = { total: pushRows.length, hours, best: hours.indexOf(Math.max(...hours)) };
  out.auto = { ...autoSettings(), sentToday: q.val("SELECT COUNT(*) FROM visit_sessions WHERE offer_channel LIKE '%auto%' AND substr(offer_at,1,10)=?", [new Date().toISOString().slice(0, 10)]) || 0, pushReady: q.val('SELECT COUNT(DISTINCT vid) FROM visitor_push') || 0 };
  return out;
}

/** one line for the morning team report: the biggest chance */
export function morningTip(day) {
  const lost = q.get(`SELECT COUNT(*) AS n, COALESCE(SUM(cart_value),0) AS v FROM visit_sessions WHERE day=? AND orders=0 AND checkouts>0 AND errors>0`, [day]);
  if (lost?.n) return `⚠ ${lost.n} زائر وصلوا للدفع وحصلتلهم مشكلة (${new Intl.NumberFormat('en-US').format(money(lost.v))} ج.م): راجع صفحة الزوار`;
  const hot = q.val(`SELECT COUNT(*) FROM visit_sessions WHERE day=? AND orders=0 AND checkouts>0 AND contact_phone IS NOT NULL`, [day]);
  return hot ? `🔥 ${hot} زائر كتبوا رقمهم وقفلوا: كلمهم من «سلات متروكة»` : '';
}
void db;
