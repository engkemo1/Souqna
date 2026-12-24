import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import 'package:share_plus/share_plus.dart';

import '../models/owner.dart';
import '../theme.dart';
import '../util/format.dart';

/// Packing slip for an order: preview, print or share as an image (so the courier or the packer has it on paper).
Future<void> showOrderSlip(BuildContext context, OwnerOrderDetail order, {required String storeName}) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (_) => _OrderSlipSheet(order: order, storeName: storeName),
    );

class _OrderSlipSheet extends StatefulWidget {
  const _OrderSlipSheet({required this.order, required this.storeName});
  final OwnerOrderDetail order;
  final String storeName;

  @override
  State<_OrderSlipSheet> createState() => _OrderSlipSheetState();
}

class _OrderSlipSheetState extends State<_OrderSlipSheet> {
  final _key = GlobalKey();
  bool _busy = false;

  Future<Uint8List> _png() async {
    final b = _key.currentContext!.findRenderObject() as RenderRepaintBoundary;
    final img = await b.toImage(pixelRatio: 3);
    final data = await img.toByteData(format: ui.ImageByteFormat.png);
    return data!.buffer.asUint8List();
  }

  Future<void> _run(Future<void> Function() f) async {
    setState(() => _busy = true);
    try {
      await f();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _share() => _run(() async => Share.shareXFiles([XFile.fromData(await _png(), mimeType: 'image/png', name: 'order-${widget.order.number}.png')], text: 'طلب ${widget.order.number}'));

  Future<void> _print() => _run(() async {
        final image = pw.MemoryImage(await _png());
        final doc = pw.Document();
        doc.addPage(pw.Page(pageFormat: PdfPageFormat.a5, margin: const pw.EdgeInsets.all(16), build: (_) => pw.Align(alignment: pw.Alignment.topCenter, child: pw.Image(image, fit: pw.BoxFit.fitWidth))));
        await Printing.layoutPdf(name: 'order-${widget.order.number}', format: PdfPageFormat.a5, onLayout: (_) async => doc.save());
      });

  @override
  Widget build(BuildContext context) {
    final o = widget.order;
    final addr = [o.address, o.city, o.governorate].where((e) => e != null && e.trim().isNotEmpty).join('، ');
    final shipping = o.shipping ?? 0;
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Flexible(
            child: SingleChildScrollView(
              child: RepaintBoundary(
                key: _key,
                child: Container(
                  color: Colors.white,
                  padding: const EdgeInsets.all(16),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Row(children: [
                      Expanded(child: Text(widget.storeName, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: kNavy))),
                      Text('#${o.number}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: kOrange)),
                    ]),
                    const SizedBox(height: 2),
                    Text(formatDateTime(o.createdAt), style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    const Divider(height: 22, thickness: 1.2, color: kNavy),
                    Text(o.customerName, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
                    if ((o.phone ?? '').isNotEmpty) Text(o.phone!, textDirection: TextDirection.ltr, textAlign: TextAlign.start, style: const TextStyle(fontWeight: FontWeight.w700)),
                    if (addr.isNotEmpty) Text(addr, style: const TextStyle(height: 1.5)),
                    const Divider(height: 22),
                    for (final i in o.items)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Container(width: 30, alignment: Alignment.center, padding: const EdgeInsets.symmetric(vertical: 2), decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(8)), child: Text('${i.qty}×', style: const TextStyle(fontWeight: FontWeight.w900))),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(i.name.pick(), style: const TextStyle(fontWeight: FontWeight.w700, height: 1.3)),
                              if ((i.color ?? '').isNotEmpty || (i.size ?? '').isNotEmpty) Text([if ((i.color ?? '').isNotEmpty) i.color!, if ((i.size ?? '').isNotEmpty) 'مقاس ${i.size}'].join(' · '), style: const TextStyle(color: kMuted, fontSize: 12)),
                            ]),
                          ),
                          Text(formatEgp(i.price * i.qty), style: const TextStyle(fontWeight: FontWeight.w700)),
                        ]),
                      ),
                    const Divider(height: 22),
                    _line('المجموع', formatEgp(o.subtotal ?? o.total)),
                    if ((o.discount ?? 0) > 0) _line('الخصم', '-${formatEgp(o.discount!)}'),
                    _line('الشحن', shipping > 0 ? formatEgp(shipping) : 'مجاني'),
                    const SizedBox(height: 4),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(12)),
                      child: Row(children: [
                        const Text('المطلوب من العميل', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                        const Spacer(),
                        Text(formatEgp(o.total), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 17)),
                      ]),
                    ),
                    const SizedBox(height: 6),
                    Text('الدفع: ${(o.payment ?? '').isEmpty ? 'عند الاستلام' : o.payment}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    if ((o.notes ?? '').isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('ملاحظات: ${o.notes}', style: const TextStyle(fontWeight: FontWeight.w700))),
                  ]),
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),
          Row(children: [
            Expanded(child: FilledButton.icon(onPressed: _busy ? null : _print, icon: const Icon(Icons.print_rounded, size: 19), label: const Text('طباعة'))),
            const SizedBox(width: 10),
            Expanded(child: OutlinedButton.icon(onPressed: _busy ? null : _share, icon: const Icon(Icons.ios_share_rounded, size: 19), label: const Text('مشاركة صورة'))),
          ]),
        ]),
      ),
    );
  }

  Widget _line(String a, String b) => Padding(padding: const EdgeInsets.symmetric(vertical: 2), child: Row(children: [Text(a, style: const TextStyle(color: kMuted)), const Spacer(), Text(b, style: const TextStyle(fontWeight: FontWeight.w700))]));
}
