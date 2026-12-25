import 'bilingual.dart';
import 'media.dart';
import 'order.dart';
import 'store.dart';

/// Signed-in owner account.
class OwnerUser {
  const OwnerUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    this.mustChangePassword = false,
    this.staffPerm,
  });

  final int id;
  final String name;
  final String email;
  final String role;
  final bool mustChangePassword;

  /// null = the store owner; otherwise the staff role: orders | catalog | manager.
  final String? staffPerm;

  OwnerUser copyWith({bool? mustChangePassword}) => OwnerUser(
        id: id,
        name: name,
        email: email,
        role: role,
        mustChangePassword: mustChangePassword ?? this.mustChangePassword,
        staffPerm: staffPerm,
      );

  static OwnerUser? tryFromJson(Map<String, dynamic> j) {
    if (j['id'] == null) return null;
    return OwnerUser(
      id: intOf(j['id']),
      name: (j['name'] ?? '').toString(),
      email: (j['email'] ?? '').toString(),
      role: (j['role'] ?? '').toString(),
      mustChangePassword: j['mustChangePassword'] == true,
      staffPerm: j['staffPerm'] is String ? j['staffPerm'] as String : null,
    );
  }
}

/// Response of login, /auth/me and the token refresh.
class OwnerSession {
  const OwnerSession({this.token, this.user, this.store, this.storeStatus = 'active', this.reviewNote});

  final String? token;
  final OwnerUser? user;
  final Store? store;

  /// pending (waiting for Twist's approval) / active / rejected / suspended
  final String storeStatus;
  final String? reviewNote;

  factory OwnerSession.fromJson(Map<String, dynamic> j) {
    final userMap = j['user'];
    final storeMap = j['store'];
    return OwnerSession(
      token: strOf(j['token']),
      user: userMap is Map<String, dynamic> ? OwnerUser.tryFromJson(userMap) : null,
      store: storeMap is Map<String, dynamic> ? Store.tryFromJson(storeMap) : null,
      storeStatus: storeMap is Map ? (strOf(storeMap['status']) ?? 'active') : 'active',
      reviewNote: storeMap is Map ? strOf(storeMap['reviewNote']) : null,
    );
  }
}

/// A row in the owner's order list (`orderCards()` on the server).
class OwnerOrderCard {
  const OwnerOrderCard({
    required this.id,
    required this.number,
    required this.status,
    required this.customer,
    required this.total,
    required this.createdAt,
    required this.itemsCount,
    this.phone,
    this.city,
    this.deliveryBy = '',
    this.next,
    this.late = false,
    this.note = '',
    this.waitingSwap = false,
  });

  /// store | platform | pickup
  final String deliveryBy;

  /// The next step this shop can take on the order (null = nothing left for the shop).
  final String? next;

  /// Waiting on the shop for too long.
  final bool late;

  /// The shop's own private note.
  final String note;

  /// A piece ran out and the shopper has not chosen a replacement yet.
  final bool waitingSwap;

  final int id;
  final String number;
  final String status;
  final String customer;
  final num total;
  final String? createdAt;
  final int itemsCount;
  final String? phone;
  final String? city;

  factory OwnerOrderCard.fromJson(Map<String, dynamic> j) => OwnerOrderCard(
        id: intOf(j['id']),
        number: (j['number'] ?? '').toString(),
        status: (j['status'] ?? '').toString(),
        customer: (j['customer'] ?? '').toString(),
        total: numOf(j['total']),
        createdAt: strOf(j['createdAt']),
        itemsCount: intOf(j['itemsCount']),
        phone: strOf(j['phone']),
        city: strOf(j['city']),
        deliveryBy: (j['deliveryBy'] ?? '').toString(),
        next: strOf(j['next']),
        late: j['late'] == true,
        note: (j['note'] ?? '').toString(),
        waitingSwap: j['waitingSwap'] == true,
      );
}

class OwnerOrdersPage {
  const OwnerOrdersPage({
    required this.items,
    required this.total,
    required this.page,
    required this.pages,
    required this.counts,
  });

  final List<OwnerOrderCard> items;
  final int total;
  final int page;
  final int pages;
  final Map<String, int> counts;

  factory OwnerOrdersPage.fromJson(Map<String, dynamic> j) {
    final rawCounts = j['counts'];
    return OwnerOrdersPage(
      items: ((j['items'] as List?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(OwnerOrderCard.fromJson)
          .toList(),
      total: intOf(j['total']),
      page: intOf(j['page']),
      pages: intOf(j['pages']).clamp(1, 1 << 30).toInt(),
      counts: rawCounts is Map
          ? rawCounts.map((k, v) => MapEntry(k.toString(), intOf(v)))
          : <String, int>{},
    );
  }
}

class OrderItemLine {
  const OrderItemLine({required this.name, required this.qty, required this.price, this.color, this.size, this.image, this.id = 0, this.returnedQty = 0, this.isGift = false, this.missing = false});

  /// Reported as sold out; the shopper has not chosen a replacement yet.
  final bool missing;

  final int id;
  final int returnedQty;
  final bool isGift;

  final MediaImage? image;
  final Bilingual name;
  final int qty;
  final num price;
  final String? color;
  final String? size;

  factory OrderItemLine.fromJson(Map<String, dynamic> j) => OrderItemLine(
        name: Bilingual.fromJson(j['name']),
        qty: intOf(j['qty']),
        price: numOf(j['price']),
        color: strOf(j['color']),
        size: strOf(j['size']),
        image: MediaImage.fromJson(j['image']),
        id: intOf(j['id']),
        returnedQty: intOf(j['returnedQty']),
        isGift: j['isGift'] == true,
        missing: j['missing'] == true,
      );
}

class OrderEvent {
  const OrderEvent({required this.status, required this.createdAt, this.note});

  final String status;
  final String? createdAt;
  final String? note;

  factory OrderEvent.fromJson(Map<String, dynamic> j) => OrderEvent(
        status: (j['status'] ?? '').toString(),
        // The server sends the raw column here (created_at), elsewhere camelCase.
        createdAt: strOf(j['created_at'] ?? j['createdAt']),
        note: strOf(j['note']),
      );
}

/// Full order for the owner's detail page.
class OwnerOrderDetail {
  const OwnerOrderDetail({
    required this.id,
    required this.number,
    required this.status,
    required this.next,
    required this.customerName,
    required this.total,
    required this.items,
    required this.events,
    this.phone,
    this.governorate,
    this.city,
    this.address,
    this.notes,
    this.subtotal,
    this.discount,
    this.shipping,
    this.createdAt,
    this.deliveryBy,
    this.coupon,
    this.platformDiscount = 0,
    this.hasDeliveryGroup = false,
    this.pickupBranch = '',
    this.refunded = 0,
    this.payment,
    this.storeNote,
    this.trustLevel = '',
    this.trustLabel = '',
    this.buyerConfirmed = false,
    this.canReportMissing = false,
    this.privateNote = '',
  });

  /// Only the shop sees it.
  final String privateNote;

  /// The shop may mark a piece as sold out (open order, no offer, not a reservation).
  final bool canReportMissing;

  /// green | yellow | red, from the number's past orders on Twist ('' = not known).
  final String trustLevel;
  final String trustLabel;
  final bool buyerConfirmed;

  final String? coupon;
  final num platformDiscount;
  final bool hasDeliveryGroup;
  final String pickupBranch;
  final num refunded;
  final String? payment;
  final String? storeNote;

  final int id;
  final String number;
  final String status;

  /// Statuses the owner may move this order to next.
  final List<String> next;
  final String customerName;
  final String? phone;
  final String? governorate;
  final String? city;
  final String? address;
  final String? notes;
  final num total;
  final num? subtotal;
  final num? discount;
  final num? shipping;
  final List<OrderItemLine> items;
  final List<OrderEvent> events;
  final String? createdAt;
  final String? deliveryBy;

  factory OwnerOrderDetail.fromJson(Map<String, dynamic> j) {
    final customer = j['customer'] is Map<String, dynamic>
        ? j['customer'] as Map<String, dynamic>
        : <String, dynamic>{};
    return OwnerOrderDetail(
      id: intOf(j['id']),
      number: (j['number'] ?? '').toString(),
      status: (j['status'] ?? '').toString(),
      next: ((j['next'] as List?) ?? const []).map((e) => e.toString()).toList(),
      customerName: (customer['name'] ?? '').toString(),
      phone: strOf(customer['phone'] ?? j['phone']),
      governorate: strOf(customer['governorate']),
      city: strOf(customer['city']),
      address: strOf(customer['address']),
      notes: strOf(j['notes']),
      total: numOf(j['total']),
      subtotal: j['subtotal'] == null ? null : numOf(j['subtotal']),
      discount: j['discount'] == null ? null : numOf(j['discount']),
      shipping: j['shipping'] == null ? null : numOf(j['shipping']),
      items: ((j['items'] as List?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(OrderItemLine.fromJson)
          .toList(),
      events: ((j['events'] as List?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(OrderEvent.fromJson)
          .toList(),
      createdAt: strOf(j['createdAt']),
      deliveryBy: strOf(j['deliveryBy']),
      coupon: strOf(j['coupon']),
      platformDiscount: numOf(j['platformDiscount']),
      hasDeliveryGroup: j['deliveryGroup'] != null,
      pickupBranch: (j['pickupBranch'] ?? '').toString(),
      refunded: numOf(j['refunded']),
      payment: strOf(j['payment']),
      storeNote: strOf(j['storeNote']),
      trustLevel: j['guard'] is Map ? '${(j['guard'] as Map)['level'] ?? ''}' : '',
      trustLabel: j['guard'] is Map ? '${(j['guard'] as Map)['label'] ?? ''}' : '',
      buyerConfirmed: j['guard'] is Map && (j['guard'] as Map)['buyerConfirmed'] == true,
      canReportMissing: j['canReportMissing'] == true,
      privateNote: (j['privateNote'] ?? '').toString(),
    );
  }
}

/// GET /owner/overview.
class OwnerOverview {
  const OwnerOverview({
    required this.todayOrders,
    required this.todaySales,
    required this.pending,
    required this.salesValue,
    required this.salesDelta,
    required this.ordersValue,
    required this.ordersDelta,
    required this.statusCounts,
    required this.recent,
    required this.lowStock,
  });

  final int todayOrders;
  final num todaySales;
  final int pending;
  final num salesValue;
  final num salesDelta;
  final int ordersValue;
  final num ordersDelta;
  final Map<String, int> statusCounts;
  final List<OwnerOrderCard> recent;
  final List<LowStockItem> lowStock;

  factory OwnerOverview.fromJson(Map<String, dynamic> j) {
    final today = j['today'] is Map<String, dynamic> ? j['today'] as Map<String, dynamic> : <String, dynamic>{};
    final kpis = j['kpis'] is Map<String, dynamic> ? j['kpis'] as Map<String, dynamic> : <String, dynamic>{};
    final sales = kpis['sales'] is Map<String, dynamic> ? kpis['sales'] as Map<String, dynamic> : <String, dynamic>{};
    final orders = kpis['orders'] is Map<String, dynamic> ? kpis['orders'] as Map<String, dynamic> : <String, dynamic>{};
    final rawCounts = j['statusCounts'];
    return OwnerOverview(
      todayOrders: intOf(today['orders']),
      todaySales: numOf(today['sales']),
      pending: intOf(today['pending']),
      salesValue: numOf(sales['value']),
      salesDelta: numOf(sales['delta']),
      ordersValue: intOf(orders['value']),
      ordersDelta: numOf(orders['delta']),
      statusCounts: rawCounts is Map
          ? rawCounts.map((k, v) => MapEntry(k.toString(), intOf(v)))
          : <String, int>{},
      recent: ((j['recentOrders'] as List?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(OwnerOrderCard.fromJson)
          .toList(),
      lowStock: ((j['lowStock'] as List?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(LowStockItem.fromJson)
          .toList(),
    );
  }
}

class LowStockItem {
  const LowStockItem({required this.id, required this.name, required this.stock});

  final int id;
  final Bilingual name;
  final int stock;

  factory LowStockItem.fromJson(Map<String, dynamic> j) => LowStockItem(
        id: intOf(j['id']),
        name: Bilingual.fromJson(j['name']),
        stock: intOf(j['stock']),
      );
}
