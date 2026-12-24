import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

/// Which shops may post stories (all closed by default) and every story that is live now.
class AdminStoriesScreen extends StatefulWidget {
  const AdminStoriesScreen({super.key});

  @override
  State<AdminStoriesScreen> createState() => _AdminStoriesScreenState();
}

class _AdminStoriesScreenState extends State<AdminStoriesScreen> {
  Map<String, dynamic>? _d;
  Object? _error;
  String _q = '';
  String? _busy;

  AdminRepository get _repo => context.read<AdminRepository>();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await _repo.storiesOverview();
      if (mounted) {
        setState(() {
          _d = d;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _do(String key, Future<void> Function() f, [String? ok]) async {
    setState(() => _busy = key);
    try {
      await f();
      await _load();
      if (ok != null) _toast(ok);
    } catch (e) {
      _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _all(bool on) async {
    final go = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(on ? 'تفعيل الستوري لكل المحلات؟' : 'قفل الستوري لكل المحلات؟'),
        content: Text(on ? 'كل المحلات هتقدر تنزل ستوري على الصفحة الرئيسية.' : 'محدش هيقدر ينزل ستوري جديدة. الشغّال دلوقتي بيفضل لحد ما يخلص.'),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(on ? 'فعّل للكل' : 'اقفل للكل'))],
      ),
    );
    if (go == true) await _do('all', () => _repo.setAllStoryStores(on), on ? 'اتفعلت لكل المحلات' : 'اتقفلت لكل المحلات');
  }

  Future<void> _delete(Map<String, dynamic> s) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح الستوري؟'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))],
      ),
    );
    if (ok == true) await _do('s${s['id']}', () => _repo.deleteStory(_n(s['id']).toInt()));
  }

  Widget _thumb(Map<String, dynamic> s) {
    if (s['kind'] == 'text') {
      final c = '${s['bg'] ?? ''}';
      Color bg = const Color(0xFF1B1B1B);
      if (RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(c)) bg = Color(int.parse('FF${c.substring(1)}', radix: 16));
      return Container(color: bg, padding: const EdgeInsets.all(6), alignment: Alignment.center, child: Text('${s['caption'] ?? ''}', maxLines: 5, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 11)));
    }
    final poster = s['kind'] == 'video' && s['video'] is Map ? '${(s['video'] as Map)['poster'] ?? ''}' : '';
    final url = poster.isNotEmpty ? poster : MediaImage.fromJson(s['image'] ?? s['media'])?.url(preferred: 'sm');
    return Stack(fit: StackFit.expand, children: [
      url == null ? Container(color: kSurface, child: const Icon(LucideIcons.type, color: kMuted)) : NetImage(url: url),
      if (s['kind'] == 'video') const Center(child: Icon(Icons.play_circle_fill_rounded, color: Colors.white, size: 30)),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final d = _d;
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'ستوري المحلات', subtitle: 'انت اللي بتحدد مين ينزل ستوري'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: () async {
          final ok = await showModalBottomSheet<bool>(
            context: context,
            isScrollControlled: true,
            useSafeArea: true,
            backgroundColor: Colors.white,
            shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
            builder: (_) => _TwistStorySheet(repo: _repo, maxSeconds: _n(_m(_d?['platform'])['video'] is Map ? _m(_d?['platform'])['video']['maxSeconds'] : 60).toInt()),
          );
          if (ok == true) _load();
        },
        icon: const Icon(Icons.add_rounded),
        label: const Text('ستوري تويست'),
      ),
      body: d == null
          ? (_error != null ? ErrorView(message: errorText(_error), onRetry: _load) : const LoadingView())
          : RefreshIndicator(onRefresh: _load, child: _body(d)),
    );
  }

  Widget _body(Map<String, dynamic> d) {
    final stores = (d['stores'] is List ? d['stores'] as List : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    final items = (d['items'] is List ? d['items'] as List : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    final enabled = stores.where((s) => s['enabled'] == true).length;
    final q = _q.toLowerCase();
    String nm(Map s) => s['name'] is Map ? '${(s['name'] as Map)['ar'] ?? ''}' : '${s['name'] ?? ''}';
    final shown = stores.where((s) => q.isEmpty || '${nm(s)} ${s['slug']}'.toLowerCase().contains(q)).toList();
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 100),
      children: [
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('المحلات المسموح لها ($enabled من ${stores.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
            const Text('كله مقفول افتراضيًا، والستوري بتختفي بعد 24 ساعة.', style: TextStyle(color: kMuted, fontSize: 12.5)),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: FilledButton(style: FilledButton.styleFrom(backgroundColor: kNavy), onPressed: _busy != null ? null : () => _all(true), child: const Text('فعّلها للكل'))),
              const SizedBox(width: 8),
              Expanded(child: OutlinedButton(onPressed: _busy != null ? null : () => _all(false), child: const Text('اقفلها للكل'))),
            ]),
            const SizedBox(height: 10),
            TextField(onChanged: (v) => setState(() => _q = v.trim()), decoration: InputDecoration(isDense: true, hintText: 'دوّر على محل', prefixIcon: const Icon(Icons.search_rounded), border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)))),
            const SizedBox(height: 4),
            for (final s in shown)
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                activeThumbColor: kOk,
                value: s['enabled'] == true,
                title: Text(nm(s), style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(_n(s['active']) > 0 ? '${_n(s['active']).toInt()} ستوري شغال دلوقتي' : 'مفيش ستوري شغال', style: const TextStyle(fontSize: 12)),
                onChanged: _busy != null ? null : (v) => _do('${s['slug']}', () => _repo.setStoryStore('${s['slug']}', v)),
              ),
            if (shown.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Center(child: Text('مفيش محلات', style: TextStyle(color: kMuted)))),
          ]),
        ),
        const SizedBox(height: 16),
        Text('الستوري الشغال دلوقتي (${items.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
        const Text('لو في محتوى مش مناسب امسحه من هنا.', style: TextStyle(color: kMuted, fontSize: 12.5)),
        const SizedBox(height: 8),
        if (items.isEmpty)
          const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('مفيش ستوري شغال.', style: TextStyle(color: kMuted))))
        else
          GridView.count(
            crossAxisCount: 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            childAspectRatio: .5,
            children: [
              for (final s in items)
                Container(
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                  clipBehavior: Clip.antiAlias,
                  child: Column(children: [
                    Expanded(child: SizedBox(width: double.infinity, child: _thumb(s))),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(6, 4, 0, 2),
                      child: Row(children: [
                        Expanded(child: Text(s['store'] is Map ? '${(s['store'] as Map)['name'] ?? ''}' : 'تويست', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700))),
                        IconButton(visualDensity: VisualDensity.compact, padding: EdgeInsets.zero, icon: const Icon(LucideIcons.trash2, size: 17, color: kSale), onPressed: () => _delete(s)),
                      ]),
                    ),
                  ]),
                ),
            ],
          ),
      ],
    );
  }
}

const _bgs = ['#1B1B1B', '#7C3AED', '#DB2777', '#EA580C', '#059669', '#2563EB'];
const _presets = [('none', 'من غير زرار', '', ''), ('shop', 'تسوق دلوقتي', '/shop', 'تسوق دلوقتي'), ('new', 'أحدث المنتجات', '/shop?sort=newest', 'شوف الأحدث'), ('sale', 'العروض', '/shop?sale=1', 'شوف العروض'), ('custom', 'رابط تاني', '', 'اعرف أكتر')];
const _errors = {
  'story_empty': 'اكتب نص أو ضيف صورة أو فيديو.',
  'story_limit': 'وصلت للحد الأقصى من ستوري تويست الشغالة. امسح واحدة الأول.',
  'invalid_product': 'اختار المنتجات من القايمة (منتجات شغالة بس).',
  'invalid_link': 'الرابط لازم يبدأ بـ / ويكون جوه الموقع، زي /shop أو /c/women.',
  'video_codec': 'نوع الفيديو ده مش مدعوم. صوّره بصيغة H.264 أو جرّب فيديو تاني.',
  'video_too_long': 'الفيديو أطول من الحد المسموح.',
  'video_too_big': 'حجم الفيديو كبير.',
  'video_unsupported': 'استخدم فيديو MP4 أو WebM.',
  'video_failed': 'ماقدرناش نجهّز الفيديو ده. جرّب ملف تاني.',
  'invalid_image': 'الملف ده مش صورة مدعومة.',
  'image_too_small': 'الصورة صغيرة. استخدم صورة أكبر من 480 بكسل.',
};

/// Twist's official story: photo / video / text, products from any shop, a button, and how long it stays.
class _TwistStorySheet extends StatefulWidget {
  const _TwistStorySheet({required this.repo, required this.maxSeconds});

  final AdminRepository repo;
  final int maxSeconds;

  @override
  State<_TwistStorySheet> createState() => _TwistStorySheetState();
}

class _TwistStorySheetState extends State<_TwistStorySheet> {
  String _mode = 'media';
  XFile? _file;
  bool _isVideo = false;
  final _caption = TextEditingController();
  final _href = TextEditingController();
  final _label = TextEditingController();
  final _term = TextEditingController();
  String _bg = _bgs.first;
  int _hours = 24;
  String _preset = 'none';
  final List<Map<String, dynamic>> _picked = [];
  List<Map<String, dynamic>> _results = [];
  bool _busy = false;
  int _seq = 0;

  @override
  void initState() {
    super.initState();
    _search('');
  }

  @override
  void dispose() {
    for (final c in [_caption, _href, _label, _term]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _search(String q) async {
    final my = ++_seq;
    try {
      final r = await widget.repo.searchStoryProducts(q.trim());
      if (mounted && my == _seq) setState(() => _results = r);
    } catch (_) {}
  }

  void _toggle(Map<String, dynamic> p) => setState(() {
        if (_picked.any((x) => x['id'] == p['id'])) {
          _picked.removeWhere((x) => x['id'] == p['id']);
        } else if (_picked.length < 4) {
          _picked.add(p);
        }
      });

  bool get _can => !_busy && (_mode == 'text' ? _caption.text.trim().isNotEmpty : (_file != null || _caption.text.trim().isNotEmpty));

  Future<void> _publish() async {
    final p = _presets.firstWhere((x) => x.$1 == _preset);
    final href = _preset == 'custom' ? _href.text.trim() : p.$3;
    setState(() => _busy = true);
    try {
      MapEntry<String, List<int>>? file;
      if (_mode == 'media' && _file != null) file = MapEntry(_file!.name.isEmpty ? (_isVideo ? 'story.mp4' : 'story.jpg') : _file!.name, await _file!.readAsBytes());
      await widget.repo.addPlatformStory(
        caption: _caption.text.trim(),
        file: file,
        bg: _mode == 'text' ? _bg : null,
        productIds: _picked.map((x) => (x['id'] as num).toInt()).toList(),
        ctaHref: href,
        ctaLabel: _label.text.trim().isEmpty ? p.$4 : _label.text.trim(),
        hours: _hours,
        video: _isVideo,
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتنشرت ستوري تويست')));
        Navigator.pop(context, true);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        final code = e is ApiException ? e.code : '';
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_errors[code] ?? errorText(e))));
      }
    }
  }

  Color _c(String hex) => Color(int.parse('FF${hex.substring(1)}', radix: 16));

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          const Text('انشر ستوري تويست (رسمي)', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
          const Text('بتظهر الأولى في الصفحة الرئيسية بعلامة رسمي.', style: TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 12),
          Row(children: [
            ChoiceChip(label: const Text('صورة / فيديو'), selected: _mode == 'media', onSelected: (_) => setState(() => _mode = 'media')),
            const SizedBox(width: 8),
            ChoiceChip(label: const Text('نص'), selected: _mode == 'text', onSelected: (_) => setState(() => _mode = 'text')),
          ]),
          const SizedBox(height: 10),
          if (_mode == 'media')
            Row(children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () async {
                    final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2000, imageQuality: 90);
                    if (x != null) {
                      setState(() {
                        _file = x;
                        _isVideo = false;
                      });
                    }
                  },
                  icon: const Icon(Icons.image_outlined),
                  label: Text(_file != null && !_isVideo ? 'الصورة اتختارت ✓' : 'اختار صورة'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () async {
                    final x = await ImagePicker().pickVideo(source: ImageSource.gallery, maxDuration: Duration(seconds: widget.maxSeconds));
                    if (x != null) {
                      setState(() {
                        _file = x;
                        _isVideo = true;
                      });
                    }
                  },
                  icon: const Icon(Icons.videocam_outlined),
                  label: Text(_file != null && _isVideo ? 'الفيديو اتختار ✓' : 'اختار فيديو'),
                ),
              ),
            ])
          else
            Wrap(spacing: 10, children: [
              for (final c in _bgs)
                GestureDetector(
                  onTap: () => setState(() => _bg = c),
                  child: Container(width: 34, height: 34, decoration: BoxDecoration(color: _c(c), shape: BoxShape.circle, border: Border.all(color: _bg == c ? kNavy : Colors.transparent, width: 3))),
                ),
            ]),
          const SizedBox(height: 10),
          TextField(controller: _caption, maxLines: 3, maxLength: 200, onChanged: (_) => setState(() {}), decoration: InputDecoration(labelText: _mode == 'text' ? 'النص' : 'كلمتين على الستوري (اختياري)')),
          const Text('المدة', style: TextStyle(fontWeight: FontWeight.w700)),
          Wrap(spacing: 8, children: [for (final h in const [(24, 'يوم'), (48, 'يومين'), (72, '3 أيام'), (168, 'أسبوع')]) ChoiceChip(label: Text(h.$2), selected: _hours == h.$1, onSelected: (_) => setState(() => _hours = h.$1))]),
          const SizedBox(height: 12),
          Text('منتجات (حتى 4 · ${_picked.length} مختار)', style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          TextField(controller: _term, onChanged: _search, decoration: InputDecoration(isDense: true, hintText: 'دوّر على منتج أو محل', prefixIcon: const Icon(Icons.search_rounded), border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
          if (_picked.isNotEmpty) Wrap(spacing: 6, children: [for (final p in _picked) InputChip(label: Text('${p['name_ar'] ?? p['name'] ?? p['id']}', overflow: TextOverflow.ellipsis), onDeleted: () => _toggle(p))]),
          SizedBox(
            height: 170,
            child: ListView(children: [
              for (final p in _results)
                CheckboxListTile(
                  dense: true,
                  value: _picked.any((x) => x['id'] == p['id']),
                  onChanged: (_) => _toggle(p),
                  title: Text('${p['name_ar'] ?? p['name'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text('${p['store_name'] ?? ''}'),
                ),
            ]),
          ),
          const SizedBox(height: 8),
          const Text('زرار على الستوري', style: TextStyle(fontWeight: FontWeight.w700)),
          Wrap(spacing: 8, children: [for (final p in _presets) ChoiceChip(label: Text(p.$2), selected: _preset == p.$1, onSelected: (_) => setState(() {
                _preset = p.$1;
                _label.text = p.$4;
              }))]),
          if (_preset == 'custom') TextField(controller: _href, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'الرابط (جوه الموقع)', hintText: '/c/women')),
          if (_preset != 'none') TextField(controller: _label, decoration: const InputDecoration(labelText: 'كلمة الزرار')),
          const SizedBox(height: 14),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: kOrange), onPressed: _can ? _publish : null, child: Text(_busy ? 'بيترفع...' : 'انشر الستوري')),
        ]),
      ),
    );
  }
}
