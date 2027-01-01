import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../config/app_config.dart';
import '../data/repository.dart';
import '../models/product.dart';
import '../screens/friend_vote_screen.dart';
import '../state/favorites.dart';
import '../theme.dart';
import '../util/format.dart';
import '../util/friends.dart';
import 'app_states.dart';
import 'net_image.dart';
import 'personal_shelves.dart' show viewedProducts;

Future<void> sharePoll(String token) => Share.share('رأيك يهمني: أنهي أحلى؟ اختار بدوسة واحدة 👇\n${AppConfig.apiBase}/vote/$token');

/// «رأي صحابي»: tap 2 to 4 pieces (this one, the favourites, what was just opened), then send one link.
Future<void> showPollSheet(BuildContext context, {ProductCard? seed}) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _PollSheet(seed: seed),
    );

class _PollSheet extends StatefulWidget {
  const _PollSheet({this.seed});

  final ProductCard? seed;

  @override
  State<_PollSheet> createState() => _PollSheetState();
}

class _PollSheetState extends State<_PollSheet> {
  late final List<int> _picked = [if (widget.seed != null) widget.seed!.id];
  List<ProductCard>? _items;
  final _name = TextEditingController();
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final favs = context.read<FavoritesState>().items;
    final viewed = await viewedProducts();
    final name = await FriendKeys.name();
    if (!mounted) return;
    final seen = <int>{};
    setState(() {
      _items = <ProductCard>[if (widget.seed != null) widget.seed!, ...favs, ...viewed].where((p) => seen.add(p.id)).take(30).toList();
      _name.text = name;
    });
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  void _tap(int id) => setState(() {
        if (!_picked.remove(id) && _picked.length < 4) _picked.add(id);
      });

  Future<void> _send() async {
    setState(() => _busy = true);
    final nav = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final repo = context.read<Repository>();
    try {
      await FriendKeys.saveName(_name.text);
      final made = await repo.createPoll(_picked, name: _name.text.trim());
      await FriendKeys.own(made.token, made.key);
      nav.pop();
      nav.push(MaterialPageRoute<void>(builder: (_) => FriendVoteScreen(token: made.token)));
      await sharePoll(made.token);
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .86),
      child: Padding(
        padding: EdgeInsets.fromLTRB(16, 20, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('خد رأي صحابك', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: kNavy)),
            const SizedBox(height: 4),
            const Text('اختار من 2 لـ 4 قطع، وصحابك يختاروا بدوسة واحدة من غير تسجيل.', style: TextStyle(color: kMuted, height: 1.6)),
            const SizedBox(height: 14),
            if (items == null)
              const SizedBox(height: 180, child: LoadingView())
            else if (items.length < 2)
              const Padding(padding: EdgeInsets.symmetric(vertical: 24), child: Text('احفظ بالقلب القطع اللي محتار بينها الأول، أو افتحها، وبعدين ارجع هنا تلاقيها.', style: TextStyle(height: 1.7, color: kNavy)))
            else ...[
              Flexible(
                child: GridView.builder(
                  shrinkWrap: true,
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 3, crossAxisSpacing: 10, mainAxisSpacing: 10, mainAxisExtent: 168 + 24 * MediaQuery.textScalerOf(context).scale(1)),
                  itemCount: items.length,
                  itemBuilder: (_, i) => _tile(items[i]),
                ),
              ),
              const SizedBox(height: 14),
              TextField(controller: _name, maxLength: 30, decoration: const InputDecoration(labelText: 'اسمك، يظهر لصحابك (اختياري)', counterText: '')),
            ],
            const SizedBox(height: 14),
            FilledButton(
              onPressed: _busy || _picked.length < 2 ? null : _send,
              child: Text(_busy ? 'ثانية واحدة…' : _picked.isEmpty ? 'اختار قطعتين' : _picked.length == 1 ? 'اختار قطعة كمان' : 'ابعت الـ ${_picked.length} لصحابك'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _tile(ProductCard p) {
    final on = _picked.contains(p.id);
    return Semantics(
      selected: on,
      button: true,
      child: Opacity(
        opacity: !on && _picked.length >= 4 ? .45 : 1,
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () => _tap(p.id),
          child: Container(
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), border: Border.all(color: on ? kOrange : kLine, width: 2)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      NetImage(url: p.image?.url(preferred: 'sm')),
                      if (on) const Positioned(top: 6, left: 6, child: CircleAvatar(radius: 13, backgroundColor: kOrange, child: Icon(Icons.check_rounded, size: 18, color: Colors.white))),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(8, 5, 8, 6),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(p.name.pick(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, height: 1.4)),
                      Text(formatEgp(p.price), maxLines: 1, style: const TextStyle(fontSize: 12.5, height: 1.4, fontWeight: FontWeight.w700, color: kNavy)),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
