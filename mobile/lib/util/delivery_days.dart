const _weekdays = ['الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت', 'الحد'];
const _months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/// A delivery day as people say it: «بكرة», «بعد بكرة», else «الخميس 18 ديسمبر».
String _dayWord(int days, DateTime today) {
  if (days == 1) return 'بكرة';
  if (days == 2) return 'بعد بكرة';
  final d = DateTime(today.year, today.month, today.day + days);
  return '${_weekdays[d.weekday - 1]} ${d.day} ${_months[d.month - 1]}';
}

/// «يوصلك بكرة» / «يوصلك من بكرة لـ السبت 20 ديسمبر» (same wording as the website's `arrivalText`).
String arrivalText(int min, int max, DateTime today) {
  final from = min < 1 ? 1 : min;
  final to = max < from ? from : max;
  return from == to ? 'يوصلك ${_dayWord(from, today)}' : 'يوصلك من ${_dayWord(from, today)} لـ ${_dayWord(to, today)}';
}

/// Before the shopper gives an address: Banha first, then the rest of Egypt. A shop far from Banha has one range.
List<({String place, String text})> storeArrivalLines({required int deliveryDays, required bool nearBanha, DateTime? today}) {
  final now = today ?? DateTime.now();
  final d = deliveryDays < 1 ? 1 : deliveryDays;
  final far = d < 3 ? 3 : d;
  if (!nearBanha) return [(place: '', text: arrivalText(d, far, now))];
  return [(place: 'داخل بنها', text: arrivalText(d, d, now)), (place: 'خارج بنها', text: arrivalText(d, far, now))];
}

/// The shop's own exchange period, or '' when it takes none.
String exchangeLabel(int days) => switch (days) {
      <= 0 => '',
      1 => 'استبدال خلال يوم',
      2 => 'استبدال خلال يومين',
      <= 10 => 'استبدال خلال $days أيام',
      _ => 'استبدال خلال $days يوم',
    };
