import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../util/egypt_areas.dart';

String _s(Object? v) => v == null ? '' : '$v';
num? _n(Object? v) => v is num ? v : num.tryParse(_s(v).trim());

/// The default price for every place without one. A '*' row with a name is a place around Banha, not the default.
bool isDefaultRate(Map<String, dynamic>? r) => r != null && _s(r['governorate']) == '*' && (_s(r['city']).isEmpty || _s(r['city']) == '*');

/// How the rows that are saved without a governorate are named on the screen.
const _aroundBanha = 'بنها وحواليها';

/// Delivery fees in one place: Twist free shipping, the per-km formula, the extra for
/// ordering from several shops, and the saved area prices. Everything is a clear card.
class AdminDeliveryRatesScreen extends StatefulWidget {
  const AdminDeliveryRatesScreen({super.key});

  @override
  State<AdminDeliveryRatesScreen> createState() => _AdminDeliveryRatesScreenState();
}

class _AdminDeliveryRatesScreenState extends State<AdminDeliveryRatesScreen> {
  late Future<void> _future = _load();
  String _term = '';
  List<Map<String, dynamic>> _items = [];

  bool _freeOn = false;
  final _freeOver = TextEditingController();
  final _base = TextEditingController();
  final _incKm = TextEditingController();
  final _perKm = TextEditingController();
  final _stopFee = TextEditingController();
  final _zoneFee = TextEditingController();
  final _mExtra = TextEditingController();
  final _mFar = TextEditingController();
  final _mSame = TextEditingController();
  final _mFarKm = TextEditingController();
  final _sampleKm = TextEditingController(text: '5');
  final _allGov = TextEditingController();
  Map<String, dynamic> _suggested = const {}; // market prices, only a starting point
  Map<String, dynamic> _agreed = const {}; // what customers agreed to by phone
  final Map<String, TextEditingController> _govFee = {for (final g in kGovernorates) g.$1: TextEditingController()};
  String _busy = '';

  @override
  void dispose() {
    for (final c in [_allGov, ..._govFee.values, _freeOver, _base, _incKm, _perKm, _stopFee, _zoneFee, _mExtra, _mFar, _mSame, _mFarKm, _sampleKm]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    final repo = context.read<AdminRepository>();
    final r = await repo.deliveryRates();
    Map<String, dynamic> free = {};
    try {
      free = await repo.platformFreeShipping();
    } catch (_) {}
    final pr = r['pricing'] is Map ? Map<String, dynamic>.from(r['pricing'] as Map) : <String, dynamic>{};
    final ms = r['multiStore'] is Map ? Map<String, dynamic>.from(r['multiStore'] as Map) : <String, dynamic>{};
    _items = (r['items'] is List ? r['items'] as List : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    final gf = r['governorateFees'];
    _suggested = r['suggestedFees'] is Map ? Map<String, dynamic>.from(r['suggestedFees'] as Map) : const {};
    _agreed = r['agreedFees'] is Map ? Map<String, dynamic>.from(r['agreedFees'] as Map) : const {};
    for (final e in _govFee.entries) {
      e.value.text = gf is Map ? _s(gf[e.key]) : '';
    }
    _freeOn = free['enabled'] == true;
    _freeOver.text = _s(free['over'] ?? 0);
    _base.text = _s(pr['baseFee']);
    _incKm.text = _s(pr['includedKm']);
    _perKm.text = _s(pr['perKm']);
    _stopFee.text = _s(pr['extraPickupStopFee'] ?? 0);
    _zoneFee.text = _s(pr['extraPickupZoneFee'] ?? 0);
    _mExtra.text = _s(ms['extraFee']);
    _mFar.text = _s(ms['farExtraFee']);
    _mSame.text = _s(ms['sameZoneKm']);
    _mFarKm.text = _s(ms['farKm']);
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  void _say(String t) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));
  }

  Future<void> _run(String key, Future<void> Function() job, String ok) async {
    setState(() => _busy = key);
    try {
      await job();
      _say(ok);
    } catch (e) {
      _say(errorText(e));
    }
    if (mounted) setState(() => _busy = '');
  }

  Future<void> _saveFree() async {
    final over = _n(_freeOver.text);
    if (over == null || over < 0) return _say('اكتب رقم صحيح (0 يعني على كل الطلبات).');
    await _run('free', () => context.read<AdminRepository>().savePlatformFreeShipping(enabled: _freeOn, over: over.toInt()), 'اتحفظ الشحن المجاني');
  }

  Future<void> _closeAll() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('قفل الشحن المجاني للمحلات؟'),
        content: const Text('هيتقفل الشحن المجاني في كل المحلات، وكل صاحب محل يقدر يفتحه تاني لمحله.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('اقفل'))],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = 'close');
    try {
      final n = await context.read<AdminRepository>().closeAllFreeShipping();
      _say('اتقفل في $n محل');
    } catch (e) {
      _say(errorText(e));
    }
    if (mounted) setState(() => _busy = '');
  }

  Future<void> _savePricing() async {
    final v = [_base, _incKm, _perKm, _stopFee, _zoneFee].map((c) => _n(c.text)).toList();
    if (v.any((e) => e == null || e < 0)) return _say('كمّل كل الخانات بأرقام صحيحة.');
    await _run('pricing', () async {
      await context.read<AdminRepository>().saveDeliveryPricing(baseFee: v[0]!.toInt(), includedKm: v[1]!, perKm: v[2]!.toInt(), extraPickupStopFee: v[3]!.toInt(), extraPickupZoneFee: v[4]!.toInt());
      setState(() {});
    }, 'اتحفظت طريقة الحساب');
  }

  Future<void> _saveGovs() async {
    final fees = <String, int>{};
    for (final e in _govFee.entries) {
      final text = e.value.text.trim();
      final n = text.isEmpty ? 0 : _n(text);
      if (n == null || n < 0 || n > 5000) return _say('راجع سعر ${govName(e.key)}.');
      fees[e.key] = n.toInt();
    }
    await _run('govs', () => context.read<AdminRepository>().saveGovernorateFees(fees), 'اتحفظ. السعر بقى بيظهر للعميل على طول');
  }

  /// The same price for every governorate that has none yet (Qalyubia keeps its own list).
  void _fillGovs() {
    final n = _n(_allGov.text);
    if (n == null || n <= 0) return _say('اكتب السعر الأول.');
    setState(() {
      for (final e in _govFee.entries) {
        if (e.key != 'Qalyubia' && e.value.text.trim().isEmpty) e.value.text = '${n.toInt()}';
      }
    });
  }

  void _suggestGovs() => setState(() {
        for (final e in _govFee.entries) {
          if (e.value.text.trim().isEmpty) e.value.text = _s(_suggested[e.key]);
        }
      });

  String? _agreedText(String gov) {
    final a = _agreed[gov];
    return a is Map ? 'آخر اتفاق ${a['last']} ج.م' : null;
  }

  Future<void> _saveMulti() async {
    final v = [_mExtra, _mFar, _mSame, _mFarKm].map((c) => _n(c.text)).toList();
    if (v.any((e) => e == null || e < 0)) return _say('كمّل كل الخانات بأرقام صحيحة.');
    await _run('multi', () => context.read<AdminRepository>().saveMultiStoreRule(extraFee: v[0]!.toInt(), farExtraFee: v[1]!.toInt(), sameZoneKm: v[2]!, farKm: v[3]!), 'اتحفظت زيادة أكتر من محل');
  }

  int? get _sampleFee {
    final km = _n(_sampleKm.text);
    final base = _n(_base.text), inc = _n(_incKm.text), per = _n(_perKm.text);
    if (km == null || base == null || inc == null || per == null) return null;
    final extra = km > inc ? (km - inc).ceil() : 0;
    return (base + extra * per).clamp(0, 5000).toInt();
  }

  Future<void> _editRate([Map<String, dynamic>? rate]) async {
    final done = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _RateSheet(rate: rate, base: _n(_base.text) ?? 50, included: _n(_incKm.text) ?? 2, perKm: _n(_perKm.text) ?? 10),
    );
    if (done == true) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'رسوم التوصيل'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: () => _editRate(),
        icon: const Icon(LucideIcons.plus),
        label: const Text('سعر منطقة'),
      ),
      body: FutureBuilder<void>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final items = _term.isEmpty ? _items : _items.where((r) => '${r['governorate']} ${govName(_s(r['governorate']))} ${r['city']}'.contains(_term)).toList();
          final sample = _sampleFee;
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 12, 14, 110),
              children: [
                _card(
                  icon: LucideIcons.mapPin,
                  title: 'سعر الشحن لكل محافظة',
                  hint: 'لأي منطقة مش في «الأسعار المسجلة» تحت. لو مش عارف السعر سيبها فاضية، والعميل بيكمّل وتتفق معاه.',
                  children: [
                    Row(children: [
                      Expanded(child: _num(_allGov, 'نفس السعر للفاضيين ج.م')),
                      const SizedBox(width: 10),
                      OutlinedButton(onPressed: _fillGovs, child: const Text('املاهم')),
                    ]),
                    Align(
                      alignment: AlignmentDirectional.centerStart,
                      child: TextButton(onPressed: _suggested.isEmpty ? null : _suggestGovs, child: const Text('املا بأسعار السوق المقترحة')),
                    ),
                    const Text('المقترحة محسوبة على سعر مايلرز المنشور من القاهرة بالضريبة لحد ٢ كيلو، وبوسطة أغلى بحوالي ١٥ لـ ٣٠ ج.م. مش بتشتغل غير لما تحفظ، فاتأكد من سعر شركتك الأول.', style: TextStyle(color: kMuted, fontSize: 12)),
                    const SizedBox(height: 12),
                    for (var i = 0; i < kGovernorates.length; i += 2)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: Row(children: [
                          Expanded(child: _num(_govFee[kGovernorates[i].$1]!, kGovernorates[i].$1 == 'Qalyubia' ? 'باقي القليوبية' : kGovernorates[i].$2, helper: _agreedText(kGovernorates[i].$1))),
                          const SizedBox(width: 10),
                          Expanded(child: i + 1 < kGovernorates.length ? _num(_govFee[kGovernorates[i + 1].$1]!, kGovernorates[i + 1].$2, helper: _agreedText(kGovernorates[i + 1].$1)) : const SizedBox.shrink()),
                        ]),
                      ),
                    _saveRow('حفظ الأسعار', _busy == 'govs' ? null : _saveGovs, loading: _busy == 'govs'),
                  ],
                ),
                _card(
                  icon: LucideIcons.gift,
                  title: 'شحن مجاني من Twist',
                  hint: 'على كل المحلات لما السلة توصل لمبلغ معيّن.',
                  children: [
                    SwitchListTile(contentPadding: EdgeInsets.zero, value: _freeOn, onChanged: (v) => setState(() => _freeOn = v), title: const Text('تفعيل الشحن المجاني', style: TextStyle(fontWeight: FontWeight.w700))),
                    if (_freeOn) _num(_freeOver, 'لو إجمالي السلة وصل لـ (ج.م)', helper: '0 = مجاني على كل الطلبات'),
                    const SizedBox(height: 10),
                    _saveRow('حفظ', _busy == 'free' ? null : _saveFree, loading: _busy == 'free', extra: TextButton(onPressed: _busy == 'close' ? null : _closeAll, child: const Text('اقفل الشحن المجاني للمحلات', style: TextStyle(color: kSale, fontSize: 12.5)))),
                  ],
                ),
                _card(
                  icon: LucideIcons.route,
                  title: 'طريقة حساب الرسوم بالمسافة',
                  hint: 'السعر الأساسي + كل كيلو زيادة (بيتقرّب لفوق).',
                  children: [
                    Row(children: [Expanded(child: _num(_base, 'السعر الأساسي ج.م')), const SizedBox(width: 10), Expanded(child: _num(_incKm, 'مسافة مشمولة كم', dec: true))]),
                    const SizedBox(height: 10),
                    Row(children: [Expanded(child: _num(_perKm, 'كل كم زيادة ج.م')), const SizedBox(width: 10), Expanded(child: _num(_stopFee, 'كل نقطة استلام زيادة'))]),
                    const SizedBox(height: 10),
                    _num(_zoneFee, 'كل منطقة استلام زيادة ج.م'),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(12)),
                      child: Row(children: [
                        const Text('مثال: مسافة', style: TextStyle(color: kMuted, fontSize: 13)),
                        const SizedBox(width: 8),
                        SizedBox(width: 64, child: TextField(controller: _sampleKm, keyboardType: const TextInputType.numberWithOptions(decimal: true), textAlign: TextAlign.center, onChanged: (_) => setState(() {}), decoration: const InputDecoration(isDense: true, suffixText: 'كم'))),
                        const Spacer(),
                        Text(sample == null ? '—' : '$sample ج.م', style: const TextStyle(fontWeight: FontWeight.w900, color: kOrange, fontSize: 17)),
                      ]),
                    ),
                    const SizedBox(height: 10),
                    _saveRow('حفظ طريقة الحساب', _busy == 'pricing' ? null : _savePricing, loading: _busy == 'pricing'),
                  ],
                ),
                _card(
                  icon: LucideIcons.store,
                  title: 'الطلب من أكتر من محل',
                  hint: 'زيادة بتتضاف لما العميل يطلب من محلات في مناطق مختلفة.',
                  children: [
                    Row(children: [Expanded(child: _num(_mExtra, 'زيادة كل منطقة تانية ج.م')), const SizedBox(width: 10), Expanded(child: _num(_mFar, 'زيادة المنطقة البعيدة ج.م'))]),
                    const SizedBox(height: 10),
                    Row(children: [Expanded(child: _num(_mSame, 'قريبين = منطقة واحدة (كم)', dec: true)), const SizedBox(width: 10), Expanded(child: _num(_mFarKm, 'بعيدة لو أكتر من (كم)', dec: true))]),
                    const SizedBox(height: 10),
                    _saveRow('حفظ', _busy == 'multi' ? null : _saveMulti, loading: _busy == 'multi'),
                  ],
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(4, 6, 4, 8),
                  child: Row(children: [
                    const Text('الأسعار المسجلة', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 16)),
                    const SizedBox(width: 8),
                    Text('${_items.length} منطقة', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                  ]),
                ),
                TextField(onChanged: (v) => setState(() => _term = v.trim()), decoration: const InputDecoration(hintText: 'ابحث بالمحافظة أو المنطقة', prefixIcon: Icon(Icons.search), filled: true, fillColor: Colors.white)),
                const SizedBox(height: 10),
                if (items.isEmpty)
                  const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('مفيش مناطق مطابقة', style: TextStyle(color: kMuted))))
                else
                  for (final r in items) _rateTile(r),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _rateTile(Map<String, dynamic> r) {
    final isDefault = isDefaultRate(r);
    final city = _s(r['city']);
    final km = r['distanceKm'];
    final name = isDefault ? 'باقي المناطق (السعر الافتراضي)' : (city.isEmpty || city == '*' ? govName(_s(r['governorate'])) : city);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => _editRate(r),
        child: Container(
          padding: const EdgeInsets.all(13),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
          child: Row(children: [
            Icon(r['lat'] != null && r['lng'] != null ? Icons.location_on : Icons.location_on_outlined, size: 20, color: r['lat'] != null ? kOrange : kMuted),
            const SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(name, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 2),
                Text(isDefault ? 'لأي منطقة ملهاش سعر' : '${_s(r['governorate']) == '*' ? _aroundBanha : govName(_s(r['governorate']))} · ${km == null ? 'سعر ثابت' : '$km كم من وسط بنها'}', style: const TextStyle(color: kMuted, fontSize: 12)),
              ]),
            ),
            Text('${r['fee']} ج.م', style: const TextStyle(fontWeight: FontWeight.w900, color: kOrange, fontSize: 15.5)),
          ]),
        ),
      ),
    );
  }

  Widget _card({required IconData icon, required String title, required String hint, required List<Widget> children}) => Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Container(width: 36, height: 36, decoration: BoxDecoration(color: kOrange.withValues(alpha: .12), borderRadius: BorderRadius.circular(11)), child: Icon(icon, size: 18, color: kOrange)),
            const SizedBox(width: 10),
            Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))),
          ]),
          const SizedBox(height: 6),
          Text(hint, style: const TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 12),
          ...children,
        ]),
      );

  Widget _num(TextEditingController c, String label, {bool dec = false, String? helper}) => TextField(
        controller: c,
        keyboardType: TextInputType.numberWithOptions(decimal: dec),
        onChanged: (_) => setState(() {}),
        decoration: InputDecoration(labelText: label, helperText: helper, isDense: true),
      );

  Widget _saveRow(String label, VoidCallback? onTap, {bool loading = false, Widget? extra}) => Row(children: [
        FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: onTap, child: loading ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2, color: Colors.white)) : Text(label)),
        if (extra != null) ...[const Spacer(), Flexible(child: extra)],
      ]);
}

/// Add / edit one area price: by distance from central Banha, or a fixed fee.
class _RateSheet extends StatefulWidget {
  const _RateSheet({required this.rate, required this.base, required this.included, required this.perKm});
  final Map<String, dynamic>? rate;
  final num base, included, perKm;

  @override
  State<_RateSheet> createState() => _RateSheetState();
}

class _RateSheetState extends State<_RateSheet> {
  late final _gov = TextEditingController(text: isDefaultRate(widget.rate) ? '' : (_s(widget.rate?['governorate']) == '*' ? _aroundBanha : govName(_s(widget.rate?['governorate']))));
  late final _city = TextEditingController(text: _s(widget.rate?['city']) == '*' ? '' : _s(widget.rate?['city']));
  late final _km = TextEditingController(text: _s(widget.rate?['distanceKm']));
  late final _fee = TextEditingController(text: widget.rate?['distanceKm'] == null ? _s(widget.rate?['fee']) : '');
  late bool _byKm = widget.rate == null ? true : widget.rate!['distanceKm'] != null;
  late bool _rest = isDefaultRate(widget.rate);
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_gov, _city, _km, _fee]) {
      c.dispose();
    }
    super.dispose();
  }

  int? get _est {
    final km = _n(_km.text);
    if (km == null) return null;
    final extra = km > widget.included ? (km - widget.included).ceil() : 0;
    return (widget.base + extra * widget.perKm).clamp(0, 5000).toInt();
  }

  void _say(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _save() async {
    final km = _n(_km.text), fee = _n(_fee.text);
    final typed = _gov.text.trim();
    // the server knows a governorate by its code: «القليوبية» saved as it is typed would never match a customer's place
    final gov = _rest || typed == _aroundBanha ? '*' : govCodeOf(typed);
    if (gov == null) return _say(typed.isEmpty ? 'اكتب المحافظة.' : 'اسم المحافظة مش مظبوط. اكتبها زي «القليوبية».');
    if (gov == '*' && !_rest && _city.text.trim().isEmpty) return _say('اكتب اسم المنطقة.');
    if (_byKm && !_rest && km == null) return _say('اكتب المسافة بالكيلو.');
    if ((!_byKm || _rest) && fee == null) return _say('اكتب السعر.');
    setState(() => _busy = true);
    try {
      await context.read<AdminRepository>().saveDeliveryRate(
            id: (widget.rate?['id'] as num?)?.toInt(),
            governorate: gov,
            city: _rest ? '*' : _city.text.trim(),
            fee: (_byKm && !_rest) ? null : fee!.toInt(),
            distanceKm: (_byKm && !_rest) ? km : null,
          );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        _say(errorText(e).contains('area_taken') ? 'فيه سعر مسجل للمنطقة دي بالفعل.' : errorText(e));
      }
    }
  }

  Future<void> _delete() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(title: const Text('مسح السعر ده؟'), actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))]),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<AdminRepository>().deleteDeliveryRate((widget.rate!['id'] as num).toInt());
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      _say(errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final est = _est;
    return Padding(
      padding: EdgeInsets.fromLTRB(18, 16, 18, MediaQuery.of(context).viewInsets.bottom + 18),
      child: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(widget.rate == null ? 'سعر منطقة جديدة' : 'تعديل سعر المنطقة', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
          const SizedBox(height: 10),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _rest, onChanged: (v) => setState(() => _rest = v), title: const Text('السعر الافتراضي لباقي المناطق')),
          if (!_rest) ...[
            TextField(controller: _gov, decoration: const InputDecoration(labelText: 'المحافظة')),
            const SizedBox(height: 10),
            TextField(controller: _city, decoration: const InputDecoration(labelText: 'المدينة أو المنطقة أو الشارع')),
            const SizedBox(height: 12),
            SegmentedButton<bool>(
              segments: const [ButtonSegment(value: true, label: Text('بالمسافة')), ButtonSegment(value: false, label: Text('سعر ثابت'))],
              selected: {_byKm},
              onSelectionChanged: (s) => setState(() => _byKm = s.first),
            ),
            const SizedBox(height: 12),
          ],
          if (_byKm && !_rest) ...[
            TextField(controller: _km, keyboardType: const TextInputType.numberWithOptions(decimal: true), onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'المسافة من وسط بنها (كم)')),
            if (est != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text('السعر المتوقع: $est ج.م (بيتحسب لوحده)', style: const TextStyle(color: kOrange, fontWeight: FontWeight.w800))),
          ] else
            TextField(controller: _fee, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'رسوم الشحن ج.م')),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: _busy ? null : _save, child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white)) : const Text('حفظ')),
          if (widget.rate != null) TextButton(onPressed: _busy ? null : _delete, child: const Text('مسح السعر', style: TextStyle(color: kSale))),
        ]),
      ),
    );
  }
}
