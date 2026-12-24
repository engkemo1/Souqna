/** Why an order was cancelled or not delivered. The keys match server/src/lib/order-guard.js. */
export const CANCEL_REASONS = [
  ['customer_changed', 'العميل غيّر رأيه'], ['no_answer', 'العميل مش بيرد'], ['refused', 'رفض الاستلام'], ['out_of_stock', 'القطعة مش متوفرة'],
  ['shipping_cost', 'مصاريف الشحن'], ['late', 'التأخير'], ['wrong_size', 'المقاس مش مناسب'], ['found_cheaper', 'لقى أرخص'], ['wrong_price', 'السعر كان غلط'],
  ['duplicate', 'طلب مكرر'], ['fake', 'طلب وهمي'], ['other', 'سبب تاني'],
];
export const SHOP_REASONS = [
  ['out_of_stock', 'القطعة مش متوفرة', 'Item not available'], ['customer_changed', 'العميل غيّر رأيه', 'Customer changed their mind'], ['no_answer', 'العميل مش بيرد', 'Customer does not answer'],
  ['wrong_price', 'السعر كان غلط', 'Wrong price'], ['other', 'سبب تاني', 'Another reason'],
];
export const SHOPPER_REASONS = [
  ['customer_changed', 'غيّرت رأيي', 'I changed my mind'], ['shipping_cost', 'مصاريف الشحن عالية', 'Delivery costs too much'], ['late', 'التوصيل هيتأخر', 'Delivery takes too long'],
  ['wrong_size', 'المقاس أو اللون غلط', 'Wrong size or colour'], ['found_cheaper', 'لقيته أرخص', 'Found it cheaper'], ['duplicate', 'طلبته مرتين بالغلط', 'Ordered twice by mistake'], ['other', 'سبب تاني', 'Another reason'],
];
export const ATTEMPT_REASONS = [
  ['no_answer', 'العميل مردّش'], ['not_home', 'العميل مش موجود'], ['refused', 'رفض الاستلام'], ['postponed', 'العميل طلب يأجّل'],
  ['wrong_address', 'العنوان مش واضح'], ['courier_issue', 'مشكلة عند المندوب'], ['other', 'سبب تاني'],
];
