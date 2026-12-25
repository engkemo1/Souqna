import 'package:flutter/material.dart';

import '../models/media.dart';
import '../theme.dart';
import '../util/color_name.dart';
import 'net_image.dart';

/// Common clothing colours offered as one-tap choices.
const colorPresets = <(String, String)>[
  ('#111111', 'أسود'), ('#FFFFFF', 'أبيض'), ('#F5F5DC', 'أوف وايت'), ('#D8C3A5', 'بيج'), ('#C19A6B', 'جملي'), ('#A0714F', 'هافان'), ('#6B4423', 'بني'), ('#808080', 'رمادي'),
  ('#1F2A44', 'كحلي'), ('#2980B9', 'أزرق'), ('#A7C7E7', 'لبني'), ('#4A6FA5', 'جينز'), ('#1F5F6B', 'بترولي'), ('#2E7D32', 'أخضر'), ('#556B2F', 'زيتي'), ('#A8D8C0', 'مينت'),
  ('#C0392B', 'أحمر'), ('#6D1A36', 'نبيتي'), ('#F4A6C0', 'بينك'), ('#E8A0BF', 'روز'), ('#8E6BBF', 'بنفسجي'), ('#F1C40F', 'أصفر'), ('#E67E22', 'برتقالي'), ('#D4AF37', 'ذهبي'), ('#C0C0C0', 'فضي'),
];

bool sameHex(String? a, String? b) => (a ?? '').toUpperCase() == (b ?? '').toUpperCase();

Color hexColor(String? hex) {
  final s = (hex ?? '').replaceFirst('#', '');
  return RegExp(r'^[0-9a-fA-F]{6}$').hasMatch(s) ? Color(int.parse('FF$s', radix: 16)) : kLine;
}

/// One colour of a product.
class ProductColor {
  const ProductColor(this.hex, this.name);

  final String hex;
  final String name;

  static List<ProductColor> listFrom(Object? json) => [
        for (final c in (json is List ? json : const []).whereType<Map>())
          if ('${c['hex'] ?? ''}'.isNotEmpty) ProductColor('${c['hex']}', '${c['name_ar'] ?? ''}'.isNotEmpty ? '${c['name_ar']}' : colorNameOf('${c['hex']}')),
      ];
}

/// Small round swatch with a thin edge, so white and beige still show on a white card.
class ColorSwatchDot extends StatelessWidget {
  const ColorSwatchDot(this.hex, {super.key, this.size = 13});

  final String? hex;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(color: hexColor(hex), shape: BoxShape.circle, border: Border.all(color: const Color(0x33000000))),
      );
}

/// A product in a list: its colours by name and its other photos, so nobody has to open it to know what it has.
class LookStrip extends StatelessWidget {
  const LookStrip({super.key, required this.colors, required this.photos, this.photoCount = 0, this.maxColors = 3, this.maxPhotos = 4});

  final List<ProductColor> colors;

  /// Main photo first; it is already on the row, so only the others show here.
  final List<MediaImage> photos;
  final int photoCount;
  final int maxColors;
  final int maxPhotos;

  @override
  Widget build(BuildContext context) {
    final rest = photos.skip(1).take(maxPhotos).toList();
    if (colors.isEmpty && rest.isEmpty) return const SizedBox.shrink();
    final more = photoCount - rest.length - 1;
    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: Wrap(spacing: 8, runSpacing: 5, crossAxisAlignment: WrapCrossAlignment.center, children: [
        if (rest.isNotEmpty)
          Row(mainAxisSize: MainAxisSize.min, children: [
            for (final m in rest)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 3),
                child: ClipRRect(borderRadius: BorderRadius.circular(6), child: SizedBox(width: 26, height: 30, child: NetImage(url: m.url(preferred: 'thumb')))),
              ),
            if (more > 0) Text('+$more', style: const TextStyle(color: kMuted, fontSize: 11, fontWeight: FontWeight.w700)),
          ]),
        for (final c in colors.take(maxColors))
          Row(mainAxisSize: MainAxisSize.min, children: [
            ColorSwatchDot(c.hex),
            const SizedBox(width: 4),
            Text(c.name, style: const TextStyle(color: kMuted, fontSize: 11.5)),
          ]),
        if (colors.length > maxColors) Text('+${colors.length - maxColors}', style: const TextStyle(color: kMuted, fontSize: 11, fontWeight: FontWeight.w700)),
      ]),
    );
  }
}

/// The product's colours as chips. Tapping one opens its photo; a colour with no photo says so.
class ColorChips extends StatelessWidget {
  const ColorChips({super.key, required this.colors, required this.hasPhoto, required this.onTap, this.selected});

  final List<ProductColor> colors;
  final bool Function(ProductColor c) hasPhoto;
  final void Function(ProductColor c) onTap;
  final String? selected;

  @override
  Widget build(BuildContext context) => Wrap(spacing: 8, runSpacing: 8, children: [
        for (final c in colors)
          InkWell(
            borderRadius: BorderRadius.circular(20),
            onTap: hasPhoto(c) ? () => onTap(c) : null,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
              decoration: BoxDecoration(
                color: sameHex(selected, c.hex) ? const Color(0xFFFFF1E8) : Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: sameHex(selected, c.hex) ? kOrange : kLine),
              ),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                ColorSwatchDot(c.hex, size: 16),
                const SizedBox(width: 6),
                Text(c.name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: kNavy)),
                if (!hasPhoto(c)) const Text(' · من غير صورة', style: TextStyle(color: kOrangeInk, fontSize: 11.5)),
              ]),
            ),
          ),
      ]);
}

/// Every photo in a row; a dot marks the colour each one shows. The open one has a frame.
class PhotoStrip extends StatelessWidget {
  const PhotoStrip({super.key, required this.photos, required this.at, required this.onTap});

  final List<MediaImage> photos;
  final int at;
  final void Function(int i) onTap;

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 66,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          itemCount: photos.length,
          separatorBuilder: (_, __) => const SizedBox(width: 8),
          itemBuilder: (_, i) => GestureDetector(
            onTap: () => onTap(i),
            child: Container(
              width: 52,
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: i == at ? kOrange : kLine, width: i == at ? 2 : 1)),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: Stack(children: [
                  Positioned.fill(child: NetImage(url: photos[i].url(preferred: 'thumb'))),
                  if (photos[i].colorHex != null) PositionedDirectional(bottom: 3, end: 3, child: ColorSwatchDot(photos[i].colorHex, size: 14)),
                ]),
              ),
            ),
          ),
        ),
      );
}

/// Pick a colour: one tap on a common one, or a code and a name. Returns null when closed.
Future<ProductColor?> pickProductColor(BuildContext context, {ProductColor? current, List<ProductColor> taken = const []}) =>
    showModalBottomSheet<ProductColor>(context: context, isScrollControlled: true, showDragHandle: true, builder: (_) => _ColorSheet(current: current, taken: taken));

class _ColorSheet extends StatefulWidget {
  const _ColorSheet({this.current, required this.taken});

  final ProductColor? current;
  final List<ProductColor> taken;

  @override
  State<_ColorSheet> createState() => _ColorSheetState();
}

class _ColorSheetState extends State<_ColorSheet> {
  late final _name = TextEditingController(text: widget.current?.name ?? '');
  late final _hex = TextEditingController(text: widget.current?.hex ?? '');

  @override
  void dispose() {
    _name.dispose();
    _hex.dispose();
    super.dispose();
  }

  bool _used(String hex) => widget.taken.any((c) => sameHex(c.hex, hex)) && !sameHex(widget.current?.hex, hex);

  @override
  Widget build(BuildContext context) {
    final editing = widget.current != null;
    var code = _hex.text.trim().toUpperCase();
    if (code.isNotEmpty && !code.startsWith('#')) code = '#$code';
    // a colour saved by name only keeps its name as its code
    final valid = RegExp(r'^#[0-9A-F]{6}$').hasMatch(code) || (editing && _hex.text.trim() == widget.current!.hex);
    final value = editing && _hex.text.trim() == widget.current!.hex ? widget.current!.hex : code;
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(editing ? 'عدّل اللون' : 'اختار اللون', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
          const SizedBox(height: 12),
          Wrap(spacing: 6, runSpacing: 10, children: [
            for (final p in colorPresets)
              Opacity(
                opacity: _used(p.$1) ? 0.3 : 1,
                child: InkWell(
                  borderRadius: BorderRadius.circular(12),
                  onTap: _used(p.$1) ? null : () => Navigator.pop(context, ProductColor(p.$1, p.$2)),
                  child: SizedBox(
                    width: 58,
                    child: Column(children: [
                      ColorSwatchDot(p.$1, size: 36),
                      const SizedBox(height: 4),
                      Text(p.$2, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5)),
                    ]),
                  ),
                ),
              ),
          ]),
          const Divider(height: 28),
          Text(editing ? 'أو غيّر الاسم والدرجة' : 'لون تاني؟ اكتب اسمه ودرجته', style: const TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 8),
          TextField(controller: _name, maxLength: 40, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'اسم اللون', counterText: '')),
          const SizedBox(height: 10),
          TextField(
            controller: _hex,
            maxLength: 30,
            textDirection: TextDirection.ltr,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(labelText: 'كود الدرجة، مثال #8B5A3C', counterText: '', prefixIcon: Padding(padding: const EdgeInsets.all(12), child: ColorSwatchDot(value, size: 20))),
          ),
          if (valid && _used(value)) const Padding(padding: EdgeInsets.only(top: 6), child: Text('الدرجة دي موجودة في المنتج.', style: TextStyle(color: kSale, fontSize: 12.5))),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: valid && !_used(value) && _name.text.trim().isNotEmpty ? () => Navigator.pop(context, ProductColor(value, _name.text.trim())) : null,
            child: Text(editing ? 'تمام' : 'ضيف اللون'),
          ),
        ]),
      ),
    );
  }
}
