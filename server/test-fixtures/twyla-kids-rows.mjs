import fs from 'node:fs';
const base = JSON.parse(fs.readFileSync(new URL('./real-catalog-snapshot.json', import.meta.url), 'utf8'));
const tpl = base.find((r) => r.department === 'men') ;
let id = 5000;
const mk = (name, department, audience, price, o = {}) => ({ ...tpl, id: ++id, slug: 'x' + id, name_ar: name, name_en: o.en || name, description_ar: '', description_en: '', price, department, audience, dept_parent: department.split('_')[0], dept_grand: department.split('_')[0], dept_name: o.dn || name, cat_text: o.cat || name, moda_key: null, size_list: o.sizes || '', sizes_json: JSON.stringify((o.sizes || '').split(',').filter(Boolean)), color_text: o.color || '', attrs_json: o.attrs ? JSON.stringify(o.attrs) : '{}', stock: 6, track_stock: 1, photo_mismatch: 0, store_slug: 'kids1', store_name_ar: 'محل الأطفال' });
export const rows = [...base,
  mk('طقم ولادي شيك', 'kids_boys', 'boys', 350, { attrs: { age: 'toddler' } }),
  mk('طقم أولادي صيفي', 'kids_boys', 'boys', 380, { attrs: { age: 'toddler' } }),
  mk('تيشيرت اولادي قطن', 'kids_boys', 'boys', 150, { sizes: '2-3 سنين,3-4 سنين' }),
  mk('بنطلون جينز اولادي', 'kids_boys', 'boys', 260, { sizes: '2-3 سنين,3-4 سنين' }),
  mk('كوتشي اولادي', 'kids_boys', 'boys', 420, { sizes: '25,26,27,28' }),
  mk('هودي أطفال ميلتون', 'kids_boys', 'boys', 300, { sizes: '3-4 سنين,5-6 سنين' }),
  mk('فستان بناتي كاجوال', 'kids_girls', 'girls', 400, { sizes: '4-5 سنين,6-7 سنين' }),
  mk('كروكس حريمي', 'women_shoes', 'women', 450, { sizes: '37,38,39' }),
  mk('جلوجز حريمي', 'women_shoes', 'women', 350, { sizes: '37,38,39' }),
  mk('جزمة رجالي جلد', 'men_shoes', 'men', 650, { sizes: '42,43,44' }),
  mk('كوتشي رجالي رياضي', 'men_shoes', 'men', 550, { sizes: '42,43,44' }),
  mk('سلوبيت نيو بورن قطن', 'kids_newborn', 'kids', 120, { sizes: '0-3 شهور' }),
  mk('طقم مولود 3 قطع هدية', 'kids_newborn', 'kids', 300, { attrs: { age: 'newborn' } }),
  mk('شنطة مدرسية اطفال', 'kids_accessories', 'kids', 250),
];
