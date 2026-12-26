/** «تصميم خاص»: what the pages share (names, steps, and this phone's own requests). */
export const KIND_AR = { graduation: 'تخرّج / دفعة', company: 'شركة / موظفين', restaurant: 'مطعم / كافيه', team: 'مدرسة / فريق / نادي', baby: 'طقم سبوع', dress: 'فستان بتصميمك', suit: 'بدلة بتصميمك', event: 'مناسبة', other: 'تصميم خاص' };
/** Kinds where a printed piece and a list of sizes make sense. */
export const GROUP_KINDS = ['graduation', 'company', 'restaurant', 'team', 'event'];
export const STATUS_AR = { new: 'وصلنا طلبك', contacted: 'بنتفق على التفاصيل', quoted: 'عرض السعر جاهز', agreed: 'اتفقنا', in_progress: 'بيتنفّذ', done: 'جاهز', cancelled: 'ملغي' };
export const STEPS = [['new', 'الطلب وصل'], ['quoted', 'العرض'], ['agreed', 'الاتفاق'], ['in_progress', 'التنفيذ'], ['done', 'جاهز']];
/** 0-based place on the line above; «contacted» is still before the offer. */
export const stepOf = (status) => (status === 'contacted' ? 0 : Math.max(0, STEPS.findIndex(([s]) => s === status)));

const KEY = 'bo.custom.mine';
export const myRequests = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l.filter((x) => x?.token) : []; } catch { return []; } };
export const rememberRequest = (x) => { try { localStorage.setItem(KEY, JSON.stringify([x, ...myRequests().filter((y) => y.token !== x.token)].slice(0, 15))); } catch { /* private mode */ } };
export const forgetRequest = (token) => { try { localStorage.setItem(KEY, JSON.stringify(myRequests().filter((y) => y.token !== token))); } catch { /* ignore */ } };
