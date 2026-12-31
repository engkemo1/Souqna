import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';

Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);

/// WhatsApp: is it connected, which templates are set, what the messages cost this month, and a test send.
class AdminWhatsappScreen extends StatefulWidget {
  const AdminWhatsappScreen({super.key});

  @override
  State<AdminWhatsappScreen> createState() => _AdminWhatsappScreenState();
}

class _AdminWhatsappScreenState extends State<AdminWhatsappScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();
  final _to = TextEditingController();
  bool _sending = false;

  Future<List<Map<String, dynamic>>> _load() async {
    final r = context.read<AdminRepository>();
    return Future.wait([r.waSettings(), r.waUsage(30)]);
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  @override
  void dispose() {
    _to.dispose();
    super.dispose();
  }

  Future<void> _test() async {
    final to = _to.text.trim();
    if (to.length < 8) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اكتب رقم الموبايل اللي هتبعتله التجربة')));
      return;
    }
    setState(() => _sending = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await context.read<AdminRepository>().waTest(to);
      messenger.showSnackBar(const SnackBar(content: Text('اتبعتت رسالة تجربة. شوف واتساب على الرقم ده')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
    if (mounted) setState(() => _sending = false);
  }

  Widget _card(String title, List<Widget> children) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
          const SizedBox(height: 10),
          ...children,
        ]),
      );

  Widget _row(String k, String v, {Color? color}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(children: [
          Expanded(child: Text(k, style: const TextStyle(color: kMuted))),
          Flexible(child: Text(v.isEmpty ? '—' : v, textAlign: TextAlign.end, style: TextStyle(fontWeight: FontWeight.w700, color: color))),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: AppBar(backgroundColor: kNavy, foregroundColor: Colors.white, title: const Text('واتساب')),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const LoadingView();
            if (snap.hasError) return ListView(children: [Padding(padding: const EdgeInsets.all(32), child: Text(errorText(snap.error), textAlign: TextAlign.center))]);
            final s = snap.data![0];
            final u = snap.data![1];
            final totals = _m(u['totals']);
            final cats = _l(u['byCategory']);
            final on = s['configured'] == true;
            return ListView(padding: const EdgeInsets.all(14), children: [
              _card('الحالة', [
                _row('الربط', on ? 'متوصل' : 'مش مضبوط', color: on ? kOk : kSale),
                _row('التوكن', s['tokenSet'] == true ? 'موجود ${_t(s['tokenHint'])}' : 'ناقص', color: s['tokenSet'] == true ? null : kSale),
                _row('Phone ID', _t(s['phoneId'])),
                _row('اللغة', _t(s['lang'])),
                _row('رقم تويست', _t(s['platformWa'])),
              ]),
              _card('القوالب المضبوطة', [
                _row('طلب جديد للمحل', _t(s['template'])),
                _row('تحديث للعميل', _t(s['customerTemplate'])),
                _row('تنبيه الفريق', _t(s['platformTemplate'])),
                _row('خدمات', _t(s['serviceTemplate'])),
                _row('طلبات من برّه', _t(s['sourcingTemplate'])),
                _row('كود التحقق', _t(s['authTemplate'])),
              ]),
              _card('آخر ٣٠ يوم', [
                _row('الرسائل', '${_n(totals['messages'])}'),
                _row('المدفوعة', '${_n(totals['billable'])}'),
                _row('التكلفة', '${_n(totals['usd']).toStringAsFixed(2)} \$${_n(totals['egp']) > 0 ? ' · ${_n(totals['egp']).toStringAsFixed(0)} ج.م' : ''}'),
                if (cats.isNotEmpty) const Divider(),
                for (final c in cats) _row(_t(c['category']), '${_n(c['total'])} رسالة · ${_n(c['billable'])} مدفوعة${_n(c['failed']) > 0 ? ' · ${_n(c['failed'])} فشلت' : ''}'),
              ]),
              _card('رسالة تجربة', [
                const Text('بتبعت رسالة واتساب حقيقية للرقم ده عشان تتأكد إن الربط شغال.', style: TextStyle(color: kMuted, height: 1.5)),
                const SizedBox(height: 10),
                TextField(controller: _to, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01xxxxxxxxx')),
                const SizedBox(height: 10),
                SizedBox(height: 48, child: FilledButton(onPressed: _sending || !on ? null : _test, child: Text(_sending ? 'جارِ الإرسال…' : 'ابعت تجربة'))),
              ]),
              const Padding(padding: EdgeInsets.all(8), child: Text('تغيير التوكن والقوالب بيتم من لوحة الويب (واتساب).', style: TextStyle(color: kMuted, fontSize: 12.5))),
            ]);
          },
        ),
      ),
    );
  }
}
