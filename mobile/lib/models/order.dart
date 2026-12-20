import 'bilingual.dart';
import 'media.dart';

/// Arabic labels for order statuses (same meaning as the web dashboard).
const orderStatusLabels = <String, String>{
  'pending': 'جديد',
  'confirmed': 'مؤكد',
  'processing': 'جاري التجهيز',
  'shipped': 'خرج للتوصيل',
  'delivered': 'تم التسليم',
  'cancelled': 'ملغي',
};

String statusLabel(String status) => orderStatusLabels[status] ?? status;

num numOf(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
int intOf(Object? v) => numOf(v).toInt();
String? strOf(Object? v) => v?.toString();

/// One priced line returned by POST /stores/:slug/quote.
class QuoteLine {
  const QuoteLine({
    required this.productId,
    required this.variantId,
    required this.name,
    required this.price,
    required this.qty,
    required this.available,
    this.color,
    this.size,
    this.error,
    this.image,
  });

  final int productId;
  final int? variantId;
  final Bilingual name;
  final num price;
  final int qty;
  final int available;
  final String? color;
  final String? size;

  /// `out_of_stock`, `insufficient_stock`, `unavailable`, or null when the line is fine.
  final String? error;
  final MediaImage? image;

  factory QuoteLine.fromJson(Map<String, dynamic> j) => QuoteLine(
        productId: intOf(j['productId']),
        variantId: j['variantId'] == null ? null : intOf(j['variantId']),
        name: Bilingual.fromJson(j['name']),
        price: numOf(j['price']),
        qty: intOf(j['qty']),
        available: intOf(j['available']),
        color: strOf(j['color']),
        size: strOf(j['size']),
        error: strOf(j['error']),
        image: MediaImage.fromJson(j['image']),
      );
}

/// Server-side price check of the basket. The app never calculates money itself.
class Quote {
  const Quote({
    required this.lines,
    required this.subtotal,
    required this.discount,
    required this.shipping,
    required this.total,
    required this.hasErrors,
    this.couponError,
  });

  final List<QuoteLine> lines;
  final num subtotal;
  final num discount;
  final num shipping;
  final num total;
  final bool hasErrors;
  final String? couponError;

  factory Quote.fromJson(Map<String, dynamic> j) {
    final lines = ((j['lines'] as List?) ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(QuoteLine.fromJson)
        .toList();
    return Quote(
      lines: lines,
      subtotal: numOf(j['subtotal']),
      discount: numOf(j['discount']),
      shipping: numOf(j['shipping']),
      total: numOf(j['total']),
      hasErrors: j['hasErrors'] == true || lines.any((l) => l.error != null),
      couponError: strOf(j['couponError']),
    );
  }

  /// The quote line that matches a basket line (same product and variant).
  QuoteLine? lineFor(int productId, int? variantId) {
    for (final line in lines) {
      if (line.productId == productId && line.variantId == variantId) return line;
    }
    return null;
  }
}

/// Result of POST /stores/:slug/orders.
class PlacedOrder {
  const PlacedOrder({required this.number, required this.total, required this.trackToken});

  final String number;
  final num total;
  final String trackToken;

  factory PlacedOrder.fromJson(Map<String, dynamic> order) => PlacedOrder(
        number: (order['number'] ?? '').toString(),
        total: numOf(order['total']),
        trackToken: (order['trackToken'] ?? '').toString(),
      );
}
