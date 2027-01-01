import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../api/api_client.dart';
import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_reason.dart';
import 'admin_order_sheet.dart';

String _wa(String phone) {
  var d = phone.replaceAll(RegExp(r'[^0-9]'), '');
  if (d.startsWith('0')) d = '20${d.substring(1)}';
  return 'https://wa.me/$d';
}

String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);

/// The one-tap next step for an order (same ladder as the web dashboard).
const _nextStep = <String, (String, String)>{
  'pending': ('confirmed', 'أكّد الطلب'),
  'confirmed': ('processing', 'ابدأ التجهيز'),
  'processing': ('shipped', 'خرج للتوصيل'),
  'shipped': ('delivered', 'تم التسليم'),
};

/// Every order on the platform. Designed for one thumb: today's numbers, a search box, big status tabs,
/// cards that show what needs doing (late, shipping not set, failed attempt) with call / WhatsApp / next-step buttons.
class AdminOrdersTab extends StatefulWidget {
  const AdminOrdersTab({super.key, this.store = ''});

  /// Slug of one shop, or empty for the whole platform.
  final String store;

  @override
  State<AdminOrdersTab> createState() => _AdminOrdersTabState();
}

class _AdminOrdersTabState extends State<AdminOrdersTab> {
  final _items = <AdminOrder>[];
  final _search = TextEditingController();
  final _scroll = ScrollController();
  Map<String, int> _counts = {};
  Map<String, num> _stats = {};
  String _status = 'all';
  String _term = '';
  String _delivery = 'all';
  String _from = '';
  String _to = '';
  String _min = '';
  String _max = '';
  bool _showCancelled = false;
  int _page = 0;
  int _pages = 1;
  int _gen = 0; // a newer request makes older answers irrelevant
  bool _loading = false;
  Object? _error;
  Timer? _debounce;
  final _sel = <int>{};
  final _advancing = <int>{};
  bool _bulkBusy = false;

  int get _filterCount => [_delivery != 'all', _from.isNotEmpty, _to.isNotEmpty, _min.isNotEmpty, _max.isNotEmpty].where((e) => e).length;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.hasClients && _scroll.position.pixels > _scroll.position.maxScrollExtent - 500 && !_loading && _page < _pages && _error == null) _load();
    });
    _load(reset: true);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _load({bool reset = false}) async {
    if (!reset && _loading) return;
    final gen = ++_gen;
    setState(() {
      _loading = true;
      _error = null;
      if (reset) {
        _items.clear();
        _page = 0;
        _pages = 1;
      }
    });
    try {
      final result = await context.read<AdminRepository>().orders(
            status: _status,
            term: _term,
            page: reset ? 1 : _page + 1,
            delivery: _delivery,
            from: _from,
            to: _to,
            min: _min,
            max: _max,
            store: widget.store,
          );
      if (!mounted || gen != _gen) return;
      setState(() {
        _items.addAll(result.items);
        _counts = result.counts;
        if (result.stats.isNotEmpty) _stats = result.stats;
        _page = result.page;
        _pages = result.pages;
        _loading = false;
      });
    } catch (e) {
      if (!mounted || gen != _gen) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  void _onSearch(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 450), () {
      _term = value.trim();
      _sel.clear();
      _load(reset: true);
    });
  }

  void _setStatus(String s) {
    _status = s;
    _sel.clear();
    _load(reset: true);
  }

  Future<void> _export(int days) async {
    try {
      final bytes = await context.read<AdminRepository>().exportCsv('orders', days);
      await Share.shareXFiles(
        [XFile.fromData(Uint8List.fromList(bytes), mimeType: 'text/csv', name: 'twist-orders.csv')],
        fileNameOverrides: ['twist-orders-${days}d.csv'],
      );
    } catch (e) {
      if (mounted) _toast(errorText(e));
    }
  }

  bool _isLate(AdminOrder o) {
    if (!const ['pending', 'confirmed', 'processing'].contains(o.status)) return false;
    final d = DateTime.tryParse(o.createdAt ?? '');
    return d != null && DateTime.now().difference(d).inHours >= 24;
  }

  String _ago(AdminOrder o) {
    final d = DateTime.tryParse(o.createdAt ?? '');
    if (d == null) return '';
    final m = DateTime.now().difference(d).inMinutes;
    if (m < 1) return 'دلوقتي';
    if (m < 60) return 'من $m دقيقة';
    if (m < 60 * 24) return 'من ${m ~/ 60} ساعة';
    return 'من ${m ~/ (60 * 24)} يوم';
  }

  Future<void> _advance(AdminOrder o) async {
    final step = _nextStep[o.status];
    if (step == null) return;
    setState(() => _advancing.add(o.id));
    try {
      await context.read<AdminRepository>().adminSetOrderStatus(o.id, step.$1);
      if (!mounted) return;
      final i = _items.indexWhere((e) => e.id == o.id);
      if (i >= 0) {
        setState(() => _items[i] = AdminOrder(
              id: o.id,
              number: o.number,
              status: step.$1,
              total: o.total,
              customer: o.customer,
              phone: o.phone,
              store: o.store,
              address: o.address,
              createdAt: o.createdAt,
              platformDelivery: o.platformDelivery,
              raw: {...o.raw, 'status': step.$1},
            ));
      }
      _toast('الطلب ${o.number}: ${adminStatusLabels[step.$1]}');
    } catch (e) {
      if (mounted) _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _advancing.remove(o.id));
    }
  }

  Future<void> _filters() async {
    var delivery = _delivery;
    var from = _from;
    var to = _to;
    final min = TextEditingController(text: _min);
    final max = TextEditingController(text: _max);
    Future<String> pick(BuildContext c, String current) async {
      final now = DateTime.now();
      final d = await showDatePicker(context: c, initialDate: DateTime.tryParse(current) ?? now, firstDate: DateTime(now.year - 2), lastDate: now);
      return d == null ? current : '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
    }

    final apply = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (s) => StatefulBuilder(
        builder: (s, setS) => SafeArea(
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(18, 0, 18, 16 + MediaQuery.viewInsetsOf(s).bottom),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
              const Text('فلترة الطلبات', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
              const SizedBox(height: 14),
              const Text('التوصيل', style: TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              SegmentedButton<String>(
                segments: const [ButtonSegment(value: 'all', label: Text('الكل')), ButtonSegment(value: 'platform', label: Text('مندوب Twist')), ButtonSegment(value: 'store', label: Text('المحل'))],
                selected: {delivery},
                onSelectionChanged: (v) => setS(() => delivery = v.first),
              ),
              const SizedBox(height: 14),
              const Text('التاريخ', style: TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Row(children: [
                Expanded(child: OutlinedButton(onPressed: () async => from = await pick(s, from).then((v) { setS(() {}); return v; }), child: Text(from.isEmpty ? 'من تاريخ' : from))),
                const SizedBox(width: 8),
                Expanded(child: OutlinedButton(onPressed: () async => to = await pick(s, to).then((v) { setS(() {}); return v; }), child: Text(to.isEmpty ? 'إلى تاريخ' : to))),
              ]),
              const SizedBox(height: 14),
              const Text('مبلغ الطلب', style: TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Row(children: [
                Expanded(child: TextField(controller: min, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'أقل مبلغ', isDense: true))),
                const SizedBox(width: 8),
                Expanded(child: TextField(controller: max, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'أعلى مبلغ', isDense: true))),
              ]),
              const SizedBox(height: 18),
              Row(children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () {
                      delivery = 'all';
                      from = '';
                      to = '';
                      min.clear();
                      max.clear();
                      Navigator.pop(s, true);
                    },
                    child: const Text('مسح الفلاتر'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(flex: 2, child: FilledButton(onPressed: () => Navigator.pop(s, true), child: const Text('تطبيق'))),
              ]),
            ]),
          ),
        ),
      ),
    );
    final minText = min.text.trim();
    final maxText = max.text.trim();
    min.dispose();
    max.dispose();
    if (apply != true || !mounted) return;
    _delivery = delivery;
    _from = from;
    _to = to;
    _min = minText;
    _max = maxText;
    _sel.clear();
    _load(reset: true);
  }

  Future<void> _bulkStatus() async {
    final options = adminStatusLabels.entries.where((e) => !const ['all', 'attention'].contains(e.key)).toList();
    final status = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (s) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Padding(padding: const EdgeInsets.all(8), child: Text('حوّل ${_sel.length} طلب إلى', style: const TextStyle(fontWeight: FontWeight.w800))),
          for (final e in options) ListTile(title: Text(e.value), onTap: () => Navigator.pop(s, e.key)),
        ]),
      ),
    );
    if (status == null || !mounted) return;
    final reason = status == 'cancelled' ? await pickOrderReason(context, adminCancelReasons) : null;
    if ((status == 'cancelled' && reason == null) || !mounted) return;
    final note = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text('تحويل إلى: ${adminStatusLabels[status]}'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          Text('هيتطبّق على ${_sel.length} طلب.${status == 'cancelled' ? ' الإلغاء نهائي والمخزون بيرجع.' : ''}'),
          const SizedBox(height: 10),
          TextField(controller: note, maxLength: 250, decoration: const InputDecoration(labelText: 'ملاحظة (اختياري)', counterText: '')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          FilledButton(style: status == 'cancelled' ? FilledButton.styleFrom(backgroundColor: kSale) : null, onPressed: () => Navigator.pop(d, true), child: const Text('تمام')),
        ],
      ),
    );
    final noteText = note.text.trim();
    note.dispose();
    if (ok != true || !mounted) return;
    setState(() => _bulkBusy = true);
    try {
      final r = await context.read<AdminRepository>().bulkOrders(_sel.toList(), status, note: noteText, reason: reason);
      if (!mounted) return;
      final failed = r['failed'] is List ? (r['failed'] as List).length : 0;
      _toast('اتحوّل ${r['done'] ?? 0} طلب${failed > 0 ? ' · فشل $failed' : ''}');
      setState(_sel.clear);
      _load(reset: true);
    } catch (e) {
      if (mounted) _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _bulkBusy = false);
    }
  }

  Widget _stat(String label, String value, {bool warn = false}) => Container(
        constraints: const BoxConstraints(minWidth: 118),
        margin: const EdgeInsetsDirectional.only(end: 8),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        decoration: BoxDecoration(color: warn ? const Color(0xFFFFF4EC) : Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: warn ? kOrange : kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label, maxLines: 1, style: const TextStyle(color: kMuted, fontSize: 11.5)),
          const SizedBox(height: 2),
          Text(value, maxLines: 1, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: warn ? kOrangeInk : kNavy)),
        ]),
      );

  Widget _flag(String text, Color c) => Container(
        margin: const EdgeInsetsDirectional.only(end: 6, top: 6),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
        child: Text(text, style: TextStyle(color: c, fontSize: 11.5, fontWeight: FontWeight.w800)),
      );

  /// The sheet may have changed or deleted this order: refresh its row only, so the list keeps its place.
  Future<void> _open(AdminOrder o) async {
    final repo = context.read<AdminRepository>();
    var changed = false;
    await showAdminOrderSheet(context, o, onChanged: () => changed = true);
    if (!changed || !mounted) return;
    try {
      final d = await repo.orderDetail(o.id);
      final raw = d['order'];
      if (!mounted || raw is! Map) return;
      final i = _items.indexWhere((e) => e.id == o.id);
      if (i >= 0) setState(() => _items[i] = AdminOrder.fromJson({..._items[i].raw, ...Map<String, dynamic>.from(raw)}));
    } on ApiException catch (e) {
      if (mounted && e.statusCode == 404) setState(() => _items.removeWhere((x) => x.id == o.id));
    } catch (_) {
      // the next refresh brings it
    }
  }

  void _pick(AdminOrder o) => setState(() {
        if (!_sel.remove(o.id)) _sel.add(o.id);
      });

  /// One order in three short lines: who and where, what needs doing, and the money next to the one-tap next step.
  Widget _card(AdminOrder o) {
    final picked = _sel.contains(o.id);
    final color = adminStatusColor(o.status);
    final step = _nextStep[o.status];
    final raw = o.raw;
    final late = _isLate(o);
    final open = !const ['delivered', 'cancelled'].contains(o.status);
    final feePending = open && o.platformDelivery && _t(raw['delivery_fee_status']) == 'pending';
    final attempts = _n(raw['delivery_attempts']).toInt();
    final eta = _t(raw['expected_delivery']);
    final noteCount = _n(raw['note_count']).toInt();
    final lastNote = _t(raw['last_note']);
    final place = [raw['city'], raw['governorate']].map(_t).where((e) => e.isNotEmpty).join('، ');
    final busy = _advancing.contains(o.id);
    final flags = <Widget>[
      if (open && raw['trust'] is Map) Padding(padding: const EdgeInsetsDirectional.only(end: 6, top: 6), child: TrustChip(level: _t((raw['trust'] as Map)['level']), label: _t((raw['trust'] as Map)['label']), confirmed: raw['buyer_confirmed'] == true)),
      if (late) _flag('متأخر ${_ago(o).replaceFirst('من ', '')}', kSale),
      if (feePending) _flag('الشحن لسه متحددش', kOrangeInk),
      if (attempts > 0) _flag('محاولة فاشلة ×$attempts', kSale),
      if (eta.isNotEmpty) _flag('اتأجل لـ $eta', const Color(0xFFB45309)),
      if (_t(raw['delivery_group']).isNotEmpty) _flag('أكتر من محل', kNavy),
      if (noteCount > 0 && lastNote.isEmpty) _flag('ملاحظة فريق', kMuted),
    ];
    return Container(
      margin: const EdgeInsets.fromLTRB(12, 4, 12, 4),
      child: Material(
        color: picked ? const Color(0xFFFFF4EC) : Colors.white,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: picked ? kOrange : kLine, width: picked ? 1.6 : 1)),
        child: InkWell(
          onLongPress: () => _pick(o),
          onTap: () => _sel.isNotEmpty ? _pick(o) : _open(o),
          child: IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Container(width: 5, color: color),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 9, 12, 9),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      if (_sel.isNotEmpty) Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: Icon(picked ? Icons.check_circle : Icons.radio_button_unchecked, color: picked ? kOrange : kMuted, size: 20)),
                      Expanded(child: Text(o.customer.isEmpty ? 'عميل' : o.customer, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: kNavy))),
                      const SizedBox(width: 8),
                      AdminStatusPill(o.status),
                    ]),
                    const SizedBox(height: 2),
                    Row(children: [
                      if (o.platformDelivery) const Padding(padding: EdgeInsetsDirectional.only(end: 5), child: Icon(Icons.two_wheeler_rounded, size: 15, color: kMuted, semanticLabel: 'مندوب Twist')),
                      Expanded(child: Text(['#${o.number}', o.store, if (place.isNotEmpty) place, _ago(o)].join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12))),
                    ]),
                    if (flags.isNotEmpty) Wrap(children: flags),
                    if (lastNote.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 5),
                        child: Row(children: [
                          const Icon(Icons.sticky_note_2_outlined, size: 14, color: kMuted),
                          const SizedBox(width: 5),
                          Expanded(child: Text(lastNote, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12))),
                        ]),
                      ),
                    const SizedBox(height: 7),
                    Row(children: [
                      Expanded(child: Text(formatEgp(o.total), maxLines: 1, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy))),
                      if (o.phone.isNotEmpty) ...[
                        _round(Icons.phone_outlined, kNavy, 'اتصال', () => openAppLink(context, 'tel:${o.phone}', external: true)),
                        const SizedBox(width: 6),
                        _round(Icons.chat_outlined, const Color(0xFF128C4A), 'واتساب', () => openAppLink(context, _wa(o.phone), external: true)),
                      ],
                      if (step != null && _sel.isEmpty) ...[
                        const SizedBox(width: 8),
                        FilledButton(
                          style: FilledButton.styleFrom(
                            backgroundColor: step.$1 == 'delivered' ? kOk : kOrange,
                            minimumSize: const Size(0, 40),
                            padding: const EdgeInsets.symmetric(horizontal: 14),
                            textStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w800, fontSize: 13),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          ),
                          onPressed: busy ? null : () => _advance(o),
                          child: busy ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2.2, color: Colors.white)) : Text(step.$2),
                        ),
                      ],
                    ]),
                  ]),
                ),
              ),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _round(IconData icon, Color c, String tip, VoidCallback onTap) => Tooltip(
        message: tip,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(22),
          child: Container(width: 40, height: 40, decoration: BoxDecoration(color: c.withValues(alpha: 0.1), shape: BoxShape.circle), child: Icon(icon, size: 20, color: c)),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final shown = _items.where((o) => _showCancelled || _status == 'cancelled' || o.status != 'cancelled').toList();
    final hidden = _items.length - shown.length;
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
        child: Row(children: [
          Expanded(
            child: TextField(
              controller: _search,
              onChanged: _onSearch,
              decoration: const InputDecoration(hintText: 'ابحث برقم الطلب أو اسم أو موبايل', prefixIcon: Icon(Icons.search), isDense: true),
            ),
          ),
          const SizedBox(width: 6),
          Badge(
            isLabelVisible: _filterCount > 0,
            label: Text('$_filterCount'),
            child: IconButton.filledTonal(tooltip: 'فلترة', onPressed: _filters, icon: const Icon(Icons.tune_rounded)),
          ),
          PopupMenuButton<int>(
            tooltip: 'تصدير CSV',
            icon: const Icon(Icons.ios_share_rounded),
            onSelected: _export,
            itemBuilder: (_) => const [PopupMenuItem(value: 7, child: Text('تصدير آخر 7 أيام')), PopupMenuItem(value: 30, child: Text('تصدير آخر 30 يوم')), PopupMenuItem(value: 90, child: Text('تصدير آخر 90 يوم'))],
          ),
        ]),
      ),
      if (_stats.isNotEmpty && widget.store.isEmpty)
        // as tall as the words need (also with a bigger phone font): a fixed height cut them and showed the overflow stripes
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsetsDirectional.fromSTEB(12, 4, 4, 4),
          child: Row(children: [
            _stat('طلبات النهاردة', '${_n(_stats['todayOrders']).round()}'),
            _stat('مبيعات النهاردة', formatEgp(_n(_stats['todayCash']))),
            _stat('ملغي النهاردة', '${_n(_stats['todayCancelled']).round()}'),
            _stat('شحن مستني تحديد', '${_n(_stats['pendingShipping']).round()}', warn: _n(_stats['pendingShipping']) > 0),
          ]),
        ),
      SizedBox(
        height: 46,
        child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 8), children: [
          for (final e in adminStatusLabels.entries)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 5),
              child: ChoiceChip(
                label: Text(_counts.containsKey(e.key) ? '${e.value} (${_counts[e.key]})' : e.value),
                selected: _status == e.key,
                selectedColor: kNavy,
                labelStyle: TextStyle(color: _status == e.key ? Colors.white : kNavy, fontWeight: FontWeight.w700),
                showCheckmark: false,
                onSelected: (_) => _setStatus(e.key),
              ),
            ),
        ]),
      ),
      Expanded(child: RefreshIndicator(onRefresh: () => _load(reset: true), child: _list(shown, hidden))),
      if (_sel.isNotEmpty)
        Material(
          elevation: 8,
          color: Colors.white,
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
              child: Row(children: [
                IconButton(onPressed: () => setState(_sel.clear), icon: const Icon(Icons.close)),
                Expanded(child: Text('${_sel.length} طلب متحدد', style: const TextStyle(fontWeight: FontWeight.w800))),
                TextButton(onPressed: () => setState(() => _sel.addAll(shown.map((e) => e.id))), child: const Text('الكل')),
                FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: _bulkBusy ? null : _bulkStatus, child: const Text('غيّر الحالة')),
              ]),
            ),
          ),
        ),
    ]);
  }

  Widget _list(List<AdminOrder> shown, int hidden) {
    if (_items.isEmpty) {
      if (_loading) return scrollableState(context, const LoadingView());
      if (_error != null) return scrollableState(context, ErrorView(message: errorText(_error), onRetry: () => _load(reset: true)));
      return scrollableState(context, const EmptyView(message: 'مفيش طلبات بالفلتر ده.', icon: Icons.receipt_long_outlined));
    }
    return ListView.builder(
      controller: _scroll,
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.only(bottom: 24),
      itemCount: shown.length + 1,
      itemBuilder: (context, i) {
        if (i < shown.length) return _card(shown[i]);
        if (_loading) return const Padding(padding: EdgeInsets.all(16), child: LoadingView());
        if (_error != null) return Padding(padding: const EdgeInsets.all(8), child: ErrorView(message: errorText(_error), onRetry: _load));
        return Column(children: [
          if (hidden > 0)
            TextButton.icon(onPressed: () => setState(() => _showCancelled = true), icon: const Icon(Icons.visibility_outlined, size: 18), label: Text('اعرض $hidden طلب ملغي'))
          else if (_showCancelled && _status != 'cancelled')
            TextButton.icon(onPressed: () => setState(() => _showCancelled = false), icon: const Icon(Icons.visibility_off_outlined, size: 18), label: const Text('اخفي الملغي')),
          if (_page < _pages) Padding(padding: const EdgeInsets.all(12), child: OutlinedButton(onPressed: _load, child: const Text('عرض المزيد'))) else const SizedBox(height: 16),
        ]);
      },
    );
  }
}

/// The orders of one shop only, opened from its card.
class AdminStoreOrdersScreen extends StatelessWidget {
  const AdminStoreOrdersScreen({super.key, required this.slug, required this.name});

  final String slug;
  final String name;

  @override
  Widget build(BuildContext context) => Scaffold(backgroundColor: kBg, appBar: navyAppBar(title: 'طلبات $name'), body: AdminOrdersTab(store: slug));
}
