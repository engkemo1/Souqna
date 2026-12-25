/** Common clothing colours offered as one-tap choices (hex, Arabic, English). */
export const COLOR_PRESETS = [
  ['#111111', 'أسود', 'Black'], ['#FFFFFF', 'أبيض', 'White'], ['#F5F5DC', 'أوف وايت', 'Off-white'], ['#D8C3A5', 'بيج', 'Beige'], ['#C19A6B', 'جملي', 'Camel'], ['#A0714F', 'هافان', 'Havana'], ['#6B4423', 'بني', 'Brown'],
  ['#808080', 'رمادي', 'Grey'], ['#1F2A44', 'كحلي', 'Navy'], ['#2980B9', 'أزرق', 'Blue'], ['#A7C7E7', 'لبني', 'Light blue'], ['#4A6FA5', 'جينز', 'Denim'], ['#1F5F6B', 'بترولي', 'Petrol'], ['#2E7D32', 'أخضر', 'Green'],
  ['#556B2F', 'زيتي', 'Olive'], ['#A8D8C0', 'مينت', 'Mint'], ['#C0392B', 'أحمر', 'Red'], ['#6D1A36', 'نبيتي', 'Burgundy'], ['#F4A6C0', 'بينك', 'Pink'], ['#E8A0BF', 'روز', 'Rose'], ['#8E6BBF', 'بنفسجي', 'Purple'],
  ['#F1C40F', 'أصفر', 'Yellow'], ['#E67E22', 'برتقالي', 'Orange'], ['#D4AF37', 'ذهبي', 'Gold'], ['#C0C0C0', 'فضي', 'Silver'],
];
export const sameHex = (a, b) => String(a || '').toUpperCase() === String(b || '').toUpperCase();
