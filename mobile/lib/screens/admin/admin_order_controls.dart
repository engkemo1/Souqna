import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_reason.dart';

String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);

const _editFields = <(String, String)>[
  ('customer_name', 'اسم العميل'),
  ('phone', 'التليفون'),
  ('governorate', 'المحافظة'),
  ('city', 'المدينة'),
  ('address', 'العنوان'),
  ('notes', 'ملاحظات'),
];

/// The admin's own controls on an order, like the website's: change status to anything (with a note), bring back a cancelled order,
/// edit customer details, record a return, add a team note, block the customer, and delete the order.
class AdminOrderControls extends StatefulWidget {
  const AdminOrderControls({super.key, required this.orderId, required this.order, required this.items, required this.status, required this.onChanged, required this.onDeleted});

  final int orderId;
  final Map<String, dynamic> order;
  final List<Map> items;
  final String status;
  final VoidCallback onChanged;
  final VoidCallback onDeleted;

  @override
  State<AdminOrderControls> createState() => _AdminOrderControlsState();
}

class _AdminOrderControlsState extends State<AdminOrderControls> {
  bool _busy = false;

  AdminRepository get _repo => context.read<AdminRepository>();

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _run(Future<void> Function() job, String done, {bool refresh = true}) async {
    setState(() => _busy = true);
    try {
      await job();
      if (!mounted) return;
      _toast(done);
      if (refresh) widget.onChanged();
    } catch (e) {
      if (mounted) _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<String?> _ask(String title, String hint, {String confirm = 'تمام', bool danger = false, bool required = false, String body = ''}) async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(title),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (body.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(body, style: const TextStyle(color: kMuted))),
          TextField(controller: c, maxLength: 250, minLines: 1, maxLines: 3, decoration: InputDecoration(labelText: hint, counterText: '')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          FilledButton(style: danger ? FilledButton.styleFrom(backgroundColor: kSale) : null, onPressed: () => Navigator.pop(d, true), child: Text(confirm)),
        ],
      ),
    );
    if (ok != true) return null;
    if (required && c.text.trim().isEmpty) return null;
    return c.text.trim();
  }

  Future<void> _changeStatus() async {
    final options = adminStatusLabels.entries.where((e) => !const ['all', 'attention'].contains(e.key) && e.key != widget.status && !(widget.status == 'delivered' && e.key == 'cancelled')).toList();
    final picked = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (s) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [for (final e in options) ListTile(title: Text(e.value), onTap: () => Navigator.pop(s, e.key))])),
    );
    if (picked == null || !mounted) return;
    final cancel = picked == 'cancelled';
    final reason = cancel ? await pickOrderReason(context, adminCancelReasons) : null;
    if ((cancel && reason == null) || !mounted) return;
    final note = await _ask(cancel ? 'إلغاء الطلب نهائي؟' : 'تحويل إلى: ${adminStatusLabels[picked]}', 'ملاحظة (اختياري)', confirm: cancel ? 'ألغي ورجّع المخزون' : 'حوّل', danger: cancel);
    if (note == null || !mounted) return;
    await _run(() => _repo.adminSetOrderStatus(widget.orderId, picked, note: note, reason: reason), 'الحالة بقت: ${adminStatusLabels[picked]}');
  }

  Future<void> _reopen() async {
    final to = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (s) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Padding(padding: EdgeInsets.all(8), child: Text('رجّع الطلب على حالة', style: TextStyle(fontWeight: FontWeight.w800))),
          for (final e in const {'processing': 'جاري التجهيز', 'confirmed': 'متأكد', 'pending': 'جديد'}.entries) ListTile(title: Text(e.value), onTap: () => Navigator.pop(s, e.key)),
        ]),
      ),
    );
    if (to == null || !mounted) return;
    setState(() => _busy = true);
    try {
      try {
        await _repo.reopenOrder(widget.orderId, to);
      } catch (e) {
        final msg = errorText(e);
        if (!mounted) return;
        final force = await showDialog<bool>(
          context: context,
          builder: (d) => AlertDialog(
            title: const Text('المخزون مش كفاية؟'),
            content: Text('$msg\nترجّعه برضه؟'),
            actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('رجّعه'))],
          ),
        );
        if (force != true) rethrow;
        await _repo.reopenOrder(widget.orderId, to, force: true);
      }
      if (!mounted) return;
      _toast('الطلب رجع شغّال');
      widget.onChanged();
    } catch (e) {
      if (mounted) _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _editDetails() async {
    final ctl = {for (final f in _editFields) f.$1: TextEditingController(text: _t(widget.order[f.$1]))};
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (s) => SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(s).bottom),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('عدّل بيانات الطلب', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            const Text('بيانات العميل والتوصيل بس. المنتجات والمبالغ مش بتتغيّر من هنا.', style: TextStyle(color: kMuted, fontSize: 12.5)),
            const SizedBox(height: 10),
            for (final f in _editFields)
              Padding(padding: const EdgeInsets.only(bottom: 10), child: TextField(controller: ctl[f.$1], keyboardType: f.$1 == 'phone' ? TextInputType.phone : null, minLines: 1, maxLines: f.$1 == 'address' || f.$1 == 'notes' ? 3 : 1, decoration: InputDecoration(labelText: f.$2))),
            FilledButton(onPressed: () => Navigator.pop(s, true), child: const Text('احفظ')),
          ]),
        ),
      ),
    );
    if (ok != true || !mounted) return;
    final body = <String, dynamic>{for (final f in _editFields) if (ctl[f.$1]!.text.trim() != _t(widget.order[f.$1]).trim()) f.$1: ctl[f.$1]!.text.trim()};
    if (body.isEmpty) return;
    // the server wants the name and phone every time
    body.putIfAbsent('customer_name', () => _t(widget.order['customer_name']));
    body.putIfAbsent('phone', () => _t(widget.order['phone']));
    await _run(() => _repo.editOrderDetails(widget.orderId, body), 'اتحفظت بيانات الطلب');
  }

  Future<void> _editItems() async {
    final qtys = <int, int>{for (final i in widget.items) _n(i['id']).toInt(): _n(i['qty']).toInt()};
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (s) => StatefulBuilder(
        builder: (s, setS) => SafeArea(
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(s).bottom),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text('عدّل المنتجات', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              const Text('الكمية بتتغيّر والمخزون والإجمالي بيتظبطوا لوحدهم، والعميل بيوصله إشعار. صفّر الكمية عشان تشيل المنتج.', style: TextStyle(color: kMuted, fontSize: 12.5)),
              const SizedBox(height: 8),
              for (final i in widget.items)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(_t(i['name_ar'])),
                  subtitle: Text([_t(i['color_name']).isNotEmpty ? _t(i['color_name']) : _t(i['color']), _t(i['size'])].where((e) => e.isNotEmpty).join(' · ')),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    IconButton(onPressed: (qtys[_n(i['id']).toInt()] ?? 0) > 0 ? () => setS(() => qtys[_n(i['id']).toInt()] = qtys[_n(i['id']).toInt()]! - 1) : null, icon: const Icon(Icons.remove_circle_outline)),
                    Text('${qtys[_n(i['id']).toInt()]}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    IconButton(onPressed: () => setS(() => qtys[_n(i['id']).toInt()] = qtys[_n(i['id']).toInt()]! + 1), icon: const Icon(Icons.add_circle_outline)),
                  ]),
                ),
              const SizedBox(height: 8),
              FilledButton(onPressed: () => Navigator.pop(s, true), child: const Text('احفظ التعديل')),
            ]),
          ),
        ),
      ),
    );
    if (ok != true || !mounted) return;
    final changed = <int, int>{for (final i in widget.items) if (qtys[_n(i['id']).toInt()] != _n(i['qty']).toInt()) _n(i['id']).toInt(): qtys[_n(i['id']).toInt()]!};
    if (changed.isEmpty) return;
    await _run(() async {
      await _repo.editOrderItems(widget.orderId, changed);
    }, 'اتعدّلت المنتجات');
  }

  Future<void> _return() async {
    final qtys = <int, int>{};
    var restock = true;
    final reason = TextEditingController();
    num? refund;
    final lines = widget.items.where((i) => _n(i['qty']) - _n(i['returned_qty']) > 0).toList();
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (s) => StatefulBuilder(
        builder: (s, setS) => SafeArea(
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(s).bottom),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text('تسجيل مرتجع', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              const SizedBox(height: 8),
              for (final i in lines)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(_t(i['name_ar']), maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text('متاح ${(_n(i['qty']) - _n(i['returned_qty'])).toInt()}'),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    IconButton(onPressed: (qtys[_n(i['id']).toInt()] ?? 0) <= 0 ? null : () => setS(() { qtys[_n(i['id']).toInt()] = qtys[_n(i['id']).toInt()]! - 1; refund = null; }), icon: const Icon(Icons.remove_circle_outline)),
                    Text('${qtys[_n(i['id']).toInt()] ?? 0}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    IconButton(onPressed: (qtys[_n(i['id']).toInt()] ?? 0) >= _n(i['qty']) - _n(i['returned_qty']) ? null : () => setS(() { qtys[_n(i['id']).toInt()] = (qtys[_n(i['id']).toInt()] ?? 0) + 1; refund = null; }), icon: const Icon(Icons.add_circle_outline)),
                  ]),
                ),
              TextField(controller: reason, maxLength: 300, decoration: const InputDecoration(labelText: 'سبب المرتجع', counterText: '')),
              SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('رجّع الكمية للمخزون'), value: restock, activeThumbColor: kOrange, onChanged: (v) => setS(() { restock = v; refund = null; })),
              if (refund != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text('المبلغ المسترد: ${formatEgp(refund!)}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
              if (refund == null)
                FilledButton(
                  onPressed: qtys.values.any((v) => v > 0)
                      ? () async {
                          try {
                            final r = await _repo.adminReturn(widget.orderId, qtys, reason: reason.text.trim(), restock: restock, dryRun: true);
                            setS(() => refund = _n(r['refund']));
                          } catch (e) {
                            if (mounted) _toast(errorText(e));
                          }
                        }
                      : null,
                  child: const Text('احسب المبلغ'),
                )
              else
                FilledButton(onPressed: () => Navigator.pop(s, true), child: const Text('تأكيد المرتجع')),
            ]),
          ),
        ),
      ),
    );
    if (ok != true || !mounted) return;
    await _run(() => _repo.adminReturn(widget.orderId, qtys, reason: reason.text.trim(), restock: restock).then((_) {}), 'اتسجّل المرتجع');
  }

  Future<void> _shipping() async {
    final t = await _ask('سعر الشحن', 'المبلغ بالجنيه (٠ = مجاني)', body: 'بيتحط على السلة كلها مرة واحدة. مفيش رسالة بتتبعت للعميل تلقائي.', required: true);
    if (t == null || !mounted) return;
    final fee = int.tryParse(t.replaceAll(RegExp(r'[^0-9]'), ''));
    if (fee == null || fee > 5000) return _toast('اكتب رقم صحيح (لحد 5000)');
    await _run(() => _repo.setOrderShipping(widget.orderId, fee), 'اتحدد الشحن $fee ج.م');
  }

  Future<void> _eta() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, initialDate: now.add(const Duration(days: 1)), firstDate: now, lastDate: now.add(const Duration(days: 60)), helpText: 'موعد التوصيل الجديد');
    if (d == null || !mounted) return;
    final note = await _ask('سبب التأخير', 'ملاحظة للعميل (اختياري)', body: 'العميل هيوصله إشعار بالموعد الجديد.');
    if (note == null || !mounted) return;
    final date = '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
    await _run(() => _repo.setOrderEta(widget.orderId, date, note: note), 'اتغيّر موعد التوصيل');
  }

  Future<void> _etaClear() => _run(() => _repo.setOrderEta(widget.orderId, null), 'رجع الموعد العادي');

  Future<void> _notifyPrice() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('ابعت السعر للعميل؟'),
        content: const Text('هيوصله إشعار بمصاريف الشحن والمطلوب عند الاستلام.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('ابعت'))],
      ),
    );
    if (ok != true || !mounted) return;
    await _run(() => _repo.notifyOrderPrice(widget.orderId).then((_) {}), 'اتبعت الإشعار', refresh: false);
  }

  Future<void> _merge() async {
    final phone = _t(widget.order['phone']);
    if (phone.isEmpty) return;
    setState(() => _busy = true);
    List<AdminOrder> others;
    try {
      final page = await _repo.orders(term: phone);
      others = page.items.where((o) => o.id != widget.orderId && o.platformDelivery && const ['pending', 'confirmed', 'processing'].contains(o.status)).toList();
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        _toast(errorText(e));
      }
      return;
    }
    if (!mounted) return;
    setState(() => _busy = false);
    if (others.isEmpty) return _toast('مفيش طلبات تانية للعميل ده تنفع تتدمج');
    final chosen = <int>{};
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (s) => StatefulBuilder(
        builder: (s, setS) => SafeArea(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Text('ادمج مع طلبات العميل', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            const Padding(padding: EdgeInsets.fromLTRB(16, 4, 16, 8), child: Text('هتبقى رحلة توصيل واحدة وشحن واحد، والشحن بيرجع «Twist هتأكده».', style: TextStyle(color: kMuted, fontSize: 12.5))),
            Flexible(
              child: ListView(shrinkWrap: true, children: [
                for (final o in others)
                  CheckboxListTile(
                    value: chosen.contains(o.id),
                    title: Text('${o.number} · ${formatEgp(o.total)}'),
                    subtitle: Text('${o.store} · ${o.statusLabel}'),
                    onChanged: (v) => setS(() => v == true ? chosen.add(o.id) : chosen.remove(o.id)),
                  ),
              ]),
            ),
            Padding(padding: const EdgeInsets.all(14), child: SizedBox(width: double.infinity, child: FilledButton(onPressed: chosen.isEmpty ? null : () => Navigator.pop(s, true), child: Text('ادمج (${chosen.length + 1} طلبات)')))),
          ]),
        ),
      ),
    );
    if (ok != true || !mounted) return;
    await _run(() => _repo.mergeOrders([widget.orderId, ...chosen]), 'اتدمجت الطلبات');
  }

  Future<void> _unmerge() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('فك الدمج؟'),
        content: const Text('الطلب هيرجع لحالة الشحن اللي كانت قبل الدمج.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('فك'))],
      ),
    );
    if (ok != true || !mounted) return;
    await _run(() => _repo.unmergeOrder(widget.orderId), 'اتفك الدمج');
  }

  Future<void> _note() async {
    final t = await _ask('ملاحظة للفريق', 'اكتب الملاحظة (مش بتظهر للعميل ولا للمحل)', required: true);
    if (t == null || t.isEmpty || !mounted) return;
    await _run(() => _repo.addOrderNote(widget.orderId, t), 'اتضافت الملاحظة');
  }

  Future<void> _block() async {
    final phone = _t(widget.order['phone']);
    if (phone.isEmpty) return;
    final reason = await _ask('بلوك العميل؟', 'السبب (اختياري)', confirm: 'بلوك', danger: true, body: 'العميل ده مش هيقدر يطلب تاني لحد ما تفك البلوك.');
    if (reason == null || !mounted) return;
    await _run(() => _repo.blockCustomer(phone, true, reason: reason), 'العميل اتبلوك', refresh: false);
  }

  Future<void> _delete() async {
    final cancelled = widget.status == 'cancelled';
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text('حذف الأوردر ${_t(widget.order['number'])} نهائيًا؟'),
        content: Text(cancelled ? 'هيتمسح من النظام ومش هيرجع.' : 'الأوردر هيتلغي الأول (المخزون يرجع والشحن يتعدّل على باقي السلة) وبعدين يتمسح نهائي.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لأ')), FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('أيوه، احذف'))],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = true);
    try {
      await _repo.deleteOrder(widget.orderId);
      if (!mounted) return;
      _toast('اتحذف الأوردر');
      widget.onDeleted();
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        _toast(errorText(e));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final cancelled = widget.status == 'cancelled';
    final canReturn = const ['shipped', 'delivered'].contains(widget.status);
    return Container(
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: const Color(0xFFFFF8F2), border: Border.all(color: const Color(0xFFF8C9A8)), borderRadius: BorderRadius.circular(14)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('تحكم الأدمن', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        if (widget.status == 'delivered') const Padding(padding: EdgeInsets.only(top: 4), child: Text('الطلب اتسلّم: لو في مرتجع سجّله بدل الإلغاء.', style: TextStyle(color: kMuted, fontSize: 12))),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 8, children: [
          if (cancelled)
            FilledButton.icon(onPressed: _busy ? null : _reopen, icon: const Icon(Icons.undo, size: 18), label: const Text('رجّع الطلب شغّال'))
          else
            FilledButton.icon(onPressed: _busy ? null : _changeStatus, icon: const Icon(Icons.swap_horiz, size: 18), label: const Text('غيّر الحالة')),
          if (!cancelled && _t(widget.order['status']) != 'delivered') OutlinedButton.icon(onPressed: _busy ? null : _editItems, icon: const Icon(Icons.shopping_bag_outlined, size: 18), label: const Text('عدّل المنتجات والكميات')),
          if (!cancelled) OutlinedButton.icon(onPressed: _busy ? null : _editDetails, icon: const Icon(Icons.edit_outlined, size: 18), label: const Text('عدّل البيانات')),
          if (!cancelled && canReturn) OutlinedButton.icon(onPressed: _busy ? null : _return, icon: const Icon(Icons.assignment_return_outlined, size: 18), label: const Text('سجّل مرتجع')),
          if (!cancelled && widget.status != 'delivered') ...[
            OutlinedButton.icon(onPressed: _busy ? null : _shipping, icon: const Icon(Icons.local_shipping_outlined, size: 18), label: const Text('سعر الشحن')),
            OutlinedButton.icon(onPressed: _busy ? null : _eta, icon: const Icon(Icons.event_outlined, size: 18), label: const Text('موعد التوصيل')),
            if (_t(widget.order['expected_delivery']).isNotEmpty) OutlinedButton.icon(onPressed: _busy ? null : _etaClear, icon: const Icon(Icons.event_available_outlined, size: 18), label: const Text('رجّع الموعد العادي')),
            OutlinedButton.icon(onPressed: _busy ? null : _notifyPrice, icon: const Icon(Icons.notifications_active_outlined, size: 18), label: const Text('ابعت السعر للعميل')),
          ],
          if (_t(widget.order['delivery_by']) == 'platform' && const ['pending', 'confirmed', 'processing'].contains(widget.status)) ...[
            OutlinedButton.icon(onPressed: _busy ? null : _merge, icon: const Icon(Icons.call_merge, size: 18), label: const Text('ادمج طلبات')),
            OutlinedButton.icon(onPressed: _busy ? null : _unmerge, icon: const Icon(Icons.call_split, size: 18), label: const Text('فك الدمج')),
          ],
          OutlinedButton.icon(onPressed: _busy ? null : _note, icon: const Icon(Icons.sticky_note_2_outlined, size: 18), label: const Text('ملاحظة للفريق')),
          OutlinedButton.icon(style: OutlinedButton.styleFrom(foregroundColor: kSale), onPressed: _busy ? null : _block, icon: const Icon(Icons.block, size: 18), label: const Text('بلوك العميل')),
          if (widget.status != 'delivered') OutlinedButton.icon(style: OutlinedButton.styleFrom(foregroundColor: kSale), onPressed: _busy ? null : _delete, icon: const Icon(Icons.delete_outline, size: 18), label: const Text('حذف الأوردر')),
        ]),
      ]),
    );
  }
}
