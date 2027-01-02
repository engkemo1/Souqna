import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/repository.dart';
import '../models/bilingual.dart';
import '../models/media.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../util/journey.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/empty_state.dart';
import '../widgets/net_image.dart';
import '../widgets/page_hero.dart';
import 'store_screen.dart';
import 'stores_screen.dart';

String _far(num km) => km < 1 ? '${((km * 20).round() * 50).clamp(50, 950)} متر' : '$km كم';

/// «قريب منك»: pick your area and see the closest shops and who is open now.
class NearScreen extends StatefulWidget {
  const NearScreen({super.key});

  @override
  State<NearScreen> createState() => _NearScreenState();
}

class _NearScreenState extends State<NearScreen> {
  static const _key = 'near_area';
  List<Map<String, dynamic>> _areas = const [];
  Map<String, dynamic>? _area;
  List<Map<String, dynamic>>? _shops;
  Object? _error;
  bool _openOnly = false;

  @override
  void initState() {
    super.initState();
    Journey.page('/near', 'قريب منك');
    _start();
  }

  Future<void> _start() async {
    setState(() => _error = null);
    try {
      final repo = context.read<Repository>();
      final areas = (await repo.deliveryAreas()).where((a) => a['lat'] is num && a['lng'] is num).toList()..sort((a, b) => '${a['city']}'.compareTo('${b['city']}'));
      final saved = (await SharedPreferences.getInstance()).getString(_key);
      if (!mounted) return;
      final found = areas.where((a) => a['city'] == saved);
      setState(() {
        _areas = areas;
        _area = found.isEmpty ? null : found.first;
      });
      await _load();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  /// Nothing chosen yet: the shops of Banha, without distances.
  static const _home = <String, dynamic>{'lat': 30.46, 'lng': 31.18};

  Future<void> _load() async {
    final a = _area ?? _home;
    setState(() {
      _shops = null;
      _error = null;
    });
    try {
      final shops = await context.read<Repository>().nearStores(a['lat'] as num, a['lng'] as num);
      if (mounted && identical(_area ?? _home, a)) setState(() => _shops = shops);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _pick() async {
    final a = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _AreaSheet(areas: _areas),
    );
    if (a == null || !mounted) return;
    setState(() => _area = a);
    (await SharedPreferences.getInstance()).setString(_key, '${a['city']}').ignore();
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final all = _shops ?? const <Map<String, dynamic>>[];
    final shops = _openOnly ? all.where((s) => s['open'] == true).toList() : all;
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(title: const Text('قريب منك')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          const PageHero(title: 'محلات قريبة منك', sub: 'اختار منطقتك وشوف أقرب محل ليك، ومين فاتح دلوقتي.', art: 'st-location'),
          const SizedBox(height: 14),
          Material(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
            child: ListTile(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: const BorderSide(color: kLine)),
              onTap: _areas.isEmpty ? null : _pick,
              leading: const Icon(LucideIcons.mapPin, color: kOrange),
              title: Text(_area == null ? 'اختار منطقتك' : '${_area!['city']}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
              subtitle: Text(_area == null ? 'ونرتّب لك المحلات بالأقرب' : 'دوس عشان تغيّرها', style: const TextStyle(color: kMuted, fontSize: 12.5)),
              trailing: const Icon(LucideIcons.chevronDown, size: 18, color: kMuted),
            ),
          ),
          if (all.any((s) => s['open'] is bool)) SwitchListTile(contentPadding: const EdgeInsets.symmetric(horizontal: 4), value: _openOnly, onChanged: (v) => setState(() => _openOnly = v), title: const Text('المفتوح دلوقتي بس')),
          const SizedBox(height: 12),
          if (_error != null)
            ErrorView(message: errorText(_error), onRetry: _areas.isEmpty ? _start : _load)
          else if (_shops == null)
            const Padding(padding: EdgeInsets.all(40), child: LoadingView())
          else if (shops.isEmpty)
            EmptyState(
              icon: Icons.storefront_outlined,
              title: _openOnly ? 'مفيش محل مفتوح دلوقتي' : 'مفيش محلات محددة مكانها قريب منك لسه',
              body: 'كل محلات تويست بتوصّل لحد باب البيت.',
              actionLabel: 'شوف كل المحلات',
              onAction: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const StoresScreen())),
            )
          else
            for (final s in shops) _shop(s),
        ],
      ),
    );
  }

  Widget _shop(Map<String, dynamic> s) {
    final name = Bilingual.fromJson(s['name']).pick();
    final address = Bilingual.fromJson(s['address']).pick();
    final logo = MediaImage.fromJson(s['logo']);
    final open = s['open'];
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: Colors.white,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: const BorderSide(color: kLine)),
        child: InkWell(
          onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => StoreScreen(slug: '${s['slug']}', fallbackName: name))),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(14),
                  child: SizedBox(
                    width: 58,
                    height: 58,
                    child: logo != null ? NetImage.media(logo, fit: BoxFit.contain) : ColoredBox(color: kNavy, child: Center(child: Text(name.characters.take(1).toString(), style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w700)))),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                      Text(address.isEmpty ? '${s['productCount'] ?? 0} منتج' : address, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                      Text.rich(
                        TextSpan(children: [
                          if (_area != null) TextSpan(text: _far(s['km'] is num ? s['km'] as num : 0), style: const TextStyle(color: kOrangeInk)),
                          if (open is bool) TextSpan(text: '${_area != null ? '  ·  ' : ''}${open ? 'مفتوح دلوقتي' : 'مقفول دلوقتي'}', style: TextStyle(color: open ? kOk : kSale)),
                        ]),
                        style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                ),
                IconButton(tooltip: 'الطريق للمحل', onPressed: () => openAppLink(context, '${s['mapUrl']}', external: true), icon: const Icon(LucideIcons.navigation, color: kOrangeInk, size: 20)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _AreaSheet extends StatefulWidget {
  const _AreaSheet({required this.areas});

  final List<Map<String, dynamic>> areas;

  @override
  State<_AreaSheet> createState() => _AreaSheetState();
}

class _AreaSheetState extends State<_AreaSheet> {
  String _term = '';

  @override
  Widget build(BuildContext context) {
    final list = widget.areas.where((a) => '${a['city']}'.contains(_term)).toList();
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * .75,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 18, 16, 8),
            child: TextField(onChanged: (v) => setState(() => _term = v.trim()), decoration: const InputDecoration(hintText: 'اكتب اسم منطقتك', prefixIcon: Icon(Icons.search))),
          ),
          Expanded(
            child: ListView.builder(
              padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
              itemCount: list.length,
              itemBuilder: (_, i) => ListTile(title: Text('${list[i]['city']}'), onTap: () => Navigator.of(context).pop(list[i])),
            ),
          ),
        ],
      ),
    );
  }
}
