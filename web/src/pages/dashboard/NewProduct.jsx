import { Navigate, useSearchParams } from 'react-router-dom';
import { useApi } from '../../lib/hooks.js';
import { useDashBase } from '../../lib/dashBase.js';
import Skeleton from '../../components/ui/Skeleton.jsx';
import ProductEditor from './ProductEditor.jsx';

/**
 * «إضافة منتج»: the short screen where it is open, the full editor everywhere else.
 * The full editor also opens when the answer cannot be loaded, or with ?full=1 (the way out when the short screen fails).
 */
export default function NewProduct() {
  const base = useDashBase(); const [params] = useSearchParams(); const full = params.has('full');
  const { data, error } = useApi('/owner/products/quick-add/on', { enabled: !full });
  if (full || (error && !data) || data?.enabled === false) return <ProductEditor />;
  if (!data) return <div className="mx-auto max-w-2xl space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;
  return <Navigate to={`${base}/products/quick`} replace />;
}
