import { useEffect, useState } from 'react';
import { adminApi, fmtNum, fmtMoney } from './adminApi.js';

/*
 * Twist-funded discounts (platform coupons, wheel prizes, sale campaigns, offers sent to visitors) against Twist's own commission.
 * The shop is paid in full for these discounts, so each one comes out of the commission Twist earns on the same order:
 *   commission = shop rate × products value      (the discount does NOT lower it)
 *   net        = commission − discount           (negative = Twist loses money on that order)
 */

let cache = null; // one /economics call is shared by every card on a page (60 s)
export function useEconomics() {
  const [d, setD] = useState(cache?.data || null);
  useEffect(() => {
    if (!cache || Date.now() - cache.t > 60000) {
      const entry = { t: Date.now(), data: null };
      entry.p = adminApi('/economics').then((r) => { entry.data = r; return r; }).catch(() => null);
      cache = entry;
    }
    let live = true;
    cache.p.then((r) => { if (live && r) setD(r); });
    return () => { live = false; };
  }, []);
  return d;
}

/** The two commission rates in use: the default one and the subscribed-shops one (5% when admin hasn't set it). */
export const ratesOf = (econ) => {
  const d = econ?.rates?.defaultRate ?? 8;
  const sub = econ?.rates?.subscribedRate ?? 5;
  const rows = [{ rate: d, label: `محلات ${fmtNum(d)}٪` }, { rate: sub, label: `محلات ${fmtNum(sub)}٪` }];
  // shops with their own rate (set per shop) that is not one of the two above get their own line
  for (const o of econ?.overrides || []) if (!rows.some((r) => r.rate === Number(o.rate))) rows.push({ rate: Number(o.rate), label: `${fmtNum(o.n)} محل بنسبة ${fmtNum(o.rate)}٪` });
  return rows;
};

/** Discount (EGP) a coupon-like spec gives on an order of `x` EGP; free shipping costs Twist the delivery fee. */
export const discountOn = (s, x, ship) => {
  if (s.type === 'free_shipping') return ship;
  if (s.type === 'fixed') return Math.min(Number(s.value) || 0, x);
  const cap = Number(s.max_discount) > 0 ? Number(s.max_discount) : Infinity;
  return Math.min(Math.round((x * (Number(s.value) || 0)) / 100), cap);
};
export const signed = (n) => `${n >= 0 ? '+' : '−'}${fmtMoney(Math.abs(n))}`;

/** Net per order for each rate. `d` is the discount, `x` the products value. */
export const netRows = (econ, x, d) => ratesOf(econ).map(({ rate, label }) => { const comm = Math.round((x * rate) / 100); return { rate, label, comm, net: comm - d, eats: comm ? Math.round((d / comm) * 100) : 0 }; });

const tone = (n) => (n >= 0 ? 'text-emerald-700' : 'text-red-700');

function Rows({ rows, d, x, compact }) {
  if (compact) {
    return (
      <p className="text-[12px] leading-5 text-muted" title={`الخصم ${fmtMoney(d)} على طلب ${fmtMoney(x)}`}>
        على طلب {fmtMoney(x)}: {rows.map((r, i) => <span key={r.rate}>{i ? ' · ' : ''}{r.label} <b className={tone(r.net)}>{signed(r.net)}</b></span>)}
      </p>
    );
  }
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((r) => (
        <div key={r.rate} className={`rounded-xl border p-3 ${r.net >= 0 ? 'border-emerald-300 bg-emerald-50' : 'border-red-300 bg-red-50'}`}>
          <p className="text-[12px] font-semibold text-fg">{r.label} (عمولتك {fmtMoney(r.comm)})</p>
          <p className={`text-base font-bold ${tone(r.net)}`}>{r.net === 0 ? 'صفر: مفيش ربح ولا خسارة' : r.net > 0 ? `ربحك ${signed(r.net)}` : `خسارتك ${signed(r.net)}`}</p>
          <p className="text-[12px] text-muted">الخصم بياكل {fmtNum(r.eats)}٪ من عمولتك</p>
        </div>
      ))}
    </div>
  );
}

/**
 * For a coupon-like discount: what it costs against the commission on an average order (or on `avg`, e.g. a visitor's actual cart).
 * spec = { type: 'percentage' | 'fixed' | 'free_shipping', value, max_discount, min_subtotal }.
 */
export function CommissionImpact({ spec, avg, compact = false, title = 'الخسارة قصاد عمولتك' }) {
  const econ = useEconomics();
  if (!spec || !spec.type || spec.type === 'none') return null;
  const base = Number(avg) > 0 ? Number(avg) : econ?.avgOrder || 600;
  const x = Math.max(base, Number(spec.min_subtotal) || 0);
  const ship = econ?.avgShipping || 40;
  const d = discountOn(spec, x, ship);
  const rows = netRows(econ, x, d);
  if (compact) return <Rows rows={rows} d={d} x={x} compact />;
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-bold">{title}</p>
        <p className="text-[12px] text-muted">خصم {fmtMoney(d)} على طلب {fmtMoney(x)}{Number(avg) > 0 ? ' (قيمة السلة)' : econ?.avgOrder ? ' (متوسط طلباتك)' : ' (تقدير)'}</p>
      </div>
      <Rows rows={rows} d={d} x={x} />
      <p className="text-[12px] text-muted">المحل بياخد حقه كامل، والخصم بيتخصم من عمولتك على الطلب ده. {spec.type === 'free_shipping' ? `الشحن المجاني تكلفته رسوم الشحن (≈ ${fmtMoney(ship)}).` : ''} لو الطلب كان هيحصل من غير الخصم، يبقى الخصم كله خسارة.</p>
    </div>
  );
}

/** For a campaign: the average loss per order (already computed by its calculator) against the commission on an average order. */
export function CommissionNet({ perOrder }) {
  const econ = useEconomics();
  const x = econ?.avgOrder || 600;
  const d = Math.max(0, Math.round(Number(perOrder) || 0));
  const rows = netRows(econ, x, d);
  return (
    <div className="space-y-2 rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-bold">الخسارة قصاد عمولتك</p>
        <p className="text-xs text-muted">خسارة الطلب المتوسط {fmtMoney(d)} على طلب {fmtMoney(x)}{econ?.avgOrder ? '' : ' (تقدير)'}</p>
      </div>
      <Rows rows={rows} d={d} x={x} />
      <p className="text-xs text-muted">الخصم على حساب Twist والمحل بياخد كامل، فبيتخصم من عمولتك. الأرقام تقريبية وعلى متوسط الطلب.</p>
    </div>
  );
}
