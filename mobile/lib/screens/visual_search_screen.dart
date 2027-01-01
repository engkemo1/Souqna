import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../data/repository.dart';
import '../models/product.dart';
import '../models/visual.dart';
import '../theme.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/photo_crop.dart';
import '../widgets/product_tile.dart';
import '../widgets/section_header.dart';
import 'sourcing_screen.dart';

/// What went wrong with a photo search and what to do about it (same words as the website).
String visualErrorText(Object error) {
  const own = <String, String>{
    'photo_unreadable': 'الصورة دي نوعها مش بيتفتح عندنا. خد لها سكرين شوت وارفع السكرين شوت.',
    'visual_provider_unavailable': 'فيه ضغط على البحث بالصورة دلوقتي. استنى ثواني ودوس «دوّر تاني».',
    'visual_quota': 'خلصت عمليات البحث بالصورة المجانية النهاردة. جرّب بكرة.',
    'visual_disabled': 'البحث بالصورة متوقف دلوقتي.',
    'file_too_large': 'الصورة حجمها كبير. جرّب صورة أصغر.',
  };
  if (error is ApiException && own.containsKey(error.code)) return own[error.code]!;
  return errorText(error);
}

/// «قطعة واحدة», «قطعتين», «5 قطع», «14 قطعة».
String piecesText(int n) => n == 1 ? 'قطعة واحدة' : n == 2 ? 'قطعتين' : n <= 10 ? '$n قطع' : '$n قطعة';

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
  String _name = 'photo.jpg';
  Rect? _box; // the marked part of the photo (null = all of it)
  int _tab = 0; // which detected piece is open
  int _run = 0; // only the newest search may answer

  @override
  void initState() {
    super.initState();
    context.read<Repository>().warmVisualSearch();
    final start = widget.startWith;
    if (start != null) WidgetsBinding.instance.addPostFrameCallback((_) => _pick(start));
  }

  Future<void> _pick(ImageSource source) async {
    try {
      final file = await _picker.pickImage(source: source, maxWidth: 1280, maxHeight: 1600, imageQuality: 85);
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (!mounted) return;
      _name = file.name.isEmpty ? 'photo.jpg' : file.name;
      setState(() {
        _photo = bytes;
        _box = null;
      });
      await _search();
    } catch (_) {
      // the camera / gallery itself failed (usually a refused permission)
      if (mounted) setState(() => _error = 'ماقدرناش نفتح الصور. اسمح للتطبيق بالكاميرا والصور من إعدادات الموبايل وجرّب تاني.');
    }
  }

  Future<void> _search() async {
    final photo = _photo;
    if (photo == null) return;
    final run = ++_run;
    final repo = context.read<Repository>();
    setState(() {
      _busy = true;
      _error = null;
      _result = null;
      _tab = 0;
    });
    Future<VisualResult> send() => repo.visualSearch(photo, _name, box: _box == null ? '' : cropParam(_box!));
    try {
      VisualResult result;
      try {
        result = await send();
      } on ApiException catch (e) {
        // the server restarting or a blip in the signal: one quiet second try before the shopper sees an error
        if (e.code == 'timeout' || e.code == 'visual_disabled' || !const {0, 502, 503, 504}.contains(e.statusCode)) rethrow;
        await Future<void>.delayed(const Duration(milliseconds: 1500));
        result = await send();
      }
      if (!mounted || run != _run) return;
      setState(() {
        _result = result;
        _busy = false;
      });
    } catch (e) {
      if (!mounted || run != _run) return;
      setState(() {
        _busy = false;
        _error = visualErrorText(e);
      });
    }
  }

  Future<void> _mark() async {
    final photo = _photo;
    if (photo == null || _busy) return;
    final box = await Navigator.of(context).push<Rect>(MaterialPageRoute<Rect>(fullscreenDialog: true, builder: (_) => PhotoCropScreen(photo: photo, initial: _box)));
    if (box == null || !mounted) return;
    _box = box;
    await _search();
  }

  void _wholePhoto() {
    _box = null;
    _search();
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
                  child: Image.memory(_photo!, height: 230, width: double.infinity, fit: BoxFit.contain),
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
            const Text.rich(
              TextSpan(text: 'شفت لبس عجبك؟ ', children: [TextSpan(text: 'البسه زيه', style: TextStyle(color: Color(0xFFFF8A3D)))]),
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800, height: 1.4),
            ),
            const SizedBox(height: 4),
            const Text(
              'ارفع صورته، ونوريك أقرب قطع ليه في المحلات اللي حواليك بأسعارها.',
              textAlign: TextAlign.center,
              style: TextStyle(color: Color(0xFFDCE5F2), fontSize: 14, height: 1.6),
            ),
          ],
          const SizedBox(height: 12),
          Row(
            children: [
              // the photo is usually a screenshot already on the phone, so the gallery comes first (as on the website)
              _bigButton(Icons.photo_library_rounded, _photo == null ? 'اختار الصورة' : 'صورة تانية', _busy ? null : () => _pick(ImageSource.gallery), primary: true),
              const SizedBox(width: 10),
              _bigButton(Icons.photo_camera_rounded, 'صوّر دلوقتي', _busy ? null : () => _pick(ImageSource.camera), primary: false),
            ],
          ),
          if (_photo != null && !_busy) ...[
            const SizedBox(height: 10),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Color(0x66FFFFFF)), minimumSize: const Size.fromHeight(50)),
              onPressed: _mark,
              icon: const Icon(Icons.crop_rounded, size: 20),
              label: Text(_box == null ? 'حدّد القطعة اللي عايزها' : 'غيّر الجزء المحدّد'),
            ),
            if (_box != null)
              TextButton(
                style: TextButton.styleFrom(foregroundColor: const Color(0xFFDCE5F2)),
                onPressed: _wholePhoto,
                child: const Text('ارجع للصورة كلها'),
              ),
          ],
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
              child: Column(
                children: [
                  Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600, height: 1.6)),
                  if (_photo != null) ...[
                    const SizedBox(height: 10),
                    FilledButton(onPressed: _search, child: const Text('دوّر تاني')),
                  ],
                ],
              ),
            ),
          if (_result != null) ..._results(_result!),
          if (idle || (_result != null && _result!.noMatch))
            FutureBuilder<List<ProductCard>>(
              future: _ideas,
              builder: (context, snap) {
                final items = snap.data ?? const <ProductCard>[];
                if (items.isEmpty) return const SizedBox.shrink();
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const SizedBox(height: 4),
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
          if (idle) _steps(),
        ],
      ),
    );
  }

  List<Widget> _results(VisualResult result) {
    final matched = result.matched;
    final current = matched.isEmpty ? null : matched[_tab.clamp(0, matched.length - 1)];
    final similar = result.similarFor(current);
    return [
      if (matched.length > 1)
        SizedBox(
          height: 62,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
            itemCount: matched.length,
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (context, i) => ChoiceChip(
              label: Text('${matched[i].label} (${matched[i].items.length})'),
              selected: identical(matched[i], current),
              onSelected: (_) => setState(() => _tab = i),
            ),
          ),
        ),
      if (current != null) ...[
        SectionHeader(title: 'لقينا ${piecesText(current.items.length)} شبه صورتك'),
        _grid(current.items),
      ],
      if (similar.isNotEmpty) ...[
        SectionHeader(title: current == null ? 'مش نفسها، بس أقرب حاجات عندنا' : 'قريب منها'),
        _grid(similar),
      ],
      if (current == null) _notFound(hasSimilar: similar.isNotEmpty),
    ];
  }

  /// Nothing matched: the shopper can ask us to find it, and the photo goes along so it is not chosen twice.
  Widget _notFound({required bool hasSimilar}) {
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 22, 16, 0),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
      child: Column(
        children: [
          Text(hasSimilar ? 'عايز نفس القطعة بالظبط؟' : 'مالقيناش حاجة شبهها دلوقتي', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 16)),
          const SizedBox(height: 6),
          const Text('ابعتلنا صورتها ونوفرهالك ونعاينها قبل ما تستلمها.', textAlign: TextAlign.center, style: TextStyle(color: kMuted, height: 1.6)),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => SourcingScreen(title: 'قطعة زي اللي في الصورة', photo: _photo))),
            child: const Text('نوفرهالك'),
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
