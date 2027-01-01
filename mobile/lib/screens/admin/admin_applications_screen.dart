import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';
import '../../util/store_join.dart';
import '../../widgets/pick.dart';
import 'admin_join_answer.dart';
import 'admin_open_store_panel.dart';

Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
String _t(Object? v) => v == null ? '' : v.toString();

/// Shops that signed up by themselves. Until you approve one, its owner adds nothing; «محتاج تعديل» sends a reason he fixes and sends again.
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
            tabs: [Tab(text: 'مستنية ردك'), Tab(text: 'مستنيين تعديلها')],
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
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _answer(Map<String, dynamic> a, bool approve) async {
    if (await answerJoin(context, a, approve: approve) && mounted) await _reload();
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
            return ListView(children: [Padding(padding: const EdgeInsets.all(48), child: Text(widget.status == 'pending' ? 'مفيش طلبات جديدة' : 'مفيش طلبات مستنية تعديل', textAlign: TextAlign.center, style: const TextStyle(color: kMuted)))]);
          }
          return withPickBar<Map<String, dynamic>>(
            items: items,
            idOf: (a) => a['id'] as int,
            onDone: _reload,
            actions: [
              PickAction(label: 'وافق عليهم', icon: Icons.check_circle_outline, main: true, confirm: (_) => 'المحلات دي هتقدر تضيف منتجات وهتظهر للزباين، وكل صاحب محل هيوصله إشعار.', run: (a, _) => repo.approveApplication(a['id'] as int), done: 'اتفعّلوا وأصحابهم اتبلّغوا'),
              if (widget.status != 'rejected')
                PickAction(label: 'محتاج تعديل', icon: Icons.close, danger: true, text: joinReasons.first, textHint: 'نفس الكلام هيظهر لكل المحلات المحددة.', run: (a, reason) => repo.rejectApplication(a['id'] as int, reason ?? ''), done: 'الرد وصل لأصحابهم'),
            ],
            child: ListView.separated(
            padding: const EdgeInsets.all(14),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (_, i) => _Card(a: items[i], box: pickBox(items[i]['id'] as int), onApprove: () => _answer(items[i], true), onReject: () => _answer(items[i], false)),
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
    final logo = MediaImage.fromJson(a['logo']);
    final missing = joinMissing(a['missing']);
    final details = [
      if (_t(a['city']).isNotEmpty) joinCityName(_t(a['city'])),
      if (_t(a['address']).isNotEmpty) _t(a['address']),
      if (_t(a['kind']).isNotEmpty) 'بيبيع: ${_t(a['kind'])}',
      if (joinSellsFrom[_t(a['sellsFrom'])] != null) 'من: ${joinSellsFrom[_t(a['sellsFrom'])]}',
      if (joinPieces[_t(a['pieces'])] != null) 'القطع: ${joinPieces[_t(a['pieces'])]}',
      if (joinHours(a['hours']).isNotEmpty) joinHours(a['hours']),
      if (_t(a['phone2']).isNotEmpty) 'رقم تاني: ${_t(a['phone2'])}',
      if (_t(a['instagram']).isNotEmpty) _t(a['instagram']),
      if (a['products'] is num && (a['products'] as num) > 0) '${_t(a['products'])} منتج مضاف قبل كده',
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
              if (logo != null) ...[ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 42, height: 42, child: NetImage.media(logo))), const SizedBox(width: 10)],
              Expanded(child: Text(_t(a['name']), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: rejected ? const Color(0xFFFDECEC) : const Color(0xFFFFF1E6), borderRadius: BorderRadius.circular(20)),
                child: Text(rejected ? 'مستنيين تعديله' : 'مستني ردك', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: rejected ? kSale : const Color(0xFFB54708))),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text('${_t(a['owner'])} · $phone · ${agoText(a['appliedAt'])}', style: const TextStyle(color: kMuted)),
          const SizedBox(height: 4),
          Text(details, style: const TextStyle(color: kMuted, height: 1.5)),
          const SizedBox(height: 4),
          Text(missing.isEmpty ? 'بياناته كاملة' : 'ناقص: ${missing.join('، ')}', style: TextStyle(color: missing.isEmpty ? kOk : kMuted, fontSize: 12.5, fontWeight: FontWeight.w700)),
          if (_t(a['note']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('«${_t(a['note'])}»', style: const TextStyle(color: kNavy, height: 1.5))),
          if (!rejected && a['times'] is num && (a['times'] as num) > 1)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text('عدّل وبعت تاني${_t(a['lastReason']).isEmpty ? '' : '. كنت طلبت: ${_t(a['lastReason'])}'}', style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, height: 1.5)),
            ),
          if (_t(a['reviewNote']).isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('طلبت منه: ${_t(a['reviewNote'])}', style: const TextStyle(color: kSale, fontWeight: FontWeight.w600)),
          ],
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton.icon(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: onApprove, icon: const Icon(Icons.check_circle_outline, size: 18), label: const Text('وافق')),
              if (!rejected) OutlinedButton(onPressed: onReject, style: OutlinedButton.styleFrom(foregroundColor: kSale), child: const Text('محتاج تعديل')),
              OutlinedButton.icon(
                onPressed: () => launchUrl(
                  Uri.parse('https://wa.me/20${phone.replaceFirst(RegExp(r'^0'), '')}?text=${Uri.encodeComponent('أهلاً، معاك فريق Twist بخصوص طلب انضمام محلك.${missing.isEmpty ? '' : ' محتاجين نعرف: ${missing.join('، ')}.'}')}'),
                  mode: LaunchMode.externalApplication,
                ),
                icon: const Icon(Icons.chat_outlined, size: 18),
                label: const Text('واتساب'),
              ),
              if (_t(a['mapUrl']).isNotEmpty) OutlinedButton.icon(onPressed: () => launchUrl(Uri.parse(_t(a['mapUrl'])), mode: LaunchMode.externalApplication), icon: const Icon(Icons.map_outlined, size: 18), label: const Text('الخريطة')),
              OutlinedButton.icon(onPressed: () => openStorePanel(context, _t(a['slug'])), icon: const Icon(Icons.dashboard_customize_outlined, size: 18), label: const Text('لوحته')),
            ],
          ),
        ],
      ),
    );
  }
}
