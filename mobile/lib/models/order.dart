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
  const PlacedOrder({required this.number, required this.total, required this.trackToken, this.storeName = ''});

  final String number;
  final num total;
  final String trackToken;
  final String storeName;

  factory PlacedOrder.fromJson(Map<String, dynamic> order) => PlacedOrder(
        number: (order['number'] ?? '').toString(),
        total: numOf(order['total']),
        trackToken: (order['trackToken'] ?? '').toString(),
        storeName: order['store'] is Map ? Bilingual.fromJson(order['store']).pick() : '',
      );
}

/// Result of POST /marketplace/delivery-fee: the one courier fee for the whole basket.
/// One way to ship a mixed basket: the fee, whether it is still to be agreed by phone, the days it takes, and (split only) the shipments.
class ShipmentOption {
  const ShipmentOption({required this.fee, required this.pending, required this.days, this.groups = const []});

  final num fee;
  final bool pending;
  final int days;
  final List<({List<String> slugs, int days})> groups;

  factory ShipmentOption.fromJson(Object? raw) {
    final j = raw is Map<String, dynamic> ? raw : <String, dynamic>{};
    final groups = <({List<String> slugs, int days})>[];
    final list = j['groups'];
    if (list is List) {
      for (final g in list) {
        if (g is Map) {
          final slugs = g['slugs'] is List ? (g['slugs'] as List).map((e) => '$e').toList() : <String>[];
          groups.add((slugs: slugs, days: numOf(g['days']).toInt()));
        }
      }
    }
    return ShipmentOption(fee: numOf(j['fee']), pending: j['pending'] == true, days: numOf(j['days']).toInt(), groups: groups);
  }
}

/// The server sends this when the stores in the basket deliver in different times: the shopper picks one shipment or one per delivery time.
class MixedShipments {
  const MixedShipments({required this.together, required this.split});

  final ShipmentOption together;
  final ShipmentOption split;

  static MixedShipments? tryFromJson(Object? raw) {
    if (raw is! Map<String, dynamic>) return null;
    return MixedShipments(together: ShipmentOption.fromJson(raw['together']), split: ShipmentOption.fromJson(raw['split']));
  }
}

class DeliveryFee {
  const DeliveryFee({required this.fee, required this.pending, required this.platformFree, this.mixed});

  final num fee;

  /// The area is not on the price list: the fee is agreed by phone after the order.
  final bool pending;
  final bool platformFree;

  /// Not null when the stores' delivery times differ (the shopper chooses how to ship).
  final MixedShipments? mixed;

  factory DeliveryFee.fromJson(Map<String, dynamic> j) => DeliveryFee(
        fee: numOf(j['fee']),
        pending: j['feeStatus'] == 'pending',
        platformFree: j['platformFree'] == true,
        mixed: MixedShipments.tryFromJson(j['mixed']),
      );
}
