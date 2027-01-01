/**
 * «قيس وعاين مع المندوب قبل ما تدفع» is a promise Twist keeps in Banha only: its own couriers wait at the door there. Shipping companies in
 * the other governorates do not allow it. So it is said to a shopper in Banha, never to one who chose another place, and with «في بنها» in
 * front of it while the place is not known yet. The server applies the same rule to «ابعتلي مقاسين» (routes/public.js).
 */
import { readShipTo } from './shipTo.js';

/** 'yes' | 'no' | 'unknown'. `areas` = the delivery list, when the page has it: it knows Banha's neighbourhoods by name. */
export function tryOnAt(place, areas = null) {
  const gov = place?.governorate || ''; const city = String(place?.city || '').trim();
  if (gov && gov !== 'Qalyubia') return 'no';
  if (!city) return 'unknown';
  if (/^(بنها|banha|benha)( |$|،)/i.test(city)) return 'yes';
  if (areas) return areas.some((a) => a.banha && (a.city || a.name) === city) ? 'yes' : 'no';
  return place?.banha === true ? 'yes' : place?.banha === false ? 'no' : 'unknown';
}
export const savedTryOn = () => tryOnAt(readShipTo());

/** The sentence for this shopper, or '' when the promise is not for him. */
export function tryOnText(state, ar) {
  if (state === 'no') return '';
  if (state === 'yes') return ar ? 'قيس وعاين مع المندوب قبل ما تدفع' : 'Try it on with the courier before you pay';
  return ar ? 'في بنها: قيس وعاين قبل ما تدفع' : 'In Banha: try it on before you pay';
}
