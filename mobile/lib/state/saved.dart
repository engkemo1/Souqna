import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Small key/value storage. The app uses [PrefsStorage]; tests pass a fake.
abstract class KeyValueStorage {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
}

class PrefsStorage implements KeyValueStorage {
  @override
  Future<String?> read(String key) async => (await SharedPreferences.getInstance()).getString(key);

  @override
  Future<void> write(String key, String value) async {
    await (await SharedPreferences.getInstance()).setString(key, value);
  }
}

/// A placed order remembered on this device. Only the private token and display fields are kept.
class SavedOrderRef {
  const SavedOrderRef({required this.token, required this.number, required this.storeName});

  final String token;
  final String number;
  final String storeName;

  Map<String, dynamic> toJson() => {'token': token, 'number': number, 'storeName': storeName};

  static SavedOrderRef? fromJson(Object? raw) {
    if (raw is! Map) return null;
    final token = raw['token'];
    final number = raw['number'];
    if (token is! String || token.isEmpty || number is! String) return null;
    final store = raw['storeName'];
    return SavedOrderRef(token: token, number: number, storeName: store is String ? store : '');
  }
}

/// The shopper's delivery details, so checkout does not ask for them again.
class CustomerDetails {
  const CustomerDetails({
    this.name = '',
    this.phone = '',
    this.governorate = '',
    this.city = '',
    this.address = '',
  });

  final String name;
  final String phone;
  final String governorate;
  final String city;
  final String address;

  Map<String, dynamic> toJson() => {
        'name': name,
        'phone': phone,
        'governorate': governorate,
        'city': city,
        'address': address,
      };

  static CustomerDetails? fromJson(Object? raw) {
    if (raw is! Map) return null;
    String field(String key) {
      final v = raw[key];
      return v is String ? v : '';
    }

    return CustomerDetails(
      name: field('name'),
      phone: field('phone'),
      governorate: field('governorate'),
      city: field('city'),
      address: field('address'),
    );
  }
}

/// Everything the app keeps on the device: placed orders (for "طلباتي") and the customer's details.
class SavedState extends ChangeNotifier {
  SavedState({KeyValueStorage? storage}) : _storage = storage;

  static const maxOrders = 40;
  static const _ordersKey = 'my_orders_v1';
  static const _customerKey = 'customer_v1';

  final KeyValueStorage? _storage;
  List<SavedOrderRef> _orders = [];
  CustomerDetails? _customer;

  List<SavedOrderRef> get orders => List.unmodifiable(_orders);
  List<String> get tokens => _orders.map((o) => o.token).toList(growable: false);
  CustomerDetails? get customer => _customer;

  /// Loads what was saved. Broken values are ignored so the app still starts.
  Future<void> restore() async {
    final storage = _storage;
    if (storage == null) return;
    try {
      final raw = await storage.read(_ordersKey);
      if (raw != null && raw.isNotEmpty) {
        final list = jsonDecode(raw);
        if (list is List) {
          _orders = list
              .map(SavedOrderRef.fromJson)
              .whereType<SavedOrderRef>()
              .take(maxOrders)
              .toList();
        }
      }
    } catch (_) {
      _orders = [];
    }
    try {
      final raw = await storage.read(_customerKey);
      if (raw != null && raw.isNotEmpty) {
        _customer = CustomerDetails.fromJson(jsonDecode(raw));
      }
    } catch (_) {
      _customer = null;
    }
    notifyListeners();
  }

  /// Adds a placed order to the top of "طلباتي". Keeps the newest [maxOrders].
  Future<void> remember({required String token, required String number, required String storeName}) async {
    _orders = [
      SavedOrderRef(token: token, number: number, storeName: storeName),
      ..._orders.where((o) => o.token != token),
    ].take(maxOrders).toList();
    notifyListeners();
    await _write(_ordersKey, jsonEncode(_orders.map((o) => o.toJson()).toList()));
  }

  /// Removes orders the server no longer knows about.
  Future<void> forgetTokens(Iterable<String> tokens) async {
    final drop = tokens.toSet();
    final before = _orders.length;
    _orders = _orders.where((o) => !drop.contains(o.token)).toList();
    if (_orders.length == before) return;
    notifyListeners();
    await _write(_ordersKey, jsonEncode(_orders.map((o) => o.toJson()).toList()));
  }

  Future<void> saveCustomer(CustomerDetails details) async {
    _customer = details;
    notifyListeners();
    await _write(_customerKey, jsonEncode(details.toJson()));
  }

  Future<void> _write(String key, String value) async {
    final storage = _storage;
    if (storage == null) return;
    try {
      await storage.write(key, value);
    } catch (_) {
      // Best effort: the app keeps working in memory if the device refuses the write.
    }
  }
}
