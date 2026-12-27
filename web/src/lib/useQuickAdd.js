import { useApi } from './hooks.js';

/** Is «الإضافة السريعة» open for this shop? While it is off (or not known yet) every button stays exactly as it was. */
export function useQuickAdd(enabled = true) {
  const { data } = useApi('/owner/products/quick-add/on', { enabled });
  return data?.enabled === true;
}
