import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';

Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);

const _reasons = <String, String>{
  'color': 'اللون',
  'fit': 'التناسب',
  'age_size': 'العمر / المقاس',
  'modesty': 'الحشمة',
  'occasion': 'المناسبة',
  'bad_data': 'صورة / بيانات غلط',
  'other': 'حاجة تانية',
};

/// Twila look review: the team accepts or rejects outfit suggestions (with reasons) so the stylist learns (web: «مراجعة اللوك»).
class AdminLookReviewScreen extends StatefulWidget {
  const AdminLookReviewScreen({super.key});

  @override
  State<AdminLookReviewScreen> createState() => _AdminLookReviewScreenState();
}

class _AdminLookReviewScreenState extends State<AdminLookReviewScreen> {
  final _reviewer = TextEditingController(text: 'admin');
  Map<String, dynamic>? _item;
  Map<String, dynamic> _stats = {};
  bool _loading = true;
  bool _busy = false;
  bool _rejecting = false;
  final _picked = <String>{};
  final _note = TextEditingController();
  String? _error;

  AdminRepository get _repo => context.read<AdminRepository>();

  @override
  void initState() {
    super.initState();
    _next();
  }

  @override
  void dispose() {
    _reviewer.dispose();
    _note.dispose();
    super.dispose();
  }

  String get _name => _reviewer.text.trim().isEmpty ? 'admin' : _reviewer.text.trim();

  Future<void> _stat() async {
    try {
      final s = _m(await _repo.adminCall('GET', '/look-review/stats'));
      if (mounted) setState(() => _stats = s);
    } catch (_) {}
  }

  Future<void> _next() async {
    setState(() {
      _loading = true;
      _error = null;
      _rejecting = false;
      _picked.clear();
      _note.clear();
    });
    try {
      final d = _m(await _repo.adminCall('GET', '/look-review/next', query: {'reviewer': _name}));
      if (!mounted) return;
      setState(() {
        _item = d['item'] is Map ? _m(d['item']) : null;
        _loading = false;
      });
      _stat();
    } catch (e) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = errorText(e);
        });
      }
    }
  }

  Future<void> _send(String verdict) async {
    final item = _item;
    if (item == null || (verdict == 'reject' && _picked.isEmpty)) return;
    setState(() => _busy = true);
    try {
      await _repo.adminCall('POST', '/look-review/${item['id']}/verdict', body: {'verdict': verdict, 'reasons': verdict == 'reject' ? _picked.toList() : <String>[], 'note': _note.text.trim(), 'reviewer': _name});
      if (mounted) await _next();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _generate() async {
    setState(() => _busy = true);
    try {
      await _repo.adminCall('POST', '/look-review/generate', body: {'count': 30});
      if (mounted) await _next();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _piece(Map<String, dynamic> p) {
    final card = _m(p['card']);
    final img = MediaImage.fromJson(card['image'])?.url(preferred: 'sm');
    final name = _t(p['name_ar']).isNotEmpty ? _t(p['name_ar']) : _t(_m(card['name'])['ar']);
    final sizes = (p['sizes'] is List ? p['sizes'] as List : []).take(4).join(' / ');
    return Container(
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: kLine)),
      padding: const EdgeInsets.all(6),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: SizedBox(width: double.infinity, child: ClipRRect(borderRadius: BorderRadius.circular(8), child: NetImage(url: img)))),
        const SizedBox(height: 4),
        Text(name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12)),
        Text('${_t(p['key'])} · ${_n(p['price']).round()} ج${sizes.isEmpty ? '' : ' · $sizes'}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11)),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final judged = _n(_stats['judged']);
    final target = _n(_stats['target']) == 0 ? 300 : _n(_stats['target']);
    final byReason = _m(_stats['byReason']).entries.toList()..sort((a, b) => _n(b.value).compareTo(_n(a.value)));
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'مراجعة اللوك'),
      body: ListView(padding: const EdgeInsets.all(14), children: [
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Text('${judged.round()}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 22, color: kNavy)),
              Text(' / ${target.round()} حكم', style: const TextStyle(color: kMuted)),
              const Spacer(),
              Text('مقبول ${_n(_stats['accept']).round()} · مرفوض ${_n(_stats['reject']).round()} · مستني ${_n(_stats['pending']).round()}', style: const TextStyle(color: kMuted, fontSize: 12)),
            ]),
            const SizedBox(height: 8),
            ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: (judged / target).toDouble().clamp(0.0, 1.0), minHeight: 7, backgroundColor: kSurface, color: kOrange)),
            const SizedBox(height: 10),
            TextField(controller: _reviewer, decoration: const InputDecoration(labelText: 'اسمك (عشان المراجعة التانية)', isDense: true), onSubmitted: (_) => _next()),
          ]),
        ),
        const SizedBox(height: 12),
        if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
        if (_loading)
          const Padding(padding: EdgeInsets.all(40), child: LoadingView())
        else if (_item == null)
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
            child: Column(children: [
              const Text('مفيش لوكات مستنية مراجعة.', style: TextStyle(color: kMuted)),
              const SizedBox(height: 12),
              FilledButton.icon(onPressed: _busy ? null : _generate, icon: const Icon(Icons.auto_fix_high), label: Text(_busy ? 'بيولّد…' : 'ولّد ٣٠ لوك من الكتالوج')),
            ]),
          )
        else ...[
          Text('${_item!['second'] == true ? 'مراجعة تانية · ' : ''}الجمهور: ${_t(_item!['audience']).isEmpty ? '—' : _t(_item!['audience'])} · الشهر: ${_t(_item!['month'])}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 4),
          const Text('اقبل اللوك لو كنت هتنصح عميل بيه، وارفضه وحدد السبب لو لأ.', style: TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 10),
          GridView.count(
            crossAxisCount: _l(_item!['pieces']).length >= 4 ? 2 : 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            childAspectRatio: _l(_item!['pieces']).length >= 4 ? 0.8 : 0.58,
            children: [for (final p in _l(_item!['pieces'])) _piece(p)],
          ),
          const SizedBox(height: 14),
          if (_rejecting)
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('ليه مرفوض؟ (اختار سبب أو أكتر)', style: TextStyle(fontWeight: FontWeight.w800)),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 6, children: [
                  for (final e in _reasons.entries) FilterChip(label: Text(e.value), selected: _picked.contains(e.key), onSelected: (v) => setState(() => v ? _picked.add(e.key) : _picked.remove(e.key))),
                ]),
                const SizedBox(height: 8),
                TextField(controller: _note, maxLength: 300, decoration: const InputDecoration(labelText: 'ملاحظة (اختياري)', counterText: '', isDense: true)),
                const SizedBox(height: 10),
                Row(children: [
                  Expanded(child: FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: _busy || _picked.isEmpty ? null : () => _send('reject'), child: const Text('تأكيد الرفض'))),
                  const SizedBox(width: 8),
                  OutlinedButton(onPressed: () => setState(() => _rejecting = false), child: const Text('رجوع')),
                ]),
              ]),
            )
          else
            Row(children: [
              Expanded(child: FilledButton.icon(style: FilledButton.styleFrom(backgroundColor: kOk, minimumSize: const Size.fromHeight(52)), onPressed: _busy ? null : () => _send('accept'), icon: const Icon(Icons.check_circle_outline), label: const Text('مقبول', style: TextStyle(fontWeight: FontWeight.w900)))),
              const SizedBox(width: 10),
              Expanded(child: FilledButton.icon(style: FilledButton.styleFrom(backgroundColor: kSale, minimumSize: const Size.fromHeight(52)), onPressed: _busy ? null : () => setState(() => _rejecting = true), icon: const Icon(Icons.highlight_off), label: const Text('مرفوض', style: TextStyle(fontWeight: FontWeight.w900)))),
            ]),
        ],
        if (byReason.isNotEmpty) ...[
          const SizedBox(height: 18),
          const Text('أسباب الرفض', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
          for (final e in byReason) ListTile(dense: true, contentPadding: EdgeInsets.zero, title: Text(_reasons[e.key] ?? e.key), trailing: Text('${_n(e.value).round()}', style: const TextStyle(fontWeight: FontWeight.w800))),
        ],
        if (_item != null) TextButton.icon(onPressed: _busy ? null : _generate, icon: const Icon(Icons.auto_fix_high, size: 18), label: const Text('ولّد دفعة جديدة')),
      ]),
    );
  }
}
