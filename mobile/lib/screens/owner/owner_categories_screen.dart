import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';
import '../../widgets/pick.dart';

/// The store's sections (categories): add, rename, delete. Official sections can be hidden but not renamed.
class OwnerCategoriesScreen extends StatefulWidget {
  const OwnerCategoriesScreen({super.key});

  @override
  State<OwnerCategoriesScreen> createState() => _OwnerCategoriesScreenState();
}

class _OwnerCategoriesScreenState extends State<OwnerCategoriesScreen> with PickMany {
  late Future<List<Map<String, dynamic>>> _future = context.read<Repository>().ownerCategories();

  Future<void> _refresh() async {
    final next = context.read<Repository>().ownerCategories();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  void _say(Object e) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));

  Future<void> _edit({Map<String, dynamic>? cat, int? parentId}) async {
    final ar = TextEditingController(text: cat == null ? '' : ((cat['name'] as Map?)?['ar'] ?? '').toString());
    final en = TextEditingController(text: cat == null ? '' : ((cat['name'] as Map?)?['en'] ?? '').toString());
    var imageUrl = MediaImage.fromJson(cat?['image'])?.url(preferred: 'sm');
    int? mediaId; // null = unchanged, -1 = removed
    var uploading = false;
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => StatefulBuilder(
        builder: (d, setD) => AlertDialog(
          title: Text(cat == null ? (parentId == null ? 'قسم جديد' : 'قسم فرعي جديد') : 'تعديل القسم'),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              TextField(controller: ar, autofocus: true, maxLength: 40, decoration: const InputDecoration(labelText: 'اسم القسم بالعربي')),
              TextField(controller: en, maxLength: 40, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'الاسم بالإنجليزي (اختياري)')),
              const SizedBox(height: 8),
              Row(children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: SizedBox(width: 64, height: 64, child: imageUrl == null ? Container(color: kSurface, child: const Icon(LucideIcons.image, color: kMuted)) : imageUrl!.isEmpty ? Container(color: const Color(0xFFE6F6EC), child: const Icon(Icons.check_circle, color: Color(0xFF2F9E44))) : NetImage(url: imageUrl)),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Wrap(spacing: 4, children: [
                    OutlinedButton.icon(
                      onPressed: uploading
                          ? null
                          : () async {
                              final repo = context.read<Repository>();
                              final f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 88);
                              if (f == null) return;
                              setD(() => uploading = true);
                              try {
                                final ids = await repo.uploadOwnerPhotos([MapEntry(f.name.isEmpty ? 'cat.jpg' : f.name, await f.readAsBytes())], kind: 'category');
                                if (ids.isNotEmpty) {
                                  mediaId = ids.first;
                                  imageUrl = '';
                                }
                              } catch (e) {
                                if (mounted) _say(e);
                              }
                              setD(() => uploading = false);
                            },
                      icon: uploading ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(LucideIcons.upload, size: 16),
                      label: Text(imageUrl == null ? 'صورة القسم' : 'غيّر الصورة'),
                    ),
                    if (imageUrl != null)
                      TextButton(
                        onPressed: () => setD(() {
                          imageUrl = null;
                          mediaId = -1;
                        }),
                        child: const Text('شيل'),
                      ),
                  ]),
                ),
              ]),
            ]),
          ),
          actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: uploading ? null : () => Navigator.pop(d, true), child: const Text('حفظ'))],
        ),
      ),
    );
    final name = ar.text.trim();
    if (ok != true || name.isEmpty || !mounted) return;
    try {
      await context.read<Repository>().saveOwnerCategory(id: cat == null ? null : (cat['id'] as num).toInt(), name: name, nameEn: en.text, parentId: parentId, mediaId: mediaId);
      _refresh();
    } catch (e) {
      if (mounted) _say(e);
    }
  }

  /// Moves a section up or down among its siblings and saves the whole order.
  Future<void> _move(List<Map<String, dynamic>> all, Map<String, dynamic> c, int dir) async {
    final pid = c['parentId'];
    final sibs = all.where((x) => x['parentId'] == pid).toList();
    final i = sibs.indexWhere((x) => x['id'] == c['id']);
    final k = i + dir;
    if (i < 0 || k < 0 || k >= sibs.length) return;
    sibs.insert(k, sibs.removeAt(i));
    final tops = pid == null ? sibs : all.where((x) => x['parentId'] == null).toList();
    final ids = <int>[];
    for (final t in tops) {
      ids.add((t['id'] as num).toInt());
      final kids = pid == t['id'] ? sibs : all.where((x) => x['parentId'] == t['id']).toList();
      ids.addAll(kids.map((x) => (x['id'] as num).toInt()));
    }
    try {
      await context.read<Repository>().reorderOwnerCategories(ids);
      _refresh();
    } catch (e) {
      if (mounted) _say(e);
    }
  }

  Future<void> _requests() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (c) => _RequestsSheet(repo: context.read<Repository>()),
    );
  }

  Future<void> _delete(Map<String, dynamic> cat) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح القسم؟'),
        content: const Text('المنتجات جواه مش هتتمسح، هتفضل في المحل من غير قسم.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<Repository>().deleteOwnerCategory((cat['id'] as num).toInt());
      _refresh();
    } catch (e) {
      if (mounted) _say(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الأقسام', actions: [IconButton(tooltip: 'طلب قسم جديد من Twist', onPressed: _requests, icon: const Icon(Icons.add_comment_outlined))]),
      floatingActionButton: picking ? null : FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: () => _edit(),
        icon: const Icon(LucideIcons.plus),
        label: const Text('قسم جديد'),
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final all = snap.requireData;
          if (all.isEmpty) return const EmptyState(icon: Icons.category_outlined, title: 'مفيش أقسام', body: 'اضغط «قسم جديد» عشان تنظّم منتجاتك.');
          final tops = all.where((c) => c['parentId'] == null).toList();
          Widget row(Map<String, dynamic> c, {bool sub = false}) => Container(
                margin: EdgeInsets.only(bottom: 8, right: sub ? 22 : 0),
                padding: const EdgeInsets.fromLTRB(6, 6, 6, 6),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                child: Row(children: [
                  pickBox((c['id'] as num).toInt()),
                  const SizedBox(width: 4),
                  if (MediaImage.fromJson(c['image']) != null)
                    Padding(
                      padding: const EdgeInsetsDirectional.only(end: 10),
                      child: ClipRRect(borderRadius: BorderRadius.circular(8), child: SizedBox(width: 34, height: 34, child: NetImage(url: MediaImage.fromJson(c['image'])?.url(preferred: 'sm')))),
                    ),
                  Expanded(child: Text('${(c['name'] as Map?)?['ar'] ?? ''}', style: TextStyle(fontWeight: sub ? FontWeight.w600 : FontWeight.w800, color: kNavy))),
                  if (c['count'] != null) Text('${c['count']} منتج', style: const TextStyle(color: kMuted, fontSize: 12)),
                  if (all.where((x) => x['parentId'] == c['parentId']).length > 1) ...[
                    IconButton(tooltip: 'فوق', visualDensity: VisualDensity.compact, icon: const Icon(Icons.arrow_upward, size: 18), onPressed: () => _move(all, c, -1)),
                    IconButton(tooltip: 'تحت', visualDensity: VisualDensity.compact, icon: const Icon(Icons.arrow_downward, size: 18), onPressed: () => _move(all, c, 1)),
                  ],
                  if (c['system'] != true) IconButton(icon: const Icon(LucideIcons.pencil, size: 18), onPressed: () => _edit(cat: c, parentId: sub ? (c['parentId'] as num?)?.toInt() : null)),
                  if (!sub) IconButton(tooltip: 'قسم فرعي', icon: const Icon(LucideIcons.plus, size: 18), onPressed: () => _edit(parentId: (c['id'] as num).toInt())),
                  IconButton(icon: const Icon(LucideIcons.trash2, size: 18, color: kSale), onPressed: () => _delete(c)),
                ]),
              );
          final repo = context.read<Repository>();
          return withPickBar<Map<String, dynamic>>(
            items: all,
            idOf: (c) => (c['id'] as num).toInt(),
            onDone: _refresh,
            actions: [
              PickAction(label: 'مسح', icon: Icons.delete_outline, danger: true, confirm: (_) => 'هيتمسحوا من محلك بس. المنتجات اللي جواهم مش بتتمسح.', run: (c, _) => repo.deleteOwnerCategory((c['id'] as num).toInt()), done: 'اتمسحوا'),
            ],
            child: RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              children: [
                for (final t in tops) ...[
                  row(t),
                  for (final s in all.where((c) => c['parentId'] == t['id'])) row(s, sub: true),
                ],
              ],
            ),
            ),
          );
        },
      ),
    );
  }
}

const _reqStatus = {'pending': ('مستني الرد', Color(0xFFE8590C)), 'approved': ('اتقبل', Color(0xFF2F9E44)), 'rejected': ('اترفض', Color(0xFFD63031))};

/// Asks Twist to add a new official section (the shop cannot add those itself) and shows the answers.
class _RequestsSheet extends StatefulWidget {
  const _RequestsSheet({required this.repo});

  final Repository repo;

  @override
  State<_RequestsSheet> createState() => _RequestsSheetState();
}

class _RequestsSheetState extends State<_RequestsSheet> {
  late Future<List<Map<String, dynamic>>> _future = widget.repo.categoryRequests();
  final _ar = TextEditingController();
  final _en = TextEditingController();
  final _note = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _ar.dispose();
    _en.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_ar.text.trim().length < 2) return setState(() => _error = 'اكتب اسم القسم.');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.repo.requestCategory(_ar.text.trim(), _en.text, _note.text);
      _ar.clear();
      _en.clear();
      _note.clear();
      setState(() {
        _future = widget.repo.categoryRequests();
      });
    } catch (e) {
      setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SafeArea(
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), children: [
          const Text('طلب قسم جديد من Twist', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
          const SizedBox(height: 4),
          const Text('لو القسم اللي محتاجه مش موجود، ابعت طلب والفريق بيرد عليك.', style: TextStyle(fontSize: 12.5, color: kMuted)),
          TextField(controller: _ar, maxLength: 40, decoration: const InputDecoration(labelText: 'اسم القسم بالعربي')),
          TextField(controller: _en, maxLength: 40, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'بالإنجليزي (اختياري)')),
          TextField(controller: _note, maxLength: 300, maxLines: 2, decoration: const InputDecoration(labelText: 'ملاحظة (اختياري)')),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(_error!, style: const TextStyle(color: kSale, fontSize: 12.5))),
          FilledButton(onPressed: _busy ? null : _send, child: const Text('ابعت الطلب')),
          const SizedBox(height: 14),
          FutureBuilder<List<Map<String, dynamic>>>(
            future: _future,
            builder: (c, snap) {
              final list = snap.data ?? const <Map<String, dynamic>>[];
              if (list.isEmpty) return const SizedBox.shrink();
              return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('طلباتك', style: TextStyle(fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                for (final r in list)
                  ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    title: Text('${r['name_ar'] ?? ''}'),
                    subtitle: '${r['reason'] ?? ''}'.isEmpty ? null : Text('${r['reason']}'),
                    trailing: Text((_reqStatus['${r['status']}'] ?? ('${r['status']}', kMuted)).$1, style: TextStyle(fontWeight: FontWeight.w800, color: (_reqStatus['${r['status']}'] ?? ('', kMuted)).$2)),
                  ),
              ]);
            },
          ),
        ]),
      ),
    );
  }
}
