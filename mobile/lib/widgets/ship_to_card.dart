import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../config/contact.dart';
import '../data/repository.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../util/egypt_areas.dart';
import '../util/format.dart';

const _key = 'ship_to';
const _other = '\u0000other';

/// The place chosen on the product page or in the basket; the checkout starts from it. Kept on this phone only. Same as the website's `shipTo.js`.
Future<({String gov, String city})?> readShipTo() async {
  try {
    final j = jsonDecode((await SharedPreferences.getInstance()).getString(_key) ?? 'null');
    if (j is! Map) return null;
    final gov = govCodeOf('${j['gov'] ?? ''}');
    return gov == null ? null : (gov: gov, city: '${j['city'] ?? ''}');
  } catch (_) {
    return null;
  }
}

/// The place chosen after the last order, when it is not the place of that order ([gov], [city]): the checkout has to open on it, with the
/// basket's price, and without the street of the old address. null = nothing newer. Same as `newerShipTo` on the website.
Future<({String gov, String city})?> newerShipTo(String? gov, String city) async {
  final at = await readShipTo();
  if (at == null || !await _isDated()) return null;
  return placeDiffers(at, gov, city) ? at : null;
}

/// Is [at] another place than [gov] + [city]? An empty area in the same governorate says nothing new.
bool placeDiffers(({String gov, String city}) at, String? gov, String city) => at.gov != gov || (at.city.trim().isNotEmpty && at.city.trim() != city.trim());

/// Choices saved by older versions of the app carry no date and may be older than the last order: they never replace its address.
Future<bool> _isDated() async {
  try {
    final j = jsonDecode((await SharedPreferences.getInstance()).getString(_key) ?? 'null');
    return j is Map && j['t'] is num;
  } catch (_) {
    return false;
  }
}

Future<void> saveShipTo(String gov, String city) async {
  try {
    await (await SharedPreferences.getInstance()).setString(_key, jsonEncode({'gov': gov, 'city': city, 't': DateTime.now().millisecondsSinceEpoch}));
  } catch (_) {
    // only a convenience
  }
}

/// Shown where a place has no fixed delivery price: we do reach you, you risk nothing, and we cancel if the price does not suit you.
/// No price and no time are promised here. The same words as the website's `ShipByPhone.jsx`.
class ShipByPhoneNote extends StatelessWidget {
  const ShipByPhoneNote({super.key, required this.place});

  final String place;

  /// «الجيزة» → «للجيزة», «طنطا» → «لـطنطا».
  static String _to(String place) => place.startsWith('ال') ? 'لل${place.substring(2)}' : 'لـ$place';

  @override
  Widget build(BuildContext context) {
    const ink = Color(0xFF0B4A2B);
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
      decoration: BoxDecoration(color: const Color(0xFFEAF7EF), borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('أيوه، بنوصّل ${place.isEmpty ? 'لمكانك' : _to(place)}', style: const TextStyle(color: ink, fontWeight: FontWeight.w800, fontSize: 14)),
          const SizedBox(height: 4),
          const Text('أكّد طلبك دلوقتي ومش هتدفع حاجة. هنكلمك بسعر الشحن قبل ما نبعته، ولو مش مناسب ليك نلغيه من غير أي مصاريف.', style: TextStyle(color: ink, fontSize: 13, height: 1.6)),
          TextButton.icon(
            style: TextButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: ink),
            onPressed: () => openAppLink(context, Contact.whatsappLink('أهلاً تويست، عاوز أعرف سعر الشحن${place.isEmpty ? '' : ' ${_to(place)}'} قبل ما أطلب.'), external: true),
            icon: const Icon(Icons.chat_outlined, size: 17),
            label: const Text('عاوز تعرف السعر الأول؟ اسألنا واتساب', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
          ),
        ],
      ),
    );
  }
}

/// «التوصيل لحد عندك»: the governorate (and the area around Banha) and the delivery price at once, before the checkout.
/// [stores] = the basket's lines, priced by the server exactly as the checkout does; null = one product, priced from the list.
class ShipToCard extends StatefulWidget {
  const ShipToCard({super.key, this.stores, this.onFee});

  final List<Map<String, dynamic>>? stores;

  /// The fee now shown: null while unknown or when the team confirms it by phone.
  final ValueChanged<num?>? onFee;

  @override
  State<ShipToCard> createState() => _ShipToCardState();
}

class _ShipToCardState extends State<ShipToCard> {
  ({List<Map<String, dynamic>> areas, Map<String, num> governorates})? _prices;
  String _gov = '';
  String _city = ''; // a listed area
  bool _elsewhere = false; // «منطقة تانية»
  bool _loading = false;
  bool _known = false; // an answer is on the screen
  bool _failed = false; // no answer after several tries
  num? _fee;
  int _seq = 0;

  @override
  void initState() {
    super.initState();
    _start();
  }

  @override
  void didUpdateWidget(ShipToCard old) {
    super.didUpdateWidget(old);
    if (jsonEncode(old.stores) == jsonEncode(widget.stores)) return;
    // after this frame: the answer makes the basket rebuild too, which is not allowed while it is being built
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _price();
    });
  }

  Future<void> _start() async {
    final repo = context.read<Repository>();
    final saved = context.read<SavedState>().customer;
    try {
      final prices = await repo.deliveryPrices();
      final at = await readShipTo();
      if (!mounted) return;
      setState(() {
        _prices = prices;
        final gov = at?.gov ?? (saved != null && saved.city.trim().isNotEmpty ? govCodeOf(saved.governorate) : null);
        if (gov != null) {
          _gov = gov;
          final city = (at?.city ?? saved?.city ?? '').trim();
          _city = _areas.any((a) => a.$1 == city) ? city : '';
          _elsewhere = _city.isEmpty && city.isNotEmpty;
        }
      });
      await _price();
    } catch (_) {
      // without the price list the card stays hidden; the checkout still works
    }
  }

  /// Name, price, and whether it is a neighbourhood inside Banha itself.
  List<(String, num, bool)> get _areas {
    final out = <String, (num, bool)>{};
    for (final a in _prices?.areas ?? const <Map<String, dynamic>>[]) {
      final name = '${a['city'] ?? ''}'.trim();
      final gov = '${a['governorate'] ?? ''}';
      final fee = a['fee'];
      if (name.isEmpty || name == '*' || fee is! num || (gov != '*' && gov != 'Qalyubia')) continue;
      out.putIfAbsent(name, () => (fee, a['banha'] == true && !name.contains('بنها')));
    }
    final list = [for (final e in out.entries) (e.key, e.value.$1, e.value.$2)];
    // cheapest first: Banha's own neighbourhoods cost less than the general «بنها» price, which is for a neighbourhood that is not named
    list.sort((a, b) => a.$2 == b.$2 ? a.$1.compareTo(b.$1) : a.$2.compareTo(b.$2));
    return list;
  }

  bool get _ready => _gov.isNotEmpty && (_gov != 'Qalyubia' || _elsewhere || _city.isNotEmpty);

  Future<void> _price() async {
    final seq = ++_seq;
    if (!_ready) {
      setState(() {
        _known = false;
        _loading = false;
        _failed = false;
        _fee = null;
      });
      widget.onFee?.call(null);
      return;
    }
    final stores = widget.stores;
    num? fee;
    if (stores == null) {
      for (final a in _areas) {
        if (_gov == 'Qalyubia' && a.$1 == _city) fee = a.$2;
      }
      fee ??= _prices?.governorates[_gov];
    } else {
      setState(() {
        _loading = true;
        _failed = false;
      });
      try {
        final r = await context.read<Repository>().marketDeliveryFee(governorate: _gov, city: _city.isNotEmpty ? _city : govName(_gov), stores: stores);
        fee = r.pending ? null : r.fee;
      } catch (_) {
        if (mounted && seq == _seq) {
          setState(() {
            _loading = false;
            _known = false;
            _failed = true;
          });
          widget.onFee?.call(null); // never leave an old price in the basket's total
        }
        return;
      }
    }
    if (!mounted || seq != _seq) return;
    setState(() {
      _loading = false;
      _known = true;
      _fee = fee;
    });
    widget.onFee?.call(fee);
  }

  void _pick({required String gov, String city = '', bool elsewhere = false}) {
    setState(() {
      _gov = gov;
      _city = city;
      _elsewhere = elsewhere;
      _known = false;
    });
    widget.onFee?.call(null); // the total drops the other place's price until the new one arrives
    saveShipTo(gov, city);
    _price();
  }

  @override
  Widget build(BuildContext context) {
    if (_prices == null) return const SizedBox.shrink();
    final fee = _fee;
    final areas = _areas;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(LucideIcons.truck, size: 19, color: kOrange),
              const SizedBox(width: 8),
              const Expanded(child: Text('التوصيل لحد عندك', style: TextStyle(color: kNavy, fontWeight: FontWeight.w800, fontSize: 15))),
              if (_loading)
                const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
              else if (_known && fee != null)
                Text(fee == 0 ? 'مجاني' : formatEgp(fee), style: TextStyle(color: fee == 0 ? kOk : kNavy, fontWeight: FontWeight.w800, fontSize: 15.5)),
            ],
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            key: ValueKey('gov-$_gov'),
            initialValue: _gov.isEmpty ? null : _gov,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'المحافظة', isDense: true),
            items: [for (final g in kGovernorates) DropdownMenuItem(value: g.$1, child: Text(g.$2))],
            onChanged: (v) {
              if (v != null) _pick(gov: v);
            },
          ),
          if (_gov == 'Qalyubia') ...[
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              key: ValueKey('area-$_city-$_elsewhere'),
              initialValue: _elsewhere ? _other : (_city.isEmpty ? null : _city),
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'المنطقة', isDense: true),
              items: [
                for (final a in areas) DropdownMenuItem(value: a.$1, child: Text(a.$1 == 'بنها' ? 'بنها، حي تاني' : (a.$3 ? '${a.$1} (بنها)' : a.$1))),
                const DropdownMenuItem(value: _other, child: Text('منطقة تانية')),
              ],
              onChanged: (v) {
                if (v != null) _pick(gov: 'Qalyubia', city: v == _other ? '' : v, elsewhere: v == _other);
              },
            ),
          ],
          const SizedBox(height: 8),
          if (_ready && _failed)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(onPressed: _price, child: const Text('مقدرناش نجيب السعر. جرّب تاني')),
            )
          else if (_ready && _known && fee == null)
            ShipByPhoneNote(place: _city.isNotEmpty ? _city : govName(_gov))
          else
            Text(
              !_ready
                  ? (areas.isEmpty ? 'اختار مكانك وشوف السعر.' : 'اختار مكانك وشوف السعر. جوه بنها من ${formatEgp(areas.first.$2)}.')
                  : !_known
                      ? 'بنحسب السعر…'
                      : fee == 0
                          ? 'مفيش مصاريف توصيل على طلبك.'
                          : 'الشحن بيتدفع مرة واحدة: زوّد من نفس المحل والسعر زي ما هو.',
              style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.5),
            ),
        ],
      ),
    );
  }
}
