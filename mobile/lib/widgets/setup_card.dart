import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../data/repository.dart';
import '../screens/owner/owner_quick_add_screen.dart';
import '../state/session.dart';
import '../theme.dart';
import '../util/store_join.dart';

/// «كمّل محلك»: what we do not ask while the shop signs up. One thing at a time, answered right here. The server hides it once it is done;
/// «مش دلوقتي» hides it on this phone for a week. Same list as the website's SetupCard.jsx.
class SetupCard extends StatefulWidget {
  const SetupCard({super.key});

  @override
  State<SetupCard> createState() => _SetupCardState();
}

class _SetupCardState extends State<SetupCard> {
  static const _labels = <String, (String, IconData)>{
    'products': ('ضيف أول 5 منتجات', LucideIcons.package),
    'logo': ('لوجو المحل', LucideIcons.imagePlus),
    'cover': ('صورة الكفر', LucideIcons.image),
    'hours': ('مواعيد المحل', LucideIcons.clock),
    'page': ('صفحتك على السوشيال', LucideIcons.link),
  };
  static const _sites = {'facebook': 'فيسبوك', 'instagram': 'انستجرام', 'tiktok': 'تيك توك'};
  static final _times = {for (var i = 0; i < 48; i++) _hm(i): joinTime(_hm(i))};
  static String _hm(int i) => '${(i ~/ 2).toString().padLeft(2, '0')}:${i.isOdd ? '30' : '00'}';

  final _page = TextEditingController();
  Map<String, dynamic>? _setup;
  String _expanded = '';
  String _site = 'facebook';
  String _from = '10:00';
  String _to = '22:00';
  int _off = -1;
  bool _busy = false;
  String? _error;

  String get _laterKey => 'setup_later_${context.read<SessionState>().store?.slug ?? ''}';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final repo = context.read<Repository>();
    final key = _laterKey;
    try {
      final at = (await SharedPreferences.getInstance()).getInt(key) ?? 0;
      if (DateTime.now().millisecondsSinceEpoch - at < const Duration(days: 7).inMilliseconds) return;
      final s = await repo.shopSetup();
      if (mounted) setState(() => _setup = s);
    } catch (_) {
      // An extra card: it simply stays hidden.
    }
  }

  Future<void> _later() async {
    final key = _laterKey;
    setState(() => _setup = null);
    try {
      await (await SharedPreferences.getInstance()).setInt(key, DateTime.now().millisecondsSinceEpoch);
    } catch (_) {}
  }

  void _done(Map<String, dynamic>? next) {
    setState(() {
      _setup = next;
      _expanded = '';
      _error = null;
    });
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(next == null ? 'تمام، محلك جاهز' : 'اتحفظ')));
  }

  Future<void> _run(Future<Map<String, dynamic>?> Function(Repository repo) work, String failed) async {
    if (_busy) return;
    final repo = context.read<Repository>();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final next = await work(repo);
      if (mounted) _done(next);
    } catch (e) {
      if (mounted) setState(() => _error = e is ApiException && e.fields?['page'] != null ? 'اكتب اسم الصفحة بالإنجليزي زي ما هو في اللينك، أو الصق اللينك.' : failed);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// [slot] = logo | cover.
  Future<void> _picture(String slot) async {
    try {
      final f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: slot == 'cover' ? 2000 : 1200, imageQuality: 88);
      if (f == null || !mounted) return;
      final bytes = await f.readAsBytes();
      await _run((repo) async {
        await repo.uploadStoreImage(slot, f.name.isEmpty ? '$slot.jpg' : f.name, bytes);
        return repo.shopSetup();
      }, 'الصورة مترفعتش. جرّب صورة تانية.');
    } catch (_) {
      if (mounted) setState(() => _error = 'مقدرناش نفتح الصور. اتأكد من الإذن وحاول تاني.');
    }
  }

  Future<void> _tap(String key) async {
    if (key == 'logo' || key == 'cover') return _picture(key);
    if (key == 'products') {
      await openAddProduct(context);
      if (mounted) await _load();
      return;
    }
    setState(() {
      _expanded = _expanded == key ? '' : key;
      _error = null;
    });
  }

  Widget _time(String label, String value, ValueChanged<String> onChanged) => Expanded(
        child: DropdownButtonFormField<String>(
          initialValue: value,
          isExpanded: true,
          decoration: InputDecoration(labelText: label, contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 14)),
          items: [for (final t in _times.entries) DropdownMenuItem(value: t.key, child: Text(t.value, maxLines: 1))],
          onChanged: (v) => onChanged(v ?? value),
        ),
      );

  Widget _hoursForm() => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              _time('بيفتح', _from, (v) => _from = v),
              const SizedBox(width: 6),
              _time('بيقفل', _to, (v) => _to = v),
              const SizedBox(width: 6),
              Expanded(
                child: DropdownButtonFormField<int>(
                  initialValue: _off,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'الإجازة', contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 14)),
                  items: [const DropdownMenuItem(value: -1, child: Text('مفيش')), for (final d in const [6, 0, 1, 2, 3, 4, 5]) DropdownMenuItem(value: d, child: Text(joinDays[d], maxLines: 1, overflow: TextOverflow.ellipsis))],
                  onChanged: (v) => _off = v ?? -1,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          FilledButton(
            onPressed: _busy
                ? null
                : () => _run((repo) => repo.saveShopSetup({'hours': {'open': _from, 'close': _to, 'off': _off < 0 ? null : _off}}), 'متحفظش. جرّب تاني.'),
            child: const Text('احفظ المواعيد'),
          ),
        ],
      );

  Widget _pageForm() => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(spacing: 8, children: [for (final s in _sites.entries) ChoiceChip(label: Text(s.value), selected: _site == s.key, selectedColor: kOrange.withValues(alpha: 0.18), onSelected: (_) => setState(() => _site = s.key))]),
          const SizedBox(height: 8),
          TextField(controller: _page, textDirection: TextDirection.ltr, autocorrect: false, decoration: const InputDecoration(labelText: 'اسم الصفحة أو اللينك', hintText: 'mona.shop')),
          const SizedBox(height: 10),
          FilledButton(
            onPressed: _busy
                ? null
                : () {
                    if (_page.text.trim().isNotEmpty) _run((repo) => repo.saveShopSetup({'page': _page.text.trim(), 'site': _site}), 'متحفظش. جرّب تاني.');
                  },
            child: const Text('احفظ الصفحة'),
          ),
        ],
      );

  @override
  Widget build(BuildContext context) {
    final raw = _setup?['items'];
    final items = raw is List ? raw.whereType<Map>().where((i) => _labels.containsKey('${i['key']}')).toList() : const <Map>[];
    if (items.isEmpty) return const SizedBox.shrink();
    final left = items.where((i) => i['done'] != true).length;
    return Container(
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.fromLTRB(14, 8, 14, 12),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Expanded(child: Text('كمّل محلك', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 16.5))),
              IconButton(tooltip: 'مش دلوقتي', onPressed: _later, icon: const Icon(Icons.close_rounded, size: 19, color: kMuted)),
            ],
          ),
          Text('${left == 1 ? 'باقي حاجة واحدة' : left == 2 ? 'باقي حاجتين' : 'باقي $left حاجات'} عشان الزباين تثق فيك وتطلب.', style: const TextStyle(color: kMuted, fontSize: 13)),
          const SizedBox(height: 10),
          ClipRRect(borderRadius: BorderRadius.circular(8), child: LinearProgressIndicator(value: (items.length - left) / items.length, minHeight: 7, color: kOrange, backgroundColor: kLine)),
          const SizedBox(height: 4),
          for (final i in items) ..._row('${i['key']}', i['done'] == true, i['count'] is num ? (i['count'] as num).toInt() : 0),
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700, height: 1.5))),
        ],
      ),
    );
  }

  List<Widget> _row(String key, bool done, int count) {
    final (label, icon) = _labels[key]!;
    final open = _expanded == key;
    return [
      InkWell(
        onTap: done || _busy ? null : () => _tap(key),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 9),
          child: Row(
            children: [
              CircleAvatar(radius: 17, backgroundColor: done ? kOk : kSurface, child: Icon(done ? Icons.check_rounded : icon, size: 17, color: done ? Colors.white : kOrangeInk)),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: TextStyle(fontWeight: FontWeight.w700, color: done ? kMuted : kNavy, decoration: done ? TextDecoration.lineThrough : null)),
                    if (key == 'cover' && !done) const Text('الصورة الكبيرة اللي فوق في صفحة محلك', style: TextStyle(color: kMuted, fontSize: 12)),
                  ],
                ),
              ),
              if (!done) Text(key == 'products' && count > 0 ? '$count من 5' : open ? 'اقفل' : 'ضيف', style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w800, fontSize: 13)),
            ],
          ),
        ),
      ),
      if (open) Padding(padding: const EdgeInsets.only(top: 4, bottom: 10), child: key == 'hours' ? _hoursForm() : _pageForm()),
    ];
  }
}
