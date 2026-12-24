import 'package:flutter/foundation.dart';

/// A coupon that arrived with a link (`/market-cart?coupon=BACKxxxx`): checkout fills and applies it by itself.
final ValueNotifier<String?> pendingCoupon = ValueNotifier<String?>(null);

final _codeShape = RegExp(r'^[A-Za-z0-9_-]{3,24}$');

/// Returns the code upper-cased when it looks like a coupon, otherwise null (links are untrusted input).
String? cleanCoupon(String? raw) {
  final c = (raw ?? '').trim();
  return _codeShape.hasMatch(c) ? c.toUpperCase() : null;
}
