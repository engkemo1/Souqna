import 'dart:math';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../data/repository.dart';
import '../models/order.dart';
import '../state/buyer.dart';
import '../state/cart.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_states.dart';
import '../widgets/net_image.dart';
import 'order_done_screen.dart';

final _egyptPhone = RegExp(r'^01[0125][0-9]{8}$');

const _couponMessages = <String, String>{
  'coupon_invalid': 'الكود مش صحيح',
  'coupon_expired': 'الكود انتهى',
  'coupon_not_started': 'الكود لسه ما بدأش',
  'coupon_used_up': 'الكود اتستخدم بالكامل',
  'coupon_min_subtotal': 'الطلب أقل من الحد الأدنى للكود',
  'coupon_not_combinable': 'الكود ده مش بيتجمع مع العروض التانية',
  'coupon_already_used': 'استخدمت الكود ده قبل كده',
  'coupon_first_order_only': 'الكود ده لأول طلب بس',
};

/// Delivery details, optional coupon, and placing the order (cash on delivery).
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key, required this.storeSlug, required this.storeName});

  final String storeSlug;
  final String storeName;

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _governorate = TextEditingController();
  final _city = TextEditingController();
  final _address = TextEditingController();
  final _notes = TextEditingController();
  final _coupon = TextEditingController();

  Quote? _quote;
  String? _appliedCoupon;
  String? _couponError;
  bool _loadingQuote = true;
  bool _placing = false;
  String? _quoteError;

  @override
  void initState() {
    super.initState();
    _prefill();
    _requote();
  }

  /// Fills the form with the details the shopper used last time on this device.
  void _prefill() {
    final saved = context.read<SavedState>().customer;
    _governorate.text = 'القليوبية';
    final buyer = context.read<BuyerState>();
    if (saved == null) {
      if (buyer.signedIn) {
        _name.text = buyer.name;
        _phone.text = buyer.phone;
      }
      return;
    }
    _name.text = saved.name;
    _phone.text = saved.phone;
    if (saved.governorate.isNotEmpty) _governorate.text = saved.governorate;
    _city.text = saved.city;
    _address.text = saved.address;
  }

  @override
  void dispose() {
    for (final c in [_name, _phone, _governorate, _city, _address, _notes, _coupon]) {
      c.dispose();
    }
    super.dispose();
  }

  CartState get _cart => context.read<CartState>();
  Repository get _repo => context.read<Repository>();

  /// Re-prices the basket on the server, optionally with a coupon.
  Future<void> _requote({String? coupon}) async {
    setState(() {
      _loadingQuote = true;
      _quoteError = null;
    });
    try {
      final quote = await _repo.quote(widget.storeSlug, _cart.toQuoteItems(), coupon: coupon);
      if (!mounted) return;
      setState(() {
        if (quote.couponError != null) {
          _couponError = _couponMessages[quote.couponError] ?? 'الكود مش متاح';
          _appliedCoupon = null;
        } else {
          _couponError = null;
          _quote = quote;
          _appliedCoupon = coupon;
        }
        _loadingQuote = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _quoteError = errorText(e);
        _loadingQuote = false;
      });
    }
  }

  Future<void> _applyCoupon() async {
    final code = _coupon.text.trim();
    if (code.isEmpty) {
      setState(() => _couponError = null);
      await _requote();
      return;
    }
    await _requote(coupon: code);
  }

  String _newIdempotencyKey() =>
      '${DateTime.now().microsecondsSinceEpoch}-${Random().nextInt(1 << 30)}';

  Future<void> _placeOrder() async {
    final quote = _quote;
    if (quote == null || quote.hasErrors) return;
    if (!(_form.currentState?.validate() ?? false)) return;
    final saved = context.read<SavedState>();
    setState(() => _placing = true);
    try {
      final placed = await _repo.placeOrder(widget.storeSlug, {
        'name': _name.text.trim(),
        'phone': _phone.text.trim(),
        'governorate': _governorate.text.trim(),
        'city': _city.text.trim(),
        'address': _address.text.trim(),
        'notes': _notes.text.trim(),
        'storeNote': '',
        if (_appliedCoupon != null) 'coupon': _appliedCoupon,
        'items': _cart.toQuoteItems(),
        'expectedTotal': quote.total.round(),
        'idempotencyKey': _newIdempotencyKey(),
      });
      // Remember the details and the order on this device (best effort, never blocks the success screen).
      await saved.saveCustomer(CustomerDetails(
        name: _name.text.trim(),
        phone: _phone.text.trim(),
        governorate: _governorate.text.trim(),
        city: _city.text.trim(),
        address: _address.text.trim(),
      ));
      await saved.remember(
        token: placed.trackToken,
        number: placed.number,
        storeName: widget.storeName,
      );
      _cart.clear();
      if (!mounted) return;
      Navigator.of(context).pushAndRemoveUntil(
        MaterialPageRoute(
          builder: (_) => OrderDoneScreen(
            number: placed.number,
            total: placed.total,
            trackToken: placed.trackToken,
          ),
        ),
        (route) => route.isFirst,
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'price_changed' || e.code == 'cart_changed' || e.code == 'coupon_used_up') {
        // The basket or prices moved on the server: show the fresh quote instead of charging a different amount.
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
        await _requote(coupon: _appliedCoupon);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _placing = false);
    }
  }

  String? _required(String? value, {int min = 2, String message = 'اكتب الحقل ده'}) {
    final v = value?.trim() ?? '';
    return v.length < min ? message : null;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: AppBar(
        title: const Text('إتمام الطلب'),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(34),
          child: Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(LucideIcons.store, size: 14, color: kMuted),
                const SizedBox(width: 6),
                Flexible(child: Text(widget.storeName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12.5, fontWeight: FontWeight.w600))),
                const Text('  ·  دفع عند الاستلام', style: TextStyle(color: kOk, fontSize: 12.5, fontWeight: FontWeight.w700)),
              ],
            ),
          ),
        ),
      ),
      body: _quoteError != null && _quote == null
          ? ErrorView(message: _quoteError!, onRetry: () => _requote(coupon: _appliedCoupon))
          : Column(
              children: [
                Expanded(
                  child: Form(
                    key: _form,
                    child: ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        _itemsCard(),
                        const SizedBox(height: 12),
                        _card('بيانات التوصيل', LucideIcons.truck, [
                        _field(_name, 'الاسم', icon: LucideIcons.user, validator: (v) => _required(v, min: 2, message: 'اكتب اسمك')),
                        _field(
                          _phone,
                          'رقم الموبايل',
                          icon: LucideIcons.phone,
                          keyboardType: TextInputType.phone,
                          validator: (v) => _egyptPhone.hasMatch(v?.trim() ?? '')
                              ? null
                              : 'رقم موبايل مصري صحيح (01xxxxxxxxx)',
                        ),
                        _field(_governorate, 'المحافظة', icon: LucideIcons.map, validator: (v) => _required(v, message: 'اكتب المحافظة')),
                        _field(_city, 'المدينة / المنطقة', icon: LucideIcons.mapPin, validator: (v) => _required(v, message: 'اكتب المدينة')),
                        _field(
                          _address,
                          'العنوان بالتفصيل',
                          icon: LucideIcons.house,
                          maxLines: 2,
                          validator: (v) => _required(v, min: 6, message: 'اكتب العنوان بالتفصيل'),
                        ),
                        _field(_notes, 'ملاحظات (اختياري)', maxLines: 2),
                        ]),
                        const SizedBox(height: 12),
                        _card('كود خصم', LucideIcons.ticketPercent, [
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _coupon,
                                textCapitalization: TextCapitalization.characters,
                                decoration: InputDecoration(
                                  hintText: 'اكتب الكود',
                                  errorText: _couponError,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            OutlinedButton(
                              onPressed: _loadingQuote ? null : _applyCoupon,
                              child: const Text('تطبيق'),
                            ),
                          ],
                        ),
                        ]),
                        const SizedBox(height: 12),
                        _card('الدفع', LucideIcons.banknote, [
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(color: const Color(0xFFEAF7EF), borderRadius: BorderRadius.circular(12)),
                            child: const Row(
                              children: [
                                Image(image: AssetImage('assets/brand/ic-cod.webp'), width: 44, height: 44),
                                SizedBox(width: 10),
                                Expanded(
                                  child: Text(
                                    'الدفع عند الاستلام، وتقدر تقيس وتعاين مع المندوب قبل ما تدفع.',
                                    style: TextStyle(color: kOk, fontWeight: FontWeight.w700, height: 1.5),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ]),
                        const SizedBox(height: 12),
                        _summary(),
                      ],
                    ),
                  ),
                ),
                Container(
                  decoration: const BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
                    boxShadow: [BoxShadow(color: Color(0x1A03244D), blurRadius: 20, offset: Offset(0, -6))],
                  ),
                  child: SafeArea(
                    top: false,
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                      child: Row(
                        children: [
                          Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text('الإجمالي', style: TextStyle(color: kMuted, fontSize: 12)),
                              Text(formatEgp(_quote?.total ?? 0), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
                            ],
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: FilledButton(
                              style: FilledButton.styleFrom(minimumSize: const Size(0, 52), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                              onPressed: (_placing || _loadingQuote || _quote == null || _quote!.hasErrors) ? null : _placeOrder,
                              child: _placing
                                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                                  : const FittedBox(fit: BoxFit.scaleDown, child: Text('اطلب دلوقتي', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
    );
  }

  Widget _card(String title, IconData icon, List<Widget> children) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: kLine),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(11)),
                  child: Icon(icon, color: kOrange, size: 18),
                ),
                const SizedBox(width: 10),
                Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: kNavy)),
              ],
            ),
            const SizedBox(height: 12),
            ...children,
          ],
        ),
      );

  /// What is being ordered, so the shopper can check it before paying.
  Widget _itemsCard() {
    final lines = context.watch<CartState>().lines;
    return _card('طلبك (${lines.length})', LucideIcons.shoppingBag, [
      for (final l in lines)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: SizedBox(width: 52, height: 64, child: NetImage(url: l.image)),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text(
                      [if (l.size != null) l.size!, 'الكمية ${l.qty}'].join(' · '),
                      style: const TextStyle(color: kMuted, fontSize: 12.5),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
    ]);
  }

  Widget _field(
    TextEditingController controller,
    String label, {
    int maxLines = 1,
    TextInputType? keyboardType,
    IconData? icon,
    FormFieldValidator<String>? validator,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        maxLines: maxLines,
        keyboardType: keyboardType,
        validator: validator,
        decoration: InputDecoration(labelText: label, prefixIcon: icon == null ? null : Icon(icon, size: 19)),
      ),
    );
  }

  Widget _summary() {
    final quote = _quote;
    if (_loadingQuote && quote == null) {
      return const Center(child: CircularProgressIndicator());
    }
    if (quote == null) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: kLine),
      ),
      child: Column(
        children: [
          _row('المجموع الفرعي', formatEgp(quote.subtotal)),
          if (quote.discount > 0) _row('الخصم', '- ${formatEgp(quote.discount)}'),
          _row('التوصيل', quote.shipping == 0 ? 'مجاناً' : formatEgp(quote.shipping)),
          const Divider(height: 20),
          _row('الإجمالي', formatEgp(quote.total), bold: true),
          if (quote.hasErrors)
            const Padding(
              padding: EdgeInsets.only(top: 8),
              child: Text(
                'فيه منتجات مش متاحة دلوقتي. ارجع للسلة وعدّلها.',
                style: TextStyle(color: kSale),
              ),
            ),
        ],
      ),
    );
  }

  Widget _row(String label, String value, {bool bold = false}) {
    final style = TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(children: [Text(label, style: style), const Spacer(), Text(value, style: style)]),
    );
  }
}
