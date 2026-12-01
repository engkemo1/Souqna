import { useCallback, useMemo } from 'react';
import { useApi } from './hooks.js';
import { useI18n } from './i18n.jsx';

/** Departments are managed by the platform team (admin → الأقسام). Labels come from the API, never hard-coded. */
export function useDepartments({ all = false, attrs = false } = {}) {
  const { lang, t } = useI18n();
  const { data } = useApi(`/departments${all || attrs ? `?${[all && 'all=1', attrs && 'attrs=1'].filter(Boolean).join('&')}` : ''}`);
  const full = data?.departments || [];
  // sections with only a few products (flagged `thin` by the API) are never listed or linked for shoppers — a section with 2–3 items looks abandoned. They keep their names (labels, breadcrumbs) through bySlug.
  const list = useMemo(() => (all ? full : full.filter((d) => !d.thin)), [full, all]);
  const bySlug = useMemo(() => new Map(full.map((d) => [d.slug, d])), [full]);
  const label = useCallback((slug) => {
    const d = bySlug.get(slug);
    if (d) return d.name[lang] || d.name.ar;
    const k = `cat.${slug}`; const v = t(k);
    return v === k ? slug : v;
  }, [bySlug, lang, t]);
  const tops = useMemo(() => list.filter((d) => !d.parent), [list]);
  const childrenOf = useCallback((slug) => list.filter((d) => d.parent === slug), [list]);
  // "حريمي › فساتين › فساتين أفراح"
  const pathLabel = useCallback((slug) => {
    const parts = [];
    for (let s = slug, i = 0; s && i < 8; s = bySlug.get(s)?.parent, i++) parts.unshift(label(s));
    return parts.join(' › ');
  }, [bySlug, label]);
  return { list, min: data?.min_products || 6, label, bySlug, tops, childrenOf, pathLabel, ready: !!data };
}
