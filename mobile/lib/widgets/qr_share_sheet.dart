import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';

import '../theme.dart';
import '../util/app_links.dart';

/// QR code for a store page, a product, or the whole platform: copy the link, share the link or the picture,
/// send it on WhatsApp, and print a ready sheet (poster for a store / the platform, price tags for a product).
/// [kind] is 'store', 'product' or 'platform'.
Future<void> showQrShare(
  BuildContext context, {
  required String kind,
  required String url,
  required String name,
  num? price,
  String storeName = '',
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    backgroundColor: Colors.white,
    builder: (_) => _QrSheet(kind: kind, url: url, name: name, price: price, storeName: storeName),
  );
}

class _QrSheet extends StatefulWidget {
  const _QrSheet({required this.kind, required this.url, required this.name, this.price, this.storeName = ''});

  final String kind;
  final String url;
  final String name;
  final num? price;
  final String storeName;

  @override
  State<_QrSheet> createState() => _QrSheetState();
}

class _QrSheetState extends State<_QrSheet> {
  final _boundary = GlobalKey();
  int _copies = 12;
  bool _busy = false;

  bool get _isProduct => widget.kind == 'product';

  String get _title => switch (widget.kind) {
        'product' => 'QR للمنتج',
        'platform' => 'QR لمنصة Twist',
        _ => 'QR لصفحة المحل',
      };

  String get _shareText => '${widget.name}\n${widget.url}';

  void _say(String s) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(s)));

  Future<Uint8List> _png() async {
    final b = _boundary.currentContext!.findRenderObject() as RenderRepaintBoundary;
    final img = await b.toImage(pixelRatio: 4);
    final data = await img.toByteData(format: ui.ImageByteFormat.png);
    return data!.buffer.asUint8List();
  }

  Future<void> _run(Future<void> Function() f) async {
    setState(() => _busy = true);
    try {
      await f();
    } catch (_) {
      if (mounted) _say('حصلت مشكلة. حاول تاني.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _copy() async {
    await Clipboard.setData(ClipboardData(text: widget.url));
    if (mounted) _say('اتنسخ اللينك');
  }

  Future<void> _shareLink() => _run(() async {
        await Share.share(_shareText, subject: widget.name);
      });

  Future<void> _shareImage() => _run(() async {
        final bytes = await _png();
        await Share.shareXFiles([XFile.fromData(bytes, mimeType: 'image/png', name: 'twist-qr.png')], text: _shareText);
      });

  Future<void> _print() => _run(() async {
        final bytes = await _png();
        final image = pw.MemoryImage(bytes);
        final doc = pw.Document();
        if (_isProduct) {
          doc.addPage(pw.MultiPage(
            pageFormat: PdfPageFormat.a4,
            margin: const pw.EdgeInsets.all(24),
            build: (_) => [
              pw.Wrap(spacing: 8, runSpacing: 8, children: [for (var i = 0; i < _copies; i++) pw.SizedBox(width: 160, child: pw.Image(image))]),
            ],
          ));
        } else {
          doc.addPage(pw.Page(
            pageFormat: PdfPageFormat.a4,
            margin: const pw.EdgeInsets.all(28),
            build: (_) => pw.Center(child: pw.Image(image, fit: pw.BoxFit.contain)),
          ));
        }
        await Printing.layoutPdf(name: 'twist-qr', onLayout: (_) async => doc.save());
      });

  Widget _card() {
    final qr = QrImageView(data: widget.url, version: QrVersions.auto, size: _isProduct ? 150 : 220, backgroundColor: Colors.white, errorCorrectionLevel: QrErrorCorrectLevel.M, padding: EdgeInsets.zero);
    return RepaintBoundary(
      key: _boundary,
      child: Container(
        width: _isProduct ? 230 : 300,
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(22), border: Border.all(color: kOrange, width: 3)),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          if (!_isProduct)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Text(widget.kind == 'platform' ? 'اتسوّق من Twist' : 'امسح وادخل على المحل', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
            ),
          if (_isProduct && widget.storeName.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(widget.storeName, style: const TextStyle(fontSize: 11.5, color: kMuted))),
          qr,
          const SizedBox(height: 10),
          Text(widget.name, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: kNavy)),
          if (_isProduct && widget.price != null) Text('${widget.price!.round()} ج.م', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kOrange)),
          const SizedBox(height: 4),
          Text(_isProduct ? 'امسح واطلب' : 'twistegy.com', style: const TextStyle(fontSize: 11.5, color: kMuted)),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(_title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
          const SizedBox(height: 12),
          _card(),
          const SizedBox(height: 8),
          Directionality(textDirection: TextDirection.ltr, child: SelectableText(widget.url, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, color: kMuted))),
          const SizedBox(height: 14),
          Wrap(spacing: 8, runSpacing: 8, alignment: WrapAlignment.center, children: [
            OutlinedButton.icon(onPressed: _copy, icon: const Icon(Icons.link, size: 18), label: const Text('انسخ اللينك')),
            OutlinedButton.icon(onPressed: _busy ? null : _shareLink, icon: const Icon(Icons.ios_share, size: 18), label: const Text('شارك اللينك')),
            OutlinedButton.icon(onPressed: _busy ? null : _shareImage, icon: const Icon(Icons.image_outlined, size: 18), label: const Text('شارك صورة الـ QR')),
            OutlinedButton.icon(onPressed: () => openAppLink(context, 'https://wa.me/?text=${Uri.encodeComponent(_shareText)}', external: true), icon: const Icon(Icons.chat_outlined, size: 18, color: kOk), label: const Text('واتساب')),
          ]),
          if (_isProduct) ...[
            const SizedBox(height: 12),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              const Text('عدد الملصقات في الورقة:'),
              const SizedBox(width: 8),
              for (final n in const [6, 12, 24])
                Padding(padding: const EdgeInsetsDirectional.only(end: 6), child: ChoiceChip(label: Text('$n'), selected: _copies == n, onSelected: (_) => setState(() => _copies = n))),
            ]),
          ],
          const SizedBox(height: 10),
          SizedBox(
            width: double.infinity,
            height: 48,
            child: FilledButton.icon(
              onPressed: _busy ? null : _print,
              icon: const Icon(Icons.print_outlined),
              label: Text(_isProduct ? 'اطبع ملصقات المنتج' : 'اطبع بوستر الـ QR'),
            ),
          ),
        ]),
      ),
    );
  }
}
