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

/// The store's stories (24-hour status): post a photo and/or a line of text, or remove one.
class OwnerStoriesScreen extends StatefulWidget {
  const OwnerStoriesScreen({super.key});

  @override
  State<OwnerStoriesScreen> createState() => _OwnerStoriesScreenState();
}

class _OwnerStoriesScreenState extends State<OwnerStoriesScreen> {
  late Future<Map<String, dynamic>> _future = context.read<Repository>().ownerStories();
  bool _busy = false;

  Future<void> _refresh() async {
    final next = context.read<Repository>().ownerStories();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  void _say(Object e) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));

  Future<void> _add() async {
    final caption = TextEditingController();
    XFile? photo;
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setS) => Padding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(sheet).viewInsets.bottom + 20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('ستوري جديد', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy)),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () async {
                final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
                if (x != null) setS(() => photo = x);
              },
              icon: const Icon(LucideIcons.image),
              label: Text(photo == null ? 'اختار صورة' : 'الصورة اتختارت ✓'),
            ),
            const SizedBox(height: 10),
            TextField(controller: caption, maxLength: 140, decoration: const InputDecoration(labelText: 'كلمتين على الستوري (اختياري)')),
            const SizedBox(height: 8),
            FilledButton(onPressed: () => Navigator.pop(sheet, true), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), child: const Text('انشر')),
          ]),
        ),
      ),
    );
    if (ok != true || !mounted) return;
    if (photo == null && caption.text.trim().isEmpty) return _say('اختار صورة أو اكتب كلمتين.');
    setState(() => _busy = true);
    final repo = context.read<Repository>();
    try {
      MapEntry<String, List<int>>? file;
      if (photo != null) file = MapEntry(photo!.name.isEmpty ? 'story.jpg' : photo!.name, await photo!.readAsBytes());
      await repo.addOwnerStory(caption: caption.text.trim(), photo: file);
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
      appBar: navyAppBar(title: 'الستوري'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: _busy ? null : _add,
        icon: const Icon(LucideIcons.plus),
        label: Text(_busy ? 'بيترفع…' : 'ستوري جديد'),
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final data = snap.requireData;
          if (data['allowed'] == false) return const EmptyState(icon: Icons.lock_outline, title: 'الستوري مش متاحة لمحلك', body: 'كلّم تويست لتفعيلها.');
          final items = (data['items'] is List ? data['items'] as List : const []).whereType<Map>().toList();
          if (items.isEmpty) return const EmptyState(icon: Icons.auto_awesome_outlined, title: 'مفيش ستوري', body: 'الستوري بتفضل 24 ساعة وبتظهر لعملاءك فوق الصفحة الرئيسية.');
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                final s = items[i];
                final url = MediaImage.fromJson(s['image'] ?? s['media'])?.url(preferred: 'sm');
                return Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                  child: Row(children: [
                    ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 56, height: 72, child: url == null ? Container(color: kSurface, child: const Icon(LucideIcons.type, color: kMuted)) : NetImage(url: url))),
                    const SizedBox(width: 12),
                    Expanded(child: Text(((s['caption'] ?? '').toString().isEmpty ? 'ستوري' : s['caption']).toString(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy))),
                    IconButton(
                      icon: const Icon(LucideIcons.trash2, size: 19, color: kSale),
                      onPressed: () async {
                        try {
                          await context.read<Repository>().deleteOwnerStory((s['id'] as num).toInt());
                          _refresh();
                        } catch (e) {
                          if (mounted) _say(e);
                        }
                      },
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
