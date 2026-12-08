import { fmtNum } from './adminApi.js';

/* Small text helpers for the visitors admin pages (Arabic-first, RTL-safe). */

const PLACES = {
  'Shubra El Kheima': 'شبرا الخيمة', 'Shibin al Kawm': 'شبين الكوم', 'Shibin El Kom': 'شبين الكوم', 'Kafr El Sheikh': 'كفر الشيخ', 'Kafr ash Shaykh': 'كفر الشيخ',
  'North Sinai': 'شمال سيناء', 'South Sinai': 'جنوب سيناء', 'New Valley': 'الوادي الجديد', 'Red Sea': 'البحر الأحمر', 'Port Said': 'بورسعيد',
  'Al Qalyubiyah': 'القليوبية', 'Al Qalyubiyya': 'القليوبية', 'Qalyubia': 'القليوبية', 'Al Minufiyah': 'المنوفية', 'Monufia': 'المنوفية', 'Menofia': 'المنوفية',
  'Al Gharbiyah': 'الغربية', 'Gharbia': 'الغربية', 'Ad Daqahliyah': 'الدقهلية', 'Dakahlia': 'الدقهلية', 'Ash Sharqiyah': 'الشرقية', 'Sharqia': 'الشرقية',
  'Al Buhayrah': 'البحيرة', 'Beheira': 'البحيرة', 'Al Iskandariyah': 'الإسكندرية', 'Alexandria': 'الإسكندرية', 'Al Qahirah': 'القاهرة', 'Cairo': 'القاهرة',
  'Al Jizah': 'الجيزة', 'Giza': 'الجيزة', 'Damietta': 'دمياط', 'Ismailia': 'الإسماعيلية', 'Suez': 'السويس', 'Faiyum': 'الفيوم', 'Fayoum': 'الفيوم',
  'Beni Suef': 'بني سويف', 'Minya': 'المنيا', 'Asyut': 'أسيوط', 'Assiut': 'أسيوط', 'Sohag': 'سوهاج', 'Qena': 'قنا', 'Luxor': 'الأقصر', 'Aswan': 'أسوان', 'Matrouh': 'مطروح',
  'Banha': 'بنها', 'Benha': 'بنها', 'Tanta': 'طنطا', 'Mansoura': 'المنصورة', 'Zagazig': 'الزقازيق', 'Qalyub': 'قليوب', 'Khanka': 'الخانكة', 'Tukh': 'طوخ', 'Toukh': 'طوخ',
  'Kafr Shukr': 'كفر شكر', 'Damanhur': 'دمنهور', 'Mahalla': 'المحلة', 'El Mahalla El Kubra': 'المحلة الكبرى', '6th of October': 'السادس من أكتوبر', 'New Cairo': 'القاهرة الجديدة',
  'Nasr City': 'مدينة نصر', 'Heliopolis': 'مصر الجديدة', 'Obour': 'العبور', 'Shorouk': 'الشروق', 'Egypt': 'مصر',
};
const KEYS = Object.keys(PLACES).sort((a, b) => b.length - a.length);
const PLACE_RE = new RegExp(`(^|[^A-Za-z])(${KEYS.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![A-Za-z])`, 'gi');
const LOWER = Object.fromEntries(KEYS.map((k) => [k.toLowerCase(), PLACES[k]]));

/** Latin place names (from the IP lookup) → Arabic. Unknown names are left as they are. */
export const arPlace = (s) => (s ? String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(PLACE_RE, (m, pre, name) => pre + (LOWER[name.toLowerCase()] || name)) : s); // «Banhā» (with a macron) → Banha → بنها

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const arDigits = (s) => String(s).replace(/\d/g, (d) => AR_DIGITS[d]);

/** Alert / feed sentence: Arabic city names, Arabic digits, and the #CODE kept LTR so the # doesn't jump to the wrong side. */
export function RichText({ text }) {
  const parts = String(arPlace(text) || '').split(/(#[A-Za-z0-9]{3,8})/g);
  return parts.map((p, i) => (/^#[A-Za-z0-9]{3,8}$/.test(p)
    ? <bdi key={i} dir="ltr" className="font-bold">{p}</bdi>
    : <span key={i}>{arDigits(p)}</span>));
}

/** The visitor code with its # (e.g. #7556) — isolated so it reads the same in RTL text. */
export const Code = ({ id, className = '' }) => <bdi dir="ltr" className={className}>#{(id || '').slice(0, 4).toUpperCase()}</bdi>;

/** Stat number: a clear "0" instead of the Arabic-Indic dot-like zero. */
export const num0 = (n) => (!n ? '0' : fmtNum(n));
