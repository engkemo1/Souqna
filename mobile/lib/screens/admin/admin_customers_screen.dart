import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _wa(String phone) {
  var d = phone.replaceAll(RegExp(r'[^0-9]'), '');
  if (d.startsWith('0')) d = '20${d.substring(1)}';
  return d;
}

const _statusAr = {'pending': 'جديد', 'confirmed': 'متأكد', 'processing': 'قيد التجهيز', 'shipped': 'في الطريق', 'delivered': 'تم التسليم', 'cancelled': 'ملغي'};

/// Everyone who ordered on Twist (with or without an account) and every shopper account.
class AdminCustomersScreen extends StatefulWidget {
  const AdminCustomersScreen({super.key});

  @override
  State<AdminCustomersScreen> createState() => _AdminCustomersScreenState();
}

class _AdminCustomersScreenState extends State<AdminCustomersScreen> with SingleTickerProviderStateMixin {
  late final _tabs = TabController(length: 2, vsync: this);

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'العملاء والحسابات', subtitle: 'اللي طلبوا واللي عملوا حساب'),
      body: Column(children: [
        Material(
          color: Colors.white,
          child: TabBar(controller: _tabs, labelColor: kNavy, indicatorColor: kOrange, tabs: const [Tab(text: 'العملاء (اللي طلبوا)'), Tab(text: 'الحسابات')]),
        ),
        Expanded(child: TabBarView(controller: _tabs, children: const [_CustomersTab(), _AccountsTab()])),
      ]),
    );
  }
}

class _CustomersTab extends StatefulWidget {
  const _CustomersTab();

  @override
  State<_CustomersTab> createState() => _CustomersTabState();
}

class _CustomersTabState extends State<_CustomersTab> with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  final _search = TextEditingController();
  final Set<String> _sel = {};
  String _filter = '';
  String _sort = 'recent';
  int _page = 1;
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().customers(term: _search.text.trim(), filter: _filter, sort: _sort, page: _page);

  void _reload({bool resetPage = true}) => setState(() {
        if (resetPage) _page = 1;
        _sel.clear();
        _future = _load();
      });

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final st = <String, dynamic>{};
    return Column(children: [
      Container(
        color: Colors.white,
        padding: const EdgeInsets.fromLTRB(14, 10, 14, 4),
        child: Row(children: [
          Expanded(
            child: TextField(
              controller: _search,
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _reload(),
              decoration: const InputDecoration(isDense: true, hintText: 'ابحث بالاسم أو الموبايل', prefixIcon: Icon(Icons.search, color: kMuted)),
            ),
          ),
          PopupMenuButton<String>(
            icon: const Icon(Icons.sort_rounded, color: kNavy),
            tooltip: 'ترتيب',
            onSelected: (v) {
              _sort = v;
              _reload();
            },
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'recent', child: Text('آخر طلب')),
              PopupMenuItem(value: 'spent', child: Text('الأكتر شراء')),
              PopupMenuItem(value: 'orders', child: Text('الأكتر طلبات')),
              PopupMenuItem(value: 'cancelled', child: Text('الأكتر إلغاء')),
            ],
          ),
        ]),
      ),
      FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          final stats = snap.data?['stats'] is Map ? Map<String, dynamic>.from(snap.data!['stats'] as Map) : st;
          String c(String k) => stats[k] == null ? '' : ' (${_n(stats[k]).toInt()})';
          final filters = [('', 'الكل${c('all')}'), ('guests', 'من غير حساب${c('guests')}'), ('cancelled', 'ألغوا طلبات${c('cancelled')}'), ('noted', 'عليهم ملاحظة'), ('blocked', 'محظورين${c('blocked')}')];
          return SizedBox(
            height: 52,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              children: [
                for (final f in filters)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: 8),
                    child: ChoiceChip(
                      label: Text(f.$2),
                      selected: _filter == f.$1,
                      onSelected: (_) {
                        _filter = f.$1;
                        _reload();
                      },
                    ),
                  ),
              ],
            ),
          );
        },
      ),
      Expanded(
        child: FutureBuilder<Map<String, dynamic>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const LoadingView();
            if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
            final d = snap.requireData;
            final items = (d['items'] is List ? d['items'] as List : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
            final pages = _n(d['pages']).toInt();
            if (items.isEmpty) return const EmptyState(icon: Icons.people_outline, title: 'مفيش عملاء', body: 'جرّب بحث أو فلتر تاني.');
            return Stack(children: [
              RefreshIndicator(
                onRefresh: () async => _reload(resetPage: false),
                child: ListView.separated(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: EdgeInsets.fromLTRB(14, 6, 14, _sel.isEmpty ? 24 : 96),
                  itemCount: items.length + (pages > 1 ? 1 : 0),
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (context, i) {
                    if (i == items.length) {
                      return Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                        IconButton(onPressed: _page > 1 ? () { _page--; _reload(resetPage: false); } : null, icon: const Icon(Icons.chevron_right_rounded)),
                        Text('$_page / $pages'),
                        IconButton(onPressed: _page < pages ? () { _page++; _reload(resetPage: false); } : null, icon: const Icon(Icons.chevron_left_rounded)),
                      ]);
                    }
                    return _customerCard(items[i]);
                  },
                ),
              ),
              if (_sel.isNotEmpty)
                Positioned(
                  left: 14,
                  right: 14,
                  bottom: 12,
                  child: Material(
                    elevation: 6,
                    borderRadius: BorderRadius.circular(16),
                    color: kNavy,
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(14, 8, 8, 8),
                      child: Row(children: [
                        Text('${_sel.length} عميل', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                        TextButton(onPressed: () => setState(() => _sel.clear()), child: const Text('إلغاء', style: TextStyle(color: Colors.white70))),
                        const Spacer(),
                        FilledButton.icon(
                          style: FilledButton.styleFrom(minimumSize: const Size(0, 44), backgroundColor: kOrange),
                          onPressed: () => _bulkCoupon(items.where((x) => _sel.contains('${x['phone']}')).toList()),
                          icon: const Icon(Icons.card_giftcard_rounded, size: 18),
                          label: const Text('ابعت كوبون'),
                        ),
                      ]),
                    ),
                  ),
                ),
            ]);
          },
        ),
      ),
    ]);
  }

  Widget _customerCard(Map<String, dynamic> c) {
    final blocked = c['blocked'] == true;
    final phone = '${c['phone']}';
    final name = '${c['name'] ?? ''}';
    final cancelled = _n(c['cancelled']).toInt();
    return InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: () => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        backgroundColor: Colors.white,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
        builder: (_) => _CustomerSheet(phone: phone, name: name, repo: context.read<AdminRepository>(), onChanged: () => _reload(resetPage: false)),
      ),
      child: Container(
        padding: const EdgeInsets.fromLTRB(6, 10, 10, 10),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: blocked ? kSale : kLine)),
        child: Row(children: [
          Checkbox(value: _sel.contains(phone), activeColor: kOrange, onChanged: blocked ? null : (v) => setState(() => v == true ? _sel.add(phone) : _sel.remove(phone))),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Wrap(spacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                Text(name, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                if (c['has_account'] == true) _chip('عنده حساب', kNavy) else _chip('من غير حساب', kMuted),
                if (blocked) _chip('محظور', kSale),
                if ('${c['note'] ?? ''}'.isNotEmpty) _chip('ملاحظة', const Color(0xFFB7791F)),
              ]),
              Text('$phone${'${c['area'] ?? ''}'.isEmpty ? '' : ' · ${c['area']}'}', textDirection: TextDirection.ltr, style: const TextStyle(color: kMuted, fontSize: 12)),
              Text('${_n(c['orders']).toInt()} طلب · ${_n(c['delivered']).toInt()} اتسلّم · $cancelled ملغي · ${formatEgp(_n(c['spent']))}', style: TextStyle(color: cancelled > 0 ? kSale : kMuted, fontSize: 12)),
            ]),
          ),
          IconButton(
            tooltip: 'واتساب',
            onPressed: () => openAppLink(context, 'https://wa.me/${_wa(phone)}?text=${Uri.encodeComponent('أهلاً $name، معاك فريق Twist')}', external: true),
            icon: const Icon(Icons.chat_rounded, color: Color(0xFF25D366)),
          ),
        ]),
      ),
    );
  }

  Widget _chip(String t, Color c) => Container(padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2), decoration: BoxDecoration(color: c.withValues(alpha: .12), borderRadius: BorderRadius.circular(20)), child: Text(t, style: TextStyle(color: c, fontSize: 10.5, fontWeight: FontWeight.w700)));

  Future<void> _bulkCoupon(List<Map<String, dynamic>> people) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _BulkCouponSheet(people: people, repo: context.read<AdminRepository>()),
    );
  }
}

class _CustomerSheet extends StatefulWidget {
  const _CustomerSheet({required this.phone, required this.name, required this.repo, required this.onChanged});

  final String phone, name;
  final AdminRepository repo;
  final VoidCallback onChanged;

  @override
  State<_CustomerSheet> createState() => _CustomerSheetState();
}

class _CustomerSheetState extends State<_CustomerSheet> {
  Map<String, dynamic>? _d;
  Object? _error;
  final _note = TextEditingController();
  final _reason = TextEditingController();
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _note.dispose();
    _reason.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final d = await widget.repo.customerDetail(widget.phone);
      if (!mounted) return;
      setState(() {
        _d = d;
        _note.text = '${d['note'] ?? ''}';
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _save({bool? blocked, String? reason, String? note, required String ok}) async {
    setState(() => _busy = true);
    try {
      await widget.repo.saveCustomerFlag(widget.phone, blocked: blocked, reason: reason, note: note);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ok)));
      widget.onChanged();
      await _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = _d;
    final blocked = d?['blocked'] == true;
    final orders = (d?['orders'] is List ? d!['orders'] as List : const []).whereType<Map>().toList();
    final acc = d?['account'] is Map ? Map<String, dynamic>.from(d!['account'] as Map) : null;
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: d == null
          ? SizedBox(height: 200, child: _error != null ? ErrorView(message: errorText(_error), onRetry: _load) : const LoadingView())
          : SingleChildScrollView(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(widget.name, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
                Text(widget.phone, textDirection: TextDirection.ltr, style: const TextStyle(color: kMuted)),
                if (acc != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text('عنده حساب من ${formatDateTime('${acc['created_at']}')}${'${acc['email'] ?? ''}'.isNotEmpty ? ' · ${acc['email']}' : ''}', style: const TextStyle(color: kMuted, fontSize: 12.5))),
                const SizedBox(height: 12),
                Text('الطلبات (${orders.length})', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 6),
                for (final o in orders)
                  Container(
                    margin: const EdgeInsets.only(bottom: 6),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(12)),
                    child: Row(children: [
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text('#${o['number']} · ${o['store'] ?? ''}${o['delivery_by'] == 'pickup' ? ' (حجز)' : ''}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                          Text([o['governorate'], o['city'], o['address']].where((x) => x != null && '$x'.isNotEmpty).join(' - '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
                          Text(formatDateTime('${o['created_at']}'), style: const TextStyle(color: kMuted, fontSize: 11)),
                        ]),
                      ),
                      Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                        Text(formatEgp(_n(o['total'])), style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text(_statusAr['${o['status']}'] ?? '${o['status']}', style: TextStyle(color: o['status'] == 'cancelled' ? kSale : kMuted, fontSize: 11.5)),
                      ]),
                    ]),
                  ),
                const SizedBox(height: 10),
                TextField(controller: _note, maxLines: 2, maxLength: 1000, decoration: const InputDecoration(labelText: 'ملاحظة للفريق (العميل مش بيشوفها)')),
                Align(alignment: AlignmentDirectional.centerEnd, child: OutlinedButton(onPressed: _busy ? null : () => _save(note: _note.text.trim(), ok: 'الملاحظة اتحفظت'), child: const Text('احفظ الملاحظة'))),
                const Divider(height: 24),
                if (blocked)
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(12)),
                    child: Row(children: [
                      Expanded(child: Text('محظور${'${d['reason'] ?? ''}'.isNotEmpty ? ': ${d['reason']}' : ''}', style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
                      FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: _busy ? null : () => _save(blocked: false, ok: 'اتشال الحظر'), child: const Text('شيل الحظر')),
                    ]),
                  )
                else ...[
                  TextField(controller: _reason, maxLength: 200, decoration: const InputDecoration(labelText: 'سبب الحظر', hintText: 'مثلًا: مستلمش الأوردر مرتين')),
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(foregroundColor: kSale),
                    onPressed: _busy
                        ? null
                        : () async {
                            final ok = await showDialog<bool>(
                              context: context,
                              builder: (ctx) => AlertDialog(
                                title: Text('حظر ${widget.phone}؟'),
                                content: const Text('مش هيقدر يطلب أو يحجز أو يدخل حسابه لحد ما تشيل الحظر.'),
                                actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('احظر'))],
                              ),
                            );
                            if (ok == true) await _save(blocked: true, reason: _reason.text.trim(), ok: 'الرقم اتحظر');
                          },
                    icon: const Icon(Icons.block_rounded, size: 18),
                    label: const Text('احظر الرقم'),
                  ),
                ],
              ]),
            ),
    );
  }
}

class _BulkCouponSheet extends StatefulWidget {
  const _BulkCouponSheet({required this.people, required this.repo});

  final List<Map<String, dynamic>> people;
  final AdminRepository repo;

  @override
  State<_BulkCouponSheet> createState() => _BulkCouponSheetState();
}

class _BulkCouponSheetState extends State<_BulkCouponSheet> {
  List<AdminCoupon> _coupons = [];
  String? _code;
  final _text = TextEditingController(text: 'أهلًا {الاسم} معاك فريق Twist. هدية ليك: كوبون {الكود}. استخدمه وإنت بتكمّل الطلب.');
  final Set<String> _sent = {};

  @override
  void initState() {
    super.initState();
    widget.repo.coupons().then((c) {
      if (mounted) setState(() => _coupons = c.where((x) => x.active).toList());
    }).catchError((_) {});
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  String _msg(Map<String, dynamic> p) => _text.text.replaceAll('{الاسم}', '${p['name'] ?? ''}').replaceAll('{الكود}', _code ?? '');

  @override
  Widget build(BuildContext context) {
    final needsCode = _text.text.contains('{الكود}') && _code == null;
    final list = widget.people.where((p) => p['blocked'] != true && '${p['phone']}'.isNotEmpty).toList();
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('ابعت كوبون للعملاء المحددين', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
          const Text('اختار الكوبون واكتب الرسالة، وبعدين افتح واتساب لكل عميل. {الاسم} و{الكود} بيتبدّلوا لوحدهم.', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _code,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'الكوبون'),
            items: [for (final c in _coupons) DropdownMenuItem(value: c.code, child: Text('${c.code}${c.title.isEmpty ? '' : ' · ${c.title}'}'))],
            onChanged: (v) => setState(() => _code = v),
          ),
          const SizedBox(height: 10),
          TextField(controller: _text, maxLines: 4, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'نص الرسالة')),
          if (needsCode) const Padding(padding: EdgeInsets.only(top: 6), child: Text('اختار كوبون الأول عشان الرسالة فيها {الكود}.', style: TextStyle(color: kSale, fontSize: 12))),
          const SizedBox(height: 10),
          for (final p in list)
            ListTile(
              contentPadding: EdgeInsets.zero,
              dense: true,
              title: Text('${p['name']}'),
              subtitle: Text('${p['phone']}', textDirection: TextDirection.ltr),
              trailing: FilledButton.icon(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 44), backgroundColor: _sent.contains('${p['phone']}') ? kOk : const Color(0xFF25D366)),
                onPressed: needsCode
                    ? null
                    : () {
                        setState(() => _sent.add('${p['phone']}'));
                        openAppLink(context, 'https://wa.me/${_wa('${p['phone']}')}?text=${Uri.encodeComponent(_msg(p))}', external: true);
                      },
                icon: Icon(_sent.contains('${p['phone']}') ? Icons.check_rounded : Icons.chat_rounded, size: 16),
                label: Text(_sent.contains('${p['phone']}') ? 'اتفتح' : 'واتساب'),
              ),
            ),
        ]),
      ),
    );
  }
}

class _AccountsTab extends StatefulWidget {
  const _AccountsTab();

  @override
  State<_AccountsTab> createState() => _AccountsTabState();
}

class _AccountsTabState extends State<_AccountsTab> with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  final _search = TextEditingController();
  String _via = '';
  String _sort = 'new';
  int _page = 1;
  final Map<int, String> _temp = {};
  late Future<Map<String, dynamic>> _future = _load();

  AdminRepository get _repo => context.read<AdminRepository>();
  Future<Map<String, dynamic>> _load() => _repo.buyers(term: _search.text.trim(), via: _via, sort: _sort, page: _page);
  void _reload({bool resetPage = true}) => setState(() {
        if (resetPage) _page = 1;
        _future = _load();
      });

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _block(Map<String, dynamic> b, bool blocked) async {
    var reason = '';
    if (blocked) {
      final c = TextEditingController();
      final r = await showDialog<String>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text('حظر ${b['name']}؟'),
          content: TextField(controller: c, decoration: const InputDecoration(labelText: 'السبب (اختياري)')),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(ctx, c.text.trim()), child: const Text('احظر'))],
        ),
      );
      c.dispose();
      if (r == null) return;
      reason = r;
    }
    try {
      await _repo.blockBuyer(_n(b['id']).toInt(), blocked, reason: reason);
      _toast(blocked ? 'الحساب اتحظر' : 'اتشال الحظر');
      _reload(resetPage: false);
    } catch (e) {
      _toast(errorText(e));
    }
  }

  Future<void> _reset(Map<String, dynamic> b) async {
    try {
      final pw = await _repo.resetBuyerPassword(_n(b['id']).toInt());
      setState(() => _temp[_n(b['id']).toInt()] = pw);
    } catch (e) {
      _toast(errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    const via = {'google': 'جوجل', 'whatsapp': 'واتساب', 'password': 'باسورد'};
    return Column(children: [
      Container(
        color: Colors.white,
        padding: const EdgeInsets.fromLTRB(14, 10, 14, 4),
        child: Row(children: [
          Expanded(child: TextField(controller: _search, textInputAction: TextInputAction.search, onSubmitted: (_) => _reload(), decoration: const InputDecoration(isDense: true, hintText: 'الاسم أو الموبايل أو الإيميل', prefixIcon: Icon(Icons.search, color: kMuted)))),
          PopupMenuButton<String>(
            icon: const Icon(Icons.sort_rounded, color: kNavy),
            onSelected: (v) {
              _sort = v;
              _reload();
            },
            itemBuilder: (_) => const [PopupMenuItem(value: 'new', child: Text('الأحدث تسجيلًا')), PopupMenuItem(value: 'active', child: Text('آخر ظهور')), PopupMenuItem(value: 'spent', child: Text('الأكتر شراء')), PopupMenuItem(value: 'orders', child: Text('الأكتر طلبات'))],
          ),
        ]),
      ),
      Expanded(
        child: FutureBuilder<Map<String, dynamic>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const LoadingView();
            if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
            final d = snap.requireData;
            final st = d['stats'] is Map ? Map<String, dynamic>.from(d['stats'] as Map) : <String, dynamic>{};
            String c(String k) => st[k] == null ? '' : ' (${_n(st[k]).toInt()})';
            final items = (d['items'] is List ? d['items'] as List : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
            final pages = _n(d['pages']).toInt();
            return RefreshIndicator(
              onRefresh: () async => _reload(resetPage: false),
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(14, 8, 14, 40),
                children: [
                  if (st.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text('${_n(st['all']).toInt()} حساب · ${_n(st['new7']).toInt()} جديد آخر 7 أيام · ${_n(st['active7']).toInt()} دخلوا آخر 7 أيام · ${_n(st['buyers']).toInt()} منهم اشتروا', style: const TextStyle(color: kMuted, fontSize: 12.5))),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(children: [
                      for (final f in [('', 'الكل${c('all')}'), ('google', 'جوجل${c('google')}'), ('whatsapp', 'واتساب${c('whatsapp')}'), ('password', 'باسورد${c('password')}')])
                        Padding(
                          padding: const EdgeInsetsDirectional.only(end: 8),
                          child: ChoiceChip(
                            label: Text(f.$2),
                            selected: _via == f.$1,
                            onSelected: (_) {
                              _via = f.$1;
                              _reload();
                            },
                          ),
                        ),
                    ]),
                  ),
                  const SizedBox(height: 8),
                  if (items.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('مفيش حسابات', style: TextStyle(color: kMuted)))),
                  for (final b in items) _accountCard(b, via),
                  if (pages > 1)
                    Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                      IconButton(onPressed: _page > 1 ? () { _page--; _reload(resetPage: false); } : null, icon: const Icon(Icons.chevron_right_rounded)),
                      Text('$_page / $pages'),
                      IconButton(onPressed: _page < pages ? () { _page++; _reload(resetPage: false); } : null, icon: const Icon(Icons.chevron_left_rounded)),
                    ]),
                ],
              ),
            );
          },
        ),
      ),
    ]);
  }

  Widget _accountCard(Map<String, dynamic> b, Map<String, String> via) {
    final blocked = b['blocked'] == true;
    final phone = '${b['phone'] ?? ''}';
    final id = _n(b['id']).toInt();
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: blocked ? kSale : kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Wrap(spacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
          Text('${b['name']}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
          _pill(via['${b['via']}'] ?? '${b['via']}', kNavy),
          if (phone.isNotEmpty) b['phone_verified'] == true ? _pill('الرقم متأكد', kOk) : _pill('الرقم مش متأكد', const Color(0xFFB7791F)),
          if (blocked) _pill('محظور', kSale),
        ]),
        Text('${phone.isEmpty ? 'من غير رقم' : phone}${'${b['email'] ?? ''}'.isEmpty ? '' : ' · ${b['email']}'}', textDirection: TextDirection.ltr, style: const TextStyle(color: kMuted, fontSize: 12)),
        Text('${_n(b['orders']).toInt()} طلب · ${formatEgp(_n(b['spent']))} · بيتابع ${_n(b['watches']).toInt()} منتج و${_n(b['follows']).toInt()} محل · ${_n(b['chats']).toInt()} محادثة تويلا${b['push'] == true ? ' · الإشعارات مفعّلة' : ''}', style: const TextStyle(fontSize: 12, height: 1.5)),
        Text('سجّل ${formatDateTime('${b['created_at']}')} · آخر ظهور ${formatDateTime('${b['last_seen_at']}')}', style: const TextStyle(color: kMuted, fontSize: 11.5)),
        const SizedBox(height: 6),
        Wrap(spacing: 8, children: [
          if (phone.isNotEmpty) OutlinedButton.icon(onPressed: () => openAppLink(context, 'https://wa.me/${_wa(phone)}?text=${Uri.encodeComponent('أهلاً ${b['name']}، معاك فريق Twist')}', external: true), icon: const Icon(Icons.chat_rounded, size: 16, color: Color(0xFF25D366)), label: const Text('واتساب')),
          if (b['via'] == 'password' && phone.isNotEmpty) OutlinedButton.icon(onPressed: () => _reset(b), icon: const Icon(Icons.key_rounded, size: 16), label: const Text('باسورد مؤقت')),
          OutlinedButton.icon(onPressed: () => _block(b, !blocked), icon: Icon(blocked ? Icons.verified_user_outlined : Icons.block_rounded, size: 16), label: Text(blocked ? 'شيل الحظر' : 'احظر')),
        ]),
        if (_temp[id] != null)
          Container(
            margin: const EdgeInsets.only(top: 8),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: const Color(0xFFFFF6E0), borderRadius: BorderRadius.circular(12)),
            child: Row(children: [
              Expanded(child: Text('الباسورد المؤقت (مرة واحدة): ${_temp[id]}', textDirection: TextDirection.ltr, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))),
              IconButton(icon: const Icon(Icons.copy_rounded, size: 18), onPressed: () => Clipboard.setData(ClipboardData(text: _temp[id]!))),
              if (phone.isNotEmpty) IconButton(icon: const Icon(Icons.send_rounded, size: 18, color: Color(0xFF25D366)), onPressed: () => openAppLink(context, 'https://wa.me/${_wa(phone)}?text=${Uri.encodeComponent('أهلاً ${b['name']}، الباسورد المؤقت لحسابك في Twist: ${_temp[id]} (غيّره بعد الدخول)')}', external: true)),
            ]),
          ),
      ]),
    );
  }

  Widget _pill(String t, Color c) => Container(padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2), decoration: BoxDecoration(color: c.withValues(alpha: .12), borderRadius: BorderRadius.circular(20)), child: Text(t, style: TextStyle(color: c, fontSize: 10.5, fontWeight: FontWeight.w700)));
}
