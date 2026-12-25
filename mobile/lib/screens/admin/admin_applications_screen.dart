import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';
import '../../widgets/pick.dart';

Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
String _t(Object? v) => v == null ? '' : v.toString();

/// Shops that signed up by themselves: approve (goes live, the owner is notified) or reject with a reason the owner sees.
class AdminApplicationsScreen extends StatelessWidget {
  const AdminApplicationsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        backgroundColor: kBg,
        appBar: AppBar(
          backgroundColor: kNavy,
          foregroundColor: Colors.white,
          title: const Text('طلبات الانضمام'),
          bottom: const TabBar(
            indicatorColor: kOrange,
            labelColor: Colors.white,
            unselectedLabelColor: Color(0xFFC2CAD6),
            tabs: [Tab(text: 'في الانتظار'), Tab(text: 'المرفوضة')],
          ),
        ),
        body: const TabBarView(children: [_List('pending'), _List('rejected')]),
      ),
    );
  }
}

class _List extends StatefulWidget {
  const _List(this.status);
  final String status;

  @override
  State<_List> createState() => _ListState();
}

class _ListState extends State<_List> with AutomaticKeepAliveClientMixin, PickMany {
  late Future<Map<String, dynamic>> _future = _load();

  @override
  bool get wantKeepAlive => true;

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().applications(widget.status);

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _approve(Map<String, dynamic> a) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('تفعيل المحل؟'),
        content: Text('محل «${_t(a['name'])}» هيظهر للزباين وصاحبه هيوصله إشعار.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('لأ')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('قبول وتفعيل')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    await _run(() => context.read<AdminRepository>().approveApplication(a['id'] as int), 'اتفعّل المحل وصاحبه اتبلّغ');
  }

  Future<void> _reject(Map<String, dynamic> a) async {
    final c = TextEditingController(text: 'محتاجين بيانات أوضح عن المحل. كلّمنا على واتساب.');
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('سبب الرفض'),
        content: TextField(controller: c, maxLines: 3, decoration: const InputDecoration(helperText: 'هيظهر لصاحب المحل')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(ctx, c.text.trim()), child: const Text('رفض')),
        ],
      ),
    );
    c.dispose();
    if (reason == null || reason.length < 3 || !mounted) return;
    await _run(() => context.read<AdminRepository>().rejectApplication(a['id'] as int, reason), 'اترفض الطلب وصاحب المحل اتبلّغ');
  }

  Future<void> _run(Future<void> Function() call, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await call();
      messenger.showSnackBar(SnackBar(content: Text(done)));
      await _reload();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final repo = context.read<AdminRepository>();
    return RefreshIndicator(
      onRefresh: _reload,
      child: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ListView(children: [Padding(padding: const EdgeInsets.all(32), child: Text(errorText(snap.error), textAlign: TextAlign.center))]);
          final items = _l(_m(snap.data)['items']);
          if (items.isEmpty) {
            return ListView(children: [Padding(padding: const EdgeInsets.all(48), child: Text(widget.status == 'pending' ? 'مفيش طلبات جديدة' : 'مفيش طلبات مرفوضة', textAlign: TextAlign.center, style: const TextStyle(color: kMuted)))]);
          }
          return withPickBar<Map<String, dynamic>>(
            items: items,
            idOf: (a) => a['id'] as int,
            onDone: _reload,
            actions: [
              PickAction(label: 'قبول وتفعيل', icon: Icons.check_circle_outline, main: true, confirm: (_) => 'المحلات دي هتظهر للزباين، وكل صاحب محل هيوصله إشعار.', run: (a, _) => repo.approveApplication(a['id'] as int), done: 'اتفعّلوا وأصحابهم اتبلّغوا'),
              if (widget.status != 'rejected')
                PickAction(label: 'رفض', icon: Icons.close, danger: true, text: 'محتاجين بيانات أوضح عن المحل. كلّمنا على واتساب.', textHint: 'نفس السبب هيظهر لكل المحلات المحددة.', run: (a, reason) => repo.rejectApplication(a['id'] as int, reason ?? ''), done: 'اترفضوا وأصحابهم اتبلّغوا'),
            ],
            child: ListView.separated(
            padding: const EdgeInsets.all(14),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (_, i) => _Card(a: items[i], box: pickBox(items[i]['id'] as int), onApprove: () => _approve(items[i]), onReject: () => _reject(items[i])),
            ),
          );
        },
      ),
    );
  }
}

class _Card extends StatelessWidget {
  const _Card({required this.a, required this.box, required this.onApprove, required this.onReject});
  final Map<String, dynamic> a;
  final Widget box;
  final VoidCallback onApprove;
  final VoidCallback onReject;

  @override
  Widget build(BuildContext context) {
    final phone = _t(a['phone']);
    final rejected = _t(a['status']) == 'rejected';
    final details = [
      if (_t(a['city']).isNotEmpty) _t(a['city']),
      if (_t(a['kind']).isNotEmpty) 'بيبيع: ${_t(a['kind'])}',
      if (_t(a['instagram']).isNotEmpty) _t(a['instagram']),
      '${_t(a['products'])} منتج مضاف',
    ].join(' · ');
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              box,
              const SizedBox(width: 4),
              Expanded(child: Text(_t(a['name']), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: rejected ? const Color(0xFFFDECEC) : const Color(0xFFFFF1E6), borderRadius: BorderRadius.circular(20)),
                child: Text(rejected ? 'مرفوض' : 'في الانتظار', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: rejected ? kSale : const Color(0xFFB54708))),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text('${_t(a['owner'])} · $phone', style: const TextStyle(color: kMuted)),
          const SizedBox(height: 4),
          Text(details, style: const TextStyle(color: kMuted, height: 1.5)),
          if (_t(a['reviewNote']).isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('سبب الرفض: ${_t(a['reviewNote'])}', style: const TextStyle(color: kSale, fontWeight: FontWeight.w600)),
          ],
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton.icon(onPressed: onApprove, icon: const Icon(Icons.check_circle_outline, size: 18), label: const Text('قبول وتفعيل')),
              if (!rejected) OutlinedButton(onPressed: onReject, style: OutlinedButton.styleFrom(foregroundColor: kSale), child: const Text('رفض')),
              OutlinedButton.icon(
                onPressed: () => launchUrl(
                  Uri.parse('https://wa.me/20${phone.replaceFirst(RegExp(r'^0'), '')}?text=${Uri.encodeComponent('أهلاً، معاك فريق Twist بخصوص طلب انضمام محلك.')}'),
                  mode: LaunchMode.externalApplication,
                ),
                icon: const Icon(Icons.chat_outlined, size: 18),
                label: const Text('واتساب'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
