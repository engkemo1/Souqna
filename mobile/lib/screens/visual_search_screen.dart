import 'dart:typed_data';

import 'package:flutter/material.dart';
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('بحث بصورة'), actions: const [CartButton()]),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: kNavy,
                borderRadius: BorderRadius.circular(18),
              ),
              child: Column(
                children: [
                  if (_photo != null)
                    ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: Image.memory(_photo!, height: 200, width: double.infinity, fit: BoxFit.cover),
                    )
                  else ...[
                    const Icon(Icons.image_search, color: kOrange, size: 54),
                    const SizedBox(height: 8),
                    const Text(
                      'صوّر أو اختار صورة لبس عجباك',
                      style: TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'هنلاقيلك أقرب منتجات من محلات بنها',
                      style: TextStyle(color: Color(0xFFC2CAD6), fontSize: 13),
                    ),
                  ],
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size.fromHeight(46)),
                          onPressed: _busy ? null : () => _pick(ImageSource.camera),
                          icon: const Icon(Icons.photo_camera_outlined),
                          label: const Text('كاميرا'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: Colors.white,
                            foregroundColor: kNavy,
                            minimumSize: const Size.fromHeight(46),
                          ),
                          onPressed: _busy ? null : () => _pick(ImageSource.gallery),
                          icon: const Icon(Icons.photo_library_outlined),
                          label: const Text('المعرض'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          if (_busy)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Column(
                children: [
                  CircularProgressIndicator(),
                  SizedBox(height: 12),
                  Text('بندوّر على منتجات شبه الصورة...', style: TextStyle(color: kMuted)),
                ],
              ),
            ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: kSale)),
            ),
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
        ],
      ),
    );
  }

  Widget _grid(List<ProductCard> items) {
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.symmetric(horizontal: 12),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        mainAxisSpacing: 14,
        crossAxisSpacing: 12,
        childAspectRatio: 0.52,
      ),
      itemCount: items.length,
      itemBuilder: (context, i) => ProductTile(
        product: items[i],
        onTap: () => openProduct(context, items[i]),
      ),
    );
  }
}
