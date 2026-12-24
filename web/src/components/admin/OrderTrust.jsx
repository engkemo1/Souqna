import { BadgeCheck, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { fmtNum } from '../../pages/admin/adminApi.js';

const LOOK = { green: ['bg-emerald-50 text-emerald-800', ShieldCheck], yellow: ['bg-amber-50 text-amber-900', ShieldQuestion], red: ['bg-red-50 text-red-700', ShieldAlert] };

/** «استلم 3 · رفض 1 · محاولات فاشلة 2»: what happened with this number's past orders. */
export const trustText = (t) => (!t || t.isNew ? 'أول طلب بالرقم ده' : [t.delivered && `استلم ${fmtNum(t.delivered)}`, t.refused && `رفض ${fmtNum(t.refused)}`, t.failed && `محاولات فاشلة ${fmtNum(t.failed)}`, t.cancelled && `ملغي ${fmtNum(t.cancelled)}`].filter(Boolean).join(' · '));

export function TrustBadge({ trust, confirmed }) {
  if (!trust) return null;
  const [cls, Icon] = LOOK[trust.level] || LOOK.yellow;
  return (
    <>
      <span title={trustText(trust)} className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${cls}`}><Icon className="h-3.5 w-3.5" />{trust.label}</span>
      {confirmed && <span className="inline-flex h-6 items-center gap-1 rounded-full bg-sky-50 px-2.5 text-xs font-semibold text-sky-800"><BadgeCheck className="h-3.5 w-3.5" />أكّد الطلب</span>}
    </>
  );
}
