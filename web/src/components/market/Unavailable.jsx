import { useEffect, useState } from 'react';
import { PackageX, Store } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useI18n } from '../../lib/i18n.jsx';
import { EmptyState } from '../ui/States.jsx';
import Button from '../ui/Button.jsx';
import ProductRail from './ProductRail.jsx';

/**
 * A shop or product that is gone (closed shop, archived product) is reached from old Google links: instead of a dead end it shows a clear
 * message, a way into the marketplace, and products the visitor may like (found from the words of the old link, else the usual search page).
 */
export default function Unavailable({ kind = 'product', slug = '', title, body }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (kind === 'store') return undefined; // a closed shop: just the message, no product suggestions
    let live = true;
    const words = (() => { try { return decodeURIComponent(String(slug)); } catch { return String(slug); } })().replace(/[-_]+/g, ' ').replace(/\b(مستورد|استيراد|import|imported)\b/gi, ' ').trim();
    const get = (q) => api(`/search${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((r) => r?.items || []);
    (async () => {
      let list = [];
      if (kind === 'product' && words.length > 2) { try { list = await get(words); } catch { /* fall back below */ } }
      if (list.length < 4) { try { list = await get(''); } catch { list = []; } }
      if (live) setItems(list.slice(0, 12));
    })();
    return () => { live = false; };
  }, [kind, slug]);
  return (
    <div>
      <div className="grid place-items-center px-4">
        <EmptyState
          icon={kind === 'store' ? Store : PackageX}
          title={title || (kind === 'store' ? (ar ? 'المتجر ده مش متاح دلوقتي' : 'This store is not available right now') : (ar ? 'المنتج ده مش متاح حالياً' : 'This product is not available right now'))}
          body={body || (ar ? 'ممكن يكون خلص أو الرابط قديم. شوف باقي المنتجات والمحلات اللي ممكن تعجبك تحت.' : 'It may be sold out or the link is old. Have a look at similar products and shops below.')}
          action={<div className="flex flex-wrap justify-center gap-2"><Button to="/search">{ar ? 'تصفح كل المنتجات' : 'Browse all products'}</Button><Button to="/stores" variant="secondary">{ar ? 'تصفح المحلات' : 'Browse shops'}</Button></div>} />
      </div>
      {kind !== 'store' && <ProductRail title={ar ? 'ممكن يعجبك' : 'You may like'} items={items || []} loading={items === null} to="/search" />}
    </div>
  );
}
