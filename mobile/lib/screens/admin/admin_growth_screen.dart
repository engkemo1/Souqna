import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

/// Two big switches: the one-hour deal on the home page, and search by photo.
class AdminGrowthScreen extends StatefulWidget {
  const AdminGrowthScreen({super.key});

  @override
  State<AdminGrowthScreen> createState() => _AdminGrowthScreenState();
}

class _AdminGrowthScreenState extends State<AdminGrowthScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();

  Future<List<Map<String, dynamic>>> _load() async {
    final repo = context.read<AdminRepository>();
    final growth = await repo.growthTools();
    Map<String, dynamic> visual = const {};
    try {
      visual = await repo.visualSearchStatus();
    } catch (_) {}
    return [growth, visual];
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _do(Future<void> Function() action) async {
    try {
      await action();
      await _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final repo = context.read<AdminRepository>();
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'أدوات النمو'),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final growth = snap.requireData[0];
          final visual = snap.requireData[1];
          final dealOn = growth['hourDeal'] != null;
          final visualOn = visual['enabled'] == true;
          Widget card(String title, String body, bool on, ValueChanged<bool> onChanged) => Container(
                margin: const EdgeInsets.only(bottom: 12),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: on ? kOrange : kLine)),
                child: SwitchListTile(
                  value: on,
                  activeThumbColor: kOrange,
                  contentPadding: const EdgeInsets.fromLTRB(16, 8, 10, 8),
                  title: Text(title, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                  subtitle: Padding(padding: const EdgeInsets.only(top: 4), child: Text(body, style: const TextStyle(height: 1.5))),
                  onChanged: onChanged,
                ),
              );
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              children: [
                card('صفقة الساعة', dealOn ? 'شغّالة دلوقتي وظاهرة لكل العملاء فوق الصفحة الرئيسية.' : 'شغّلها وهتظهر لكل العملاء عداد وخصم لمدة ساعة.', dealOn, (v) => _do(() => repo.setHourDeal(v))),
                card('البحث بالصورة', visualOn ? 'شغّال: العميل يصوّر ويلاقي منتجات شبهها.' : 'موقوف دلوقتي.', visualOn, (v) => _do(() => repo.setVisualSearch(v))),
              ],
            ),
          );
        },
      ),
    );
  }
}
