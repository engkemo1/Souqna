import 'dart:typed_data';

import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../models/visual.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/product_tile.dart';
import '../widgets/section_header.dart';

/// "بحث بصورة": take or pick a photo, get similar products from every shop.
class VisualSearchScreen extends StatefulWidget {
  const VisualSearchScreen({super.key, this.startWith});

  /// Open the camera or the gallery right away.
  final ImageSource? startWith;

  @override
  State<VisualSearchScreen> createState() => _VisualSearchScreenState();
}

class _VisualSearchScreenState extends State<VisualSearchScreen> {
  final _picker = ImagePicker();
  Uint8List? _photo;
  bool _busy = false;
  String? _error;
  VisualResult? _result;

  @override
  void initState() {
    super.initState();
    final start = widget.startWith;
    if (start != null) WidgetsBinding.instance.addPostFrameCallback((_) => _pick(start));
  }

  Future<void> _pick(ImageSource source) async {
    try {
      final file = await _picker.pickImage(source: source, maxWidth: 1280, imageQuality: 85);
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (!mounted) return;
      setState(() {
        _photo = bytes;
        _result = null;
        _error = null;
        _busy = true;
      });
      final name = file.name.isEmpty ? 'photo.jpg' : file.name;
      final result = await context.read<Repository>().visualSearch(bytes, name);
      if (!mounted) return;
      setState(() {
        _result = result;
        _busy = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = errorText(e);
      });
    }
  }

  late final Future<List<ProductCard>> _ideas = _loadIdeas();

  /// Products to browse while nothing was searched yet, so the page is never empty.
  Future<List<ProductCard>> _loadIdeas() async {
    try {
      final home = await context.read<Repository>().marketHome();
      final shelves = home.shelves.where((s) => s.items.isNotEmpty).toList();
      return shelves.isEmpty ? const <ProductCard>[] : shelves.first.items.take(8).toList();
    } catch (_) {
      return const <ProductCard>[];
    }
  }

  Widget _bigButton(IconData icon, String label, VoidCallback? onTap, {required bool primary}) {
    return Expanded(
      child: FilledButton.icon(
        style: FilledButton.styleFrom(
          backgroundColor: primary ? kOrange : Colors.white,
          foregroundColor: primary ? Colors.white : kNavy,
          minimumSize: const Size.fromHeight(52),
        ),
        onPressed: onTap,
        icon: Icon(icon, size: 20),
        label: Text(label),
      ),
    );
  }

  Widget _hero() {
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 8, 16, 0),
      padding: const EdgeInsets.fromLTRB(18, 18, 18, 16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(26),
        gradient: const LinearGradient(colors: [Color(0xFF051F47), Color(0xFF08306B), Color(0xFF0C3985)], begin: Alignment.bottomRight, end: Alignment.topLeft),
      ),
      child: Column(
        children: [
          if (_photo != null)
            Stack(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(18),
                  child: Image.memory(_photo!, height: 230, width: double.infinity, fit: BoxFit.cover),
                ),
                if (_busy)
                  Positioned.fill(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(18),
                      child: Container(
                        color: const Color(0x99031E3F),
                        alignment: Alignment.center,
                        child: const Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            CircularProgressIndicator(color: kOrange),
                            SizedBox(height: 12),
                            Text('بنحلّل الصورة وبندوّر...', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            )
          else ...[
            Image.asset('assets/brand/photo-scan.webp', width: 230),
            const SizedBox(height: 6),
            const Text.rich(
              TextSpan(text: 'شفت لبس عجبك؟ ', children: [TextSpan(text: 'البسه زيه', style: TextStyle(color: Color(0xFFFF8A3D)))]),
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white, fontSize: 23, fontWeight: FontWeight.w800, height: 1.4),
            ),
            const SizedBox(height: 4),
            const Text(
              'ارفع صورته، ونوريك أقرب قطع ليه في محلات بنها بأسعارها.',
              textAlign: TextAlign.center,
              style: TextStyle(color: Color(0xFFDCE5F2), fontSize: 14, height: 1.6),
            ),
          ],
          const SizedBox(height: 16),
          Row(
            children: [
              // the photo is usually a screenshot already on the phone, so the gallery comes first (as on the website)
              _bigButton(Icons.photo_library_rounded, _photo == null ? 'اختار الصورة' : 'صورة تانية', _busy ? null : () => _pick(ImageSource.gallery), primary: true),
              const SizedBox(width: 10),
              _bigButton(Icons.photo_camera_rounded, 'صوّر دلوقتي', _busy ? null : () => _pick(ImageSource.camera), primary: false),
            ],
          ),
        ],
      ),
    );
  }

  Widget _steps() {
    const steps = <(String, String, String)>[
      ('1', 'صوّر أو اختار صورة', 'لبس شفته في الشارع أو على النت'),
      ('2', 'بنحلّلها', 'بنعرف النوع واللون والستايل'),
      ('3', 'بنعرضلك الأقرب', 'منتجات متاحة من محلات حقيقية'),
    ];
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 16, 16, 0),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('إزاي بيشتغل؟', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 16)),
          const SizedBox(height: 10),
          for (final st in steps)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                children: [
                  Container(
                    width: 30,
                    height: 30,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(color: Color(0xFFFFF0E4), shape: BoxShape.circle),
                    child: Text(st.$1, style: const TextStyle(color: Color(0xFFB03A00), fontWeight: FontWeight.w800)),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(st.$2, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                        Text(st.$3, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          const Divider(height: 24),
          const Text('نصايح لنتيجة أدق', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
          const SizedBox(height: 8),
          const Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _Tip('قطعة واحدة في الصورة'),
              _Tip('إضاءة كويسة'),
              _Tip('خلفية بسيطة'),
              _Tip('الصورة قريبة وواضحة'),
            ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final idle = _photo == null && !_busy;
    return Scaffold(
      appBar: brandAppBar(title: const Text('بحث بصورة'), actions: const [CartButton()]),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 28),
        children: [
          _hero(),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600)),
            ),
          if (idle) _steps(),
          if (_result != null && _result!.noMatch)
            const Padding(
              padding: EdgeInsets.all(24),
              child: EmptyView(
                message: 'ملقيناش منتجات شبه الصورة دي دلوقتي.\nجرّب صورة تانية أوضح.',
                icon: Icons.search_off,
              ),
            ),
          if (_result != null)
            for (final g in _result!.groups) ...[
              SectionHeader(title: g.label),
              _grid(g.items),
              if (g.similar.isNotEmpty) ...[
                const SectionHeader(title: 'قريب منها'),
                _grid(g.similar),
              ],
            ],
          if (idle || (_result != null && _result!.noMatch))
            FutureBuilder<List<ProductCard>>(
              future: _ideas,
              builder: (context, snap) {
                final items = snap.data ?? const <ProductCard>[];
                if (items.isEmpty) return const SizedBox.shrink();
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const SizedBox(height: 8),
                    const SectionHeader(title: 'أو تصفّح الأكثر طلباً'),
                    SizedBox(
                      height: productTileHeight(context, 156),
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        itemCount: items.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 12),
                        itemBuilder: (context, i) => SizedBox(width: 156, child: ProductTile(product: items[i], onTap: () => openProduct(context, items[i]))),
                      ),
                    ),
                  ],
                );
              },
            ),
        ],
      ),
    );
  }

  Widget _grid(List<ProductCard> items) {
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.symmetric(horizontal: 12),
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        mainAxisSpacing: 14,
        crossAxisSpacing: 12,
        mainAxisExtent: productTileHeight(context, (MediaQuery.sizeOf(context).width - 36) / 2),
      ),
      itemCount: items.length,
      itemBuilder: (context, i) => ProductTile(
        product: items[i],
        onTap: () => openProduct(context, items[i]),
      ),
    );
  }
}

class _Tip extends StatelessWidget {
  const _Tip(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(20)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.check_circle_rounded, size: 15, color: kOk),
          const SizedBox(width: 5),
          Text(text, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: kNavy)),
        ],
      ),
    );
  }
}
