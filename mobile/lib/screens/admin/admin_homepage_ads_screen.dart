import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';
import '../../widgets/pick.dart';

/// The big banners at the top of the marketplace home: add one with a photo and a title, switch on/off, delete.
class AdminHomepageAdsScreen extends StatefulWidget {
  const AdminHomepageAdsScreen({super.key});

  @override
  State<AdminHomepageAdsScreen> createState() => _AdminHomepageAdsScreenState();
}

class _AdminHomepageAdsScreenState extends State<AdminHomepageAdsScreen> with PickMany {
  late Future<List<Map<String, dynamic>>> _future = context.read<AdminRepository>().homepageAds();
  bool _busy = false;

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().homepageAds();
    setState(() {
      _future = next;
    });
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
              const Text('إعلان جديد', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: () async {
                  final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2000, imageQuality: 85);
                  if (x != null) setS(() => photo = x);
                },
                icon: const Icon(LucideIcons.image),
                label: Text(photo == null ? 'اختار صورة الإعلان' : 'الصورة اتختارت ✓'),
              ),
              const SizedBox(height: 10),
              TextField(controller: title, maxLength: 80, decoration: const InputDecoration(labelText: 'العنوان')),
              TextField(controller: sub, maxLength: 160, decoration: const InputDecoration(labelText: 'سطر تحت العنوان (اختياري)')),
              TextField(controller: cta, maxLength: 30, decoration: const InputDecoration(labelText: 'كلمة الزرار')),
              const SizedBox(height: 8),
              FilledButton(onPressed: () => Navigator.pop(sheet, true), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), child: const Text('انشر الإعلان')),
            ]),
          ),
        ),
      ),
    );
    if (ok != true || !mounted) return;
    if (photo == null) return _say('اختار صورة للإعلان.');
    if (title.text.trim().length < 2) return _say('اكتب عنوان للإعلان.');
    setState(() => _busy = true);
    try {
      await context.read<AdminRepository>().addHomepageAd(
            fileName: photo!.name.isEmpty ? 'ad.jpg' : photo!.name,
            bytes: await photo!.readAsBytes(),
            title: title.text.trim(),
            subtitle: sub.text.trim(),
            cta: cta.text.trim(),
          );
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
      appBar: navyAppBar(title: 'إعلانات الصفحة الرئيسية'),
      floatingActionButton: picking ? null : FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: _busy ? null : _add,
        icon: const Icon(LucideIcons.plus),
        label: Text(_busy ? 'بيترفع…' : 'إعلان جديد'),
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final items = snap.requireData;
          if (items.isEmpty) return const EmptyState(icon: Icons.campaign_outlined, title: 'مفيش إعلانات', body: 'اضغط «إعلان جديد» وحط صورة وعنوان.');
          final repo = context.read<AdminRepository>();
          int idOf(Map<String, dynamic> a) => (a['id'] as num).toInt();
          return withPickBar<Map<String, dynamic>>(
            items: items,
            idOf: idOf,
            onDone: _refresh,
            actions: [
              PickAction(label: 'تفعيل', icon: Icons.play_arrow_outlined, only: (a) => a['active'] != true, run: (a, _) => repo.setHomepageAdActive(idOf(a), true), done: 'اتفعّلوا'),
              PickAction(label: 'إيقاف', icon: Icons.pause_outlined, only: (a) => a['active'] == true, run: (a, _) => repo.setHomepageAdActive(idOf(a), false), done: 'اتوقفوا'),
              PickAction(label: 'حذف', icon: Icons.delete_outline, danger: true, run: (a, _) => repo.deleteHomepageAd(idOf(a)), done: 'اتحذفوا'),
            ],
            child: RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (context, i) {
                final a = items[i];
                final img = '${a['image'] ?? ''}';
                final title = a['title'] is Map ? '${(a['title'] as Map)['ar'] ?? ''}' : '';
                return Container(
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                  clipBehavior: Clip.antiAlias,
                  child: Column(children: [
                    AspectRatio(aspectRatio: 16 / 7, child: img.isEmpty ? Container(color: kSurface) : NetImage(url: resolveMediaUrl(img))),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(6, 4, 6, 4),
                      child: Row(children: [
                        pickBox(idOf(a)),
                        const SizedBox(width: 4),
                        Expanded(child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                        Switch(
                          value: a['active'] == true,
                          activeThumbColor: kOrange,
                          onChanged: (v) async {
                            try {
                              await context.read<AdminRepository>().setHomepageAdActive((a['id'] as num).toInt(), v);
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
                              await context.read<AdminRepository>().deleteHomepageAd((a['id'] as num).toInt());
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
            ),
          );
        },
      ),
    );
  }
}
