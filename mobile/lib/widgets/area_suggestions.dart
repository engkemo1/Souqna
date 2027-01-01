import 'package:flutter/material.dart';

import '../theme.dart';
import '../util/egypt_areas.dart';
import '../util/format.dart';

/// Is this name on the courier's price list? [areas] is what `/marketplace/delivery-areas` returned.
bool isPricedArea(List<Map<String, dynamic>> areas, String name) {
  final k = areaKey(name);
  return k.isNotEmpty && areas.any((a) => areaKey((a['city'] ?? '').toString()) == k);
}

/// Does this row of the price list count in [governorate]? The names around Banha are stored without one ('*'). Banha's own neighbourhoods
/// (`banha`: «وسط البلد», «المحطة»…) have names every city has, so they count for Qalyubia only. Same rule as the server and the website.
bool areaCovers(Map<String, dynamic> area, String governorate) {
  final gov = (area['governorate'] ?? '').toString();
  if (gov.toLowerCase() == governorate.toLowerCase()) return true;
  return gov == '*' && (governorate == 'Qalyubia' || (governorate == 'Monufia' && area['banha'] != true));
}

/// May this typed name move the governorate to Qalyubia? Only a village or town of the price list: a shopper who chose Cairo and types
/// «كورنيش النيل» stays in Cairo. Same as `isBanhaVillage` on the website.
bool isBanhaVillage(List<Map<String, dynamic>> areas, String name) {
  final k = areaKey(name);
  return k.isNotEmpty && areas.any((a) => a['banha'] != true && areaKey((a['city'] ?? '').toString()) == k);
}

/// Tap-to-fill areas: the courier's priced areas first (with the fee), then other places in Egypt. Same list as the website.
class AreaSuggestions extends StatelessWidget {
  const AreaSuggestions({
    super.key,
    required this.typed,
    required this.governorate,
    required this.areas,
    required this.onPick,
  });

  final String typed;

  /// Governorate code chosen now.
  final String governorate;
  final List<Map<String, dynamic>> areas;

  /// [gov] is set when the place belongs to a known governorate.
  final void Function(String name, String? gov) onPick;

  @override
  Widget build(BuildContext context) {
    final text = typed.trim();
    final key = areaKey(text);
    final fits = govCodesOfArea(text)?.contains(governorate) ?? false;
    if (isPricedArea(areas, text) || fits) return const SizedBox.shrink(); // already a complete choice
    final zones = <String, num>{};
    final town = <String>{}; // inside Banha: said on the chip, so nobody from another town picks it by mistake
    for (final a in areas) {
      final name = (a['city'] ?? '').toString().trim();
      if (name.isEmpty || name == '*') continue;
      // Most priced areas are stored for "any governorate" ('*'); they all sit around Banha, so an empty field shows them for Qalyubia only.
      final gov = (a['governorate'] ?? '').toString();
      final here = gov.toLowerCase() == governorate.toLowerCase() || (gov == '*' && governorate == 'Qalyubia');
      if (text.isEmpty ? !here : !(areaCovers(a, governorate) && areaKey(name).contains(key))) continue;
      final fee = a['fee'];
      zones.putIfAbsent(name, () => fee is num ? fee : 0);
      if (a['banha'] == true && !name.contains('بنها')) town.add(name);
    }
    final zoneKeys = zones.keys.map(areaKey).toSet();
    final others = [
      for (final p in placesLike(text))
        if (!zoneKeys.contains(areaKey(p.name))) p,
    ];
    if (zones.isEmpty && others.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Wrap(
        spacing: 8,
        runSpacing: 6,
        children: [
          for (final z in zones.entries.take(8)) _chip([town.contains(z.key) ? '${z.key} (بنها)' : z.key, if (z.value > 0) formatEgp(z.value)].join(' · '), () => onPick(z.key, null)),
          for (final p in others) _chip('${p.name} (${govName(p.gov)})', () => onPick(p.name, p.gov)),
        ],
      ),
    );
  }

  Widget _chip(String label, VoidCallback onPressed) => ActionChip(
        label: Text(label, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: kNavy)),
        backgroundColor: kSurface,
        side: const BorderSide(color: kLine),
        visualDensity: VisualDensity.compact,
        onPressed: onPressed,
      );
}
