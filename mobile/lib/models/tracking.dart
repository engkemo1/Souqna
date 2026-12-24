/// Order tracking without login: `GET /api/track/:token` returns `{ order: {...} }`.
/// Only non-sensitive fields come back (first name, city, masked phone, never the street address).
library;

import 'media.dart';

const trackStatusLabels = <String, String>{
  'pending': 'مستنيين تأكيد المحل',
  'confirmed': 'الطلب اتأكد',
  'processing': 'بيتجهّز',
  'shipped': 'في الطريق ليك',
  'delivered': 'اتسلّم',
  'cancelled': 'اتلغى',
};

const _reasonLabels = <String, String>{
  'expired': 'انتهت مدة الحجز',
  'unavailable': 'القطعة مش متاحة',
  'no_show': 'محدش جه يستلم',
  'not_confirmed': 'المحل مأكدش الطلب',
};

Map<String, dynamic> _map(Object? v) => v is Map<String, dynamic> ? v : <String, dynamic>{};

List<Map<String, dynamic>> _list(Object? v) =>
    v is List ? v.whereType<Map<String, dynamic>>().toList() : <Map<String, dynamic>>[];

String? _str(Object? v) {
  if (v is String && v.trim().isNotEmpty) return v;
  if (v is num) return v.toString();
  return null;
}

num _num(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);

/// Bilingual field `{ar, en}`: Arabic first, English as fallback.
String _ar(Object? v) {
  final m = _map(v);
  return _str(m['ar']) ?? _str(m['en']) ?? '';
}

/// Server timestamps are UTC `YYYY-MM-DD HH:MM:SS` (no zone). Returns local time.
DateTime? _date(Object? v) {
  final s = _str(v);
  if (s == null) return null;
  var iso = s.contains('T') ? s : s.replaceFirst(' ', 'T');
  if (!iso.endsWith('Z') && !RegExp(r'[+-]\d\d:?\d\d$').hasMatch(iso)) iso = '${iso}Z';
  return DateTime.tryParse(iso)?.toLocal();
}

class TrackEvent {
  const TrackEvent({required this.status, this.at, this.reason});

  final String status;
  final DateTime? at;
  /// Set only for pickup reservations that ended without a sale.
  final String? reason;

  String? get reasonLabel => reason == null ? null : _reasonLabels[reason];

  factory TrackEvent.fromJson(Map<String, dynamic> j) => TrackEvent(
        status: _str(j['status']) ?? '',
        at: _date(j['created_at']),
        reason: _str(j['reason']),
      );
}

class TrackedItem {
  const TrackedItem({
    required this.name,
    required this.qty,
    required this.price,
    this.color,
    this.size,
    this.isGift = false,
    this.image,
    this.productId,
    this.reviewed = false,
  });

  /// Null when the product was removed from the shop.
  final int? productId;
  /// The shopper already reviewed this product from this order.
  final bool reviewed;
  final MediaImage? image;
  final String name;
  final int qty;
  final num price;
  final String? color;
  final String? size;
  final bool isGift;

  factory TrackedItem.fromJson(Map<String, dynamic> j) => TrackedItem(
        name: _ar(j['name']),
        qty: _num(j['qty']).toInt(),
        price: _num(j['price']),
        color: _str(j['color']),
        size: _str(j['size']),
        isGift: j['isGift'] == true,
        image: MediaImage.fromJson(j['image']),
        productId: j['productId'] is num ? (j['productId'] as num).toInt() : null,
        reviewed: j['reviewed'] == true,
      );
}

class TrackedOrder {
  const TrackedOrder({
    required this.number,
    required this.token,
    required this.status,
    required this.deliveryBy,
    required this.firstName,
    required this.city,
    required this.maskedPhone,
    required this.subtotal,
    required this.discount,
    required this.shipping,
    required this.total,
    required this.items,
    required this.events,
    required this.storeName,
    required this.storeAddress,
    this.storePhone,
    this.createdAt,
    this.reserveUntil,
    this.expectedDelivery,
    this.deliveryDelayed = false,
    this.delayNote,
    this.canCancel = false,
    this.canConfirm = false,
    this.buyerConfirmed = false,
  });

  /// The shopper can still tell us they are expecting this order («أكّد طلبي»).
  final bool canConfirm;
  final bool buyerConfirmed;

  final String number;
  final String token;
  final String status;
  /// `home` or `pickup`.
  final String deliveryBy;
  final String firstName;
  final String city;
  final String maskedPhone;
  final num subtotal;
  final num discount;
  final num shipping;
  final num total;
  final List<TrackedItem> items;
  final List<TrackEvent> events;
  final String storeName;
  final String storeAddress;
  final String? storePhone;
  final DateTime? createdAt;
  final DateTime? reserveUntil;
  /// `YYYY-MM-DD` in Cairo time.
  final String? expectedDelivery;
  final bool deliveryDelayed;
  final String? delayNote;
  /// The server allows the shopper to cancel now (only while the shop has not started preparing).
  final bool canCancel;

  bool get isPickup => deliveryBy == 'pickup';
  bool get isCancelled => status == 'cancelled';

  /// Steps a shopper sees on the timeline, in order.
  List<String> get steps => isPickup
      ? const ['pending', 'confirmed', 'delivered']
      : const ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];

  /// Index of the current status on the timeline, or -1 when it is not on it (cancelled).
  int get stepIndex => steps.indexOf(status);

  factory TrackedOrder.fromJson(Map<String, dynamic> j) {
    final store = _map(j['store']);
    return TrackedOrder(
      number: _str(j['number']) ?? '',
      token: _str(j['token']) ?? '',
      status: _str(j['status']) ?? 'pending',
      deliveryBy: _str(j['deliveryBy']) ?? 'home',
      firstName: _str(j['firstName']) ?? '',
      city: _str(j['city']) ?? '',
      maskedPhone: _str(j['phone']) ?? '',
      subtotal: _num(j['subtotal']),
      discount: _num(j['discount']),
      shipping: _num(j['shipping']),
      total: _num(j['total']),
      items: _list(j['items']).map(TrackedItem.fromJson).toList(),
      events: _list(j['events']).map(TrackEvent.fromJson).toList(),
      storeName: _ar(store['name']),
      storeAddress: _ar(store['address']),
      storePhone: _str(store['phone']),
      createdAt: _date(j['createdAt']),
      reserveUntil: _date(j['reserveUntil']),
      expectedDelivery: _str(j['expectedDelivery']),
      deliveryDelayed: j['deliveryDelayed'] == true,
      delayNote: _str(j['delayNote']),
      canCancel: j['canCancel'] == true,
      canConfirm: j['canConfirm'] == true,
      buyerConfirmed: j['buyerConfirmed'] == true,
    );
  }
}
