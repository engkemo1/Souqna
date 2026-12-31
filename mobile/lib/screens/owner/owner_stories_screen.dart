import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/media.dart';
import '../../models/owner_catalog.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';

const _bgs = <int>[0xFF1B1B1B, 0xFF7C3AED, 0xFFDB2777, 0xFFEA580C, 0xFF059669, 0xFF2563EB];

const _storyErrors = <String, String>{
  'stories_disabled': 'الستوري مش مفعّلة لمحلك. كلّم دعم Twist.',
  'story_limit': 'وصلت للحد الأقصى من الستوري الشغالة.',
  'story_empty': 'اكتب كلمتين أو اختار صورة أو فيديو.',
  'invalid_product': 'اختار من منتجات محلك الشغالة بس.',
  'invalid_category': 'القسم ده مش موجود في محلك.',
  'video_unsupported': 'صيغة الفيديو مش مدعومة. استخدم MP4.',
  'video_codec': 'صيغة الفيديو دي مش مدعومة. صوّره بإعداد «الأكثر توافقًا» (H.264) أو جرّب فيديو تاني.',
  'video_too_long': 'الفيديو أطول من الحد المسموح.',
  'video_too_big': 'الفيديو كبير جدًا.',
  'video_failed': 'معرفناش نعالج الفيديو ده. جرّب ملف تاني.',
};

String _msg(Object e) {
  final t = errorText(e);
  for (final k in _storyErrors.keys) {
    if (t.contains(k)) return _storyErrors[k]!;
  }
  return t;
}

String _s(Object? v) => v == null ? '' : '$v';

/// The store's stories: photo / video / text-only, with up to 4 tagged products and an optional button.
class OwnerStoriesScreen extends StatefulWidget {
  const OwnerStoriesScreen({super.key});

  @override
  State<OwnerStoriesScreen> createState() => _OwnerStoriesScreenState();
}

class _OwnerStoriesScreenState extends State<OwnerStoriesScreen> {
  late Future<Map<String, dynamic>> _future = context.read<Repository>().ownerStories();
  Map<String, dynamic> _data = {};

  Future<void> _refresh() async {
    final next = context.read<Repository>().ownerStories();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  void _say(String t) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));
  }

  Future<void> _add() async {
    final max = (_data['max'] as num?)?.toInt() ?? 8;
    final count = (_data['items'] is List ? _data['items'] as List : const []).length;
    if (count >= max) return _say('وصلت للحد الأقصى ($max). امسح ستوري أو استنى لحد ما يخلص.');
    final video = _data['video'] is Map ? Map<String, dynamic>.from(_data['video'] as Map) : <String, dynamic>{};
    final done = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => _NewStorySheet(maxSeconds: (video['maxSeconds'] as num?)?.toInt() ?? 30),
    );
    if (done == true) {
      _say('الستوري اتنشرت على الصفحة الرئيسية');
      _refresh();
    }
  }

  Future<void> _delete(Map s) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح الستوري؟'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<Repository>().deleteOwnerStory((s['id'] as num).toInt());
      _refresh();
    } catch (e) {
      _say(_msg(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الستوري'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: _add,
        icon: const Icon(LucideIcons.plus),
        label: const Text('ستوري جديد'),
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final data = snap.requireData;
          _data = data;
          if (data['allowed'] == false) return const EmptyState(icon: Icons.lock_outline, title: 'الستوري مش متاحة لمحلك', body: 'كلّم تويست لتفعيلها.');
          final items = (data['items'] is List ? data['items'] as List : const []).whereType<Map>().toList();
          final max = (data['max'] as num?)?.toInt() ?? 8;
          if (items.isEmpty) return const EmptyState(icon: Icons.auto_awesome_outlined, title: 'مفيش ستوري شغال', body: 'انزل صورة أو فيديو أو كلام بس. بتظهر لعملاءك في الصفحة الرئيسية وبتختفي بعد 24 ساعة.');
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 12, 14, 110),
              children: [
                Padding(padding: const EdgeInsets.only(bottom: 10), child: Text('الستوري الشغال دلوقتي (${items.length}/$max)', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))),
                GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 10, mainAxisSpacing: 10, childAspectRatio: .58),
                  itemCount: items.length,
                  itemBuilder: (context, i) => _StoryCard(story: items[i], onDelete: () => _delete(items[i])),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _StoryCard extends StatelessWidget {
  const _StoryCard({required this.story, required this.onDelete});
  final Map story;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final s = story;
    final kind = _s(s['kind']);
    final url = MediaImage.fromJson(s['image'] ?? s['media'])?.url(preferred: 'sm');
    final bg = _s(s['bg']);
    final bgColor = bg.startsWith('#') && bg.length == 7 ? Color(int.parse('FF${bg.substring(1)}', radix: 16)) : const Color(0xFF1B1B1B);
    final left = (() {
      final dt = DateTime.tryParse('${_s(s['expiresAt']).replaceFirst(' ', 'T')}Z');
      if (dt == null) return null;
      final h = dt.difference(DateTime.now().toUtc()).inHours + 1;
      return h < 0 ? 0 : h;
    })();
    final products = s['products'] is List ? (s['products'] as List).length : 0;
    final cta = s['cta'] is Map ? _s((s['cta'] as Map)['label']) : '';
    final caption = _s(s['caption']);
    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: Stack(fit: StackFit.expand, children: [
        if (kind == 'text')
          Container(color: bgColor, alignment: Alignment.center, padding: const EdgeInsets.all(12), child: Text(caption, maxLines: 6, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 16, height: 1.4)))
        else if (url != null)
          NetImage(url: url)
        else
          Container(color: const Color(0xFF111827), child: const Icon(Icons.play_circle_outline, color: Colors.white70, size: 40)),
        const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.center, colors: [Color(0xCC000000), Colors.transparent]))),
        if (kind == 'video') const Positioned(top: 8, right: 8, child: Icon(Icons.videocam_rounded, color: Colors.white, size: 20)),
        Positioned(
          top: 4,
          left: 4,
          child: Material(color: Colors.black38, shape: const CircleBorder(), child: IconButton(visualDensity: VisualDensity.compact, icon: const Icon(LucideIcons.trash2, size: 17, color: Colors.white), onPressed: onDelete)),
        ),
        Positioned(
          left: 10,
          right: 10,
          bottom: 10,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            if (kind != 'text' && caption.isNotEmpty) Text(caption, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 12, height: 1.3)),
            const SizedBox(height: 6),
            Wrap(spacing: 8, runSpacing: 2, children: [
              _stat(Icons.visibility_outlined, '${s['views'] ?? 0}'),
              _stat(Icons.ads_click, '${s['clicks'] ?? 0}'),
              if (products > 0) _stat(Icons.shopping_bag_outlined, '$products'),
            ]),
            if (cta.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text('زرار: $cta', style: const TextStyle(color: Colors.white70, fontSize: 11))),
            if (left != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text('يختفي بعد $left ساعة', style: const TextStyle(color: Colors.white70, fontSize: 11))),
          ]),
        ),
      ]),
    );
  }

  Widget _stat(IconData i, String t) => Row(mainAxisSize: MainAxisSize.min, children: [Icon(i, size: 14, color: Colors.white), const SizedBox(width: 3), Text(t, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700))]);
}

class _NewStorySheet extends StatefulWidget {
  const _NewStorySheet({required this.maxSeconds});
  final int maxSeconds;

  @override
  State<_NewStorySheet> createState() => _NewStorySheetState();
}

class _NewStorySheetState extends State<_NewStorySheet> {
  bool _text = false;
  XFile? _file;
  bool _isVideo = false;
  final _caption = TextEditingController();
  final _label = TextEditingController();
  int _bg = _bgs.first;
  final _picked = <int, OwnerProduct>{};
  bool _withBtn = false;
  String _btnKind = 'store';
  String _btnCat = '';
  List<Map<String, dynamic>> _cats = [];
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    context.read<Repository>().ownerCategories().then((c) {
      if (mounted) setState(() => _cats = c.where((e) => e['parentId'] == null).toList());
    }).catchError((_) {});
  }

  @override
  void dispose() {
    _caption.dispose();
    _label.dispose();
    super.dispose();
  }

  void _say(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _pickPhoto() async {
    final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
    if (x != null) {
      setState(() {
        _file = x;
        _isVideo = false;
      });
    }
  }

  Future<void> _pickVideo() async {
    final x = await ImagePicker().pickVideo(source: ImageSource.gallery, maxDuration: Duration(seconds: widget.maxSeconds));
    if (x == null) return;
    if (await x.length() > 40 * 1048576) return _say('الفيديو كبير. الحد حوالي 30 ميجا.');
    setState(() {
      _file = x;
      _isVideo = true;
    });
  }

  Future<void> _pickProducts() async {
    final res = await showModalBottomSheet<Map<int, OwnerProduct>>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => _ProductPicker(initial: Map.of(_picked)),
    );
    if (res != null) {
      setState(() {
        _picked
          ..clear()
          ..addAll(res);
      });
    }
  }

  bool get _canPublish => !_busy && (_text ? _caption.text.trim().isNotEmpty : _file != null) && (!_withBtn || _btnKind != 'category' || _btnCat.isNotEmpty);

  Future<void> _publish() async {
    final repo = context.read<Repository>();
    setState(() => _busy = true);
    try {
      MapEntry<String, List<int>>? file;
      if (!_text && _file != null) file = MapEntry(_file!.name.isEmpty ? (_isVideo ? 'story.mp4' : 'story.jpg') : _file!.name, await _file!.readAsBytes());
      await repo.addOwnerStory(
            caption: _caption.text.trim(),
            file: file,
            bg: _text ? '#${(_bg & 0xFFFFFF).toRadixString(16).padLeft(6, '0').toUpperCase()}' : null,
            productIds: _picked.keys.toList(),
            ctaKind: _withBtn ? _btnKind : null,
            ctaCategory: _withBtn && _btnKind == 'category' ? _btnCat : null,
            ctaLabel: _withBtn ? _label.text.trim() : null,
            slow: _isVideo,
          );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        _say(_msg(e));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final cap = _caption.text.trim();
    return Padding(
      padding: EdgeInsets.fromLTRB(18, 0, 18, MediaQuery.of(context).viewInsets.bottom + 16),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          const Text('ستوري جديد', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
          const SizedBox(height: 10),
          SegmentedButton<bool>(
            segments: const [ButtonSegment(value: false, icon: Icon(Icons.image_outlined), label: Text('صورة / فيديو')), ButtonSegment(value: true, icon: Icon(Icons.text_fields), label: Text('كلام بس'))],
            selected: {_text},
            onSelectionChanged: (s) => setState(() => _text = s.first),
          ),
          const SizedBox(height: 14),
          Center(
            child: Container(
              width: 150,
              height: 266,
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(color: _text ? Color(_bg) : const Color(0xFF171717), borderRadius: BorderRadius.circular(18)),
              child: Stack(fit: StackFit.expand, children: [
                if (_text)
                  Center(child: Padding(padding: const EdgeInsets.all(12), child: Text(cap.isEmpty ? 'اكتب كلامك هنا' : cap, maxLines: 7, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 16, height: 1.4))))
                else
                  InkWell(
                    onTap: _pickPhoto,
                    child: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Icon(_file == null ? Icons.add_photo_alternate_outlined : (_isVideo ? Icons.videocam_rounded : Icons.check_circle), color: Colors.white70, size: 38),
                      const SizedBox(height: 6),
                      Text(_file == null ? 'اختار صورة' : (_isVideo ? 'الفيديو اتختار' : 'الصورة اتختارت'), style: const TextStyle(color: Colors.white70, fontSize: 12)),
                    ])),
                  ),
                if (_picked.isNotEmpty) Positioned(left: 8, right: 8, bottom: _withBtn ? 40 : 10, child: Container(padding: const EdgeInsets.all(6), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10)), child: Text('${_picked.length} منتج', textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)))),
                if (_withBtn) Positioned(left: 8, right: 8, bottom: 10, child: Container(padding: const EdgeInsets.symmetric(vertical: 6), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20)), child: Text(_label.text.trim().isEmpty ? 'زور المحل' : _label.text.trim(), textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900)))),
              ]),
            ),
          ),
          const SizedBox(height: 10),
          if (!_text)
            Row(children: [
              Expanded(child: OutlinedButton.icon(onPressed: _pickPhoto, icon: const Icon(Icons.image_outlined, size: 18), label: const Text('صورة'))),
              const SizedBox(width: 10),
              Expanded(child: OutlinedButton.icon(onPressed: _pickVideo, icon: const Icon(Icons.videocam_outlined, size: 18), label: Text('فيديو (${widget.maxSeconds} ث)'))),
            ])
          else
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              for (final c in _bgs)
                GestureDetector(
                  onTap: () => setState(() => _bg = c),
                  child: Container(margin: const EdgeInsets.symmetric(horizontal: 5), width: 32, height: 32, decoration: BoxDecoration(color: Color(c), shape: BoxShape.circle, border: Border.all(color: _bg == c ? kOrange : Colors.transparent, width: 3))),
                ),
            ]),
          const SizedBox(height: 12),
          TextField(controller: _caption, maxLength: 140, minLines: _text ? 3 : 1, maxLines: _text ? 5 : 2, onChanged: (_) => setState(() {}), decoration: InputDecoration(labelText: _text ? 'الكلام' : 'كلمتين على الستوري (اختياري)')),
          OutlinedButton.icon(onPressed: _pickProducts, icon: const Icon(Icons.shopping_bag_outlined, size: 18), label: Text(_picked.isEmpty ? 'ضيف منتجات للستوري (لحد 4)' : 'المنتجات المختارة: ${_picked.length}/4')),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _withBtn, onChanged: (v) => setState(() => _withBtn = v), title: const Text('ضيف زرار في الستوري', style: TextStyle(fontWeight: FontWeight.w700))),
          if (_withBtn) ...[
            DropdownButtonFormField<String>(
              initialValue: _btnKind,
              decoration: const InputDecoration(labelText: 'الزرار يودّي لـ'),
              items: const [
                DropdownMenuItem(value: 'store', child: Text('صفحة المحل')),
                DropdownMenuItem(value: 'new', child: Text('أحدث المنتجات')),
                DropdownMenuItem(value: 'sale', child: Text('العروض والتخفيضات')),
                DropdownMenuItem(value: 'category', child: Text('قسم / كوليكشن معين')),
              ],
              onChanged: (v) => setState(() => _btnKind = v ?? 'store'),
            ),
            if (_btnKind == 'category') ...[
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _btnCat.isEmpty ? null : _btnCat,
                decoration: const InputDecoration(labelText: 'اختار القسم'),
                items: [for (final c in _cats) DropdownMenuItem(value: _s(c['slug']), child: Text(_s(c['name'] is Map ? (c['name'] as Map)['ar'] : c['name'])))],
                onChanged: (v) => setState(() => _btnCat = v ?? ''),
              ),
            ],
            const SizedBox(height: 10),
            TextField(controller: _label, maxLength: 24, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'كلام الزرار (اختياري)')),
          ],
          const SizedBox(height: 8),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            onPressed: _canPublish ? _publish : null,
            child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white)) : const Text('انشر الستوري'),
          ),
          if (_busy && _isVideo) const Padding(padding: EdgeInsets.only(top: 8), child: Text('بنرفع الفيديو ونجهّزه للموبايل. ممكن ياخد لحد دقيقة.', textAlign: TextAlign.center, style: TextStyle(color: kMuted, fontSize: 12))),
        ]),
      ),
    );
  }
}

class _ProductPicker extends StatefulWidget {
  const _ProductPicker({required this.initial});
  final Map<int, OwnerProduct> initial;

  @override
  State<_ProductPicker> createState() => _ProductPickerState();
}

class _ProductPickerState extends State<_ProductPicker> {
  late final Map<int, OwnerProduct> _sel = widget.initial;
  List<OwnerProduct> _items = [];
  bool _loading = true;
  String _term = '';
  int _gen = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final gen = ++_gen;
    setState(() => _loading = true);
    try {
      final r = await context.read<Repository>().ownerProducts(term: _term, status: 'active');
      if (!mounted || gen != _gen) return;
      setState(() {
        _items = r.items;
        _loading = false;
      });
    } catch (_) {
      if (mounted && gen == _gen) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: MediaQuery.of(context).size.height * .78,
      child: Padding(
        padding: EdgeInsets.fromLTRB(14, 0, 14, MediaQuery.of(context).viewInsets.bottom + 12),
        child: Column(children: [
          Text('اختار المنتجات (${_sel.length}/4)', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
          const SizedBox(height: 8),
          TextField(onSubmitted: (v) {
            _term = v.trim();
            _load();
          }, textInputAction: TextInputAction.search, decoration: const InputDecoration(hintText: 'ابحث باسم المنتج', prefixIcon: Icon(Icons.search))),
          const SizedBox(height: 8),
          Expanded(
            child: _loading
                ? const LoadingView()
                : _items.isEmpty
                    ? const Center(child: Text('مفيش منتجات شغالة مطابقة', style: TextStyle(color: kMuted)))
                    : GridView.builder(
                        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 3, crossAxisSpacing: 8, mainAxisSpacing: 8, childAspectRatio: .66),
                        itemCount: _items.length,
                        itemBuilder: (context, i) {
                          final p = _items[i];
                          final on = _sel.containsKey(p.id);
                          final blocked = !on && _sel.length >= 4;
                          return Opacity(
                            opacity: blocked ? .4 : 1,
                            child: InkWell(
                              borderRadius: BorderRadius.circular(12),
                              onTap: blocked ? null : () => setState(() => on ? _sel.remove(p.id) : _sel[p.id] = p),
                              child: Container(
                                decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: on ? kNavy : kLine, width: on ? 2 : 1)),
                                clipBehavior: Clip.antiAlias,
                                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                  Expanded(child: Stack(fit: StackFit.expand, children: [NetImage(url: p.image?.url(preferred: 'sm')), if (on) const Positioned(top: 4, right: 4, child: CircleAvatar(radius: 11, backgroundColor: kNavy, child: Icon(Icons.check, size: 14, color: Colors.white)))])),
                                  Padding(padding: const EdgeInsets.fromLTRB(6, 4, 6, 0), child: Text(p.name.pick(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700))),
                                  Padding(padding: const EdgeInsets.fromLTRB(6, 0, 6, 5), child: Text(formatEgp(p.price), style: const TextStyle(fontSize: 11, color: kMuted))),
                                ]),
                              ),
                            ),
                          );
                        },
                      ),
          ),
          const SizedBox(height: 8),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: () => Navigator.pop(context, _sel), child: Text('تم${_sel.isEmpty ? '' : ' (${_sel.length})'}')),
        ]),
      ),
    );
  }
}
