import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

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
    setState(() => _future = next);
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

  Future<void> _create() async {
    final name = TextEditingController();
    final percent = TextEditingController(text: '20');
    final days = TextEditingController(text: '3');
    String? error;
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setS) => Padding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(sheet).viewInsets.bottom + 20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('حملة جديدة', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
            const SizedBox(height: 4),
            const Text('هتتحفظ مسودة وانت تشغّلها لما تكون جاهز.', style: TextStyle(color: kMuted, fontSize: 12.5)),
            const SizedBox(height: 12),
            TextField(controller: name, decoration: const InputDecoration(labelText: 'اسم الحملة (مثال: تخفيضات الجمعة)')),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: TextField(controller: percent, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'نسبة الخصم ٪'))),
              const SizedBox(width: 10),
              Expanded(child: TextField(controller: days, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'مدتها بالأيام'))),
            ]),
            if (error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(error!, style: const TextStyle(color: kSale))),
            const SizedBox(height: 14),
            FilledButton(
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
              onPressed: () {
                final p = int.tryParse(percent.text.trim()) ?? 0;
                final d = int.tryParse(days.text.trim()) ?? 0;
                if (name.text.trim().length < 2) return setS(() => error = 'اكتب اسم للحملة.');
                if (p < 1 || p > 90) return setS(() => error = 'النسبة من 1 لـ 90.');
                if (d < 1 || d > 60) return setS(() => error = 'المدة من 1 لـ 60 يوم.');
                Navigator.pop(sheet, true);
              },
              child: const Text('احفظ كمسودة'),
            ),
          ]),
        ),
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<AdminRepository>().createSimpleCampaign(name: name.text.trim(), percent: int.parse(percent.text.trim()), days: int.parse(days.text.trim()), headline: name.text.trim());
      _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'حملات التخفيضات'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: _create,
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
                    Text('خصم ${c['percent']}٪ · ${'${c['startsAt'] ?? ''}'.split(' ').first} ← ${'${c['endsAt'] ?? ''}'.split(' ').first}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    const SizedBox(height: 8),
                    Row(children: [
                      if (status != 'active') FilledButton(onPressed: status == 'ended' ? null : () => _set(c, 'active', 'تشغيل الحملة؟'), child: const Text('شغّل')),
                      if (status == 'active') OutlinedButton(onPressed: () => _set(c, 'ended', 'إنهاء الحملة دلوقتي؟'), child: const Text('إنهاء')),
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
