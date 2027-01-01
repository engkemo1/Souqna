import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/repository.dart';
import '../models/growth.dart';
import '../models/product.dart';
import '../screens/invite_screen.dart';
import '../state/buyer.dart';
import '../theme.dart';
import '../util/format.dart';
import 'net_image.dart';
import 'product_tile.dart';
import 'section_header.dart';
import 'similar_shelf.dart';

const _recentKey = 'recent_products';

/// Remembers a product the shopper just looked at (newest first, 12 at most).
Future<void> rememberViewed(ProductCard c) async {
  final raw = c.raw;
  if (raw == null) return;
  final p = await SharedPreferences.getInstance();
  final list = p.getStringList(_recentKey) ?? <String>[];
  list.removeWhere((e) {
    try {
      return (jsonDecode(e) as Map)['id'] == raw['id'];
    } catch (_) {
      return true;
    }
  });
  list.insert(0, jsonEncode(raw));
  await p.setStringList(_recentKey, list.take(12).toList());
}

/// What the shopper opened last, newest first.
Future<List<ProductCard>> viewedProducts() => _viewed();

Future<List<ProductCard>> _viewed() async {
  final p = await SharedPreferences.getInstance();
  final recent = <ProductCard>[];
  for (final e in p.getStringList(_recentKey) ?? const <String>[]) {
    try {
      final c = ProductCard.tryFromJson(Map<String, dynamic>.from(jsonDecode(e) as Map));
      if (c != null) recent.add(c);
    } catch (_) {}
  }
  return recent;
}

/// «شوفتها قبل كده», near the top of the home page: small photos with the price, so a returning shopper picks up where they left off.
/// Read once when the page opens: it never pushes the page down while someone is using it.
class RecentlyViewed extends StatefulWidget {
  const RecentlyViewed({super.key});

  @override
  State<RecentlyViewed> createState() => _RecentlyViewedState();
}

class _RecentlyViewedState extends State<RecentlyViewed> {
  List<ProductCard> _items = const [];

  @override
  void initState() {
    super.initState();
    _viewed().then((v) {
      if (mounted) setState(() => _items = v);
    }).ignore();
  }

  @override
  Widget build(BuildContext context) {
    if (_items.length < 2) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SectionHeader(title: 'شوفتها قبل كده'),
        SizedBox(
          height: 120 + 30 * MediaQuery.textScalerOf(context).scale(1),
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: _items.length,
            separatorBuilder: (_, __) => const SizedBox(width: 10),
            itemBuilder: (context, i) {
              final p = _items[i];
              return Semantics(
                button: true,
                label: '${p.name.pick()}، ${formatEgp(p.price)}',
                excludeSemantics: true,
                onTap: () => openProduct(context, p),
                child: GestureDetector(
                  onTap: () => openProduct(context, p),
                  child: SizedBox(
                    width: 92,
                    child: Column(
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(14),
                          child: SizedBox(width: 92, height: 114, child: NetImage(url: p.image?.url(preferred: 'sm'))),
                        ),
                        const SizedBox(height: 5),
                        Text(formatEgp(p.price), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kNavy, fontSize: 13, fontWeight: FontWeight.w800)),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

Widget _shelf(BuildContext context, List<ProductCard> items) => SizedBox(
      height: productTileHeight(context, 150),
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        itemCount: items.length,
        separatorBuilder: (_, __) => const SizedBox(width: 12),
        itemBuilder: (context, i) => SizedBox(width: 150, child: ProductTile(product: items[i], onTap: () => openProduct(context, items[i]))),
      ),
    );

/// «اشتري تاني» (signed-in only), «يعجبك كمان» from what they looked at, and the invite-a-friend card.
class PersonalShelves extends StatefulWidget {
  const PersonalShelves({super.key});

  @override
  State<PersonalShelves> createState() => _PersonalShelvesState();
}

class _PersonalShelvesState extends State<PersonalShelves> {
  List<ProductCard> _recent = const [];
  List<ProductCard> _again = const [];
  ReferralConfig _invite = const ReferralConfig();

  @override
  void initState() {
    super.initState();
    _load();
    _loadInvite();
  }

  Future<void> _loadInvite() async {
    try {
      final cfg = await context.read<Repository>().referralConfig();
      if (mounted) setState(() => _invite = cfg);
    } catch (_) {
      // the card falls back to sharing the plain link
    }
  }

  Future<void> _load() async {
    final recent = await _viewed();
    if (mounted) setState(() => _recent = recent);
    if (!mounted || !context.read<BuyerState>().signedIn) return;
    try {
      final again = await context.read<Repository>().buyAgain();
      if (mounted) setState(() => _again = again);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final signed = context.watch<BuyerState>().signedIn;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (signed && _again.isNotEmpty) ...[const SectionHeader(title: 'اشتري تاني'), _shelf(context, _again)],
        if (_recent.isNotEmpty) SimilarShelf(title: 'يعجبك كمان', ids: [for (final p in _recent.take(6)) p.id]),
        _InviteCard(rewards: _invite.on),
      ],
    );
  }
}

class _InviteCard extends StatelessWidget {
  const _InviteCard({required this.rewards});

  /// The invite tool is on: the card opens the page with the shopper's own link, so the invite counts.
  final bool rewards;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 22, 16, 0),
      child: InkWell(
        borderRadius: BorderRadius.circular(22),
        onTap: rewards
            ? () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const InviteScreen()))
            : () => launchUrl(
                  Uri.parse('https://wa.me/?text=${Uri.encodeComponent('تعالى شوف تويست، سوق الموضة المصري: https://twistegy.com')}'),
                  mode: LaunchMode.externalApplication,
                ),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: [kNavy, Color(0xFF0B3C7A)]),
          ),
          child: Row(
            children: [
              Container(
                width: 50,
                height: 50,
                decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(16)),
                child: const Icon(LucideIcons.users, color: Colors.white),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('اعزم صاحبك على تويست', style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w900)),
                    const SizedBox(height: 2),
                    Text(rewards ? 'ابعت رابطك وخد مكافأتك' : 'ابعتله الرابط على واتساب', style: const TextStyle(color: Color(0xFFC2CAD6), fontSize: 12.5)),
                  ],
                ),
              ),
              const Icon(LucideIcons.chevronLeft, color: Colors.white, size: 20),
            ],
          ),
        ),
      ),
    );
  }
}
