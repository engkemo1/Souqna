import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../models/product.dart';
import '../theme.dart';

// Same tables as the website's SizeAdvisor.jsx
const _kids = [
  ['1-2', '80-92'],
  ['2-3', '92-98'],
  ['3-4', '98-104'],
  ['4-5', '104-110'],
  ['5-6', '110-116'],
  ['7-8', '122-128'],
  ['9-10', '134-140'],
  ['11-12', '146-152'],
  ['13-14', '158-164'],
];
const _body = [
  ['XS', '80-84', '60-64', '86-90'],
  ['S', '84-88', '64-68', '90-94'],
  ['M', '88-94', '68-74', '94-100'],
  ['L', '94-100', '74-80', '100-106'],
  ['XL', '100-108', '80-88', '106-114'],
  ['XXL', '108-116', '88-96', '114-122'],
];
final _noChart = RegExp(r'bag|hijab|scarf|accessor|abaya|jalab|shoe|footwear|sneaker|sandal|slipper|perfume|fragrance|beauty|makeup|care|jewel|watch|sunglass|bedding|home', caseSensitive: false);
final _letter = RegExp(r'^(X*S|M|X*L|\d?XL)$', caseSensitive: false);
final _age = RegExp(r'^\d{1,2}\s*([-–]\s*\d{1,2})?\s*Y$', caseSensitive: false);

/// Which table fits this product; null when there is no honest one (shoes, bags, trouser numbers…).
List<List<String>>? _tableFor(ProductDetail p, List<String> sizes) {
  if (_noChart.hasMatch(p.department)) return null;
  if (sizes.any((s) => _age.hasMatch(s.trim()))) return _kids;
  return sizes.any((s) => _letter.hasMatch(s.replaceAll(' ', ''))) ? _body : null;
}

/// «دليل المقاسات» next to the sizes. Shows nothing for a product the tables do not cover.
class SizeChartButton extends StatelessWidget {
  const SizeChartButton({super.key, required this.product, required this.sizes});

  final ProductDetail product;
  final List<String> sizes;

  @override
  Widget build(BuildContext context) {
    final table = _tableFor(product, sizes);
    if (table == null) return const SizedBox.shrink();
    return Align(
      alignment: AlignmentDirectional.centerStart,
      child: TextButton.icon(
        style: TextButton.styleFrom(foregroundColor: kOrangeInk, padding: EdgeInsets.zero),
        onPressed: () => showModalBottomSheet<void>(
          context: context,
          useSafeArea: true,
          isScrollControlled: true,
          backgroundColor: Colors.white,
          shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
          builder: (_) => _Chart(table: table),
        ),
        icon: const Icon(LucideIcons.ruler, size: 17),
        label: const Text('دليل المقاسات', style: TextStyle(fontWeight: FontWeight.w700)),
      ),
    );
  }
}

class _Chart extends StatelessWidget {
  const _Chart({required this.table});

  final List<List<String>> table;

  @override
  Widget build(BuildContext context) {
    final kids = identical(table, _kids);
    final head = kids ? const ['السن (سنة)', 'الطول (سم)'] : const ['المقاس', 'الصدر', 'الوسط', 'الأرداف'];
    Widget cell(String text, {bool bold = false, bool ltr = false}) => Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
          child: Text(text, textDirection: ltr ? TextDirection.ltr : null, textAlign: TextAlign.center, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500, fontSize: 13.5)),
        );
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('دليل المقاسات', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
          const SizedBox(height: 4),
          Text(kids ? 'المقاس حسب السن والطول' : 'المقاس حسب القياسات بالسنتيمتر', style: const TextStyle(color: kMuted)),
          const SizedBox(height: 14),
          Table(
            border: TableBorder.all(color: kLine, borderRadius: BorderRadius.circular(14)),
            children: [
              TableRow(decoration: const BoxDecoration(color: kSurface), children: [for (final h in head) cell(h, bold: true)]),
              for (final row in table) TableRow(children: [for (var i = 0; i < row.length; i++) cell(row[i], bold: i == 0, ltr: true)]),
            ],
          ),
          const SizedBox(height: 12),
          const Text('الجدول تقريبي، والمقاسات بتختلف شوية من براند للتاني. لو بين مقاسين خد الأكبر.', style: TextStyle(color: kMuted, fontSize: 13, height: 1.5)),
        ],
      ),
    );
  }
}
