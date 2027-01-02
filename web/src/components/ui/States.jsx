import { motion, useReducedMotion } from 'framer-motion';
import { Gift, Megaphone, Package, PackageCheck, PackagePlus, Plus, RefreshCw, Shirt, ShoppingBag, Star, Store, Ticket, TicketPercent, Truck } from 'lucide-react';
import { useI18n } from '../../lib/i18n.jsx';
import Button from './Button.jsx';
import Art from './Art.jsx';
import { cx } from './cx.js';

// the dashboards name an icon: the ones that have a picture get it
const PICTURE = new Map([[Package, 'orders'], [PackageCheck, 'orders'], [ShoppingBag, 'orders'], [PackagePlus, 'wardrobe'], [Plus, 'wardrobe'], [Shirt, 'wardrobe'], [Ticket, 'coupon'], [TicketPercent, 'coupon'], [Gift, 'favorites'], [Store, 'shop'], [Truck, 'track'], [Megaphone, 'bell'], [Star, 'reviews']]);

/** `art`: the name of one of Twist's 3D pictures (see Art.jsx) or an element. `icon` only where no picture fits (small panels of the dashboards). */
export function EmptyState({ icon: Icon, title, body, action, className, art: given, compact }) {
  const art = given || PICTURE.get(Icon);
  const shouldReduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.4 }}
      className={cx('mx-auto flex max-w-md flex-col items-center text-center', compact ? 'py-8' : 'py-10 sm:py-14', className)}>
      {typeof art === 'string' || (!art && !Icon) ? <Art name={art || 'notfound'} className={cx('mb-4', compact ? 'h-36 w-44' : 'h-44 w-56 sm:h-56 sm:w-72')} /> : art || (
        <div className="relative mb-6">
          <div className="absolute inset-0 -m-3 rounded-full bg-primary/[0.07]" />
          <div className="relative grid h-16 w-16 place-items-center rounded-2xl bg-elevated text-brand shadow-soft ring-1 ring-line">
            <Icon className="h-7 w-7" strokeWidth={1.6} />
          </div>
        </div>
      )}
      <h3 className="text-lg font-semibold">{title}</h3>
      {body && <p className="mt-2 text-base leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </motion.div>
  );
}

/** Friendly error — never exposes server internals. */
export function ErrorState({ error, onRetry, className, compact }) {
  const { t } = useI18n();
  const offline = error?.code === 'network';
  return (
    <EmptyState
      compact={compact}
      className={className}
      art={offline ? 'offline' : 'error'}
      title={offline ? t('error.network') : t('error.title')}
      body={offline ? null : t('error.body')}
      action={onRetry && <Button variant="outline" icon={RefreshCw} onClick={onRetry}>{t('common.retry')}</Button>}
    />
  );
}

export function errorMessage(t, error) {
  if (!error) return '';
  const key = `error.${error.code}`;
  const msg = t(key);
  return msg === key ? t('error.body') : msg;
}

/** Map API field errors (codes) to translated strings. */
export function fieldErrors(t, error) {
  if (!error?.fields || typeof error.fields !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(error.fields)) {
    const key = `field.${v}`;
    const msg = t(key);
    out[k] = msg === key ? t('field.required') : msg;
  }
  return out;
}
