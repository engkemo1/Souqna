import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../theme.dart';
import '../util/format.dart';
import '../util/friends.dart';
import '../util/journey.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/net_image.dart';
import '../widgets/poll_sheet.dart';
import '../widgets/product_tile.dart';

/// «رأي صحابي»: the friend taps the one he likes; the one who asked watches the votes come in.
class FriendVoteScreen extends StatefulWidget {
  const FriendVoteScreen({super.key, required this.token});

  final String token;

  @override
  State<FriendVoteScreen> createState() => _FriendVoteScreenState();
}

class _FriendVoteScreenState extends State<FriendVoteScreen> {
  Map<String, dynamic>? _v;
  Object? _error;
  int _busy = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    Journey.page('/vote', 'رأي صحابي');
    _load();
    _timer = Timer.periodic(const Duration(seconds: 15), (_) => _load());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final repo = context.read<Repository>();
      final v = await repo.poll(widget.token, voter: await FriendKeys.voter(), ownerKey: await FriendKeys.ownerKey(widget.token));
      if (mounted) {
        setState(() {
          _v = v;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted && _v == null) setState(() => _error = e);
    }
  }

  Future<void> _vote(int id) async {
    if (_busy != 0 || _v?['mine'] == id) return;
    setState(() => _busy = id);
    final messenger = ScaffoldMessenger.of(context);
    try {
      final repo = context.read<Repository>();
      final v = await repo.votePoll(widget.token, voter: await FriendKeys.voter(), productId: id);
      if (mounted) setState(() => _v = v);
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
    if (mounted) setState(() => _busy = 0);
  }

  @override
  Widget build(BuildContext context) {
    final v = _v;
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(title: const Text('رأي صحابي')),
      body: v == null ? (_error != null ? ErrorView(message: errorText(_error), onRetry: _load) : const LoadingView()) : _page(v),
    );
  }

  Widget _page(Map<String, dynamic> v) {
    final products = (v['products'] is List ? v['products'] as List : const []).whereType<Map<String, dynamic>>().toList();
    final owner = v['owner'] == true;
    final open = v['open'] == true;
    final total = v['total'] is num ? (v['total'] as num).toInt() : 0;
    final shown = products.any((p) => p['votes'] is num);
    final top = products.fold<int>(0, (m, p) => p['votes'] is num && (p['votes'] as num) > m ? (p['votes'] as num).toInt() : m);
    final name = '${v['name'] ?? ''}';
    final question = '${v['question'] ?? ''}';
    final title = question.isNotEmpty ? question : owner ? 'رأي صحابك' : name.isNotEmpty ? 'رأيك يهم $name: أنهي أحلى؟' : 'أنهي أحلى؟';
    final hint = !open
        ? 'التصويت خلص · $total صوت'
        : owner
            ? (total > 0 ? '$total صوت لحد دلوقتي. الصفحة بتتحدّث لوحدها.' : 'ابعت اللينك لصحابك، وهتشوف رأيهم هنا.')
            : v['mine'] != null
                ? 'شكراً! صوتك وصل · $total صوت. تقدر تغيّره.'
                : 'دوس على اللي يعجبك. من غير تسجيل.';
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
        children: [
          Text(title, style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w700, color: kNavy, height: 1.4)),
          const SizedBox(height: 4),
          Text(hint, style: const TextStyle(color: kMuted, height: 1.6)),
          const SizedBox(height: 16),
          for (var i = 0; i < products.length; i += 2) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: _tile(products[i], canVote: open && !owner, owner: owner, shown: shown, top: top, total: total)),
                const SizedBox(width: 12),
                Expanded(child: i + 1 < products.length ? _tile(products[i + 1], canVote: open && !owner, owner: owner, shown: shown, top: top, total: total) : const SizedBox.shrink()),
              ],
            ),
            const SizedBox(height: 12),
          ],
          if (owner && open) FilledButton.icon(onPressed: () => sharePoll(widget.token), icon: const Icon(LucideIcons.share2, size: 18), label: const Text('ابعت اللينك لصحابك')),
        ],
      ),
    );
  }

  Widget _tile(Map<String, dynamic> raw, {required bool canVote, required bool owner, required bool shown, required int top, required int total}) {
    final p = ProductCard.fromJson(raw);
    final mine = _v?['mine'] == p.id;
    final votes = raw['votes'] is num ? (raw['votes'] as num).toInt() : 0;
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: mine ? kOrange : kLine, width: 2)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            onTap: canVote ? () => _vote(p.id) : () => openProduct(context, p),
            child: AspectRatio(
              aspectRatio: 3 / 4,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  NetImage(url: p.image?.url(preferred: 'md')),
                  if (mine) const Positioned(top: 8, left: 8, child: CircleAvatar(radius: 17, backgroundColor: kOrange, child: Icon(Icons.check_rounded, color: Colors.white))),
                  if (shown && top > 0 && votes == top)
                    Positioned(
                      top: 8,
                      right: 8,
                      child: DecoratedBox(
                        decoration: BoxDecoration(color: const Color(0xFFFBBF24), borderRadius: BorderRadius.circular(20)),
                        child: const Padding(padding: EdgeInsets.symmetric(horizontal: 10, vertical: 4), child: Text('الأكتر اختيارًا', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: kNavy))),
                      ),
                    ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(p.name.pick(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(height: 1.4, fontSize: 13.5)),
                Text(formatEgp(p.price), style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                if (shown) ...[
                  const SizedBox(height: 8),
                  LinearProgressIndicator(minHeight: 8, borderRadius: BorderRadius.circular(6), value: total == 0 ? 0 : votes / total, backgroundColor: kSurface, color: kOrange),
                  const SizedBox(height: 4),
                  Text('$votes صوت · ${total == 0 ? 0 : (votes * 100 / total).round()}%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                ],
                if (canVote) ...[
                  const SizedBox(height: 8),
                  FilledButton(
                    onPressed: mine || _busy != 0 ? null : () => _vote(p.id),
                    child: FittedBox(child: Text(_busy == p.id ? 'ثانية…' : mine ? 'ده اختيارك' : 'ده أحلى')),
                  ),
                ],
                TextButton(onPressed: () => openProduct(context, p), child: Text(owner ? 'اطلبها' : 'شوف القطعة')),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
