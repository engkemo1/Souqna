import 'dart:async';

import '../data/repository.dart';
import '../state/buyer.dart';
import '../state/cart.dart';

/// Tells the server what is in a signed-in shopper's basket, so a basket left behind gets one reminder (and a price drop on it is told).
/// Same as the website: nothing is sent for a guest, and an empty basket or an order cancels it.
class CartReminder {
  CartReminder(this._repo, this._cart, this._buyer) {
    _cart.addListener(_later);
    _buyer.addListener(_later);
  }

  final Repository _repo;
  final CartState _cart;
  final BuyerState _buyer;
  Timer? _timer;
  String _sent = '';

  void _later() {
    _timer?.cancel();
    _timer = Timer(const Duration(seconds: 4), _send);
  }

  Future<void> _send() async {
    if (!_buyer.signedIn) {
      _sent = '';
      return;
    }
    final lines = [
      for (final l in _cart.lines) {'productId': l.productId, 'qty': l.qty, 'price': l.price ?? 0, 'name': l.name},
    ];
    final now = '$lines';
    if (now == _sent || (_sent.isEmpty && lines.isEmpty)) return;
    try {
      await _repo.saveCartSnapshot(lines);
      _sent = now;
    } catch (_) {
      // the next change tries again
    }
  }
}
