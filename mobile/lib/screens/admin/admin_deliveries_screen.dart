import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/pick.dart';
import 'admin_order_sheet.dart';

String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);
int _i(Object? v) => _n(v).toInt();

/// Twist-delivered orders: who carries each run, what is late, and what every courier owes.
class AdminDeliveriesScreen extends StatelessWidget {
  const AdminDeliveriesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: navyAppBar(title: 'التوصيل', subtitle: 'الطلبات الجارية وحساب المناديب'),
        body: const Column(
          children: [
            TabBar(
              labelColor: kNavy,
              unselectedLabelColor: kMuted,
              indicatorColor: kOrange,
              tabs: [Tab(text: 'الجاري'), Tab(text: 'حساب المناديب')],
            ),
            Expanded(child: TabBarView(children: [_RunsTab(), _OwedTab()])),
          ],
        ),
      ),
    );
  }
}

/// A run is late when it was placed over a day ago, or its promised date has passed.
bool isLateRun(Map<String, dynamic> o) {
  final promised = DateTime.tryParse(_t(o['expected_delivery']));
  if (promised != null) return promised.isBefore(DateTime.now());
  final iso = serverTimeIso(_t(o['created_at']));
  final created = iso == null ? null : DateTime.tryParse(iso);
  return created != null && DateTime.now().difference(created).inHours >= 24;
}

int _runId(List<Map<String, dynamic>> run) => _i(run.first['id']);

/// Every shop of the run is ready, and the customer accepted the delivery fee when the basket has one.
bool _canPickUp(List<Map<String, dynamic>> run) =>
    run.every((o) => _t(o['status']) == 'processing') &&
    (run.first['delivery_group'] == null || (_t(run.first['delivery_fee_status']) == 'confirmed' && _i(run.first['delivery_route_ready_count']) == _i(run.first['delivery_route_count'])));

/// The whole run is on the way. A basket carried by several couriers is handed over once, by the one who collects.
bool _canHandOver(List<Map<String, dynamic>> run) {
  final o = run.first;
  if (!run.every((x) => _t(x['status']) == 'shipped')) return false;
  if (run.any((x) => x['try_sizes'] is Map && (x['try_sizes'] as Map)['outcome'] == null)) return false;
  if (_t(o['delivery_mode']) != 'split' || o['delivery_group'] == null) return true;
  return _t(o['delivery_route_id']) == _t(o['delivery_collection_route_id']) && o['delivery_group_all_shipped'] == true;
}

num _runCash(List<Map<String, dynamic>> run) => _n(run.first['delivery_group'] == null ? run.first['total'] : run.first['delivery_group_total']);

class _RunsTab extends StatefulWidget {
  const _RunsTab();

  @override
  State<_RunsTab> createState() => _RunsTabState();
}

class _RunsTabState extends State<_RunsTab> with PickMany {
  late Future<Map<String, dynamic>> _future = _load();
  bool _onlyLate = false;

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().deliveries();

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _assign(List<Map<String, dynamic>> run) async {
    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => _AssignSheet(run: run),
    );
    if (changed == true) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const LoadingView();
        if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
        final raw = snap.requireData['orders'];
        final orders = raw is List ? raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];
        final runs = <String, List<Map<String, dynamic>>>{};
        for (final o in orders) {
          runs.putIfAbsent(_t(o['delivery_route_id']).isEmpty ? 'o${o['id']}' : _t(o['delivery_route_id']), () => []).add(o);
        }
        var list = runs.values.toList();
        final lateCount = list.where((r) => r.any(isLateRun)).length;
        final noCourier = list.where((r) => r.first['delivery_person_id'] == null).length;
        if (_onlyLate) list = list.where((r) => r.any(isLateRun)).toList();
        final repo = context.read<AdminRepository>();
        return withPickBar<List<Map<String, dynamic>>>(
          items: list,
          idOf: _runId,
          onDone: _refresh,
          actions: [
            PickAction(
              label: 'اختار مندوب',
              icon: Icons.two_wheeler_outlined,
              main: true,
              optionsTitle: 'مين هيوصّلهم؟',
              options: () async => [
                for (final p in await repo.deliveryPeople())
                  if (p['active'] == 1 || p['active'] == true) MapEntry('${_i(p['id'])}', _t(p['name'])),
              ],
              run: (r, id) => repo.assignDelivery(
                orderId: _i(r.first['delivery_run_owner_id'] ?? r.first['id']),
                courierCost: r.first['delivery_courier_cost'] == null ? null : _i(r.first['delivery_courier_cost']),
                personId: int.tryParse(id ?? ''),
              ),
              done: 'اتحدد المندوب',
            ),
            PickAction(label: 'استلمناهم', icon: Icons.inventory_2_outlined, only: _canPickUp, confirm: (_) => 'الأوردرات هتنتقل لـ «في الطريق» والعملاء هيتبلّغوا.', run: (r, _) => repo.setOrderStatus(_runId(r), 'shipped'), done: 'بقوا في الطريق'),
            PickAction(
              label: 'تم التسليم',
              icon: Icons.check_circle_outline,
              only: _canHandOver,
              confirm: (rs) => 'ده بيأكد إن المندوب سلّم وحصّل ${formatEgp(rs.fold<num>(0, (a, r) => a + _runCash(r)))} من العملاء.',
              run: (r, _) => repo.setOrderStatus(_runId(r), 'delivered'),
              done: 'اتسلّموا',
            ),
          ],
          child: RefreshIndicator(
          onRefresh: _refresh,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 24),
            children: [
              Row(
                children: [
                  _Kpi('جاري', '${runs.length}', kNavy),
                  _Kpi('من غير مندوب', '$noCourier', noCourier > 0 ? kSale : kMuted),
                  _Kpi('متأخر', '$lateCount', lateCount > 0 ? kSale : kMuted),
                ],
              ),
              const SizedBox(height: 8),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: FilterChip(label: const Text('المتأخر بس'), selected: _onlyLate, onSelected: (v) => setState(() => _onlyLate = v)),
              ),
              const SizedBox(height: 6),
              if (list.isEmpty)
                const Padding(padding: EdgeInsets.only(top: 60), child: EmptyView(message: 'مفيش توصيلات جارية.'))
              else
                for (final r in list) _RunCard(run: r, box: pickBox(_runId(r)), onAssign: () => _assign(r)),
            ],
          ),
          ),
        );
      },
    );
  }
}

class _Kpi extends StatelessWidget {
  const _Kpi(this.label, this.value, this.color);

  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 3),
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
          child: Column(
            children: [
              Text(value, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 19, color: color)),
              Text(label, style: const TextStyle(color: kMuted, fontSize: 11.5)),
            ],
          ),
        ),
      );
}

class _RunCard extends StatelessWidget {
  const _RunCard({required this.run, required this.box, required this.onAssign});

  final List<Map<String, dynamic>> run;
  final Widget box;
  final VoidCallback onAssign;

  @override
  Widget build(BuildContext context) {
    final first = run.first;
    final late = run.any(isLateRun);
    final courier = _t(first['delivery_person_name']);
    final ready = run.where((o) => _t(o['status']) == 'processing').length;
    final shipped = run.where((o) => _t(o['status']) == 'shipped').length;
    final feeStatus = _t(first['delivery_fee_status']);
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: late ? kSale : kLine, width: late ? 1.5 : 1)),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                box,
                const SizedBox(width: 4),
                Expanded(child: Text('${_t(first['customer_name'])} · ${_t(first['city'])}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15))),
                if (late) Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: kSale, borderRadius: BorderRadius.circular(8)), child: const Text('متأخر', style: TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w800))),
              ],
            ),
            const SizedBox(height: 4),
            Text(_t(first['address']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12.5)),
            if (_t(first['notes']).isNotEmpty)
              Container(
                width: double.infinity,
                margin: const EdgeInsets.only(top: 8),
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: const Color(0xFFFFF3D6), borderRadius: BorderRadius.circular(12)),
                child: Text('ملاحظة: ${_t(first['notes'])}', style: const TextStyle(fontSize: 12.5, height: 1.6)),
              ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final o in run)
                  ActionChip(
                    visualDensity: VisualDensity.compact,
                    avatar: Icon(Icons.storefront_outlined, size: 15, color: adminStatusColor(_t(o['status']))),
                    label: Text('${_t(o['store_name'])} · ${adminStatusLabels[_t(o['status'])] ?? _t(o['status'])}', style: const TextStyle(fontSize: 12)),
                    onPressed: () => showAdminOrderSheet(context, AdminOrder.fromJson({...o, 'delivery_by': 'platform'})),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(child: Text('للتحصيل ${formatEgp(_n(first['delivery_route_cash']))}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                Text('جاهز $ready/${run.length}${shipped > 0 ? ' · خرج $shipped' : ''}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
              ],
            ),
            if (first['delivery_group'] != null && feeStatus != 'confirmed')
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(feeStatus == 'offered' ? 'رسوم التوصيل مبعوتة للعميل وبانتظار موافقته' : 'لازم تعرض رسوم التوصيل على العميل', style: TextStyle(color: feeStatus == 'offered' ? kOrangeInk : kSale, fontSize: 12.5, fontWeight: FontWeight.w700)),
              ),
            const Divider(height: 20),
            Row(
              children: [
                Icon(Icons.two_wheeler_outlined, size: 20, color: courier.isEmpty ? kSale : kNavy),
                const SizedBox(width: 8),
                Expanded(child: Text(courier.isEmpty ? 'مفيش مندوب' : courier, style: TextStyle(fontWeight: FontWeight.w800, color: courier.isEmpty ? kSale : kNavy))),
                FilledButton.tonal(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: onAssign, child: Text(courier.isEmpty ? 'تعيين مندوب' : 'تغيير')),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _AssignSheet extends StatefulWidget {
  const _AssignSheet({required this.run});

  final List<Map<String, dynamic>> run;

  @override
  State<_AssignSheet> createState() => _AssignSheetState();
}

class _AssignSheetState extends State<_AssignSheet> {
  late final Future<List<Map<String, dynamic>>> _people = context.read<AdminRepository>().deliveryPeople();
  late final _cost = TextEditingController(text: widget.run.first['delivery_courier_cost'] == null ? '' : '${_i(widget.run.first['delivery_courier_cost'])}');
  final _fee = TextEditingController();
  int? _person;
  bool _busy = false;
  String? _error;

  Map<String, dynamic> get _first => widget.run.first;
  bool get _basket => _first['delivery_group'] != null && _t(_first['delivery_fee_status']) != 'confirmed';

  @override
  void initState() {
    super.initState();
    _person = _first['delivery_person_id'] == null ? null : _i(_first['delivery_person_id']);
  }

  @override
  void dispose() {
    _cost.dispose();
    _fee.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final cost = _cost.text.trim().isEmpty ? null : int.tryParse(_cost.text.trim());
    final fee = _fee.text.trim().isEmpty ? null : int.tryParse(_fee.text.trim());
    if (_person == null) {
      setState(() => _error = 'اختار مندوب');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().assignDelivery(orderId: _i(_first['delivery_run_owner_id'] ?? _first['id']), courierCost: cost, personId: _person, customerFee: fee);
      if (!mounted) return;
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = errorText(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + inset),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('تعيين مندوب', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: kNavy)),
            const SizedBox(height: 12),
            FutureBuilder<List<Map<String, dynamic>>>(
              future: _people,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator(strokeWidth: 2.5)));
                if (snap.hasError) return Text(errorText(snap.error), style: const TextStyle(color: kSale));
                final people = snap.requireData.where((p) => p['active'] == 1 || p['active'] == true).toList();
                if (people.isEmpty) return const Text('مفيش مناديب شغّالين. ضيف مندوب من لوحة الويب.', style: TextStyle(color: kMuted));
                return Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final p in people)
                      ChoiceChip(label: Text(_t(p['name'])), selected: _person == _i(p['id']), onSelected: (_) => setState(() => _person = _i(p['id']))),
                  ],
                );
              },
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _cost,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: const InputDecoration(labelText: 'أجرة المندوب (ج.م)', helperText: 'اللي هتدفعه للمندوب على التوصيلة دي'),
            ),
            if (_basket) ...[
              const SizedBox(height: 12),
              TextField(
                controller: _fee,
                keyboardType: TextInputType.number,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                decoration: const InputDecoration(labelText: 'رسوم التوصيل للعميل (اختياري)', helperText: 'هتتبعت للعميل يوافق عليها. لازم كل المحلات تكون جهّزت'),
              ),
            ],
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
            const SizedBox(height: 14),
            FilledButton(
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
              onPressed: _busy ? null : _save,
              child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('حفظ', style: TextStyle(fontWeight: FontWeight.w900)),
            ),
          ],
        ),
      ),
    );
  }
}

class _OwedTab extends StatefulWidget {
  const _OwedTab();

  @override
  State<_OwedTab> createState() => _OwedTabState();
}

class _OwedTabState extends State<_OwedTab> {
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().couriersOwed();

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _settle(Map<String, dynamic> c) async {
    final owes = _n(c['owes']);
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('تسوية ${_t(c['name'])}؟'),
        content: Text('هتتسجّل ${_i(c['orders'])} طلب متسلّم كمتسوّي${owes > 0 ? ' والمندوب سلّمك ${formatEgp(owes)}' : ''}. مش هينفع ترجّعها.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لا')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('أيوه، سوّي')),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    try {
      await context.read<AdminRepository>().settleCourier(_i(c['id']));
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتسوّى الحساب')));
      _refresh();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const LoadingView();
        if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
        final data = snap.requireData;
        final raw = data['couriers'];
        final list = raw is List ? raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];
        return RefreshIndicator(
          onRefresh: _refresh,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 24),
            children: [
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(18)),
                child: Row(
                  children: [
                    const Expanded(child: Text('إجمالي اللي على المناديب', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700))),
                    Text(formatEgp(_n(data['total'])), style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w900)),
                  ],
                ),
              ),
              const SizedBox(height: 10),
              if (list.isEmpty) const Padding(padding: EdgeInsets.only(top: 50), child: EmptyView(message: 'مفيش حسابات مفتوحة.')),
              for (final c in list)
                Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(child: Text(_t(c['name']), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))),
                          if (_t(c['phone']).isNotEmpty) IconButton(visualDensity: VisualDensity.compact, onPressed: () => openAppLink(context, 'tel:${_t(c['phone'])}', external: true), icon: const Icon(Icons.phone_outlined, size: 20, color: kNavy)),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          _cell('${_i(c['orders'])}', 'طلب'),
                          _cell(formatEgp(_n(c['collected'])), 'حصّل'),
                          _cell(formatEgp(_n(c['wage'])), 'أجرته'),
                          _cell(formatEgp(_n(c['owes'])), 'عليه', color: _n(c['owes']) > 0 ? kSale : kOk),
                        ],
                      ),
                      const SizedBox(height: 10),
                      OutlinedButton(onPressed: () => _settle(c), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(42)), child: const Text('تسوية الحساب')),
                    ],
                  ),
                ),
            ],
          ),
        );
      },
    );
  }

  Widget _cell(String v, String l, {Color color = kNavy}) => Expanded(
        child: Column(
          children: [
            FittedBox(child: Text(v, style: TextStyle(fontWeight: FontWeight.w900, color: color))),
            Text(l, style: const TextStyle(color: kMuted, fontSize: 11.5)),
          ],
        ),
      );
}
