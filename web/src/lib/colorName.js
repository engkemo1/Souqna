/** Arabic colour name for a hex (the closest of the shop's known colours), so an order line can say "اللون: نبيتي" instead of only showing a dot. */
const TABLE = [
  ['أسود', '#111111'], ['أسود', '#1C1C1E'], ['أبيض', '#FFFFFF'], ['أبيض', '#F4F3EF'], ['رمادي', '#808080'], ['رمادي', '#8E9096'], ['كحلي', '#1F2A44'], ['كحلي', '#1F2B4D'],
  ['أزرق', '#2980B9'], ['أزرق', '#30558F'], ['لبني', '#A7C7E7'], ['سماوي', '#87CEEB'], ['أحمر', '#C0392B'], ['أحمر', '#B3343A'], ['نبيتي', '#6D1A36'], ['نبيتي', '#6E2433'],
  ['أخضر', '#2E7D32'], ['أخضر', '#3F7A55'], ['زيتي', '#556B2F'], ['زيتي', '#4E5A3A'], ['بيج', '#D8C3A5'], ['بيج', '#D9C6A5'], ['بني', '#6B4423'], ['بني', '#7A5634'],
  ['جملي', '#C19A6B'], ['أصفر', '#F1C40F'], ['أصفر', '#E2C044'], ['برتقالي', '#E67E22'], ['برتقالي', '#E07A3A'], ['بنفسجي', '#8E6BBF'], ['بنفسجي', '#6C4E8C'],
  ['بينك', '#F4A6C0'], ['بينك', '#E8A5B5'], ['روز', '#E8A0BF'], ['أوف وايت', '#F5F5DC'], ['ذهبي', '#D4AF37'], ['فضي', '#C0C0C0'], ['كافيه', '#8B6B4A'], ['هافان', '#A0714F'],
  ['كشمير', '#C8B6A6'], ['بترولي', '#1F5F6B'], ['مينت', '#A8D8C0'], ['ليموني', '#BFD630'], ['جينز', '#4A6FA5'],
];
const rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export function colorName(hex) {
  const t = rgb(hex); if (!t) return '';
  let best = '', bd = 1e9;
  for (const [name, h] of TABLE) { const c = rgb(h); const d = Math.hypot(c[0] - t[0], c[1] - t[1], c[2] - t[2]); if (d < bd) { bd = d; best = name; } }
  return bd <= 60 ? best : '';
}
