import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_item_photo.dart';
import 'admin_applications_screen.dart';
import 'admin_open_store_panel.dart';
import 'admin_orders_tab.dart';
import 'admin_products_screen.dart';
import 'admin_store_edit_screen.dart';

/// Everything about one shop in a single sheet: its numbers, and every action one tap away.
Future<void> showStoreHub(BuildContext context, AdminStoreRow store, {required int days, required VoidCallback onChanged}) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => _StoreHub(store: store, days: days, onChanged: onChanged),
    );

class _StoreHub extends StatefulWidget {
  const _StoreHub({required this.store, required this.days, required this.onChanged});

  final AdminStoreRow store;
  final int days;
  final VoidCallback onChanged;

  @override
  State<_StoreHub> createState() => _StoreHubState();
}

class _StoreHubState extends State<_StoreHub> {
  late bool _hidden = widget.store.hidden;
  late bool _featured = widget.store.featured;
  late String _status = widget.store.status;
  bool _busy = false;
  String? _error;

  AdminStoreRow get s => widget.store;

  Future<void> _save(Map<String, dynamic> body, VoidCallback apply) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().updateStore(s.slug, body);
      if (!mounted) return;
      setState(apply);
      widget.onChanged();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _suspend() async {
    final stop = _status == 'active';
    if (stop) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (d) => AlertDialog(
          title: Text('توقف ${s.name}؟'),
          content: const Text('المحل ومنتجاته هيختفوا من الموقع لحد ما تفعّله تاني.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
            FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale, minimumSize: const Size(96, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('وقّفه')),
          ],
        ),
      );
      if (ok != true || !mounted) return;
    }
    final next = stop ? 'suspended' : 'active';
    await _save({'status': next}, () => _status = next);
  }

  void _open(Widget page) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => page)).then((_) => widget.onChanged());

  Widget _stat(String v, String l) => Expanded(
        child: Column(children: [
          FittedBox(child: Text(v, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15))),
          Text(l, style: const TextStyle(color: kMuted, fontSize: 11.5)),
        ]),
      );

  Widget _tile(IconData icon, String label, Color c, VoidCallback onTap) => Material(
        color: c.withValues(alpha: .08),
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 11, horizontal: 4),
            child: Column(children: [
              Icon(icon, color: c, size: 22),
              const SizedBox(height: 5),
              Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 12)),
            ]),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    const green = Color(0xFF128C4A);
    final active = _status == 'active';
    final tiles = <Widget>[
      _tile(Icons.receipt_long_outlined, 'الطلبات', kNavy, () => _open(AdminStoreOrdersScreen(slug: s.slug, name: s.name))),
      _tile(Icons.inventory_2_outlined, 'المنتجات', kNavy, () => _open(AdminStoreProductsScreen(slug: s.slug, name: s.name))),
      _tile(Icons.edit_outlined, 'تعديل المحل', kOrangeInk, () => _open(AdminStoreEditScreen(slug: s.slug))),
      _tile(Icons.dashboard_customize_outlined, 'لوحة المحل', kOrangeInk, () => openStorePanel(context, s.slug)),
      _tile(Icons.open_in_new_rounded, 'على الموقع', kNavy, () => launchUrl(Uri.parse('https://twistegy.com/s/${s.slug}'), mode: LaunchMode.externalApplication)),
      if (s.phone.isNotEmpty) _tile(Icons.phone_outlined, 'اتصال', kNavy, () => openAppLink(context, 'tel:${s.phone}', external: true)),
      if (s.phone.isNotEmpty) _tile(Icons.chat_outlined, 'واتساب', green, () => openAppLink(context, whatsappLink(s.phone), external: true)),
    ];
    return SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .86),
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
            Text(s.name, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
            Text([s.owner, s.phone].where((e) => e.isNotEmpty).join(' · '), style: const TextStyle(color: kMuted, fontSize: 12.5)),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.symmetric(vertical: 11),
              decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(16)),
              child: Row(children: [
                _stat('${s.orders}', 'طلب'),
                _stat(formatEgp(s.revenue), 'مبيعات'),
                _stat('${s.cancelRate}%', 'إلغاء'),
                _stat(s.confirmMinutes == null ? '-' : '${s.confirmMinutes} د', 'وقت التأكيد'),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(['آخر ${widget.days} يوم', if (s.overdue > 0) '${s.overdue} طلب متأخر', if (s.owed > 0) 'مستحق للمحل ${formatEgp(s.owed)}'].join(' · '), style: TextStyle(color: s.overdue > 0 ? kSale : kMuted, fontSize: 12, fontWeight: FontWeight.w600)),
            ),
            const SizedBox(height: 12),
            LayoutBuilder(
              builder: (_, box) => Wrap(spacing: 8, runSpacing: 8, children: [for (final t in tiles) SizedBox(width: (box.maxWidth - 24) / 4, child: t)]),
            ),
            const SizedBox(height: 8),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              dense: true,
              activeThumbColor: kOk,
              title: const Text('ظاهر للعملاء', style: TextStyle(fontWeight: FontWeight.w700)),
              value: !_hidden,
              onChanged: _busy ? null : (v) => _save({'hidden': !v}, () => _hidden = !v),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              dense: true,
              activeThumbColor: kOrange,
              title: const Text('محل مميز', style: TextStyle(fontWeight: FontWeight.w700)),
              subtitle: const Text('بيظهر الأول في قائمة المحلات'),
              value: _featured,
              onChanged: _busy ? null : (v) => _save({'featured': v}, () => _featured = v),
            ),
            if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
            if (_status == 'pending' || _status == 'rejected')
              FilledButton.icon(
                onPressed: () {
                  final nav = Navigator.of(context);
                  final changed = widget.onChanged; // this sheet is gone by the time the requests screen closes
                  nav.pop();
                  nav.push(MaterialPageRoute<void>(builder: (_) => const AdminApplicationsScreen())).then((_) => changed());
                },
                icon: const Icon(Icons.how_to_reg_rounded, size: 19),
                label: const Text('راجع طلب الانضمام'),
              ),
            if (_status == 'active' || _status == 'suspended')
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(foregroundColor: active ? kSale : kOk),
                onPressed: _busy ? null : _suspend,
                icon: Icon(active ? Icons.pause_circle_outline : Icons.play_circle_outline, size: 19),
                label: Text(active ? 'وقّف المحل' : 'فعّل المحل'),
              ),
          ]),
        ),
      ),
    );
  }
}
