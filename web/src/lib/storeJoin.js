/* What a shop tells us when it asks to join: shared by the sign-up form and the «waiting for approval» page. */
export const KINDS = ['ملابس حريمي', 'ملابس رجالي', 'ملابس أطفال', 'أحذية', 'شنط وإكسسوار', 'عبايات وحجاب', 'تجميل', 'غير كده'];
export const CITIES = [['Banha', 'بنها'], ['طوخ', 'طوخ'], ['قليوب', 'قليوب'], ['شبرا الخيمة', 'شبرا الخيمة'], ['القاهرة', 'القاهرة'], ['أخرى', 'مدينة تانية']];
export const cityName = (v) => CITIES.find(([k]) => k === v)?.[1] || v || '';

/** Signed up but not approved yet: it can see its request, not add or change anything (the server refuses it too). */
export const isWaiting = (store) => store?.status === 'pending' || store?.status === 'rejected';
