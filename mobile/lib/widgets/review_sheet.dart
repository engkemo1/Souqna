import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/tracking.dart';
import '../theme.dart';
import 'app_states.dart';

/// Stars + how the size fit + comment + up to 3 photos for one delivered item (the website's review form).
/// Returns true when the review was published.
/// The answer: null = closed without sending; else the thank-you coupon, or an empty map.
Future<Map<String, dynamic>?> showReviewSheet(BuildContext context, {required String token, required TrackedItem item}) async {
  final sent = await showModalBottomSheet<Map<String, dynamic>>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
    builder: (_) => _ReviewSheet(token: token, item: item),
  );
  return sent;
}

class _ReviewSheet extends StatefulWidget {
  const _ReviewSheet({required this.token, required this.item});

  final String token;
  final TrackedItem item;

  @override
  State<_ReviewSheet> createState() => _ReviewSheetState();
}

class _ReviewSheetState extends State<_ReviewSheet> {
  static const _maxPhotos = 3;
  static const _fits = <String, String>{'small': 'ضيق', 'true': 'مضبوط', 'large': 'واسع'};

  final _comment = TextEditingController();
  final _picker = ImagePicker();
  final List<Uint8List> _photos = [];
  int _rating = 0;
  String? _fit;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _addPhoto() async {
    try {
      final file = await _picker.pickImage(source: ImageSource.gallery, maxWidth: 1400, imageQuality: 82);
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (mounted && _photos.length < _maxPhotos) setState(() => _photos.add(bytes));
    } catch (_) {
      if (mounted) setState(() => _error = 'مقدرناش نفتح الصور. اتأكد من الإذن وحاول تاني.');
    }
  }

  Future<void> _send() async {
    final productId = widget.item.productId;
    if (productId == null) return;
    if (_rating == 0) {
      setState(() => _error = 'اختار عدد النجوم الأول.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final reward = await context.read<Repository>().submitReview(
            widget.token,
            productId: productId,
            rating: _rating,
            comment: _comment.text.trim(),
            fit: _fit,
            photos: _photos,
          );
      if (mounted) Navigator.of(context).pop(reward ?? <String, dynamic>{});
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
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('قيّم المنتج', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 4),
            Text(widget.item.name, style: const TextStyle(color: kMuted)),
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var n = 1; n <= 5; n++)
                  IconButton(
                    tooltip: '$n من 5',
                    onPressed: _busy ? null : () => setState(() => _rating = n),
                    icon: Icon(
                      n <= _rating ? Icons.star_rounded : Icons.star_outline_rounded,
                      size: 38,
                      color: n <= _rating ? const Color(0xFFF5A623) : kMuted,
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            const Text('المقاس كان عامل إزاي؟ (اختياري)', style: TextStyle(fontWeight: FontWeight.w600)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                for (final f in _fits.entries)
                  ChoiceChip(
                    label: Text(f.value),
                    selected: _fit == f.key,
                    onSelected: _busy ? null : (on) => setState(() => _fit = on ? f.key : null),
                  ),
              ],
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _comment,
              enabled: !_busy,
              minLines: 3,
              maxLines: 5,
              maxLength: 600,
              decoration: const InputDecoration(hintText: 'رأيك في الخامة والمقاس واللون (اختياري)'),
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (var i = 0; i < _photos.length; i++)
                  Stack(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: Image.memory(_photos[i], width: 76, height: 76, fit: BoxFit.cover),
                      ),
                      PositionedDirectional(
                        top: 2,
                        end: 2,
                        child: InkWell(
                          onTap: _busy ? null : () => setState(() => _photos.removeAt(i)),
                          child: const CircleAvatar(radius: 12, backgroundColor: Colors.black54, child: Icon(Icons.close, size: 15, color: Colors.white)),
                        ),
                      ),
                    ],
                  ),
                if (_photos.length < _maxPhotos)
                  OutlinedButton.icon(
                    onPressed: _busy ? null : _addPhoto,
                    icon: const Icon(Icons.add_a_photo_outlined, size: 18),
                    label: const Text('ضيف صورة'),
                  ),
              ],
            ),
            if (_error != null) ...[
              const SizedBox(height: 10),
              Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600)),
            ],
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _busy ? null : _send,
                child: Text(_busy ? 'بيتبعت…' : 'انشر التقييم'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
