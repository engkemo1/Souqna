import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';

const _statusText = <String, String>{'ok': 'تمام', 'missing': 'ناقصة', 'low': 'جودة ضعيفة', 'broken': 'الرابط بايظ', 'legacy': 'صورة قديمة'};

Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
String _name(Object? n) => n is Map ? '${n['ar'] ?? n['en'] ?? ''}' : '${n ?? ''}';
String _kb(Object? b) => b is num ? '${(b / 1024).round()} ك.ب' : '';

/// Section images, the shared image library and the latest product photos (web: «مكتبة الصور» + «أحدث الصور»).
/// AI generation and batch uploads of whole folders stay on the web dashboard.
class AdminImageLibraryScreen extends StatelessWidget {
  const AdminImageLibraryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        backgroundColor: kBg,
        appBar: AppBar(
          backgroundColor: kNavy,
          foregroundColor: Colors.white,
          surfaceTintColor: Colors.transparent,
          title: const Text('مكتبة الصور', style: TextStyle(fontWeight: FontWeight.w800)),
          bottom: const TabBar(
            labelColor: Colors.white,
            unselectedLabelColor: Colors.white70,
            indicatorColor: kOrange,
            tabs: [Tab(text: 'الأقسام'), Tab(text: 'المكتبة'), Tab(text: 'أحدث الصور')],
          ),
        ),
        body: const TabBarView(children: [_SectionsTab(), _AssetsTab(), _PhotosTab()]),
      ),
    );
  }
}

class _SectionsTab extends StatefulWidget {
  const _SectionsTab();

  @override
  State<_SectionsTab> createState() => _SectionsTabState();
}

class _SectionsTabState extends State<_SectionsTab> with AutomaticKeepAliveClientMixin {
  late Future<Map<String, dynamic>> _future = _load();
  String _term = '';
  String _status = 'all';
  bool _busy = false;

  @override
  bool get wantKeepAlive => true;

  Future<Map<String, dynamic>> _load() async => _m(await context.read<AdminRepository>().adminCall('GET', '/image-library/status'));

  void _reload() => setState(() {
    _future = _load();
  });

  void _say(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _act(Future<dynamic> Function() job, String done) async {
    setState(() => _busy = true);
    try {
      await job();
      if (mounted) {
        _say(done);
        _reload();
      }
    } catch (e) {
      if (mounted) _say(errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _upload(Map<String, dynamic> it) async {
    final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2000, imageQuality: 88);
    if (x == null || !mounted) return;
    final bytes = await x.readAsBytes();
    if (!mounted) return;
    final repo = context.read<AdminRepository>();
    await _act(() => repo.adminUpload('/departments/${it['id']}/image', x.name.isEmpty ? 'image.jpg' : x.name, bytes), 'اتحفظت الصورة واتربطت');
  }

  Future<void> _fromLibrary(Map<String, dynamic> it) async {
    List<Map<String, dynamic>> assets;
    try {
      assets = _l(_m(await context.read<AdminRepository>().adminCall('GET', '/image-library/assets'))['assets']);
    } catch (e) {
      if (mounted) _say(errorText(e));
      return;
    }
    if (!mounted) return;
    final picked = await showModalBottomSheet<int>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (s) => SizedBox(
        height: MediaQuery.of(s).size.height * 0.75,
        child: assets.isEmpty
            ? const Center(child: Text('المكتبة فاضية'))
            : GridView.builder(
                padding: const EdgeInsets.all(12),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 3, mainAxisSpacing: 8, crossAxisSpacing: 8),
                itemCount: assets.length,
                itemBuilder: (_, i) {
                  final a = assets[i];
                  final u = _m(a['urls'])['card'] ?? _m(a['urls'])['thumb'];
                  return InkWell(onTap: () => Navigator.pop(s, (a['id'] as num).toInt()), child: ClipRRect(borderRadius: BorderRadius.circular(10), child: NetImage(url: u == null ? null : resolveMediaUrl('$u'))));
                },
              ),
      ),
    );
    if (picked == null || !mounted) return;
    final repo = context.read<AdminRepository>();
    await _act(() => repo.adminCall('POST', '/image-library/assign', body: {'slug': it['slug'], 'asset_id': picked}), 'اتربطت الصورة بالقسم');
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const LoadingView();
        if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
        final all = _l(snap.requireData['items']);
        final term = _term.trim().toLowerCase();
        final items = all.where((i) => (_status == 'all' || '${i['status']}' == _status) && (term.isEmpty || '${_name(i['name'])} ${i['slug']}'.toLowerCase().contains(term))).toList();
        final statuses = {for (final i in all) '${i['status']}'}.toList();
        return Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
            child: Row(children: [
              Expanded(child: TextField(onChanged: (v) => setState(() => _term = v), decoration: const InputDecoration(hintText: 'ابحث باسم القسم', prefixIcon: Icon(Icons.search), isDense: true))),
              const SizedBox(width: 8),
              DropdownButton<String>(
                value: statuses.contains(_status) ? _status : 'all',
                items: [const DropdownMenuItem(value: 'all', child: Text('الكل')), for (final s in statuses) DropdownMenuItem(value: s, child: Text(_statusText[s] ?? s))],
                onChanged: (v) => setState(() => _status = v ?? 'all'),
              ),
            ]),
          ),
          if (_busy) const LinearProgressIndicator(minHeight: 2),
          Expanded(
            child: items.isEmpty
                ? const EmptyState(icon: Icons.image_outlined, title: 'مفيش أقسام بالفلتر ده')
                : RefreshIndicator(
                    onRefresh: () async {
                      _reload();
                      try {
                        await _future;
                      } catch (_) {}
                    },
                    child: ListView.builder(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(12, 4, 12, 30),
                      itemCount: items.length,
                      itemBuilder: (_, i) {
                        final it = items[i];
                        final asset = _m(it['asset']);
                        final thumb = _m(asset['urls'])['thumb'] ?? it['legacy_url'];
                        final lvl = (it['level'] as num?)?.toInt() ?? 0;
                        final st = '${it['status']}';
                        return Container(
                          margin: EdgeInsetsDirectional.only(start: lvl * 12.0, bottom: 8),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                          child: Row(children: [
                            SizedBox(width: 54, height: 54, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: NetImage(url: thumb == null ? null : resolveMediaUrl('$thumb')))),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(_name(it['name']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                                Text('${_statusText[st] ?? st}${asset.isNotEmpty ? ' · ${asset['width']}×${asset['height']} · ${_kb(asset['bytes'])}' : ''}', style: TextStyle(color: st == 'ok' ? kOk : kMuted, fontSize: 12)),
                              ]),
                            ),
                            PopupMenuButton<String>(
                              enabled: !_busy,
                              onSelected: (v) {
                                if (v == 'up') _upload(it);
                                if (v == 'lib') _fromLibrary(it);
                                if (v == 'del') {
                                  final repo = context.read<AdminRepository>();
                                  _act(() => repo.adminCall('POST', '/image-library/unassign', body: {'slug': it['slug']}), 'اتشالت من القسم (فضلت في المكتبة)');
                                }
                              },
                              itemBuilder: (_) => [
                                PopupMenuItem(value: 'up', child: Text(st == 'ok' ? 'استبدال بصورة من الجهاز' : 'رفع صورة')),
                                const PopupMenuItem(value: 'lib', child: Text('اختيار من المكتبة')),
                                if (st != 'missing') const PopupMenuItem(value: 'del', child: Text('شيل الصورة من القسم')),
                              ],
                            ),
                          ]),
                        );
                      },
                    ),
                  ),
          ),
        ]);
      },
    );
  }
}

class _AssetsTab extends StatefulWidget {
  const _AssetsTab();

  @override
  State<_AssetsTab> createState() => _AssetsTabState();
}

class _AssetsTabState extends State<_AssetsTab> with AutomaticKeepAliveClientMixin {
  late Future<List<Map<String, dynamic>>> _future = _load();

  @override
  bool get wantKeepAlive => true;

  Future<List<Map<String, dynamic>>> _load() async => _l(_m(await context.read<AdminRepository>().adminCall('GET', '/image-library/assets'))['assets']);

  void _reload() => setState(() {
    _future = _load();
  });

  Future<void> _delete(Map<String, dynamic> a) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح الصورة من المكتبة؟'),
        content: const Text('هتتمسح نهائي.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))],
      ),
    );
    if (ok != true || !mounted) return;
    final repo = context.read<AdminRepository>();
    try {
      await repo.adminCall('DELETE', '/image-library/assets/${a['id']}');
      if (mounted) _reload();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const LoadingView();
        if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
        final assets = snap.requireData;
        if (assets.isEmpty) return const EmptyState(icon: Icons.photo_library_outlined, title: 'المكتبة فاضية', body: 'ارفع صور من تاب «الأقسام» أو من الويب.');
        return GridView.builder(
          padding: const EdgeInsets.all(12),
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: 0.78),
          itemCount: assets.length,
          itemBuilder: (_, i) {
            final a = assets[i];
            final used = _l(a['used_by']);
            final u = _m(a['urls'])['card'] ?? _m(a['urls'])['thumb'];
            return Container(
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
              clipBehavior: Clip.antiAlias,
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(child: SizedBox(width: double.infinity, child: NetImage(url: u == null ? null : resolveMediaUrl('$u')))),
                Padding(
                  padding: const EdgeInsets.fromLTRB(8, 6, 4, 2),
                  child: Row(children: [
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${a['width']}×${a['height']} · ${_kb(a['bytes'])}', style: const TextStyle(fontSize: 11.5, color: kMuted)),
                        Text(used.isEmpty ? 'غير مستخدمة' : 'في: ${used.map((x) => _name(x['name'])).join('، ')}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5)),
                      ]),
                    ),
                    IconButton(icon: const Icon(Icons.delete_outline, size: 20, color: kSale), tooltip: used.isEmpty ? 'مسح' : 'مستخدمة', onPressed: used.isEmpty ? () => _delete(a) : null),
                  ]),
                ),
              ]),
            );
          },
        );
      },
    );
  }
}

class _PhotosTab extends StatefulWidget {
  const _PhotosTab();

  @override
  State<_PhotosTab> createState() => _PhotosTabState();
}

class _PhotosTabState extends State<_PhotosTab> with AutomaticKeepAliveClientMixin {
  bool _weak = false;
  late Future<Map<String, dynamic>> _future = _load();

  @override
  bool get wantKeepAlive => true;

  Future<Map<String, dynamic>> _load() async => _m(await context.read<AdminRepository>().adminCall('GET', '/photos', query: _weak ? {'weak': '1'} : null));

  void _reload() => setState(() {
    _future = _load();
  });

  (String, Color) _level(Object? q) {
    final v = q is num ? q : null;
    if (v == null) return ('', kMuted);
    if (v >= 75) return ('ممتازة $v', kOk);
    if (v >= 50) return ('كويسة $v', const Color(0xFFB45309));
    return ('ضعيفة $v', kSale);
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
        child: SegmentedButton<bool>(
          segments: const [ButtonSegment(value: false, label: Text('الكل')), ButtonSegment(value: true, label: Text('الضعيفة بس'))],
          selected: {_weak},
          onSelectionChanged: (s) {
            _weak = s.first;
            _reload();
          },
        ),
      ),
      Expanded(
        child: FutureBuilder<Map<String, dynamic>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const LoadingView();
            if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
            final d = snap.requireData;
            final items = _l(d['items']);
            if (items.isEmpty) return const EmptyState(icon: Icons.camera_alt_outlined, title: 'مفيش صور هنا');
            return Column(children: [
              Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Text('إجمالي ${d['total'] ?? 0} صورة، منها ${d['weak'] ?? 0} ضعيفة', style: const TextStyle(color: kMuted, fontSize: 12.5))),
              Expanded(
                child: GridView.builder(
                  padding: const EdgeInsets.fromLTRB(12, 4, 12, 30),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: 0.72),
                  itemCount: items.length,
                  itemBuilder: (_, i) {
                    final it = items[i];
                    final img = MediaImage.fromJson(it['media'])?.url(preferred: 'sm');
                    final lv = _level(it['quality']);
                    final prod = _m(it['product']);
                    return Container(
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                      clipBehavior: Clip.antiAlias,
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Expanded(
                          child: Stack(fit: StackFit.expand, children: [
                            NetImage(url: img),
                            if (lv.$1.isNotEmpty)
                              PositionedDirectional(
                                bottom: 6,
                                end: 6,
                                child: Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: lv.$2, borderRadius: BorderRadius.circular(20)), child: Text(lv.$1, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800))),
                              ),
                          ]),
                        ),
                        Padding(
                          padding: const EdgeInsets.all(8),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text('${_m(it['store'])['name'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                            Text(prod.isEmpty ? 'صورة من غير منتج' : '${prod['name'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
                          ]),
                        ),
                      ]),
                    );
                  },
                ),
              ),
            ]);
          },
        ),
      ),
    ]);
  }
}
