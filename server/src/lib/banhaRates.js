/**
 * Delivery price list for Banha and the villages around it (from the printed sheet).
 * One price per destination area for a single store; each extra store in the same basket adds EXTRA_STORE_FEE.
 * Areas that are not on the list get no price: the order is placed and customer service calls the customer
 * with the shipping cost (existing "pending delivery fee" flow).
 */
export const EXTRA_STORE_FEE = 5;

export const PAPER_RATES = [
  // 25
  ['الفلل', 25], ['أهرام', 25], ['الفحص', 25], ['أتريب', 25], ['نصف أتريب', 25], ['علوم', 25], ['كفر الجزار', 25], ['وسط البلد', 25], ['الموقف', 25], ['الزهور', 25], ['الترعة', 25],
  // 30
  ['المدينة', 30], ['بن سينا', 30], ['منشية', 30], ['كفر مناقر', 30], ['بطا', 30],
  // 35
  ['بطا القاعات', 35], ['عزبة الزراعة', 35], ['الحرس', 35], ['السوق', 35], ['البرنس', 35], ['كفر سعد', 35], ['مساكن بطا', 35],
  // 40
  ['الرملة', 40], ['السلام', 40], ['المتيني', 40], ['الخلايلة', 40], ['مفارق الزقازيق', 40], ['ورورة', 40], ['الوكالة', 40], ['مساكن طابا', 40],
  // 45 - 55
  ['ميت راضي', 45],
  ['عزبة الترزي', 50], ['الرمالي', 50], ['أجهور الرمل', 50], ['عزبة القلة', 50],
  ['ميت عاصم', 55], ['كفر أبو ذكري', 55], ['كفر أبو زكري', 55], ['كفر ابوزكري', 55], ['ميت السباع', 55], ['عزبة أبو فرج', 55], ['دملو', 55], ['جمجرة القديمة', 55], ['عزبة ذكي', 55],
  // 60 - 65
  ['عرب الرمل', 60], ['كفر بطا', 60], ['جمجرة الجديدة', 60], ['الشموت', 60], ['عزبة أبو باشا', 60], ['سندهور', 60],
  ['نقباس', 65], ['ميت الحوفيين', 65], ['ميت العطار', 65],
  // 70 - 75
  ['عزبة نجيب', 70], ['كفر سندهور', 70], ['الفاروقية', 70], ['كفر مويس', 70], ['كفر الحصة', 70], ['اسطنها', 70], ['السقاينة', 70], ['الخضراوية', 70], ['بقيرة', 70], ['شبلنجة', 70],
  ['كفر عامر ورضوان', 70], ['عزبة أبو جرف', 70], ['الشيخ قويسنا', 70],
  ['الحصة', 75], ['كفر الأربعين', 75],
  // 80 - 90
  ['فرسيس', 80], ['كفر علي', 80], ['اسنيت', 80], ['كفر كردي', 80], ['مجول', 80], ['صناعية قويسنا', 80], ['كفر أبو زهرة', 80], ['عرب أبو ذكري', 80], ['بلتان', 80], ['العبادلة', 80], ['طوخ', 80], ['قويسنا', 80], ['القطيفة', 80],
  ['طحلة', 90], ['الشقر', 90], ['مياي', 90], ['كفر فرسيس', 90], ['كفر عطا الله', 90], ['مسجد الخضر', 90], ['ميت برة', 90], ['كفر شكر', 90], ['مشيرف', 90],
  // 100 - 140
  ['كفر العرب', 100], ['مشتهر', 100], ['تصفا', 100], ['العمار', 100], ['العزيزية', 100], ['كفر طحلة', 100], ['كفر الشيخ بنها', 100],
  ['كفر الجمال', 110], ['كفر العمار', 110],
  ['مرصفا', 120], ['كفر تصفا', 120], ['شبرا بخوم', 120], ['مزلقان ذكي', 120], ['دندنا', 120], ['بتمدة', 120],
  ['ترسا', 130], ['جزيرة بلي', 130], ['كفر الفقهاء', 140],
  // 150 - 200
  ['دجوي', 150], ['ساحل دجوي', 150], ['كياد دجوي', 150], ['قها', 150], ['سنديون', 150], ['ميت كنانة', 150],
  ['شبين الكوم', 170], ['طنان', 170],
  ['برشوم', 180], ['أجهور الكبرى', 180], ['طنط الجزيرة', 180],
  ['منيا القمح', 200], ['بركة السبع', 200], ['قليوب', 200],
  // far destinations
  ['المأي', 220], ['الباجور', 230], ['شبين القناطر', 350], ['القناطر الخيرية', 350], ['أشمون', 400], ['منوف', 400], ['شبرا الخيمة', 400],
  ['6 أكتوبر', 550], ['تجمع أول', 550], ['الشيخ زايد', 600],
];

const norm = (v) => String(v || '').trim().toLocaleLowerCase('ar-EG')
  .replace(/[ً-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[,\-،_.]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * One-time import (guarded by an app_settings flag so later edits in the admin are never overwritten).
 * - existing rows for the same area are updated to the sheet price (distance pricing switched off),
 * - new areas are added for every governorate ('*'),
 * - the old generic "Banha / بنها" row is removed (the customer must name a neighbourhood),
 * - the per-extra-store fee is set to EXTRA_STORE_FEE.
 */
export function importPaperRates(db) {
  if (db.prepare("SELECT 1 FROM app_settings WHERE key='delivery_paper_rates_v1'").get()) return;
  db.exec('BEGIN');
  try {
    const rows = db.prepare('SELECT id, governorate, city FROM delivery_rates').all();
    const byNorm = new Map();
    for (const r of rows) { const k = norm(r.city); if (!byNorm.has(k)) byNorm.set(k, []); byNorm.get(k).push(r.id); }
    const upd = db.prepare('UPDATE delivery_rates SET fee=?, distance_km=NULL WHERE id=?');
    const ins = db.prepare("INSERT OR IGNORE INTO delivery_rates(governorate, city, fee, distance_km) VALUES('*', ?, ?, NULL)");
    for (const [city, fee] of PAPER_RATES) {
      const ids = byNorm.get(norm(city));
      if (ids?.length) for (const id of ids) upd.run(fee, id);
      else ins.run(city, fee);
    }
    db.prepare("DELETE FROM delivery_rates WHERE lower(governorate)='qalyubia' AND city IN ('Banha','بنها') AND distance_km IS NOT NULL").run();
    db.prepare("INSERT INTO app_settings(key,value) VALUES('delivery_extra_pickup_stop_fee',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(String(EXTRA_STORE_FEE));
    db.prepare("INSERT INTO app_settings(key,value) VALUES('delivery_paper_rates_v1','1')").run();
    db.exec('COMMIT');
    console.log(`[delivery] imported ${PAPER_RATES.length} area prices from the price sheet`);
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    console.error(`[delivery] price sheet import failed: ${e.message}`);
  }
}


/** Approximate map location of each area on the sheet (from Google Places; a few are marked approximate in the admin chat). */
export const PAPER_COORDS = [
  ['الفلل', 30.4766, 31.1818],
  ['أتريب', 30.4720, 31.1936],
  ['علوم', 30.4637, 31.1851],
  ['كفر الجزار', 30.4797, 31.1595],
  ['وسط البلد', 30.4666, 31.1836],
  ['الموقف', 30.4737, 31.1977],
  ['الترعة', 30.4742, 31.1868],
  ['الفحص', 30.4577, 31.1982],
  ['أهرام', 30.4627, 31.1795],
  ['الزهور', 30.4687, 31.1800],
  ['نصف أتريب', 30.4720, 31.1848],
  ['المدينة', 30.4631, 31.1772],
  ['منشية', 30.4660, 31.2197],
  ['كفر مناقر', 30.4459, 31.1705],
  ['بطا', 30.4609, 31.1684],
  ['بن سينا', 30.4893, 31.1891],
  ['بطا القاعات', 30.4632, 31.1740],
  ['عزبة الزراعة', 30.4449, 31.1688],
  ['الحرس', 30.4499, 31.1808],
  ['السوق', 30.4481, 31.1886],
  ['البرنس', 30.4622, 31.1922],
  ['كفر سعد', 30.4885, 31.1982],
  ['مساكن بطا', 30.4610, 31.1683],
  ['الرملة', 30.4430, 31.1596],
  ['السلام', 30.4524, 31.1885],
  ['المتيني', 30.4454, 31.1966],
  ['الخلايلة', 30.4344, 31.1841],
  ['مفارق الزقازيق', 30.4577, 31.1987],
  ['ورورة', 30.4901, 31.1811],
  ['الوكالة', 30.4632, 31.1669],
  ['مساكن طابا', 30.4441, 31.1837],
  ['ميت راضي', 30.4976, 31.2095],
  ['الرمالي', 30.4616, 31.2082],
  ['أجهور الرمل', 30.4997, 31.1510],
  ['ميت عاصم', 30.4246, 31.1782],
  ['كفر أبو ذكري', 30.4587, 31.1544],
  ['كفر أبو زكري', 30.4587, 31.1544],
  ['كفر ابوزكري', 30.4587, 31.1544],
  ['ميت السباع', 30.4525, 31.2267],
  ['عزبة أبو فرج', 30.4862, 31.2186],
  ['دملو', 30.5004, 31.1956],
  ['جمجرة القديمة', 30.5023, 31.2157],
  ['عزبة ذكي', 30.4677, 31.2103],
  ['عرب الرمل', 30.5197, 31.1417],
  ['كفر بطا', 30.4568, 31.1438],
  ['جمجرة الجديدة', 30.4995, 31.2294],
  ['الشموت', 30.4300, 31.2105],
  ['عزبة أبو باشا', 30.4724, 31.1444],
  ['سندهور', 30.4142, 31.1945],
  ['نقباس', 30.4476, 31.2334],
  ['ميت الحوفيين', 30.5152, 31.2088],
  ['ميت العطار', 30.4403, 31.1423],
  ['عزبة نجيب', 30.4829, 31.2194],
  ['كفر سندهور', 30.4108, 31.1736],
  ['كفر مويس', 30.4796, 31.2342],
  ['كفر الحصة', 30.4009, 31.1911],
  ['اسطنها', 30.4574, 31.1207],
  ['السقاينة', 30.3853, 31.1911],
  ['الخضراوية', 30.5234, 31.1482],
  ['بقيرة', 30.4501, 31.1394],
  ['شبلنجة', 30.4731, 31.2610],
  ['كفر عامر ورضوان', 30.5208, 31.2319],
  ['عزبة أبو جرف', 30.4160, 31.1645],
  ['الشيخ قويسنا', 30.5625, 31.1599],
  ['الحصة', 30.3833, 31.2136],
  ['كفر الأربعين', 30.4918, 31.2343],
  ['فرسيس', 30.4023, 31.2051],
  ['كفر علي', 30.5327, 31.2269],
  ['اسنيت', 30.5326, 31.2501],
  ['كفر كردي', 30.5064, 31.2457],
  ['مجول', 30.3969, 31.1768],
  ['صناعية قويسنا', 30.5407, 31.1806],
  ['كفر أبو زهرة', 30.4492, 31.2583],
  ['عرب أبو ذكري', 30.5299, 31.1857],
  ['بلتان', 30.3808, 31.1628],
  ['العبادلة', 30.3580, 31.1467],
  ['طوخ', 30.3534, 31.2018],
  ['قويسنا', 30.5625, 31.1599],
  ['القطيفة', 30.4732, 31.2755],
  ['طحلة', 30.4070, 31.1380],
  ['الشقر', 30.5083, 31.2749],
  ['مياي', 30.3684, 31.1461],
  ['كفر فرسيس', 30.4113, 31.2154],
  ['كفر عطا الله', 30.4418, 31.2591],
  ['مسجد الخضر', 30.4413, 31.1166],
  ['ميت برة', 30.5458, 31.2090],
  ['كفر شكر', 30.5490, 31.2655],
  ['مشيرف', 30.4296, 31.1168],
  ['كفر العرب', 30.4126, 31.2254],
  ['مشتهر', 30.3527, 31.2209],
  ['تصفا', 30.5672, 31.2833],
  ['العمار', 30.3425, 31.1291],
  ['العزيزية', 30.4892, 31.2884],
  ['كفر طحلة', 30.3979, 31.1332],
  ['كفر الشيخ بنها', 30.4267, 31.2555],
  ['كفر الجمال', 30.3300, 31.1938],
  ['كفر العمار', 30.3335, 31.1467],
  ['مرصفا', 30.4076, 31.2477],
  ['كفر تصفا', 30.5690, 31.3035],
  ['شبرا بخوم', 30.5768, 31.2174],
  ['مزلقان ذكي', 30.4853, 31.1703],
  ['دندنا', 30.3339, 31.2087],
  ['بتمدة', 30.4262, 31.2822],
  ['ترسا', 30.3023, 31.1911],
  ['جزيرة بلي', 30.4170, 31.2931],
  ['كفر الفقهاء', 30.3237, 31.1257],
  ['دجوي', 30.3841, 31.1145],
  ['ساحل دجوي', 30.4030, 31.1078],
  ['كياد دجوي', 30.3650, 31.1109],
  ['قها', 30.2826, 31.2086],
  ['سنديون', 30.2496, 31.2060],
  ['ميت كنانة', 30.3857, 31.2613],
  ['شبين الكوم', 30.5503, 31.0106],
  ['طنان', 30.2432, 31.2431],
  ['برشوم', 30.3286, 31.1109],
  ['أجهور الكبرى', 30.2997, 31.1496],
  ['طنط الجزيرة', 30.3582, 31.0828],
  ['منيا القمح', 30.5131, 31.3460],
  ['بركة السبع', 30.6358, 31.0870],
  ['قليوب', 30.1782, 31.2065],
  ['المأي', 30.5342, 30.9754],
  ['الباجور', 30.4338, 31.0564],
  ['شبين القناطر', 30.3114, 31.3229],
  ['القناطر الخيرية', 30.1913, 31.1337],
  ['أشمون', 30.2945, 30.9782],
  ['منوف', 30.4642, 30.9360],
  ['6 أكتوبر', 29.9611, 30.9296],
  ['تجمع أول', 30.0591, 31.4441],
  ['الشيخ زايد', 30.0382, 30.9794],
  ['شبرا الخيمة', 30.1234, 31.2609],
];

/**
 * One-time: fill lat/lng on the delivery_rates rows that match a sheet area. Later edits in the admin are never overwritten.
 */
export function importPaperCoords(db) {
  if (db.prepare("SELECT 1 FROM app_settings WHERE key='delivery_paper_coords_v1'").get()) return;
  db.exec('BEGIN');
  try {
    const rows = db.prepare('SELECT id, city FROM delivery_rates WHERE lat IS NULL').all();
    const byNorm = new Map();
    for (const r of rows) { const k = norm(r.city); if (!byNorm.has(k)) byNorm.set(k, []); byNorm.get(k).push(r.id); }
    const upd = db.prepare('UPDATE delivery_rates SET lat=?, lng=? WHERE id=?');
    let n = 0;
    for (const [city, lat, lng] of PAPER_COORDS) for (const id of byNorm.get(norm(city)) || []) { upd.run(lat, lng, id); n += 1; }
    db.prepare("INSERT INTO app_settings(key,value) VALUES('delivery_paper_coords_v1','1')").run();
    db.exec('COMMIT');
    console.log(`[delivery] set map locations on ${n} areas`);
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    console.error(`[delivery] map locations import failed: ${e.message}`);
  }
}


/**
 * Price list of "الطيار" (second printed sheet, read from the photo). Newer than PAPER_RATES, so where the same area appears
 * the price here wins. Combined cells ("مساكن بطا - عزبة السلام") are split so a customer can pick either name.
 * Two cells on the sheet have NO price (كفر منصور in the second block, منشية العمار): they are left out on purpose,
 * so those areas stay "the Twist team will tell you the shipping cost".
 */
export const SHEET_V2_RATES = [
  // inside Banha
  ['الفلل', 25], ['أهرام', 25], ['بعد الفحص', 25], ['علوم', 25],
  ['مساكن الموالح', 30], ['وسط البلد', 30], ['المحطة', 30], ['المنشية', 30], ['فنون تطبيقية', 30], ['تمريض', 30], ['حاسبات ومعلومات', 30], ['حقوق', 30], ['كفر الجزار', 30],
  ['كفر مناقر', 35], ['عزبة الزراعة', 35], ['الحرس', 35], ['عزبة السوق', 35], ['البرنس', 35], ['بطا', 35],
  ['ورورة', 40], ['مساكن بطا', 40], ['عزبة السلام', 40], ['الرملة', 40], ['الوكالة', 40], ['عزبة المتيني', 40],
  ['دملو', 55], ['كفر بطا', 60], ['كفر أبو ذكرى', 60], ['بقيرة', 70],
  // outside
  ['قويسنا', 80], ['أجهور', 60], ['بلتان', 80], ['طوخ', 80], ['سندنهور', 60], ['كفر سندنهور', 70], ['مول العابد', 75], ['ميت عاصم', 60], ['الشموت', 60],
  ['ميت السباع', 45], ['نقباس', 65], ['شبلنجة', 75], ['كفر الشيخ إبراهيم', 100], ['العزيزية', 100], ['كفر شكر', 90], ['اسنيت', 80], ['كفر منصور', 75],
  ['ميت راضي', 45], ['جمجرة', 60], ['طحلة', 90], ['كفر طحلة', 100], ['ميت العطار', 70], ['اسطنها', 75], ['عرب الرمل', 65],
  // villages / far
  ['كفر سعد', 35], ['فرسيس', 90], ['كفر مويس', 75], ['المنطقة الصناعية', 70], ['كفر العرب', 100], ['كفر عامر', 75], ['كفر علي', 80], ['ميت برة', 95], ['مسجد الخضر', 90],
  ['مشتهر', 100], ['شبين القناطر', 350], ['كفر فرسيس', 90], ['مرصفا', 120], ['عطا الله', 90], ['قها', 150], ['تصفا', 150], ['كفر تصفا', 130],
  ['الفاروقية', 70], ['عزبة أبو باشا', 65], ['ميت الحوفيين', 75], ['الشقر', 90],
];

/**
 * One-time (flag delivery_sheet_only_v1): the customer's area list = exactly the printed sheet.
 * Removes every priced area whose name is not on SHEET_V2_RATES (old paper-list leftovers and spelling variants such as
 * «كفر ابوزكري» / «كفر أبو زكري») and keeps a single row per name. Orders already placed keep their own city text.
 * The wildcard row (city '*') and governorate-level rows (empty city) are left alone. Areas removed here can still be typed
 * by a customer (then the Twist team quotes the shipping) or re-added later in the admin; the flag stops this from running again.
 */
export function keepSheetAreasOnly(db) {
  if (db.prepare("SELECT 1 FROM app_settings WHERE key='delivery_sheet_only_v1'").get()) return;
  if (!db.prepare("SELECT 1 FROM app_settings WHERE key='delivery_paper_rates_v2'").get()) return; // sheet not imported (failed): never wipe the list
  db.exec('BEGIN');
  try {
    const allowed = new Set(SHEET_V2_RATES.map(([city]) => norm(city)));
    const rows = db.prepare("SELECT id, city FROM delivery_rates WHERE city <> '*' AND city <> '' ORDER BY id").all();
    const seen = new Set(); const del = db.prepare('DELETE FROM delivery_rates WHERE id=?'); let removed = 0;
    for (const r of rows) {
      const k = norm(r.city);
      if (!allowed.has(k) || seen.has(k)) { del.run(r.id); removed += 1; } else seen.add(k);
    }
    db.prepare("INSERT INTO app_settings(key,value) VALUES('delivery_sheet_only_v1','1')").run();
    db.exec('COMMIT');
    console.log(`[delivery] area list limited to the price sheet: removed ${removed}, kept ${seen.size}`);
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    console.error(`[delivery] sheet-only cleanup failed: ${e.message}`);
  }
}

/** One-time (flag delivery_paper_rates_v2): apply SHEET_V2_RATES. Existing areas are repriced, new ones added; nothing is deleted. */
export function importSheetRatesV2(db) {
  if (db.prepare("SELECT 1 FROM app_settings WHERE key='delivery_paper_rates_v2'").get()) return;
  db.exec('BEGIN');
  try {
    const rows = db.prepare('SELECT id, city FROM delivery_rates').all();
    const byNorm = new Map();
    for (const r of rows) { const k = norm(r.city); if (!byNorm.has(k)) byNorm.set(k, []); byNorm.get(k).push(r.id); }
    const upd = db.prepare('UPDATE delivery_rates SET fee=?, distance_km=NULL WHERE id=?');
    const ins = db.prepare("INSERT OR IGNORE INTO delivery_rates(governorate, city, fee, distance_km) VALUES('*', ?, ?, NULL)");
    let changed = 0; let added = 0;
    for (const [city, fee] of SHEET_V2_RATES) {
      const ids = byNorm.get(norm(city));
      if (ids?.length) { for (const id of ids) upd.run(fee, id); changed += ids.length; } else { ins.run(city, fee); added += 1; }
    }
    db.prepare("INSERT INTO app_settings(key,value) VALUES('delivery_paper_rates_v2','1')").run();
    db.exec('COMMIT');
    console.log(`[delivery] price sheet v2: repriced ${changed}, added ${added} areas`);
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    console.error(`[delivery] price sheet v2 import failed: ${e.message}`);
  }
}
