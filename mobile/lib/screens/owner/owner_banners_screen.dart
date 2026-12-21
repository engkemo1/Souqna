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

/// The banners at the top of the store page: add a photo with a headline, switch on/off, delete.
class OwnerBannersScreen extends StatefulWidget {
  const OwnerBannersScreen({super.key});

  @override
  State<OwnerBannersScreen> createState() => _OwnerBannersScreenState();
}

class _OwnerBannersScreenState extends State<OwnerBannersScreen> {
  late Future<List<Map<String, dynamic>>> _future = context.read<Repository>().ownerBanners();
  bool _busy = false;

  Future<void> _refresh() async {
    final next = context.read<Repository>().ownerBanners();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  void _say(Object e) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e is String ? e : errorText(e))));

  Future<void> _add() async {
    final title = TextEditingController();
    final sub = TextEditingController();
    final cta = TextEditingController(text: 'تسوّق دلوقتي');
    XFile? photo;
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setS) => Padding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(sheet).viewInsets.bottom + 20),
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text('بانر جديد', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: () async {
                  final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2000, imageQuality: 85);
                  if (x != null) setS(() => photo = x);
                },
                icon: const Icon(LucideIcons.image),
                label: Text(photo == null ? 'اختار صورة البانر' : 'الصورة اتختارت ✓'),
              ),
              const SizedBox(height: 10),
              TextField(controller: title, maxLength: 80, decoration: const InputDecoration(labelText: 'العنوان (اختياري)')),
              TextField(controller: sub, maxLength: 160, decoration: const InputDecoration(labelText: 'سطر تحت العنوان (اختياري)')),
              TextField(controller: cta, maxLength: 30, decoration: const InputDecoration(labelText: 'كلمة الزرار')),
              const SizedBox(height: 8),
              FilledButton(onPressed: () => Navigator.pop(sheet, true), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), child: const Text('انشر البانر')),
            ]),
          ),
        ),
      ),
    );
    if (ok != true || !mounted) return;
    if (photo == null) return _say('اختار صورة للبانر الأول.');
    setState(() => _busy = true);
    try {
      final repo = context.read<Repository>();
      final ids = await repo.uploadOwnerPhotos([MapEntry(photo!.name.isEmpty ? 'banner.jpg' : photo!.name, await photo!.readAsBytes())]);
      if (ids.isEmpty) throw 'الصورة ما اترفعتش، جرّب تاني.';
      final t = title.text.trim(), s = sub.text.trim(), c = cta.text.trim();
      await repo.createOwnerBanner({
        'media_id': ids.first,
        'title_ar': t, 'title_en': t,
        'subtitle_ar': s, 'subtitle_en': s,
        'cta_ar': c, 'cta_en': c,
        'link': '/shop',
        'active': true,
      });
      await _refresh();
    } catch (e) {
      if (mounted) _say(e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'البانرات'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: _busy ? null : _add,
        icon: const Icon(LucideIcons.plus),
        label: Text(_busy ? 'بيترفع…' : 'بانر جديد'),
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final items = snap.requireData;
          if (items.isEmpty) return const EmptyState(icon: Icons.image_outlined, title: 'مفيش بانرات', body: 'البانر صورة كبيرة بتظهر أول صفحة محلك. اضغط «بانر جديد».');
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (context, i) {
                final b = items[i];
                final url = MediaImage.fromJson(b['image'])?.url(preferred: 'md');
                final title = b['title'] is Map ? ((b['title'] as Map)['ar'] ?? '').toString() : '';
                return Container(
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                  clipBehavior: Clip.antiAlias,
                  child: Column(children: [
                    AspectRatio(aspectRatio: 16 / 7, child: url == null ? Container(color: kSurface) : NetImage(url: url)),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(14, 4, 6, 4),
                      child: Row(children: [
                        Expanded(child: Text(title.isEmpty ? 'بانر' : title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                        Switch(
                          value: b['active'] == true,
                          activeThumbColor: kOrange,
                          onChanged: (v) async {
                            try {
                              await context.read<Repository>().setOwnerBannerActive(b, v);
                              _refresh();
                            } catch (e) {
                              if (mounted) _say(e);
                            }
                          },
                        ),
                        IconButton(
                          icon: const Icon(LucideIcons.trash2, size: 19, color: kSale),
                          onPressed: () async {
                            try {
                              await context.read<Repository>().deleteOwnerBanner((b['id'] as num).toInt());
                              _refresh();
                            } catch (e) {
                              if (mounted) _say(e);
                            }
                          },
                        ),
                      ]),
                    ),
                  ]),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
