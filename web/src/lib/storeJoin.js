/* What a shop tells us when it asks to join: shared by the sign-up form and the «waiting for approval» page. Same lists as the app (mobile/lib/util/store_join.dart). */
export const KINDS = ['ملابس حريمي', 'ملابس رجالي', 'ملابس أطفال', 'أحذية', 'شنط وإكسسوار', 'عبايات وحجاب', 'تجميل', 'غير كده'];
// the towns around the first shops, then every governorate: where the next shops ask from decides where Twist opens next
export const CITIES = [['Banha', 'بنها'], ['طوخ', 'طوخ'], ['قها', 'قها'], ['كفر شكر', 'كفر شكر'], ['شبين القناطر', 'شبين القناطر'], ['القناطر الخيرية', 'القناطر الخيرية'], ['قليوب', 'قليوب'], ['الخانكة', 'الخانكة'], ['شبرا الخيمة', 'شبرا الخيمة'], ['القاهرة', 'القاهرة'], ['الجيزة', 'الجيزة'], ['الإسكندرية', 'الإسكندرية'], ['المنوفية', 'المنوفية'], ['الغربية', 'الغربية'], ['الشرقية', 'الشرقية'], ['الدقهلية', 'الدقهلية'], ['البحيرة', 'البحيرة'], ['كفر الشيخ', 'كفر الشيخ'], ['دمياط', 'دمياط'], ['بورسعيد', 'بورسعيد'], ['الإسماعيلية', 'الإسماعيلية'], ['السويس', 'السويس'], ['الفيوم', 'الفيوم'], ['بني سويف', 'بني سويف'], ['المنيا', 'المنيا'], ['أسيوط', 'أسيوط'], ['سوهاج', 'سوهاج'], ['قنا', 'قنا'], ['الأقصر', 'الأقصر'], ['أسوان', 'أسوان'], ['البحر الأحمر', 'البحر الأحمر'], ['مطروح', 'مطروح'], ['شمال سيناء', 'شمال سيناء'], ['جنوب سيناء', 'جنوب سيناء'], ['الوادي الجديد', 'الوادي الجديد'], ['أخرى', 'مدينة تانية']];
export const cityName = (v) => CITIES.find(([k]) => k === v)?.[1] || v || '';
export const PIECES = [['few', 'أقل من 20'], ['some', 'من 20 لـ 100'], ['many', 'أكتر من 100']];
export const SELLS_FROM = [['street', 'محل', 'الزباين بتيجي تشتري'], ['home', 'من البيت', 'من غير محل'], ['online', 'صفحة أونلاين', 'فيسبوك أو انستجرام']];
export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const nameOf = (list, v) => list.find(([k]) => k === v)?.[1] || '';

/** One shop may sell several kinds: they travel as one line, «أحذية، شنط وإكسسوار». */
export const splitKinds = (v) => String(v || '').split('،').map((x) => x.trim()).filter(Boolean);
export const toggleKind = (v, k) => { const s = splitKinds(v); return (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]).join('، '); };

/** '14:30' → '2:30 م'. */
export const timeName = (v) => { const [h, m] = String(v || '').split(':').map(Number); return Number.isFinite(h) ? `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'ص' : 'م'}` : ''; };
export const hoursText = (h) => (h?.open ? `من ${timeName(h.open)} لـ ${timeName(h.close)}${(h.off ?? h.dayOff) != null ? `، إجازة ${DAYS[h.off ?? h.dayOff]}` : ''}` : '');

/** Signed up but not approved yet: it can see its request, not add or change anything (the server refuses it too). */
export const isWaiting = (store) => store?.status === 'pending' || store?.status === 'rejected';
