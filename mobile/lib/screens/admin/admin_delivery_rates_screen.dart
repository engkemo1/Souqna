import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

/// Delivery fee per governorate / city. Tap a row to change the fee; + adds an area.
class AdminDeliveryRatesScreen extends StatefulWidget {
  const AdminDeliveryRatesScreen({super.key});

  @override
  State<AdminDeliveryRatesScreen> createState() => _AdminDeliveryRatesScreenState();
}

class _AdminDeliveryRatesScreenState extends State<AdminDeliveryRatesScreen> {
  late Future<Map<String, dynamic>> _future = context.read<AdminRepository>().deliveryRates();
  String _term = '';

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().deliveryRates();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _edit([Map? rate]) async {
    final gov = TextEditingController(text: '${rate?['governorate'] ?? ''}');
    final city = TextEditingController(text: '${rate?['city'] ?? ''}');
    final fee = TextEditingController(text: rate == null ? '' : '${rate['fee'] ?? ''}');
    final res = await showDialog<String>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(rate == null ? 'منطقة جديدة' : 'تعديل الرسوم'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: gov, decoration: const InputDecoration(labelText: 'المحافظة')),
          const SizedBox(height: 8),
          TextField(controller: city, decoration: const InputDecoration(labelText: 'المدينة (اختياري)')),
          const SizedBox(height: 8),
          TextField(controller: fee, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'رسوم الشحن ج.م')),
        ]),
        actions: [
          if (rate != null) TextButton(onPressed: () => Navigator.pop(d, 'delete'), child: const Text('مسح', style: TextStyle(color: kSale))),
          TextButton(onPressed: () => Navigator.pop(d), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(d, 'save'), child: const Text('حفظ')),
        ],
      ),
    );
    if (res == null || !mounted) return;
    final repo = context.read<AdminRepository>();
    try {
      if (res == 'delete') {
        await repo.deleteDeliveryRate((rate!['id'] as num).toInt());
      } else {
        final f = int.tryParse(fee.text.trim());
        if (gov.text.trim().length < 2 || f == null) return _say('اكتب المحافظة والرسوم.');
        await repo.saveDeliveryRate(id: (rate?['id'] as num?)?.toInt(), governorate: gov.text.trim(), city: city.text.trim(), fee: f);
      }
      _refresh();
    } catch (e) {
      if (mounted) _say(errorText(e));
    }
  }

  void _say(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'رسوم التوصيل'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: () => _edit(),
        icon: const Icon(LucideIcons.plus),
        label: const Text('منطقة'),
      ),
      body: Column(children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
          child: TextField(onChanged: (v) => setState(() => _term = v.trim()), decoration: const InputDecoration(hintText: 'ابحث بالمحافظة أو المدينة', prefixIcon: Icon(Icons.search, color: kMuted))),
        ),
        Expanded(
          child: FutureBuilder<Map<String, dynamic>>(
            future: _future,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) return const LoadingView();
              if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
              final all = (snap.requireData['items'] is List ? snap.requireData['items'] as List : const []).whereType<Map>().toList();
              final items = _term.isEmpty ? all : all.where((r) => '${r['governorate']} ${r['city']}'.contains(_term)).toList();
              if (items.isEmpty) return const EmptyState(icon: Icons.local_shipping_outlined, title: 'مفيش مناطق', body: 'اضغط «منطقة» وحدد رسوم الشحن.');
              return RefreshIndicator(
                onRefresh: _refresh,
                child: ListView.separated(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(14, 8, 14, 100),
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (context, i) {
                    final r = items[i];
                    return InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => _edit(r),
                      child: Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                        child: Row(children: [
                          Expanded(child: Text('${r['governorate'] == '*' ? 'باقي المحافظات' : r['governorate']}${(r['city'] ?? '').toString().isEmpty ? '' : ' - ${r['city']}'}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy))),
                          Text('${r['fee']} ج.م', style: const TextStyle(fontWeight: FontWeight.w900, color: kOrange)),
                        ]),
                      ),
                    );
                  },
                ),
              );
            },
          ),
        ),
      ]),
    );
  }
}
