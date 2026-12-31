import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../data/repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';

int _i(Object? v) => v is num ? v.round() : (int.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : '$v';
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.map(_m).toList() : <Map<String, dynamic>>[];
String _egp(num n) => '${n.round()} ج.م';

String _newUuid() => 'app${DateTime.now().microsecondsSinceEpoch}${math.Random().nextInt(1 << 30)}';

class _Line {
  _Line({required this.productId, this.variantId, required this.name, required this.detail, required this.price, required this.max});

  final int productId;
  final int? variantId;
  final String name;
  final String detail;
  final int price;
  final int? max; // null = stock is not tracked
  int qty = 1;
  int discount = 0;

  int get total => price * qty - discount;
}

/// Quick sale at the counter from the phone: scan or search, cart, payment, shift open/close. Uses the same cashier API as the web register.
class OwnerPosScreen extends StatefulWidget {
  const OwnerPosScreen({super.key});

  @override
  State<OwnerPosScreen> createState() => _OwnerPosScreenState();
}

class _OwnerPosScreenState extends State<OwnerPosScreen> {
  late Future<void> _future = _load();
  List<Map<String, dynamic>> _products = [];
  int _registerId = 0;
  Map<String, dynamic>? _shift;
  final List<_Line> _cart = [];
  final _search = TextEditingController();
  final _saleDiscount = TextEditingController();
  final _paid = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  String _method = 'cash';
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_search, _saleDiscount, _paid, _name, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    final repo = context.read<Repository>();
    final boot = await repo.posBootstrap();
    _products = _l(boot['products']);
    final prefs = await SharedPreferences.getInstance();
    var key = prefs.getString('pos_device_key');
    if (key == null) {
      key = 'app-${_newUuid()}';
      await prefs.setString('pos_device_key', key);
    }
    final reg = await repo.posResolveRegister(key);
    _registerId = _i(_m(reg['register'])['id']);
    _shift = reg['shift'] == null ? null : _m(reg['shift']);
  }

  Future<void> _refresh() async {
    try {
      final boot = await context.read<Repository>().posBootstrap();
      if (mounted) setState(() => _products = _l(boot['products']));
    } catch (_) {}
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  int get _subtotal => _cart.fold(0, (a, l) => a + l.total);
  int get _discount => math.min(_i(_saleDiscount.text), _subtotal);
  int get _total => _subtotal - _discount;

  void _add(Map<String, dynamic> p, [Map<String, dynamic>? v]) {
    final track = p['track'] == true;
    final stock = _i(v != null ? v['stock'] : p['stock']);
    final vid = v == null ? null : _i(v['id']);
    final existing = _cart.where((l) => l.productId == _i(p['id']) && l.variantId == vid).firstOrNull;
    if (existing != null) {
      if (existing.max != null && existing.qty >= existing.max!) return _toast('مفيش أكتر من كده في المخزون');
      setState(() => existing.qty++);
      return;
    }
    if (track && stock <= 0) return _toast('الصنف ده خلصان');
    setState(() => _cart.add(_Line(
          productId: _i(p['id']),
          variantId: vid,
          name: _t(p['name']),
          detail: v == null ? '' : [_t(v['color']), _t(v['size'])].where((x) => x.isNotEmpty).join(' / '),
          price: _i(p['price']),
          max: track ? stock : null,
        )));
  }

  void _toast(String s) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(s)));

  Future<void> _pick(Map<String, dynamic> p) async {
    final vs = _l(p['variants']);
    if (vs.isEmpty) return _add(p);
    final v = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      showDragHandle: true,
      builder: (c) => SafeArea(
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), children: [
          Text(_t(p['name']), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
          const SizedBox(height: 10),
          for (final v in vs)
            ListTile(
              enabled: p['track'] != true || _i(v['stock']) > 0,
              title: Text([_t(v['color']), _t(v['size'])].where((x) => x.isNotEmpty).join(' / ')),
              trailing: Text(p['track'] == true ? 'متاح ${_i(v['stock'])}' : '', style: const TextStyle(color: kMuted)),
              onTap: () => Navigator.pop(c, v),
            ),
        ]),
      ),
    );
    if (v != null) _add(p, v);
  }

  void _onSearch(String q) {
    final s = q.trim();
    if (s.length < 4) return;
    // exact barcode / code scans add the item at once
    for (final p in _products) {
      if (_t(p['barcode']) == s || _t(p['sku']) == s) {
        _search.clear();
        setState(() {});
        return _add(p);
      }
      for (final v in _l(p['variants'])) {
        if (_t(v['barcode']) == s || _t(v['sku']) == s) {
          _search.clear();
          setState(() {});
          return _add(p, v);
        }
      }
    }
  }

  List<Map<String, dynamic>> get _shown {
    final s = _search.text.trim().toLowerCase();
    final list = s.isEmpty ? _products : _products.where((p) => '${p['name']} ${p['sku']} ${p['barcode']}'.toLowerCase().contains(s)).toList();
    return list.take(60).toList();
  }

  Future<void> _openShift() async {
    final c = TextEditingController(text: '0');
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('افتح وردية'),
        content: TextField(controller: c, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'الفلوس اللي في الدرج دلوقتي (ج.م)')),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('افتح'))],
      ),
    );
    if (ok != true || !mounted) return;
    await _run(() async {
      final r = await context.read<Repository>().posOpenShift(_registerId, _i(c.text));
      setState(() => _shift = _m(r['shift']));
    });
  }

  Future<void> _closeShift() async {
    final c = TextEditingController();
    final n = TextEditingController();
    final expected = _i(_shift?['expectedCash']);
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('اقفل الوردية'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          if (expected > 0) Text('المتوقع في الدرج: ${_egp(expected)}', style: const TextStyle(color: kMuted)),
          TextField(controller: c, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'اللي عديته في الدرج (ج.م)')),
          TextField(controller: n, decoration: const InputDecoration(labelText: 'ملاحظة (اختياري)')),
        ]),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('اقفل'))],
      ),
    );
    if (ok != true || !mounted || c.text.trim().isEmpty) return;
    await _run(() async {
      await context.read<Repository>().posCloseShift(_i(_shift?['id']), _i(c.text), n.text.trim());
      setState(() {
        _shift = null;
        _cart.clear();
      });
      _toast('اتقفلت الوردية');
    });
  }

  Future<void> _movement() async {
    var kind = 'out';
    final a = TextEditingController();
    final r = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => StatefulBuilder(
        builder: (d, setD) => AlertDialog(
          title: const Text('حركة نقدية'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            Wrap(spacing: 8, children: [
              ChoiceChip(label: const Text('خرج من الدرج'), selected: kind == 'out', onSelected: (_) => setD(() => kind = 'out')),
              ChoiceChip(label: const Text('دخل الدرج'), selected: kind == 'in', onSelected: (_) => setD(() => kind = 'in')),
            ]),
            TextField(controller: a, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'المبلغ (ج.م)')),
            TextField(controller: r, decoration: const InputDecoration(labelText: 'السبب')),
          ]),
          actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('سجّل'))],
        ),
      ),
    );
    if (ok != true || !mounted) return;
    await _run(() async {
      final res = await context.read<Repository>().posMovement(_i(_shift?['id']), kind, _i(a.text), r.text.trim());
      if (res['shift'] != null) setState(() => _shift = {..._shift!, ..._m(res['shift'])});
      _toast('اتسجلت الحركة');
    });
  }

  Future<void> _run(Future<void> Function() f) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await f();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sell() async {
    if (_cart.isEmpty) return;
    final total = _total;
    final paid = _method == 'cash' ? (_paid.text.trim().isEmpty ? total : _i(_paid.text)) : total;
    if (paid < total) return setState(() => _error = 'المدفوع أقل من الإجمالي.');
    await _run(() async {
      final body = {
        'uuid': _newUuid(),
        'createdAt': DateTime.now().toUtc().toIso8601String(),
        'shiftId': _i(_shift?['id']),
        'items': [for (final l in _cart) {'productId': l.productId, 'variantId': l.variantId, 'qty': l.qty, 'price': l.price, 'discount': l.discount}],
        'discount': _discount,
        'payments': [
          {'method': _method, 'amount': paid}
        ],
        if (_name.text.trim().isNotEmpty) 'customerName': _name.text.trim(),
        if (_phone.text.trim().isNotEmpty) 'customerPhone': _phone.text.trim(),
      };
      final out = await context.read<Repository>().posSale(body);
      final number = _t(out['number'] ?? _m(out['sale'])['number']);
      final change = paid - total;
      if (!mounted) return;
      setState(() {
        _cart.clear();
        _saleDiscount.clear();
        _paid.clear();
        _name.clear();
        _phone.clear();
      });
      await showDialog<void>(
        context: context,
        builder: (d) => AlertDialog(
          title: const Text('تم البيع'),
          content: Text('${number.isEmpty ? '' : 'فاتورة رقم $number\n'}الإجمالي ${_egp(total)}${_method == 'cash' && change > 0 ? '\nالباقي للعميل ${_egp(change)}' : ''}'),
          actions: [FilledButton(onPressed: () => Navigator.pop(d), child: const Text('تمام'))],
        ),
      );
      _refresh();
    });
  }

  Widget _cartPanel() {
    final change = _method == 'cash' && _paid.text.trim().isNotEmpty ? _i(_paid.text) - _total : 0;
    return Container(
      decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: kLine))),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 8, 14, 10),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 190),
              child: ListView(shrinkWrap: true, children: [
                for (final l in _cart)
                  Row(children: [
                    Expanded(child: Text('${l.name}${l.detail.isEmpty ? '' : ' (${l.detail})'}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))),
                    IconButton(visualDensity: VisualDensity.compact, onPressed: () => setState(() => l.qty > 1 ? l.qty-- : _cart.remove(l)), icon: const Icon(Icons.remove_circle_outline, size: 20)),
                    Text('${l.qty}', style: const TextStyle(fontWeight: FontWeight.w900)),
                    IconButton(visualDensity: VisualDensity.compact, onPressed: () => setState(() => (l.max != null && l.qty >= l.max!) ? _toast('مفيش أكتر من كده') : l.qty++), icon: const Icon(Icons.add_circle_outline, size: 20)),
                    SizedBox(width: 70, child: Text(_egp(l.total), textAlign: TextAlign.end, style: const TextStyle(fontSize: 12.5))),
                  ]),
              ]),
            ),
            Row(children: [
              Expanded(child: TextField(controller: _saleDiscount, keyboardType: TextInputType.number, onChanged: (_) => setState(() {}), decoration: const InputDecoration(isDense: true, labelText: 'خصم على الفاتورة'))),
              const SizedBox(width: 10),
              Expanded(child: Text('الإجمالي ${_egp(_total)}', textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy))),
            ]),
            const SizedBox(height: 8),
            Row(children: [
              for (final m in const [('cash', 'كاش'), ('card', 'فيزا'), ('wallet', 'محفظة')])
                Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: ChoiceChip(label: Text(m.$2), selected: _method == m.$1, onSelected: (_) => setState(() => _method = m.$1))),
              if (_method == 'cash') Expanded(child: TextField(controller: _paid, keyboardType: TextInputType.number, onChanged: (_) => setState(() {}), decoration: InputDecoration(isDense: true, labelText: 'المدفوع', helperText: change > 0 ? 'الباقي ${_egp(change)}' : null))),
            ]),
            const SizedBox(height: 6),
            Row(children: [
              Expanded(child: TextField(controller: _name, decoration: const InputDecoration(isDense: true, labelText: 'اسم العميل (اختياري)'))),
              const SizedBox(width: 8),
              Expanded(child: TextField(controller: _phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(isDense: true, labelText: 'موبايل (اختياري)'))),
            ]),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_error!, style: const TextStyle(color: kSale, fontSize: 12.5))),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              height: 48,
              child: FilledButton(onPressed: _busy ? null : _sell, child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : Text('تمّ البيع  ${_egp(_total)}')),
            ),
          ]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(
        title: 'الكاشير',
        actions: [
          if (_shift != null) IconButton(tooltip: 'حركة نقدية', onPressed: _busy ? null : _movement, icon: const Icon(Icons.swap_vert)),
          if (_shift != null) IconButton(tooltip: 'اقفل الوردية', onPressed: _busy ? null : _closeShift, icon: const Icon(Icons.lock_outline)),
        ],
      ),
      body: FutureBuilder<void>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
          if (_shift == null) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.point_of_sale, size: 56, color: kOrange),
                  const SizedBox(height: 12),
                  const Text('مفيش وردية مفتوحة', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17)),
                  const SizedBox(height: 6),
                  const Text('افتح وردية وحط الفلوس اللي في الدرج وابدأ بيع.', textAlign: TextAlign.center, style: TextStyle(color: kMuted)),
                  if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: kSale))),
                  const SizedBox(height: 16),
                  FilledButton(onPressed: _busy ? null : _openShift, child: const Text('افتح وردية')),
                ]),
              ),
            );
          }
          final list = _shown;
          return Column(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 10, 14, 6),
              child: TextField(
                controller: _search,
                onChanged: (v) {
                  setState(() {});
                  _onSearch(v);
                },
                decoration: InputDecoration(prefixIcon: const Icon(Icons.search), hintText: 'ابحث بالاسم أو اكتب الباركود', suffixIcon: _search.text.isEmpty ? null : IconButton(onPressed: () => setState(_search.clear), icon: const Icon(Icons.close))),
              ),
            ),
            Expanded(
              child: list.isEmpty
                  ? const Center(child: Text('مفيش نتيجة', style: TextStyle(color: kMuted)))
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(14, 4, 14, 10),
                      itemCount: list.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (_, i) {
                        final p = list[i];
                        final out = p['track'] == true && _i(p['stock']) <= 0;
                        return InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: out ? null : () => _pick(p),
                          child: Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                            child: Row(children: [
                              ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 52, height: 52, child: NetImage(url: MediaImage.fromJson(p['image'])?.url(preferred: 'sm')))),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                  Text(_t(p['name']), maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5, color: out ? kMuted : kNavy)),
                                  Text(p['track'] == true ? (out ? 'خلصان' : 'متاح ${_i(p['stock'])}') : 'من غير مخزون', style: TextStyle(fontSize: 12, color: out ? kSale : kMuted)),
                                ]),
                              ),
                              Text(_egp(_i(p['price'])), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                            ]),
                          ),
                        );
                      },
                    ),
            ),
            if (_cart.isNotEmpty) _cartPanel(),
          ]);
        },
      ),
    );
  }
}
