import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import 'admin_campaign_edit_screen.dart';

/// Sale campaigns (Black Friday, Ramadan...): see which are live and start or stop one with a tap.
class AdminCampaignsScreen extends StatefulWidget {
  const AdminCampaignsScreen({super.key});

  @override
  State<AdminCampaignsScreen> createState() => _AdminCampaignsScreenState();
}

class _AdminCampaignsScreenState extends State<AdminCampaignsScreen> {
  late Future<List<Map<String, dynamic>>> _future = context.read<AdminRepository>().saleCampaigns();

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().saleCampaigns();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _set(Map c, String status, String confirm) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(confirm),
        content: Text('${c['name']}'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('تمام'))],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<AdminRepository>().setCampaignStatus((c['id'] as num).toInt(), status);
      _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _delete(Map c) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح الحملة؟'),
        content: Text('${c['name']}\nمش هينفع ترجّعها.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<AdminRepository>().deleteCampaign((c['id'] as num).toInt());
      _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _edit(Map<String, dynamic>? c) async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => AdminCampaignEditScreen(campaign: c)));
    if (saved == true) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'حملات التخفيضات'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: () => _edit(null),
        icon: const Icon(Icons.add),
        label: const Text('حملة جديدة'),
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final items = snap.requireData;
          if (items.isEmpty) return const EmptyState(icon: Icons.local_fire_department_outlined, title: 'مفيش حملات', body: 'اضغط «حملة جديدة» وابدأ بخصم على كل المحلات.');
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                final c = items[i];
                final live = c['live'] == true;
                final status = '${c['status']}';
                final label = live ? 'شغّالة دلوقتي' : status == 'active' ? 'مجدولة' : status == 'ended' ? 'خلصت' : 'مسودة';
                return Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: live ? kOrange : kLine)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text('${c['name']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy))),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(color: live ? kOrange : kSurface, borderRadius: BorderRadius.circular(12)),
                        child: Text(label, style: TextStyle(color: live ? Colors.white : kNavy, fontWeight: FontWeight.w700, fontSize: 12)),
                      ),
                    ]),
                    const SizedBox(height: 4),
                    Text('${c['kind'] == 'shipping' ? 'شحن مجاني' : 'خصم ${c['percent']}٪'} · ${'${c['startsAt'] ?? ''}'.split(' ').first} ← ${'${c['endsAt'] ?? ''}'.split(' ').first}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    const SizedBox(height: 8),
                    Row(children: [
                      if (status != 'active') FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: status == 'ended' ? null : () => _set(c, 'active', 'تشغيل الحملة؟'), child: const Text('شغّل')),
                      if (status == 'active') OutlinedButton(onPressed: () => _set(c, 'ended', 'إنهاء الحملة دلوقتي؟'), child: const Text('إنهاء')),
                      if (status != 'ended') ...[const SizedBox(width: 8), OutlinedButton(onPressed: () => _edit(c), child: const Text('تعديل'))],
                      if (status == 'ended') ...[const SizedBox(width: 8), OutlinedButton(onPressed: () => _edit(c), child: const Text('التقرير'))],
                      if (status != 'active') ...[const SizedBox(width: 8), TextButton(onPressed: () => _delete(c), child: const Text('مسح', style: TextStyle(color: kSale)))],
                    ]),
                  ]),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
