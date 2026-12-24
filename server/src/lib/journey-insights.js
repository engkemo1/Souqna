/**
 * Analytics on top of the visitor journeys (admin → رحلة الزوار → تحليلات): conversion funnel, abandoned carts with their value,
 * products that are viewed but not bought, the most common paths, a governorate map and a day × hour heat grid,
 * the live feed, the order ↔ visit link and the lines added to the daily team report.
 * Read-only; everything comes from visit_sessions / visit_events.
 */
import { q } from '../db/index.js';
import { cairoNow } from './sameDay.js';
import { isOptedOut } from './optout.js';

const flagOptOut = (rows) => rows.map((a) => ({ ...a, opted_out: isOptedOut({ phone: a.phone, buyerId: a.buyer_id }) }));

const RANGES = { today: 0, yesterday: 1, '7d': 6, '30d': 29 };
const shift = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export function rangeOf(range) {
  const today = cairoNow().date;
  if (range === 'yesterday') { const y = shift(today, -1); return { from: y, to: y }; }
  return { from: shift(today, -(RANGES[range] ?? 0)), to: today };
}
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export const GOVERNORATES = ['القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الشرقية', 'الدقهلية', 'الغربية', 'المنوفية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'مطروح', 'شمال سيناء', 'جنوب سيناء', 'الوادي الجديد'];
const govOf = (...texts) => { for (const t of texts) { if (!t) continue; const g = GOVERNORATES.find((x) => String(t).includes(x)); if (g) return g; } return ''; };

/** page address → a short kind, for the path analysis */
export function kindOf(path = '/') {
  const p = String(path).replace(/\/+$/, '') || '/';
  if (p === '/') return 'الرئيسية';
  if (p === '/search' || /^\/s\/[^/]+\/search$/.test(p)) return 'بحث';
  if (/^\/s\/[^/]+\/p\/[^/]+$/.test(p)) return 'منتج';
  if (p.startsWith('/c/') || p === '/categories' || /^\/s\/[^/]+\/(shop|categories)$/.test(p)) return 'قسم / تصفح';
  if (/^\/s\/[^/]+$/.test(p) || p === '/stores') return 'محل';
  if (p === '/market-cart' || /^\/s\/[^/]+\/cart$/.test(p)) return 'السلة';
  if (p === '/market-checkout' || /^\/s\/[^/]+\/checkout$/.test(p)) return 'الدفع';
  if (p === '/market-order-success' || /^\/s\/[^/]+\/order\//.test(p)) return 'تم الطلب';
  if (p.startsWith('/track')) return 'تتبع';
  if (p === '/visual') return 'بحث بالصورة';
  return 'تانية';
}

export function insights({ range = '7d' } = {}) {
  const { from, to } = rangeOf(range);
  const W = 'day BETWEEN ? AND ?';
  const P = [from, to];

  // ---- funnel (+ per source)
  const f = (extra = '') => q.get(`SELECT COUNT(*) AS visits, SUM(CASE WHEN product_views>0 THEN 1 ELSE 0 END) AS product, SUM(CASE WHEN carts>0 THEN 1 ELSE 0 END) AS cart,
      SUM(CASE WHEN checkouts>0 THEN 1 ELSE 0 END) AS checkout, SUM(CASE WHEN orders>0 THEN 1 ELSE 0 END) AS ordered FROM visit_sessions WHERE ${W}${extra}`, P);
  const num = (r) => ({ visits: r.visits || 0, product: r.product || 0, cart: r.cart || 0, checkout: r.checkout || 0, ordered: r.ordered || 0 });
  const all = num(f());
  const steps = [['visits', 'دخلوا الموقع'], ['product', 'فتحوا منتج'], ['cart', 'حطوا في السلة'], ['checkout', 'وصلوا للدفع'], ['ordered', 'طلبوا']]
    .map(([k, label], i, arr) => ({ key: k, label, n: all[k], ofFirst: pct(all[k], all.visits), ofPrev: i ? pct(all[k], all[arr[i - 1][0]]) : null }));
  let worst = null;
  for (let i = 1; i < steps.length; i++) if (steps[i - 1].n >= 5 && steps[i].ofPrev != null && (!worst || steps[i].ofPrev < worst.ofPrev)) worst = { from: steps[i - 1].label, to: steps[i].label, ofPrev: steps[i].ofPrev, lost: steps[i - 1].n - steps[i].n };
  const bySource = q.all(`SELECT source, COUNT(*) AS visits, SUM(CASE WHEN product_views>0 THEN 1 ELSE 0 END) AS product, SUM(CASE WHEN carts>0 THEN 1 ELSE 0 END) AS cart,
      SUM(CASE WHEN checkouts>0 THEN 1 ELSE 0 END) AS checkout, SUM(CASE WHEN orders>0 THEN 1 ELSE 0 END) AS ordered FROM visit_sessions WHERE ${W} GROUP BY source ORDER BY visits DESC`, P)
    .map((r) => ({ ...r, rate: pct(r.ordered, r.visits) }));

  // ---- abandoned carts (value + what + contact)
  const abandoned = q.all(`SELECT s.id, s.vid, s.cart_value, s.carts, s.checkouts, s.last_seen, s.declared_place, s.city, s.region, s.buyer_id, s.offer_code, s.offer_at, s.offer_channel,
      COALESCE(s.contact_phone, b.phone) AS phone, COALESCE(NULLIF(s.contact_name,''), b.name) AS name,
      ((SELECT COUNT(*) FROM buyer_push p WHERE p.buyer_id = s.buyer_id) + (SELECT COUNT(*) FROM visitor_push vp WHERE vp.vid = s.vid)) AS push_devices,
      (SELECT COUNT(*) FROM orders o WHERE s.offer_code IS NOT NULL AND UPPER(o.coupon_code) = UPPER(s.offer_code) AND o.status <> 'cancelled') AS offer_used,
      (SELECT json_group_array(json_object('label', label, 'price', COALESCE(n,0), 'path', path)) FROM (SELECT label, n, path FROM visit_events WHERE sid=s.id AND type='cart' ORDER BY id LIMIT 12)) AS items_json
    FROM visit_sessions s LEFT JOIN buyers b ON b.id = s.buyer_id WHERE s.${W} AND s.orders=0 AND (s.carts>0 OR s.checkouts>0) AND s.cart_value>0 ORDER BY s.last_seen DESC LIMIT 40`, P).map((r) => { let list = []; try { list = JSON.parse(r.items_json || '[]'); } catch { /* ignore */ } const { items_json, ...rest } = r; return { ...rest, cart: list.map((x) => ({ label: x.label || 'منتج', price: Number(x.price) || 0, path: x.path })), items: list.map((x) => x.label).filter(Boolean).slice(0, 4).join(' ، ') }; });
  const abTotal = q.get(`SELECT COUNT(*) AS n, COALESCE(SUM(s.cart_value),0) AS value, SUM(CASE WHEN COALESCE(s.contact_phone, b.phone) IS NOT NULL OR EXISTS (SELECT 1 FROM visitor_push vp WHERE vp.vid = s.vid) THEN 1 ELSE 0 END) AS reachable
    FROM visit_sessions s LEFT JOIN buyers b ON b.id = s.buyer_id WHERE s.${W} AND s.orders=0 AND (s.carts>0 OR s.checkouts>0) AND s.cart_value>0`, P);

  // ---- products viewed but not carted
  const views = q.all(`SELECT e.path AS path, MAX(e.label) AS title, COUNT(DISTINCT e.sid) AS viewers FROM visit_events e JOIN visit_sessions s ON s.id=e.sid
      WHERE e.type='page' AND e.path GLOB '/s/*/p/*' AND s.${W} GROUP BY e.path ORDER BY viewers DESC LIMIT 40`, P);
  const cartBy = new Map(q.all(`SELECT e.path AS path, COUNT(DISTINCT e.sid) AS n FROM visit_events e JOIN visit_sessions s ON s.id=e.sid WHERE e.type='cart' AND s.${W} GROUP BY e.path`, P).map((r) => [r.path, r.n]));
  const products = views.map((v) => ({ ...v, carts: cartBy.get(v.path) || 0, rate: pct(cartBy.get(v.path) || 0, v.viewers) })).slice(0, 25);

  // ---- common paths (first 5 steps, consecutive duplicates merged)
  const evs = q.all(`SELECT e.sid, e.path, s.orders FROM visit_events e JOIN visit_sessions s ON s.id=e.sid WHERE e.type='page' AND s.${W} ORDER BY e.sid, e.id LIMIT 30000`, P);
  const seqs = new Map(); let curSid = null; let cur = []; let curOrders = 0;
  const flush = () => { if (cur.length) { const k = cur.slice(0, 5).join(' ← '); const o = seqs.get(k) || { path: cur.slice(0, 5), n: 0, ordered: 0 }; o.n++; if (curOrders > 0) o.ordered++; seqs.set(k, o); } };
  for (const e of evs) {
    if (e.sid !== curSid) { flush(); curSid = e.sid; cur = []; curOrders = e.orders; }
    const k = kindOf(e.path);
    if (cur[cur.length - 1] !== k) cur.push(k);
  }
  flush();
  const paths = [...seqs.values()].filter((x) => x.path.length > 1).sort((a, b) => b.n - a.n).slice(0, 8);
  const bounced = [...seqs.values()].filter((x) => x.path.length === 1).reduce((a, x) => a + x.n, 0);

  // ---- governorates
  const sess = q.all(`SELECT declared_place, region, orders FROM visit_sessions WHERE ${W}`, P);
  const gm = new Map();
  for (const s of sess) {
    const g = govOf(s.declared_place ? String(s.declared_place).split('،').pop() : '', s.declared_place, s.region) || 'غير معروف';
    const o = gm.get(g) || { name: g, n: 0, sure: 0, ordered: 0 };
    o.n++; if (s.declared_place) o.sure++; if (s.orders > 0) o.ordered++;
    gm.set(g, o);
  }
  const govs = [...gm.values()].sort((a, b) => b.n - a.n);

  return { range, from, to, funnel: { steps, worst, bySource }, abandoned: { items: flagOptOut(abandoned), total: abTotal.n || 0, value: abTotal.value || 0, reachable: abTotal.reachable || 0 }, products, paths, bounced, govs, heat: heat() };
}

/** visits per weekday × hour in Cairo time for the last 30 days (weekday 0 = Saturday, as in the Egyptian week) */
function heat() {
  const today = cairoNow().date;
  const rows = q.all('SELECT started_at FROM visit_sessions WHERE day >= ?', [shift(today, -29)]);
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
  const order = { Sat: 0, Sun: 1, Mon: 2, Tue: 3, Wed: 4, Thu: 5, Fri: 6 };
  const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const r of rows) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(r.started_at)).map((x) => [x.type, x.value]));
    const d = order[p.weekday]; const h = Number(p.hour) % 24;
    if (d != null) grid[d][h]++;
  }
  let best = { d: 0, h: 0, n: 0 };
  grid.forEach((row, d) => row.forEach((n, h) => { if (n > best.n) best = { d, h, n }; }));
  return { grid, total: rows.length, best };
}

/** latest things visitors did (last 15 minutes), for the live ticker */
export function liveFeed() {
  const since = new Date(Date.now() - 15 * 60e3).toISOString();
  const rows = q.all(`SELECT e.id, e.ts, e.type, e.path, e.label, e.n, s.id AS sid, s.vid, s.declared_place, s.city, s.region, s.device
    FROM visit_events e JOIN visit_sessions s ON s.id=e.sid WHERE e.ts >= ? AND e.type IN ('page','search','cart','checkout','order','place','error','api_error','stylist') ORDER BY e.id DESC LIMIT 14`, [since]);
  return { items: rows.map((r) => ({ ...r, place: r.declared_place || [r.city, r.region].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join('، ') })) };
}

/** the visit that ended in this order number (for the order page) */
export function visitByOrder(number) {
  const n = String(number || '').trim().toUpperCase();
  if (!/^[A-Z]{2,4}-\d{3,8}$/.test(n)) return null;
  const s = q.get(`SELECT * FROM visit_sessions WHERE (',' || COALESCE(order_numbers,'') || ',') LIKE ? ORDER BY started_at DESC LIMIT 1`, [`%,${n},%`]);
  if (!s) return null;
  const searches = q.all("SELECT label, n FROM visit_events WHERE sid=? AND type='search' ORDER BY id LIMIT 5", [s.id]);
  const first = q.get("SELECT ts FROM visit_events WHERE sid=? ORDER BY id LIMIT 1", [s.id]);
  const lastE = q.get("SELECT ts FROM visit_events WHERE sid=? AND type='order' ORDER BY id DESC LIMIT 1", [s.id]);
  const prior = q.val('SELECT COUNT(*) FROM visit_sessions WHERE vid=? AND started_at < ?', [s.vid, s.started_at]) || 0;
  return { id: s.id, vid: s.vid, source: s.source, camp: s.camp, device: s.device, os: s.os, browser: s.browser, place: s.declared_place || [s.city, s.region].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join('، '),
    sure: Boolean(s.declared_place), pages: s.pages, searches, carts: s.carts, errors: s.errors, started_at: first?.ts || s.started_at, ordered_at: lastE?.ts || s.last_seen, prior, landing: s.landing };
}

/** 2 short lines for the daily team report (the WhatsApp template holds ~300 characters, so keep it tight) */
export function dailyLines(day) {
  const P = [day, day];
  const t = q.get('SELECT COUNT(*) AS n, SUM(CASE WHEN searches>0 THEN 1 ELSE 0 END) AS searched, SUM(CASE WHEN zero_searches>0 THEN 1 ELSE 0 END) AS zero, SUM(CASE WHEN errors>0 THEN 1 ELSE 0 END) AS err, SUM(CASE WHEN orders>0 THEN 1 ELSE 0 END) AS ordered FROM visit_sessions WHERE day BETWEEN ? AND ?', P);
  if (!t.n) return [];
  const ab = q.get('SELECT COUNT(*) AS n, COALESCE(SUM(cart_value),0) AS v FROM visit_sessions WHERE day BETWEEN ? AND ? AND orders=0 AND (carts>0 OR checkouts>0) AND cart_value>0', P);
  const topSearch = q.get("SELECT lower(e.label) AS term, COUNT(DISTINCT e.sid) AS n FROM visit_events e JOIN visit_sessions s ON s.id=e.sid WHERE e.type='search' AND s.day BETWEEN ? AND ? AND e.n=0 GROUP BY lower(e.label) ORDER BY n DESC LIMIT 1", P);
  const money = (n) => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
  const l1 = `الزوار: ${t.n} زيارة · طلبوا ${t.ordered || 0}${ab.n ? ` · سابوا السلة ${ab.n} (${money(ab.v)} ج.م)` : ''}`;
  const bits = [];
  if (t.err) bits.push(`مشاكل عند ${t.err}`);
  if (topSearch) bits.push(`بحث بلا نتيجة: «${String(topSearch.term).slice(0, 18)}»`);
  return bits.length ? [l1, bits.join(' · ')] : [l1];
}

/** The left-cart list for the admin home (web + phone app): the newest carts first, what is in them, how to reach the visitor, what was already sent. */
export function abandonedCarts({ range = '7d', limit = 8 } = {}) {
  const { from, to } = rangeOf(range);
  const W = 'day BETWEEN ? AND ?';
  const P = [from, to];
  const abandoned = q.all(`SELECT s.id, s.vid, s.cart_value, s.carts, s.checkouts, s.last_seen, s.declared_place, s.city, s.region, s.buyer_id, s.offer_code, s.offer_at, s.offer_channel,
      COALESCE(s.contact_phone, b.phone) AS phone, COALESCE(NULLIF(s.contact_name,''), b.name) AS name,
      ((SELECT COUNT(*) FROM buyer_push p WHERE p.buyer_id = s.buyer_id) + (SELECT COUNT(*) FROM visitor_push vp WHERE vp.vid = s.vid)) AS push_devices,
      (SELECT COUNT(*) FROM orders o WHERE s.offer_code IS NOT NULL AND UPPER(o.coupon_code) = UPPER(s.offer_code) AND o.status <> 'cancelled') AS offer_used,
      (SELECT json_group_array(json_object('label', label, 'price', COALESCE(n,0), 'path', path)) FROM (SELECT label, n, path FROM visit_events WHERE sid=s.id AND type='cart' ORDER BY id LIMIT 12)) AS items_json
    FROM visit_sessions s LEFT JOIN buyers b ON b.id = s.buyer_id WHERE s.${W} AND s.orders=0 AND (s.carts>0 OR s.checkouts>0) AND s.cart_value>0 ORDER BY s.last_seen DESC LIMIT ${Math.max(1, Math.min(40, Number(limit) || 8))}`, P).map((r) => { let list = []; try { list = JSON.parse(r.items_json || '[]'); } catch { /* ignore */ } const { items_json, ...rest } = r; return { ...rest, cart: list.map((x) => ({ label: x.label || 'منتج', price: Number(x.price) || 0, path: x.path })), items: list.map((x) => x.label).filter(Boolean).slice(0, 4).join(' ، ') }; });
  const abTotal = q.get(`SELECT COUNT(*) AS n, COALESCE(SUM(s.cart_value),0) AS value, SUM(CASE WHEN COALESCE(s.contact_phone, b.phone) IS NOT NULL OR EXISTS (SELECT 1 FROM visitor_push vp WHERE vp.vid = s.vid) THEN 1 ELSE 0 END) AS reachable
    FROM visit_sessions s LEFT JOIN buyers b ON b.id = s.buyer_id WHERE s.${W} AND s.orders=0 AND (s.carts>0 OR s.checkouts>0) AND s.cart_value>0`, P);
  return { range, items: flagOptOut(abandoned), total: abTotal.n || 0, value: abTotal.value || 0, reachable: abTotal.reachable || 0 };
}

/** How the come-back offers performed: sent, used (a coupon order), revenue, and by kind / channel. */
export function recoveryStats({ days = 30 } = {}) {
  const d = Math.min(365, Math.max(1, Number(days) || 30));
  const since = new Date(Date.now() - d * 864e5).toISOString();
  const rows = q.all(`SELECT s.offer_code AS code, s.offer_channel AS channel,
      (SELECT type FROM platform_coupons c WHERE UPPER(c.code) = UPPER(s.offer_code)) AS ctype,
      (SELECT COUNT(*) FROM orders o WHERE s.offer_code IS NOT NULL AND UPPER(o.coupon_code) = UPPER(s.offer_code) AND o.status <> 'cancelled') AS used,
      (SELECT COALESCE(SUM(o.total),0) FROM orders o WHERE s.offer_code IS NOT NULL AND UPPER(o.coupon_code) = UPPER(s.offer_code) AND o.status <> 'cancelled') AS revenue
    FROM visit_sessions s WHERE s.offer_at IS NOT NULL AND s.offer_at >= ?`, [since]);
  const out = { days: d, sent: rows.length, with_code: 0, used: 0, revenue: 0, followups: 0, by_kind: {}, by_channel: {} };
  const bump = (m, k, used) => { const e = m[k] || (m[k] = { sent: 0, used: 0 }); e.sent++; if (used) e.used++; };
  for (const r of rows) {
    const used = r.used > 0;
    if (r.code) out.with_code++;
    if (used) { out.used++; out.revenue += Number(r.revenue) || 0; }
    bump(out.by_kind, r.ctype || 'none', used);
    for (const ch of String(r.channel || 'manual').split('+')) {
      if (ch === 'followup') { out.followups++; continue; }
      bump(out.by_channel, ch, used);
    }
  }
  out.rate = out.with_code ? Math.round((out.used / out.with_code) * 1000) / 10 : null;
  out.revenue = Math.round(out.revenue);
  return out;
}
