import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../util/pending_coupon.dart';
import '../api/api_client.dart';
import '../data/repository.dart';
import '../models/order.dart';
import '../state/buyer.dart';
import '../state/cart.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/net_image.dart';
import 'order_done_screen.dart';

final _egyptPhone = RegExp(r'^01[0125][0-9]{8}$');

/// The 27 governorates: the server's code (what the courier price list uses) and the Arabic name.
const _governorates = <(String, String)>[
  ('Qalyubia', 'القليوبية'),
  ('Cairo', 'القاهرة'),
  ('Giza', 'الجيزة'),
  ('Alexandria', 'الإسكندرية'),
  ('Gharbia', 'الغربية'),
  ('Monufia', 'المنوفية'),
  ('Sharqia', 'الشرقية'),
  ('Dakahlia', 'الدقهلية'),
  ('Beheira', 'البحيرة'),
  ('KafrElSheikh', 'كفر الشيخ'),
  ('Damietta', 'دمياط'),
  ('PortSaid', 'بورسعيد'),
  ('Ismailia', 'الإسماعيلية'),
  ('Suez', 'السويس'),
  ('NorthSinai', 'شمال سيناء'),
  ('SouthSinai', 'جنوب سيناء'),
  ('Fayoum', 'الفيوم'),
  ('BeniSuef', 'بني سويف'),
  ('Minya', 'المنيا'),
  ('Assiut', 'أسيوط'),
  ('Sohag', 'سوهاج'),
  ('Qena', 'قنا'),
  ('Luxor', 'الأقصر'),
  ('Aswan', 'أسوان'),
  ('RedSea', 'البحر الأحمر'),
  ('NewValley', 'الوادي الجديد'),
  ('Matrouh', 'مطروح'),
];

/// Maps whatever was saved before (an Arabic name or a code) to a governorate code.
String _govCode(String saved) {
  final v = saved.trim();
  for (final g in _governorates) {
    if (g.$1.toLowerCase() == v.toLowerCase() || g.$2 == v) return g.$1;
  }
  return 'Qalyubia';
}

const _couponMessages = <String, String>{
  'coupon_invalid': 'الكود مش صحيح',
  'coupon_expired': 'الكود انتهى',
  'coupon_not_started': 'الكود لسه ما بدأش',
  'coupon_used_up': 'الكود اتستخدم بالكامل',
  'coupon_min_subtotal': 'الطلب أقل من الحد الأدنى للكود',
  'coupon_not_combinable': 'الكود ده مش بيتجمع مع العروض التانية',
  'coupon_already_used': 'استخدمت الكود ده قبل كده',
  'coupon_first_order_only': 'الكود ده لأول طلب بس',
  'coupon_one_store': 'الكود ده بيتطبق على محل واحد في السلة',
};

String _digits(String v) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  final b = StringBuffer();
  for (final ch in v.split('')) {
    final i = ar.indexOf(ch);
    b.write(i >= 0 ? '$i' : ch);
  }
  return b.toString();
}

/// One checkout for the whole basket (any number of stores): delivery details, one courier fee, an optional code,
/// and one tap places an order per store. Same flow as the website's checkout.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _city = TextEditingController();
  final _address = TextEditingController();
  final _notes = TextEditingController();
  final _coupon = TextEditingController();
  final _scroll = ScrollController();
  final _cityFocus = FocusNode();

  String _gov = 'Qalyubia';
  List<Map<String, dynamic>> _areas = const [];

  Map<String, Quote> _quotes = {};
  Map<String, String> _codes = {}; // store slug → the code applied there
  String? _couponNote;
  bool _couponOk = false;
  bool _loadingQuotes = true;
  String? _quoteError;

  DeliveryFee? _fee;
  MixedShipments? _mixed; // kept while the fee is re-fetched so the choice card does not flicker
  String _shipMode = 'together';
  String _quotedMode = 'together';
  bool _loadingFee = false;
  bool _feeFailed = false;
  int _feeSeq = 0;
  Timer? _feeTimer;

  bool _placing = false;
  String? _placeError;

  @override
  void initState() {
    super.initState();
    _prefill();
    final linked = pendingCoupon.value; // the cart link carried a coupon
    pendingCoupon.value = null;
    _requote().then((_) {
      if (linked != null && mounted) {
        _coupon.text = linked;
        _applyCoupon();
      }
    });
    _loadAreas();
    _city.addListener(_scheduleFee);
  }

  void _prefill() {
    final saved = context.read<SavedState>().customer;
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
    _gov = _govCode(saved.governorate);
    _city.text = saved.city;
    _address.text = saved.address;
  }

  @override
  void dispose() {
    _feeTimer?.cancel();
    _city.removeListener(_scheduleFee);
    for (final c in [_name, _phone, _city, _address, _notes, _coupon]) {
      c.dispose();
    }
    _scroll.dispose();
    _cityFocus.dispose();
    super.dispose();
  }

  CartState get _cart => context.read<CartState>();
  Repository get _repo => context.read<Repository>();

  Future<void> _loadAreas() async {
    try {
      final areas = await _repo.deliveryAreas();
      if (mounted) setState(() => _areas = areas);
    } catch (_) {
      // Quick picks are optional: the shopper can always type the area.
    }
  }

  // ---- prices ----------------------------------------------------------------

  /// Re-prices every store's lines on the server, with the code the shopper applied (where it works).
  Future<void> _requote() async {
    setState(() {
      _loadingQuotes = true;
      _quoteError = null;
    });
    try {
      final groups = _cart.groups;
      final result = <String, Quote>{};
      final codes = <String, String>{};
      String? firstError;
      await Future.wait(groups.map((g) async {
        final items = _cart.toQuoteItems(g.slug);
        final code = _codes[g.slug];
        var q = await _repo.quote(g.slug, items, coupon: code);
        if (code != null && q.couponError != null) {
          firstError ??= _couponMessages[q.couponError] ?? 'الكود مش متاح';
          q = await _repo.quote(g.slug, items);
        } else if (code != null) {
          codes[g.slug] = code;
        }
        result[g.slug] = q;
      }));
      if (!mounted) return;
      setState(() {
        _quotes = result;
        _codes = codes;
        _loadingQuotes = false;
        if (_coupon.text.trim().isNotEmpty && codes.isEmpty && firstError != null) _couponNote = firstError;
      });
      _scheduleFee(now: true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _quoteError = errorText(e);
        _loadingQuotes = false;
      });
    }
  }

  Future<void> _applyCoupon() async {
    final code = _coupon.text.trim().toUpperCase();
    FocusScope.of(context).unfocus();
    if (code.isEmpty) {
      setState(() {
        _codes = {};
        _couponNote = null;
        _couponOk = false;
      });
      await _requote();
      return;
    }
    setState(() {
      _codes = {for (final g in _cart.groups) g.slug: code};
      _couponNote = null;
    });
    await _requote();
    if (!mounted) return;
    setState(() {
      _couponOk = _codes.isNotEmpty;
      if (_couponOk) _couponNote = _codes.length > 1 ? 'اتطبّق الكود على ${_codes.length} محلات' : 'اتطبّق الكود';
    });
  }

  bool get _needsFee => _quotes.values.any((q) => q.shipping > 0);

  num get _subtotal => _quotes.values.fold<num>(0, (s, q) => s + q.subtotal);
  num get _discount => _quotes.values.fold<num>(0, (s, q) => s + q.discount);
  bool get _hasErrors => _quotes.values.any((q) => q.hasErrors);

  /// The one courier fee (0 when every store ships free, or the area is not on the price list yet).
  num get _shipping {
    final f = _fee;
    if (!_needsFee || f == null || f.pending) return 0;
    return f.fee;
  }

  num get _total => _subtotal - _discount + _shipping;

  // ---- delivery fee ------------------------------------------------------------

  void _scheduleFee({bool now = false}) {
    _feeTimer?.cancel();
    if (_quotes.isEmpty) return;
    if (_city.text.trim().length < 2) {
      if (_fee != null || _loadingFee) setState(() {
        _fee = null;
        _loadingFee = false;
      });
      return;
    }
    _feeTimer = Timer(now ? Duration.zero : const Duration(milliseconds: 600), _refreshFee);
  }

  Future<void> _refreshFee() async {
    final seq = ++_feeSeq;
    final mode = _shipMode;
    if (!mounted) return;
    setState(() {
      _loadingFee = true;
      _feeFailed = false;
    });
    try {
      final phone = _digits(_phone.text.trim());
      final fee = await _repo.marketDeliveryFee(
        governorate: _gov,
        city: _city.text.trim(),
        phone: _egyptPhone.hasMatch(phone) ? phone : null,
        shipments: _shipMode,
        stores: [
          for (final g in _cart.groups)
            {
              'slug': g.slug,
              'items': _cart.toQuoteItems(g.slug),
              if (_codes[g.slug] != null) 'coupon': _codes[g.slug],
            },
        ],
      );
      if (!mounted || seq != _feeSeq) return;
      setState(() {
        _fee = fee;
        _quotedMode = mode;
        _mixed = fee.mixed;
        if (fee.mixed == null) _shipMode = 'together';
        _loadingFee = false;
      });
    } catch (_) {
      if (!mounted || seq != _feeSeq) return;
      setState(() {
        _fee = null;
        _loadingFee = false;
        _feeFailed = true;
      });
    }
  }

  // ---- placing the order ----------------------------------------------------------

  String _newKey() => '${DateTime.now().microsecondsSinceEpoch}-${Random().nextInt(1 << 30)}';

  Future<void> _placeOrder() async {
    setState(() => _placeError = null);
    if (!(_form.currentState?.validate() ?? false)) {
      setState(() => _placeError = 'راجع الخانات اللي عليها علامة حمراء.');
      return;
    }
    if (_quotes.isEmpty || _hasErrors) {
      setState(() => _placeError = 'فيه منتجات مش متاحة. ارجع للسلة وعدّلها.');
      return;
    }
    if (_needsFee && (_fee == null || (_mixed != null && _quotedMode != _shipMode))) {
      await _refreshFee();
      if (!mounted) return;
      if (_fee == null) {
        setState(() => _placeError = 'مقدرناش نحسب التوصيل لمنطقتك. تأكد من المنطقة وحاول تاني.');
        return;
      }
    }
    final saved = context.read<SavedState>();
    final cart = _cart;
    setState(() => _placing = true);
    try {
      final phone = _digits(_phone.text.trim());
      final fee = _fee;
      final orders = await _repo.placeMarketOrder({
        'name': _name.text.trim(),
        'phone': phone,
        'governorate': _gov,
        'city': _city.text.trim(),
        'address': _address.text.trim(),
        'notes': _notes.text.trim(),
        'shipments': _mixed != null ? _shipMode : 'together',
        if (_needsFee && fee != null && !fee.pending) 'expectedShipping': _shipping.round(),
        'expectedTotal': _total.round(),
        'idempotencyKey': _newKey(),
        'stores': [
          for (final g in cart.groups)
            {
              'slug': g.slug,
              'storeNote': '',
              'items': cart.toQuoteItems(g.slug),
              if (_codes[g.slug] != null) 'coupon': _codes[g.slug],
            },
        ],
      });
      await saved.saveCustomer(CustomerDetails(
        name: _name.text.trim(),
        phone: phone,
        governorate: _gov,
        city: _city.text.trim(),
        address: _address.text.trim(),
      ));
      for (final o in orders) {
        await saved.remember(token: o.trackToken, number: o.number, storeName: o.storeName);
      }
      cart.clear();
      if (!mounted) return;
      Navigator.of(context).pushAndRemoveUntil(
        MaterialPageRoute(builder: (_) => OrderDoneScreen(orders: orders)),
        (route) => route.isFirst,
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      final code = e.code;
      if (code == 'delivery_fee_changed' || code == 'cart_changed' || code.startsWith('coupon_')) {
        setState(() => _placeError = code == 'cart_changed'
            ? 'في منتج خلص أو كميته اتغيرت. راجع الطلب وحاول تاني.'
            : code == 'delivery_fee_changed'
                ? 'الإجمالي اتغيّر بعد تحديث الأسعار. راجع المبلغ الجديد وأكّد تاني.'
                : (_couponMessages[code] ?? e.message));
        await _requote();
      } else {
        setState(() => _placeError = e.message);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _placeError = errorText(e));
    } finally {
      if (mounted) setState(() => _placing = false);
    }
  }

  // ---- build ---------------------------------------------------------------------

  String? _required(String? value, {int min = 2, String message = 'اكتب الحقل ده'}) {
    final v = value?.trim() ?? '';
    return v.length < min ? message : null;
  }

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<CartState>();
    final groups = cart.groups;
    if (groups.isEmpty && !_placing) {
      return Scaffold(
        appBar: brandAppBar(title: const Text('إتمام الطلب')),
        body: const Center(child: Text('السلة فاضية', style: TextStyle(color: kMuted))),
      );
    }
    final multi = groups.length > 1;
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(title: Text(multi ? 'إتمام الطلب من ${groups.length} محلات' : 'إتمام الطلب')),
      body: _quoteError != null && _quotes.isEmpty
          ? ErrorView(message: _quoteError!, onRetry: _requote)
          : Column(
              children: [
                Expanded(
                  child: Form(
                    key: _form,
                    autovalidateMode: AutovalidateMode.onUserInteraction,
                    child: ListView(
                      controller: _scroll,
                      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                      padding: const EdgeInsets.all(14),
                      children: [
                        _card('1', 'بياناتك', LucideIcons.user, [
                          _field(
                            _name,
                            'الاسم بالكامل',
                            icon: LucideIcons.user,
                            autofill: const [AutofillHints.name],
                            validator: (v) => _required(v, min: 2, message: 'اكتب اسمك (حرفين على الأقل)'),
                          ),
                          _field(
                            _phone,
                            'رقم الموبايل',
                            icon: LucideIcons.phone,
                            keyboardType: TextInputType.phone,
                            hint: '01xxxxxxxxx',
                            maxLength: 11,
                            autofill: const [AutofillHints.telephoneNumber],
                            formatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9٠-٩]'))],
                            onChanged: (_) => _scheduleFee(),
                            validator: (v) => _egyptPhone.hasMatch(_digits(v?.trim() ?? '')) ? null : 'اكتب رقم موبايل مصري صحيح (11 رقم بيبدأ بـ 01)',
                          ),
                        ]),
                        const SizedBox(height: 12),
                        _card('2', 'عنوان التوصيل', LucideIcons.mapPin, [
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: DropdownButtonFormField<String>(
                              value: _gov,
                              isExpanded: true,
                              decoration: const InputDecoration(labelText: 'المحافظة', prefixIcon: Icon(LucideIcons.map, size: 19)),
                              items: [for (final g in _governorates) DropdownMenuItem(value: g.$1, child: Text(g.$2))],
                              onChanged: (v) {
                                if (v == null) return;
                                setState(() => _gov = v);
                                _scheduleFee(now: true);
                              },
                            ),
                          ),
                          _field(
                            _city,
                            'المنطقة / المدينة',
                            icon: LucideIcons.mapPin,
                            focusNode: _cityFocus,
                            validator: (v) => _required(v, message: 'اكتب منطقتك'),
                          ),
                          _areaChips(),
                          _field(
                            _address,
                            'العنوان بالتفصيل (الشارع، رقم العمارة، الشقة)',
                            icon: LucideIcons.house,
                            maxLines: 2,
                            autofill: const [AutofillHints.fullStreetAddress],
                            validator: (v) => _required(v, min: 6, message: 'اكتب العنوان بالتفصيل (6 حروف على الأقل)'),
                          ),
                          _field(_notes, 'ملاحظات للمندوب (اختياري)', maxLines: 2, maxLength: 300),
                        ]),
                        const SizedBox(height: 12),
                        _card('3', 'كود خصم', LucideIcons.ticketPercent, [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: _coupon,
                                  textCapitalization: TextCapitalization.characters,
                                  onSubmitted: (_) => _applyCoupon(),
                                  decoration: const InputDecoration(hintText: 'اكتب الكود (لو معاك)'),
                                ),
                              ),
                              const SizedBox(width: 10),
                              SizedBox(
                                height: 52,
                                child: OutlinedButton(onPressed: _loadingQuotes ? null : _applyCoupon, child: const Text('تطبيق')),
                              ),
                            ],
                          ),
                          if (_couponNote != null)
                            Padding(
                              padding: const EdgeInsets.only(top: 8),
                              child: Row(
                                children: [
                                  Icon(_couponOk ? Icons.check_circle_rounded : Icons.error_outline_rounded, size: 17, color: _couponOk ? kOk : kSale),
                                  const SizedBox(width: 6),
                                  Expanded(child: Text(_couponNote!, style: TextStyle(color: _couponOk ? kOk : kSale, fontWeight: FontWeight.w700, fontSize: 13))),
                                ],
                              ),
                            ),
                        ]),
                        const SizedBox(height: 12),
                        _card('4', 'الدفع', LucideIcons.banknote, [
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
                        _summaryCard(groups),
                        if (_placeError != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 12),
                            child: Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(color: const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(12)),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Icon(Icons.error_outline_rounded, color: kSale, size: 20),
                                  const SizedBox(width: 8),
                                  Expanded(child: Text(_placeError!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700, height: 1.5))),
                                ],
                              ),
                            ),
                          ),
                        const SizedBox(height: 8),
                      ],
                    ),
                  ),
                ),
                _bottomBar(),
              ],
            ),
    );
  }

  /// Tap-to-fill area suggestions for the chosen governorate (from the courier price list).
  Widget _areaChips() {
    final typed = _city.text.trim();
    final names = <String>[];
    for (final a in _areas) {
      if ((a['governorate'] ?? '').toString().toLowerCase() != _gov.toLowerCase()) continue;
      final name = (a['city'] ?? '').toString();
      if (name.isEmpty || name == '*' || names.contains(name)) continue;
      if (typed.isNotEmpty && !name.contains(typed)) continue;
      names.add(name);
    }
    if (names.isEmpty || (names.length == 1 && names.first == typed)) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Wrap(
        spacing: 8,
        runSpacing: 6,
        children: [
          for (final n in names.take(8))
            ActionChip(
              label: Text(n, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: kNavy)),
              backgroundColor: kSurface,
              side: const BorderSide(color: kLine),
              visualDensity: VisualDensity.compact,
              onPressed: () {
                _city.text = n;
                _city.selection = TextSelection.collapsed(offset: n.length);
                setState(() {});
                _scheduleFee(now: true);
              },
            ),
        ],
      ),
    );
  }

  /// The stores deliver in different times: one shipment (with the slowest) or one per delivery time. Same choice as the website.
  Widget _shipmentChoice(MixedShipments m) {
    final names = {for (final g in _cart.groups) g.slug: g.name};
    String fee(ShipmentOption o) => o.pending ? 'السعر بيتحدد بالتليفون' : (o.fee == 0 ? 'توصيل مجاني' : formatEgp(o.fee));
    String days(int d) => d <= 1 ? 'يوم واحد' : '$d أيام';
    Widget tile(String value, String title, String detail, ShipmentOption o) {
      final on = _shipMode == value;
      return InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: _placing
            ? null
            : () {
                if (_shipMode == value) return;
                setState(() => _shipMode = value);
                _scheduleFee(now: true);
              },
        child: Container(
          margin: const EdgeInsets.only(bottom: 8),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: on ? const Color(0xFFFFF4EC) : Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: on ? kOrange : kLine, width: on ? 1.6 : 1),
          ),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(on ? Icons.radio_button_checked : Icons.radio_button_off, color: on ? kOrange : kMuted, size: 21),
            const SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 2),
                Text(detail, style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.4)),
              ]),
            ),
            const SizedBox(width: 8),
            Text(fee(o), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13)),
          ]),
        ),
      );
    }

    final splitDetail = m.split.groups.isEmpty
        ? 'كل محل بيوصل في ميعاده.'
        : m.split.groups.map((g) => '${g.slugs.map((s) => names[s] ?? s).join(' + ')}: ${days(g.days)}').join('\n');
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('المحلات دي بتوصّل في مواعيد مختلفة، تحب إزاي؟', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 8),
        tile('together', 'شحنة واحدة', 'كل الطلبات توصلك مع بعض بعد ${days(m.together.days)}.', m.together),
        tile('split', 'شحنة لكل ميعاد', splitDetail, m.split),
      ]),
    );
  }

  Widget _bottomBar() {
    final fee = _fee;
    final waitingFee = _needsFee && (_loadingFee || (fee == null && _city.text.trim().length >= 2 && !_feeFailed));
    final disabled = _placing || _loadingQuotes || _quotes.isEmpty || _hasErrors;
    return Container(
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
                  Text(_loadingQuotes ? '…' : formatEgp(_total), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
                ],
              ),
              const SizedBox(width: 14),
              Expanded(
                child: FilledButton(
                  style: FilledButton.styleFrom(minimumSize: const Size(0, 52), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                  onPressed: disabled || waitingFee ? null : _placeOrder,
                  child: _placing
                      ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(waitingFee ? 'بنحسب التوصيل…' : 'اطلب دلوقتي', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                        ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _card(String step, String title, IconData icon, List<Widget> children) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 26,
                  height: 26,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(color: kOrange, shape: BoxShape.circle),
                  child: Text(step, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13)),
                ),
                const SizedBox(width: 10),
                Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: kNavy)),
                const Spacer(),
                Icon(icon, color: kMuted, size: 18),
              ],
            ),
            const SizedBox(height: 14),
            ...children,
          ],
        ),
      );

  Widget _field(
    TextEditingController controller,
    String label, {
    int maxLines = 1,
    int? maxLength,
    String? hint,
    TextInputType? keyboardType,
    IconData? icon,
    FocusNode? focusNode,
    List<String>? autofill,
    List<TextInputFormatter>? formatters,
    ValueChanged<String>? onChanged,
    FormFieldValidator<String>? validator,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        focusNode: focusNode,
        maxLines: maxLines,
        maxLength: maxLength,
        keyboardType: keyboardType,
        autofillHints: autofill,
        inputFormatters: formatters,
        onChanged: onChanged,
        validator: validator,
        decoration: InputDecoration(labelText: label, hintText: hint, counterText: '', prefixIcon: icon == null ? null : Icon(icon, size: 19)),
      ),
    );
  }

  /// The basket by store, then the money: products, discount, one delivery fee, total.
  Widget _summaryCard(List<CartGroup> groups) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 26,
                height: 26,
                decoration: const BoxDecoration(color: kNavy, shape: BoxShape.circle),
                child: const Icon(LucideIcons.shoppingBag, size: 14, color: Colors.white),
              ),
              const SizedBox(width: 10),
              const Text('ملخص الطلب', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: kNavy)),
            ],
          ),
          const SizedBox(height: 12),
          for (final g in groups) ...[
            Row(
              children: [
                const Icon(LucideIcons.store, size: 15, color: kMuted),
                const SizedBox(width: 6),
                Expanded(child: Text(g.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                Text('${g.count} قطعة', style: const TextStyle(color: kMuted, fontSize: 12.5)),
              ],
            ),
            const SizedBox(height: 8),
            for (final l in g.lines)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(
                  children: [
                    ClipRRect(borderRadius: BorderRadius.circular(8), child: SizedBox(width: 40, height: 50, child: NetImage(url: l.image))),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(l.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5)),
                          Text(
                            [if (l.size != null) l.size!, 'الكمية ${l.qty}'].join(' · '),
                            style: const TextStyle(color: kMuted, fontSize: 12),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            const Divider(height: 18, color: kLine),
          ],
          if (_loadingQuotes && _quotes.isEmpty)
            const Padding(padding: EdgeInsets.all(8), child: Center(child: CircularProgressIndicator()))
          else ...[
            _row('المنتجات', formatEgp(_subtotal)),
            if (_discount > 0) _row('الخصم', '− ${formatEgp(_discount)}', color: kOk),
            if (_mixed != null) _shipmentChoice(_mixed!),
            _shippingRow(),
            const Divider(height: 20, color: kLine),
            _row('الإجمالي', formatEgp(_total), bold: true),
            if (_hasErrors)
              const Padding(
                padding: EdgeInsets.only(top: 8),
                child: Text('فيه منتجات مش متاحة دلوقتي. ارجع للسلة وعدّلها.', style: TextStyle(color: kSale, fontWeight: FontWeight.w600)),
              ),
          ],
        ],
      ),
    );
  }

  Widget _shippingRow() {
    String value;
    Color? color;
    if (!_needsFee) {
      value = 'مجاناً';
      color = kOk;
    } else if (_loadingFee) {
      value = 'بنحسب…';
    } else if (_feeFailed) {
      value = 'تعذّر الحساب';
      color = kSale;
    } else if (_fee == null) {
      value = 'اكتب منطقتك';
    } else if (_fee!.pending) {
      value = 'هنحدده معاك بالتليفون';
    } else if (_fee!.fee == 0) {
      value = 'مجاناً';
      color = kOk;
    } else {
      value = formatEgp(_fee!.fee);
    }
    return _row(_cart.storeCount > 1 ? 'التوصيل (شحنة واحدة)' : 'التوصيل', value, color: color);
  }

  Widget _row(String label, String value, {bool bold = false, Color? color}) {
    final style = TextStyle(fontWeight: bold ? FontWeight.w900 : FontWeight.w600, fontSize: bold ? 16.5 : 14, color: color ?? (bold ? kNavy : null));
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(children: [Text(label, style: bold ? style : style.copyWith(color: color ?? kMuted)), const Spacer(), Text(value, style: style)]),
    );
  }
}
