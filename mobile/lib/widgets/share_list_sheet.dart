import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../config/app_config.dart';
import '../data/repository.dart';
import '../state/favorites.dart';
import '../theme.dart';
import '../util/friends.dart';
import 'app_states.dart';

const _titles = ['قايمتي', 'هدومي للعيد', 'لعيد ميلادي', 'لخطوبتي', 'لفرحي'];

/// «قايمتي»: the favourites behind one link. Whoever opens it can buy from it.
Future<void> showShareListSheet(BuildContext context) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => const _ShareListSheet(),
    );

class _ShareListSheet extends StatefulWidget {
  const _ShareListSheet();

  @override
  State<_ShareListSheet> createState() => _ShareListSheetState();
}

class _ShareListSheetState extends State<_ShareListSheet> {
  String _title = _titles.first;
  final _name = TextEditingController();
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    FriendKeys.name().then((v) {
      if (mounted && _name.text.isEmpty) _name.text = v;
    });
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _busy = true);
    final nav = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final repo = context.read<Repository>();
    final ids = context.read<FavoritesState>().items.map((p) => p.id).take(100).toList();
    try {
      await FriendKeys.saveName(_name.text);
      final token = await repo.saveMyList(ids, title: _title, name: _name.text.trim());
      nav.pop();
      await Share.share('$_title: دي الحاجات اللي عاجباني على تويست 👇\n${AppConfig.apiBase}/list/$token');
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('ابعت قايمتك', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: kNavy)),
            const SizedBox(height: 4),
            const Text('لينك واحد فيه كل اللي حفظته. اللي يفتحه يقدر يشتريلك منه.', style: TextStyle(color: kMuted, height: 1.6)),
            const SizedBox(height: 14),
            Wrap(spacing: 8, runSpacing: 4, children: [for (final t in _titles) ChoiceChip(label: Text(t), selected: _title == t, onSelected: (_) => setState(() => _title = t))]),
            const SizedBox(height: 14),
            TextField(controller: _name, maxLength: 30, decoration: const InputDecoration(labelText: 'اسمك (اختياري)', counterText: '')),
            const SizedBox(height: 10),
            const Text('لو غيّرت المفضلة بعدين، ابعت القايمة تاني ونفس اللينك هيتحدّث.', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.6)),
            const SizedBox(height: 16),
            FilledButton(onPressed: _busy ? null : _send, child: Text(_busy ? 'ثانية واحدة…' : 'ابعت اللينك')),
          ],
        ),
      );
}
