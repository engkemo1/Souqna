import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../data/repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../util/owner_quick_add.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';
import 'add_product_screen.dart';
import 'edit_product_screen.dart';

/// The screen that adds a product: the quick one when the platform opened it for this shop, else the full editor as always.
Future<bool?> openAddProduct(BuildContext context) => Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => context.read<Repository>().quickAddOn ? const OwnerQuickAddScreen() : const AddProductScreen()),
    );

Color _color(String? hex) {
  final h = (hex ?? '').replaceFirst('#', '');
  return RegExp(r'^[0-9a-fA-F]{6}$').hasMatch(h) ? Color(int.parse('FF$h', radix: 16)) : kLine;
}

String _photoUrl(String base, String size) => resolveMediaUrl('$base/$size.webp');

/// A photo on its way up.
class _Job {
  _Job(this.file);

  final XFile file;
  bool failed = false;
}

/// «إضافة سريعة»: one screen, with this shop's own sections, sizes and colours one tap away. The same as the website's quick-add page.
class OwnerQuickAddScreen extends StatefulWidget {
  const OwnerQuickAddScreen({super.key});

  @override
  State<OwnerQuickAddScreen> createState() => _OwnerQuickAddScreenState();
}

class _OwnerQuickAddScreenState extends State<OwnerQuickAddScreen> {
  final _picker = ImagePicker();
  final _scroll = ScrollController();
  final _price = TextEditingController();
  final _was = TextEditingController();
  final _name = TextEditingController();
  final _desc = TextEditingController();
  final _brand = TextEditingController();
  final _keys = {for (final k in ['media', 'section', 'price', 'qty', 'name']) k: GlobalKey()};

  QuickDraft _d = QuickDraft();
  final List<_Job> _jobs = [];
  bool _uploading = false;
  bool _loading = true;
  Object? _failed;

  int _store = 0;
  List<QuickSection> _mine = const [];
  List<QuickSection> _all = const [];
  List<List<String>> _sizeSets = const [];
  Map<String, List<String>> _sizeLists = const {};
  List<QuickColor> _usual = const [];

  Map<String, String> _missing = const {};
  bool _allSizes = false;
  bool _back = false;
  bool _saving = false;
  bool _added = false;
  DateTime? _started;
  Timer? _keep;
  Timer? _ask;
  int _askNo = 0;
  Map<String, dynamic> _check = const {};
  ({int id, String name, String base})? _done;
  List<Map<String, dynamic>> _recent = const [];

  Repository get _repo => context.read<Repository>();
  String get _keepKey => 'owner_quick_add_$_store';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _keep?.cancel();
    _ask?.cancel();
    for (final c in [_price, _was, _name, _desc, _brand]) {
      c.dispose();
    }
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failed = null;
    });
    try {
      final j = await _repo.ownerQuickAdd();
      List<Map> maps(Object? v) => v is List ? v.whereType<Map>().toList() : const [];
      final last = j['last'] is Map ? j['last'] as Map : const {};
      final lists = j['sizeLists'] is Map ? j['sizeLists'] as Map : const {};
      _store = j['store'] is num ? (j['store'] as num).toInt() : 0;
      _mine = [for (final s in maps(j['sections'])) QuickSection.fromJson(s)];
      _all = [for (final s in maps(j['all'])) QuickSection.fromJson(s)];
      _sizeSets = quickSizeSets(j['sizeSets']);
      _sizeLists = {for (final e in lists.entries) '${e.key}': [if (e.value is List) for (final z in e.value as List) '$z']};
      _usual = [for (final c in maps(j['colors'])) QuickColor.fromJson(c)];
      _d
        ..count = last['trackStock'] == true
        ..noReturn = last['noReturn'] == true;
      await _restore();
      unawaited(_repo.ownerQuickAddOpened());
      unawaited(_loadRecent());
    } catch (e) {
      _failed = e;
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _loadRecent() async {
    try {
      final list = await _repo.ownerQuickAddRecent();
      if (mounted) setState(() => _recent = list);
    } catch (_) {/* the list is only a convenience */}
  }

  // ------------------------------------------------------------ what was typed is kept when the app closes

  Future<void> _restore() async {
    try {
      final p = await SharedPreferences.getInstance();
      final j = jsonDecode(p.getString(_keepKey) ?? 'null');
      if (j is! Map || j['f'] is! Map || j['at'] is! num) return;
      final age = DateTime.now().millisecondsSinceEpoch - (j['at'] as num).toInt();
      final d = QuickDraft.fromJson(j['f'] as Map);
      if (age > const Duration(days: 3).inMilliseconds || d.isEmpty) return;
      _d = d;
      _started = DateTime.now().subtract(Duration(milliseconds: j['ms'] is num ? (j['ms'] as num).toInt() : 0));
      _fillFields();
      _back = true;
    } catch (_) {/* an unreadable copy is ignored */}
  }

  void _fillFields() {
    _price.text = _d.price;
    _was.text = _d.was;
    _desc.text = _d.desc;
    _brand.text = _d.brand;
    _name.text = _d.named ? _d.name : _auto;
  }

  void _keepSoon() {
    _keep?.cancel();
    _keep = Timer(const Duration(milliseconds: 500), () async {
      if (_done != null || _d.isEmpty) return;
      final p = await SharedPreferences.getInstance();
      final ms = _started == null ? 0 : DateTime.now().difference(_started!).inMilliseconds;
      await p.setString(_keepKey, jsonEncode({'at': DateTime.now().millisecondsSinceEpoch, 'ms': ms, 'f': _d.toJson()}));
    });
  }

  Future<void> _forget() async {
    _keep?.cancel();
    final p = await SharedPreferences.getInstance();
    await p.remove(_keepKey);
  }

  // ------------------------------------------------------------ state

  QuickSection? get _section {
    if (_d.section.isEmpty) return null;
    for (final s in _mine.followedBy(_all)) {
      if (s.slug == _d.section) return s;
    }
    return null;
  }

  String get _auto => quickName(_section, details: _d.details, colors: _d.colors, type: _d.type);
  String get _title => _d.named ? _d.name : _auto;

  /// Every change goes through here: the name follows the picks, the draft is kept, old warnings go away.
  void _set(VoidCallback change) {
    _started ??= DateTime.now();
    setState(() {
      change();
      _missing = const {};
      if (!_d.named && _name.text != _auto) _name.text = _auto;
    });
    _keepSoon();
    _askSoon();
  }

  /// The name says another section, or another product already has it: a question, never a change by itself.
  void _askSoon() {
    _ask?.cancel();
    final name = _title.trim();
    final section = _section;
    if (name.length < 3 || section == null) {
      if (_check.isNotEmpty) setState(() => _check = const {});
      return;
    }
    _ask = Timer(const Duration(milliseconds: 700), () async {
      final no = ++_askNo;
      try {
        final r = await _repo.ownerQuickAddCheck(name, section.slug);
        if (mounted && no == _askNo) setState(() => _check = r);
      } catch (_) {/* only advice */}
    });
  }

  void _pickSection(QuickSection s, [String type = '']) => _set(() {
        if (_section?.kind != s.kind) {
          _d.details = [];
          _d.sizes = []; // sizes of shoes mean nothing on a bag
          _allSizes = false;
        }
        if (_d.section != s.slug) _d.type = '';
        if (type.isNotEmpty) _d.type = type;
        _d.section = s.slug;
      });

  void _toggleColor(QuickColor c) => _set(() {
        final i = _d.colors.indexWhere((x) => x.hex == c.hex);
        if (i >= 0) {
          _d.colors = [..._d.colors]..removeAt(i);
          for (final p in _d.photos) {
            if (p.colorHex == c.hex) p.colorHex = null;
          }
        } else if (_d.colors.length < 12) {
          _d.colors = [..._d.colors, c];
        }
      });

  void _say(String text) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  // ------------------------------------------------------------ photos

  Future<void> _addPhotos({required bool camera}) async {
    try {
      final room = math.max(0, 12 - _d.photos.length - _jobs.length);
      if (room == 0) return;
      final List<XFile> files;
      if (camera) {
        final f = await _picker.pickImage(source: ImageSource.camera, maxWidth: 2000, imageQuality: 88);
        files = [if (f != null) f];
      } else {
        files = (await _picker.pickMultiImage(maxWidth: 2000, imageQuality: 88, limit: 12)).take(room).toList();
      }
      if (files.isEmpty || !mounted) return;
      _set(() => _jobs.addAll(files.map(_Job.new)));
      unawaited(_send());
    } catch (_) {
      _say('مقدرناش نفتح الصور. اتأكد من الصلاحيات.');
    }
  }

  /// One photo after the other, in the order they were picked, while the rest of the screen is being filled in.
  Future<void> _send() async {
    if (_uploading) return;
    _uploading = true;
    while (mounted) {
      final i = _jobs.indexWhere((j) => !j.failed);
      if (i < 0) break;
      final job = _jobs[i];
      try {
        final bytes = await job.file.readAsBytes();
        if (!mounted) return;
        final m = await _repo.uploadQuickPhoto(job.file.name, bytes);
        if (!mounted) return;
        final kept = _jobs.remove(job); // removed meanwhile = not wanted any more
        final id = m['id'];
        setState(() {
          if (kept && id is num) _d.photos.add(QuickPhoto(id: id.toInt(), base: '${m['base'] ?? ''}'));
        });
        _keepSoon();
      } catch (_) {
        if (mounted) setState(() => job.failed = true);
      }
    }
    _uploading = false;
  }

  // ------------------------------------------------------------ save

  Future<void> _publish({bool draft = false}) async {
    final section = _section;
    final name = _title;
    final missing = quickMissing(_d, section, name);
    if (_jobs.any((j) => j.failed)) missing['media'] = 'فيه صورة ماترفعتش: حاول تاني أو شيلها';
    if (draft) missing.removeWhere((k, _) => k == 'media' || k == 'section' || k == 'qty');
    if (missing.isNotEmpty) {
      setState(() => _missing = missing);
      final target = _keys[missing.keys.first]?.currentContext;
      if (target != null) unawaited(Scrollable.ensureVisible(target, duration: const Duration(milliseconds: 300), alignment: 0.15));
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() => _saving = true);
    try {
      final id = await _repo.createOwnerProduct(quickBody(_d, section, name, draft: draft));
      if (id == null) throw Exception('no id');
      _added = true;
      await _forget();
      if (draft) {
        if (!mounted) return;
        await _leaveTo(EditProductScreen(productId: id));
        return;
      }
      final seconds = _started == null ? 0 : DateTime.now().difference(_started!).inSeconds.clamp(0, 7200);
      unawaited(_repo.ownerQuickAddDone(id, seconds: seconds, photos: _d.photos.length, department: section?.slug).then((_) => _loadRecent()));
      if (!mounted) return;
      setState(() {
        _done = (id: id, name: name.trim(), base: _d.photos.first.base);
        _back = false;
      });
      if (_scroll.hasClients) _scroll.jumpTo(0);
    } catch (e) {
      _say(errorText(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  /// Opens the full editor; when something was saved there (or here before it) this screen is done too, and the products list refreshes.
  Future<void> _leaveTo(Widget screen) async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => screen));
    if (!mounted || (saved != true && !_added)) return;
    Navigator.of(context).pop(true);
  }

  /// [same]: keep the section, sizes and price for a similar product.
  void _again({required bool same}) {
    setState(() {
      final old = _d;
      _d = QuickDraft()
        ..count = old.count
        ..noReturn = old.noReturn;
      if (same) {
        _d
          ..section = old.section
          ..sizes = old.sizes
          ..price = old.price
          ..was = old.was
          ..brand = old.brand;
      }
      _jobs.clear();
      _done = null;
      _back = false;
      _missing = const {};
      _check = const {};
      _started = null;
      _fillFields();
    });
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  Future<void> _soldOut(Map<String, dynamic> p) async {
    final out = p['soldOut'] != true;
    try {
      await _repo.ownerQuickAddSoldOut((p['id'] as num).toInt(), out);
      _say(out ? 'اتكتب عليه «خلص»' : 'رجع متوفر');
      await _loadRecent();
    } catch (e) {
      _say(errorText(e));
    }
  }

  // ------------------------------------------------------------ sheets

  Future<void> _openSections() async {
    final got = await showModalBottomSheet<(QuickSection, String)>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => _SectionsSheet(all: _all, onAsk: (word) async {
        try {
          await _repo.requestOwnerSection(word);
          _say('وصلنا الاسم وهنراجعه. اختار أقرب قسم دلوقتي.');
        } catch (e) {
          _say(errorText(e));
        }
      }),
    );
    if (got == null || !mounted) return;
    final (s, type) = got;
    _pickSection(_mine.firstWhere((x) => x.slug == s.slug, orElse: () => s), type);
  }

  Future<void> _openColors({required bool shades}) => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        showDragHandle: true,
        backgroundColor: Colors.white,
        builder: (_) => _ColorsSheet(shades: shades, picked: () => _d.colors, onToggle: _toggleColor),
      );

  Future<void> _typeSize(bool volume) async {
    final c = TextEditingController();
    final z = await showDialog<String>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(volume ? 'حجم تاني' : 'مقاس تاني'),
        content: TextField(controller: c, autofocus: true, maxLength: 12, onSubmitted: (v) => Navigator.pop(d, v)),
        actions: [TextButton(onPressed: () => Navigator.pop(d), child: const Text('إلغاء')), TextButton(onPressed: () => Navigator.pop(d, c.text), child: const Text('ضيف'))],
      ),
    );
    final size = (z ?? '').trim();
    if (size.isNotEmpty && !_d.sizes.contains(size) && mounted) _set(() => _d.sizes = [..._d.sizes, size]);
  }

  // ------------------------------------------------------------ parts

  Widget _card(String title, {String? id, String note = '', Widget? end, required List<Widget> children}) {
    final error = _missing[id];
    return Container(
      key: _keys[id],
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(kRadius), border: Border.all(color: error == null ? kLine : kSale)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: kNavy)),
          const SizedBox(width: 8),
          Expanded(child: Text(note, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: kMuted))),
          if (end != null) end,
        ]),
        const SizedBox(height: 12),
        ...children,
        if (error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(error, style: const TextStyle(color: kSale, fontSize: 13, fontWeight: FontWeight.w700))),
      ]),
    );
  }

  Widget _photos() {
    final many = _d.colors.length > 1;
    final empty = _d.photos.isEmpty && _jobs.isEmpty;
    Widget close(VoidCallback onTap) => PositionedDirectional(
          top: 0,
          end: 0,
          child: Semantics(
            button: true,
            label: 'شيل الصورة',
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: onTap,
              child: const Padding(padding: EdgeInsets.all(8), child: CircleAvatar(radius: 13, backgroundColor: Colors.white, child: Icon(Icons.close_rounded, size: 17, color: kNavy))),
            ),
          ),
        );
    Widget add(IconData icon, String text, bool camera) => Material(
          color: kBg,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(kRadiusSm), side: const BorderSide(color: kLine, width: 1.5)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: () => _addPhotos(camera: camera),
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(icon, color: kOrange, size: 28), const SizedBox(height: 6), Text(text, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy))]),
          ),
        );
    return _card('الصور', id: 'media', note: empty ? '' : 'أول صورة هي اللي بتظهر للعميل', children: [
      if (empty)
        SizedBox(height: 104, child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Expanded(child: add(Icons.photo_library_outlined, 'من الصور', false)), const SizedBox(width: 10), Expanded(child: add(Icons.photo_camera_outlined, 'صوّر دلوقتي', true))]))
      else ...[
        if (many) const Padding(padding: EdgeInsets.only(bottom: 10), child: Text('دوس على اللون تحت كل صورة، عشان العميل لما يختار لون يشوف صورته.', style: TextStyle(fontSize: 13, color: kMuted))),
        SizedBox(
          height: many ? 176 : 134,
          child: ListView(scrollDirection: Axis.horizontal, children: [
            for (final (i, p) in _d.photos.indexed)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 10),
                child: SizedBox(
                  width: 107,
                  child: Column(children: [
                    SizedBox(
                      height: 134,
                      width: 107,
                      child: Stack(fit: StackFit.expand, children: [
                        GestureDetector(
                          onTap: i == 0 ? null : () => _set(() => _d.photos = [p, ..._d.photos.where((x) => x.id != p.id)]),
                          child: ClipRRect(borderRadius: BorderRadius.circular(kRadiusSm), child: NetImage(url: _photoUrl(p.base, 'sm'))),
                        ),
                        if (i == 0)
                          PositionedDirectional(
                            bottom: 6,
                            start: 6,
                            child: Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(99)), child: const Text('الأولى', style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700))),
                          ),
                        close(() => _set(() => _d.photos = _d.photos.where((x) => x.id != p.id).toList())),
                      ]),
                    ),
                    if (many)
                      SizedBox(
                        height: 42,
                        child: ListView(scrollDirection: Axis.horizontal, children: [
                          for (final c in _d.colors)
                            Semantics(
                              button: true,
                              selected: p.colorHex == c.hex,
                              label: 'الصورة دي ${c.nameAr}',
                              child: GestureDetector(
                                behavior: HitTestBehavior.opaque,
                                onTap: () => _set(() => p.colorHex = p.colorHex == c.hex ? null : c.hex),
                                child: Container(
                                  width: 32,
                                  height: 32,
                                  margin: const EdgeInsetsDirectional.only(end: 3),
                                  padding: const EdgeInsets.all(4),
                                  decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: p.colorHex == c.hex ? kOrange : Colors.transparent, width: 2)),
                                  child: _Dot(c.hex),
                                ),
                              ),
                            ),
                        ]),
                      ),
                  ]),
                ),
              ),
            for (final j in _jobs)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 10),
                child: Align(
                  alignment: Alignment.topCenter,
                  child: SizedBox(
                    width: 107,
                    height: 134,
                    child: Stack(fit: StackFit.expand, children: [
                      ClipRRect(borderRadius: BorderRadius.circular(kRadiusSm), child: Opacity(opacity: 0.5, child: Image.file(File(j.file.path), fit: BoxFit.cover, cacheWidth: 320))),
                      Center(
                        child: j.failed
                            ? FilledButton(
                                style: FilledButton.styleFrom(backgroundColor: kSale, minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 10), textStyle: const TextStyle(fontFamily: kFont, fontSize: 12.5, fontWeight: FontWeight.w700)),
                                onPressed: () {
                                  setState(() => j.failed = false);
                                  unawaited(_send());
                                },
                                child: const Text('حاول تاني'),
                              )
                            : const SizedBox(width: 26, height: 26, child: CircularProgressIndicator(strokeWidth: 3)),
                      ),
                      close(() => setState(() => _jobs.remove(j))),
                    ]),
                  ),
                ),
              ),
            if (_d.photos.length + _jobs.length < 12) Align(alignment: Alignment.topCenter, child: SizedBox(width: 107, height: 134, child: add(Icons.add_photo_alternate_outlined, 'زوّد', false))),
          ]),
        ),
      ],
    ]);
  }

  Widget _sectionCard() {
    final cur = _section;
    final list = [if (cur != null && !_mine.any((s) => s.slug == cur.slug)) cur, ..._mine];
    return _card('القسم', id: 'section', note: _mine.isEmpty ? '' : 'أقسامك اللي بتبيع فيها', children: [
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final s in list) _Pick(label: s.note.isEmpty ? s.name : '${s.name} ${s.note}', on: _d.section == s.slug, onTap: () => _pickSection(s)),
        _Pick(label: 'قسم تاني', icon: Icons.search_rounded, onTap: _openSections),
      ]),
      if (cur != null && cur.path.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text('هيظهر في: ${cur.path} › ${cur.name}', style: const TextStyle(fontSize: 13, color: kMuted))),
    ]);
  }

  Widget _colorsCard(bool shades) {
    final shown = [if (!shades) ..._known(), for (final c in _d.colors) if (shades || !_known().any((k) => k.hex == c.hex)) c];
    return _card(shades ? 'الدرجات' : 'اللون', note: shades ? 'لو ليه أكتر من درجة' : 'ممكن أكتر من لون', children: [
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final c in shown) _Pick(label: c.nameAr, dot: c.hex, on: _d.colors.any((x) => x.hex == c.hex), onTap: () => _toggleColor(c)),
        _Pick(label: shades ? 'ضيف درجة' : 'لون تاني', icon: Icons.add_rounded, onTap: () => _openColors(shades: shades)),
      ]),
    ]);
  }

  /// The shop's usual colours, filled up to six with the common ones.
  List<QuickColor> _known() {
    final list = [..._usual];
    for (final (hex, ar, en) in quickColors) {
      if (list.length >= 6) break;
      if (!list.any((k) => plainArabic(k.nameAr) == plainArabic(ar))) list.add(QuickColor(hex, ar, en));
    }
    return list;
  }

  Widget _sizesCard(QuickSection section, bool volume) {
    String key(List<String> l) => ([...l]..sort()).join('|');
    final base = _sizeLists[section.kind] ?? const <String>[];
    final sets = (section.sizeSets.isNotEmpty ? section.sizeSets : _sizeSets.where((s) => s.every(base.contains))).take(4).toList();
    final cur = key(_d.sizes);
    final open = _allSizes || sets.isEmpty || (_d.sizes.isNotEmpty && !sets.any((s) => key(s) == cur));
    final list = [...base, for (final z in _d.sizes) if (!base.contains(z)) z];
    return _card(volume ? 'الحجم' : 'المقاسات',
        note: volume ? 'اختياري' : 'اللي بتستخدمها الأول',
        end: _d.sizes.isEmpty ? null : InkWell(onTap: () => _set(() => _d.sizes = []), child: const Padding(padding: EdgeInsets.all(8), child: Text('امسح', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: kMuted)))),
        children: [
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final s in sets) _Pick(label: s.length > 5 ? '${s.first} … ${s.last}' : s.join(' · '), on: key(s) == cur, onTap: () => _set(() => _d.sizes = key(s) == cur ? [] : [...s])),
            if (sets.isNotEmpty && !open) _Pick(label: 'غيرهم', icon: Icons.add_rounded, onTap: () => setState(() => _allSizes = true)),
          ]),
          if (open) ...[
            if (sets.isNotEmpty) const Divider(height: 26, color: kLine),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final z in list) _Pick(label: z, on: _d.sizes.contains(z), onTap: () => _set(() => _d.sizes = _d.sizes.contains(z) ? _d.sizes.where((x) => x != z).toList() : [..._d.sizes, z])),
              _Pick(label: volume ? 'حجم تاني' : 'مقاس تاني', icon: Icons.add_rounded, onTap: () => _typeSize(volume)),
            ]),
          ],
        ]);
  }

  Widget _priceCard() {
    final price = int.tryParse(_d.price) ?? 0;
    final was = int.tryParse(_d.was) ?? 0;
    final off = price > 0 && was > price ? ((1 - price / was) * 100).round() : 0;
    Widget field(String label, TextEditingController c, void Function(String) save) => Expanded(
          child: TextField(
            controller: c,
            keyboardType: TextInputType.number,
            style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
            decoration: InputDecoration(labelText: label, suffixText: 'ج.م'),
            onChanged: (v) => _set(() => save(quickDigits(v))),
          ),
        );
    return _card('السعر',
        id: 'price',
        end: off == 0 ? null : Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3), decoration: BoxDecoration(color: kSale, borderRadius: BorderRadius.circular(99)), child: Text('خصم $off%', style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w800))),
        children: [
          Row(children: [field('سعر البيع', _price, (v) => _d.price = v), const SizedBox(width: 10), field('قبل الخصم (اختياري)', _was, (v) => _d.was = v)]),
        ]);
  }

  Widget _qtyCard() {
    final many = _d.colors.isNotEmpty || _d.sizes.isNotEmpty;
    Widget row(Widget label, Widget box) => Padding(padding: const EdgeInsets.only(top: 10), child: Row(children: [Expanded(child: label), SizedBox(width: 92, child: box)]));
    Widget box(String value, String id, void Function(String) save) => TextFormField(
          key: ValueKey(id),
          initialValue: value,
          keyboardType: TextInputType.number,
          textAlign: TextAlign.center,
          onChanged: (v) => _set(() => save(quickDigits(v))),
        );
    return _card('الكمية', id: 'qty', children: [
      Row(children: [
        Expanded(child: _Pick(label: 'متوفر', wide: true, on: !_d.count, onTap: () => _set(() => _d.count = false))),
        const SizedBox(width: 10),
        Expanded(child: _Pick(label: 'اكتب العدد', wide: true, on: _d.count, onTap: () => _set(() => _d.count = true))),
      ]),
      if (!_d.count) const Padding(padding: EdgeInsets.only(top: 8), child: Text('هيفضل متاح للعميل لحد ما تقول «خلص» بضغطة.', style: TextStyle(fontSize: 13, color: kMuted))),
      if (_d.count && !many) row(const Text('عندك كام قطعة؟', style: TextStyle(fontWeight: FontWeight.w700)), box(_d.qty, 'qty_one', (v) => _d.qty = v)),
      if (_d.count && many) ...[
        row(const Text('نفس العدد للكل', style: TextStyle(fontWeight: FontWeight.w700)), box('', 'qty_all', (v) {
          _d.grid = {for (final (c, s) in quickPairs(_d)) quickKey(c, s): v};
          _gridNo++;
        })),
        for (final (c, s) in quickPairs(_d))
          row(
            Row(children: [
              if (c != null) ...[_Dot(c), const SizedBox(width: 8)],
              Flexible(child: Text([if (c != null) _d.colors.firstWhere((x) => x.hex == c).nameAr, if (s != null) s].join(' · '))),
            ]),
            box(_d.grid[quickKey(c, s)] ?? '', 'qty_${quickKey(c, s)}_$_gridNo', (v) => _d.grid[quickKey(c, s)] = v),
          ),
      ],
    ]);
  }

  /// Changes when «نفس العدد للكل» rewrites every box, so the boxes show the new number.
  int _gridNo = 0;

  Widget _nameCard(QuickSection? section, bool volume) {
    final better = _check['better'] is Map ? _check['better'] as Map : null;
    final details = quickDetails[section?.kind] ?? const <String>[];
    return _card('اسم المنتج', id: 'name', note: section != null && !volume ? 'اتكوّن من اختياراتك، وتقدر تغيّره' : '', children: [
      TextField(
        controller: _name,
        maxLength: 120,
        decoration: InputDecoration(counterText: '', hintText: volume ? 'اكتب الاسم زي ما مكتوب على العلبة' : section != null && section.types.isNotEmpty && _d.type.isEmpty ? 'اختار النوع والاسم يتكتب لوحده' : 'اختار القسم والاسم يتكتب لوحده'),
        onChanged: (v) => _set(() {
          _d.named = true;
          _d.name = v;
        }),
      ),
      if (_d.named && _auto.isNotEmpty && _d.name != _auto)
        TextButton(
          onPressed: () => _set(() {
            _d.named = false;
            _d.name = '';
          }),
          child: Text('رجّع «$_auto»'),
        ),
      if (section != null && !_d.named && details.isNotEmpty) ...[
        const Padding(padding: EdgeInsets.only(top: 12, bottom: 8), child: Text('إيه اللي يميّزه؟', style: TextStyle(fontSize: 13, color: kMuted))),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final x in details) _Pick(label: x, on: _d.details.contains(x), onTap: () => _set(() => _d.details = _d.details.contains(x) ? _d.details.where((y) => y != x).toList() : [..._d.details, x])),
        ]),
      ],
      if (better != null && _d.named)
        Container(
          margin: const EdgeInsets.only(top: 12),
          padding: const EdgeInsetsDirectional.only(start: 12, end: 4, top: 4, bottom: 4),
          decoration: BoxDecoration(color: const Color(0xFFFFF6E5), borderRadius: BorderRadius.circular(kRadiusSm)),
          child: Row(children: [
            Expanded(child: Text('الاسم أقرب لقسم «${better['name']}».', style: const TextStyle(fontSize: 13.5))),
            TextButton(
              onPressed: () {
                for (final s in _mine.followedBy(_all)) {
                  if (s.slug == better['slug']) return _pickSection(s);
                }
              },
              child: const Text('انقله هناك'),
            ),
          ]),
        ),
      if (_check['taken'] == true) const Padding(padding: EdgeInsets.only(top: 10), child: Text('عندك منتج بنفس الاسم. زوّد كلمة تفرّقهم عشان العميل ما يتلخبطش.', style: TextStyle(fontSize: 13, color: kMuted))),
    ]);
  }

  Widget _recentList() {
    if (_recent.isEmpty) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Padding(padding: EdgeInsets.fromLTRB(4, 14, 4, 10), child: Text('آخر اللي ضفته', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: kNavy))),
      Container(
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(kRadius), border: Border.all(color: kLine)),
        child: Column(children: [
          for (final p in _recent)
            Padding(
              padding: const EdgeInsets.all(10),
              child: Row(children: [
                ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 46, height: 58, child: NetImage.media(MediaImage.fromJson(p['image'])))),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${p['name'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text(formatEgp(p['price'] is num ? p['price'] as num : 0), style: const TextStyle(fontSize: 13, color: kMuted)),
                  ]),
                ),
                if (p['counted'] != true && p['status'] == 'active') OutlinedButton(onPressed: () => _soldOut(p), child: Text(p['soldOut'] == true ? 'رجع' : 'خلص')),
              ]),
            ),
        ]),
      ),
    ]);
  }

  Widget _doneView(({int id, String name, String base}) done) => ListView(controller: _scroll, padding: const EdgeInsets.all(16), children: [
        Container(
          padding: const EdgeInsets.all(22),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(kRadius), border: Border.all(color: kLine)),
          child: Column(children: [
            ClipRRect(borderRadius: BorderRadius.circular(kRadiusSm), child: SizedBox(width: 124, height: 155, child: NetImage(url: _photoUrl(done.base, 'sm')))),
            const SizedBox(height: 14),
            const Icon(Icons.check_circle_rounded, color: kOk, size: 40),
            const SizedBox(height: 6),
            const Text('المنتج اتنشر', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 2),
            Text(done.name, textAlign: TextAlign.center, style: const TextStyle(color: kMuted)),
            const SizedBox(height: 20),
            FilledButton.icon(onPressed: () => _again(same: true), icon: const Icon(Icons.copy_rounded), label: const Text('ضيف واحد زيه')),
            const SizedBox(height: 10),
            SizedBox(width: double.infinity, child: OutlinedButton.icon(onPressed: () => _again(same: false), icon: const Icon(Icons.add_rounded), label: const Text('منتج تاني خالص'))),
            const SizedBox(height: 10),
            const Text('«زيه» بيسيب القسم والمقاسات والسعر، وإنت تغيّر الصور واللون.', textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: kMuted)),
            TextButton(onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => EditProductScreen(productId: done.id))), child: const Text('افتح المنتج وزوّد تفاصيل')),
          ]),
        ),
        _recentList(),
      ]);

  @override
  Widget build(BuildContext context) {
    final section = _section;
    final volume = asksVolume(section?.kind);
    final busy = _jobs.any((j) => !j.failed);
    final done = _done;
    final Widget body;
    if (_loading) {
      body = const LoadingView();
    } else if (_failed != null) {
      body = ErrorView(message: errorText(_failed), onRetry: _load);
    } else if (done != null) {
      body = _doneView(done);
    } else {
      body = SingleChildScrollView(
        controller: _scroll,
        padding: const EdgeInsets.all(16),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_back)
            Container(
              margin: const EdgeInsets.only(bottom: 14),
              padding: const EdgeInsetsDirectional.only(start: 14, end: 4),
              decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(kRadiusSm)),
              child: Row(children: [
                const Expanded(child: Text('رجّعنالك المنتج اللي كنت بتضيفه.', style: TextStyle(fontSize: 13.5))),
                TextButton(
                  onPressed: () {
                    unawaited(_forget());
                    _again(same: false);
                  },
                  child: const Text('ابدأ من جديد'),
                ),
              ]),
            ),
          _photos(),
          _sectionCard(),
          if (section != null) ...[
            if (section.types.isNotEmpty)
              _card(section.typeKey == 'fabric' ? 'القماش' : 'النوع', note: 'العميل بيفلتر بيه', children: [
                Wrap(spacing: 8, runSpacing: 8, children: [
                  for (final t in section.types) _Pick(label: t.name, on: _d.type == t.v, onTap: () => _set(() => _d.type = _d.type == t.v ? '' : t.v)),
                ]),
              ]),
            if (volume)
              _card('الماركة', note: 'اختياري', children: [
                TextField(controller: _brand, maxLength: 60, decoration: InputDecoration(counterText: '', hintText: section.kind == 'perfume' ? 'مثال: Lattafa' : 'مثال: Maybelline'), onChanged: (v) => _set(() => _d.brand = v)),
              ]),
            _colorsCard(volume),
            if (asksSizes(section.kind) || volume) _sizesCard(section, volume),
          ],
          _priceCard(),
          _qtyCard(),
          _nameCard(section, volume),
          _card('الوصف', note: 'اختياري، بس بيقلل أسئلة العملاء', children: [
            TextField(controller: _desc, minLines: 3, maxLines: 8, maxLength: 4000, decoration: const InputDecoration(counterText: '', hintText: 'الخامة، المقاس مظبوط ولا واسع، وأي حاجة العميل بيسأل عنها'), onChanged: (v) => _set(() => _d.desc = v)),
          ]),
          Material(
            color: Colors.white,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(kRadius), side: const BorderSide(color: kLine)),
            clipBehavior: Clip.antiAlias,
            child: SwitchListTile(value: _d.noReturn, onChanged: (v) => _set(() => _d.noReturn = v), title: const Text('المنتج ده مفيهوش استرجاع', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700))),
          ),
          const SizedBox(height: 6),
          TextButton.icon(onPressed: busy || _saving ? null : () => _publish(draft: true), icon: const Icon(Icons.tune_rounded), label: const Text('تفاصيل أكتر (بيتحفظ مسودة)')),
          _recentList(),
        ]),
      );
    }
    return PopScope<bool>(
      canPop: false,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) Navigator.of(context).pop(_added); // the products list refreshes when something was added
      },
      child: Scaffold(
        backgroundColor: kBg,
        appBar: navyAppBar(title: 'إضافة منتج', actions: [
          if (_failed != null) // the way out when this screen cannot load
            TextButton(
              style: TextButton.styleFrom(foregroundColor: Colors.white),
              onPressed: () => _leaveTo(const AddProductScreen()),
              child: const Text('الشاشة الكاملة'),
            ),
        ]),
        body: body,
        bottomNavigationBar: _loading || _failed != null || done != null
            ? null
            : SafeArea(
                child: Container(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                  decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: kLine))),
                  child: FilledButton(
                    onPressed: busy || _saving ? null : _publish,
                    child: _saving ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.6, color: Colors.white)) : Text(busy ? 'الصور بتترفع…' : 'انشر المنتج'),
                  ),
                ),
              ),
      ),
    );
  }
}

class _Dot extends StatelessWidget {
  const _Dot(this.hex);

  final String hex;

  @override
  Widget build(BuildContext context) => Container(width: 20, height: 20, decoration: BoxDecoration(shape: BoxShape.circle, color: _color(hex), border: Border.all(color: const Color(0x26000000))));
}

/// One choice: tall enough for a thumb, filled when picked.
class _Pick extends StatelessWidget {
  const _Pick({required this.label, required this.onTap, this.on = false, this.icon, this.dot, this.wide = false});

  final String label;
  final VoidCallback onTap;
  final bool on;
  final IconData? icon;
  final String? dot;
  final bool wide;

  @override
  Widget build(BuildContext context) {
    final ink = on ? Colors.white : kNavy;
    final hex = dot;
    return Semantics(
      button: true,
      selected: on,
      child: Material(
        color: on ? kNavy : Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: on ? kNavy : const Color(0xFFCBD5E1))),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 44, minWidth: 48),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
              child: Row(mainAxisSize: wide ? MainAxisSize.max : MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
                if (icon != null) ...[Icon(icon, size: 18, color: ink), const SizedBox(width: 6)],
                if (hex != null) ...[_Dot(hex), const SizedBox(width: 8)],
                Flexible(child: Text(label, style: TextStyle(color: ink, fontSize: 14.5, fontWeight: FontWeight.w700))),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// Every section: search first, then the main groups. Sections people really use come first; empty ones wait behind a button.
class _SectionsSheet extends StatefulWidget {
  const _SectionsSheet({required this.all, required this.onAsk});

  final List<QuickSection> all;
  final Future<void> Function(String word) onAsk;

  @override
  State<_SectionsSheet> createState() => _SectionsSheetState();
}

class _SectionsSheetState extends State<_SectionsSheet> {
  String _q = '';
  String _root = '';
  bool _empties = false;

  @override
  Widget build(BuildContext context) {
    final totals = <String, int>{};
    final names = <String, String>{};
    for (final s in widget.all) {
      totals[s.root] = (totals[s.root] ?? 0) + s.count;
      names[s.root] = s.rootName;
    }
    final roots = totals.keys.toList()..sort((a, b) => totals[b]!.compareTo(totals[a]!));
    final words = plainArabic(_q).split(' ').where((w) => w.isNotEmpty).toList();
    final list = words.isNotEmpty
        ? widget.all.where((s) {
            final text = plainArabic('${s.name} ${s.noun} ${s.path} ${s.types.map((t) => '${t.name} ${t.one}').join(' ')}');
            return words.every(text.contains);
          }).toList()
        : widget.all.where((s) => s.root == _root).toList();
    // «قميص» typed: the section that holds shirts opens with «قميص» already chosen
    QuickType? typeHit(QuickSection s) => s.types.where((t) => words.any((w) => w.length > 2 && plainArabic('${t.name} ${t.one}').split(' ').contains(w))).firstOrNull;
    final used = list.where((s) => s.count > 0).toList();
    final none = list.where((s) => s.count == 0).toList();
    final showNone = _empties || used.isEmpty || (words.isNotEmpty && used.length < 4);
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * 0.82,
      child: ListView(padding: EdgeInsets.fromLTRB(16, 0, 16, 24 + MediaQuery.viewInsetsOf(context).bottom), children: [
        const Text('اختار القسم', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 12),
        TextField(decoration: const InputDecoration(prefixIcon: Icon(Icons.search_rounded), hintText: 'اكتب النوع: جاكيت، عطر، سلسلة…'), onChanged: (v) => setState(() => _q = v)),
        const SizedBox(height: 14),
        if (words.isEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Wrap(spacing: 8, runSpacing: 8, children: [
              for (final r in roots)
                _Pick(label: names[r] ?? r, on: _root == r, onTap: () => setState(() {
                      _root = r;
                      _empties = false;
                    })),
            ]),
          ),
        for (final s in [...used, if (showNone) ...none])
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Material(
              color: Colors.white,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(kRadiusSm), side: const BorderSide(color: kLine)),
              clipBehavior: Clip.antiAlias,
              child: ListTile(
                title: Text(s.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(s.path.isEmpty ? s.rootName : s.path, style: const TextStyle(fontSize: 12.5, color: kMuted)),
                onTap: () => Navigator.of(context).pop((s, typeHit(s)?.v ?? '')),
              ),
            ),
          ),
        if (words.isEmpty && !showNone && none.isNotEmpty) TextButton(onPressed: () => setState(() => _empties = true), child: Text('أقسام لسه مفيهاش منتجات (${none.length})')),
        if (words.isNotEmpty && list.isEmpty) ...[
          const Text('مفيش قسم بالاسم ده.', style: TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          const Text('جرّب كلمة أبسط، أو اختار أقرب قسم دلوقتي وابعتلنا الاسم نراجعه.', style: TextStyle(fontSize: 13.5, color: kMuted)),
          const SizedBox(height: 10),
          OutlinedButton(onPressed: () => widget.onAsk(_q.trim()), child: Text('ابعت «${_q.trim()}» للمراجعة')),
        ],
      ]),
    );
  }
}

class _ColorsSheet extends StatefulWidget {
  const _ColorsSheet({required this.shades, required this.picked, required this.onToggle});

  final bool shades;
  final List<QuickColor> Function() picked;
  final void Function(QuickColor) onToggle;

  @override
  State<_ColorsSheet> createState() => _ColorsSheetState();
}

class _ColorsSheetState extends State<_ColorsSheet> {
  final _name = TextEditingController();
  String _hex = '#C19A6B';

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  void _add() {
    final name = _name.text.trim();
    if (name.isEmpty) return;
    for (final (hex, ar, en) in quickColors) {
      if (plainArabic(ar) == plainArabic(name)) {
        if (!widget.picked().any((c) => c.hex == hex)) widget.onToggle(QuickColor(hex, ar, en));
        Navigator.of(context).pop();
        return;
      }
    }
    // colours are told apart by their code: one step away when the same look is already used
    final taken = {for (final c in widget.picked()) c.hex, for (final (hex, _, _) in quickColors) hex};
    var n = int.parse(_hex.substring(1), radix: 16);
    String code() => '#${n.toRadixString(16).padLeft(6, '0').toUpperCase()}';
    while (taken.contains(code())) {
      n = (n + 1) & 0xFFFFFF;
    }
    widget.onToggle(QuickColor(code(), name, name));
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final picked = widget.picked();
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(16, 0, 16, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(widget.shades ? 'الدرجات' : 'الألوان', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 12),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final (hex, ar, en) in quickColors)
            _Pick(label: ar, dot: hex, on: picked.any((c) => c.hex == hex), onTap: () {
              widget.onToggle(QuickColor(hex, ar, en));
              setState(() {});
            }),
        ]),
        const SizedBox(height: 18),
        Text(widget.shades ? 'درجة باسمها' : 'لون مش موجود', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 8),
        TextField(controller: _name, maxLength: 30, decoration: InputDecoration(counterText: '', hintText: widget.shades ? 'مثال: Nude 02' : 'مثال: كشميري'), onChanged: (_) => setState(() {})),
        const SizedBox(height: 8),
        const Text('اختار أقرب شكل ليه', style: TextStyle(fontSize: 13, color: kMuted)),
        const SizedBox(height: 6),
        SizedBox(
          height: 44,
          child: ListView(scrollDirection: Axis.horizontal, children: [
            for (final (hex, ar, _) in quickColors)
              Semantics(
                button: true,
                selected: _hex == hex,
                label: ar,
                child: GestureDetector(
                  onTap: () => setState(() => _hex = hex),
                  child: Container(width: 40, height: 40, margin: const EdgeInsetsDirectional.only(end: 4), padding: const EdgeInsets.all(5), decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: _hex == hex ? kOrange : Colors.transparent, width: 2.5)), child: _Dot(hex)),
                ),
              ),
          ]),
        ),
        const SizedBox(height: 14),
        FilledButton(onPressed: _name.text.trim().isEmpty ? () => Navigator.of(context).pop() : _add, child: Text(_name.text.trim().isEmpty ? 'تمام' : 'ضيف')),
      ]),
    );
  }
}
