import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../data/repository.dart';
import '../models/bilingual.dart';
import '../models/media.dart';
import '../theme.dart';
import '../util/color_name.dart';
import '../util/size_label.dart';
import 'app_states.dart';
import 'order_item_photo.dart';

const _reasons = <String, String>{'size': 'المقاس مش مظبوط', 'defect': 'فيها عيب', 'wrong': 'غير اللي طلبته', 'changed': 'غيّرت رأيي'};
const _status = <String, (String, Color)>{
  'new': ('بنراجعه', Color(0xFF8A5A00)),
  'approved': ('اتوافق عليه', kOk),
  'rejected': ('متوافقش عليه', kSale),
  'done': ('خلص', kOk),
  'cancelled': ('اتلغى', kMuted),
};
const _days = ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];

String _choice(Object? size, Object? color) => [
      if ('${size ?? ''}'.isNotEmpty) sizeLabel('$size'),
      if ('${color ?? ''}'.isNotEmpty) '$color'.startsWith('#') ? colorNameOf('$color') : '$color',
    ].where((s) => s.isNotEmpty).join(' · ');

List<Map<String, dynamic>> _maps(Object? v) => v is List ? v.whereType<Map<String, dynamic>>().toList() : const [];

/// «عايز تبدّل أو ترجّع؟» on a delivered order. The server decides which pieces can still be asked about and for which reasons.
class ReturnCard extends StatefulWidget {
  const ReturnCard({super.key, required this.token});

  final String token;

  @override
  State<ReturnCard> createState() => _ReturnCardState();
}

class _ReturnCardState extends State<ReturnCard> {
  Map<String, dynamic>? _data;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await context.read<Repository>().orderReturns(widget.token);
      if (mounted) setState(() => _data = d);
    } catch (_) {
      // the order page works without it
    }
  }

  Future<void> _ask(List<Map<String, dynamic>> items) async {
    final answer = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _ReturnSheet(token: widget.token, items: items),
    );
    if (answer == null || !mounted) return;
    setState(() => _data = answer);
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('طلبك وصلنا، وهنرد عليك قريب')));
  }

  Future<void> _withdraw(int id) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final d = await context.read<Repository>().cancelReturn(widget.token, id);
      if (mounted) setState(() => _data = d);
    } catch (e) {
      messenger.showSnackBar(const SnackBar(content: Text('الطلب اترد عليه خلاص. كلمنا واتساب.')));
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    if (data == null) return const SizedBox.shrink();
    final items = _maps(data['items']);
    final requests = _maps(data['requests']);
    if (items.isEmpty && requests.isEmpty) return const SizedBox.shrink();
    DateTime? last;
    for (final i in items) {
      final u = DateTime.tryParse('${i['until'] ?? ''}')?.toLocal();
      if (u != null && (last == null || u.isAfter(last))) last = u;
    }
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(LucideIcons.refreshCw, size: 18, color: kOrange),
              SizedBox(width: 8),
              Expanded(child: Text('عايز تبدّل أو ترجّع؟', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
            ],
          ),
          for (final r in requests) _request(r),
          if (items.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              '${last == null ? '' : 'تقدر تطلب لحد ${_days[last.weekday - 1]} ${last.day}/${last.month}. '}القطعة لازم تكون بحالتها ومن غير استخدام.',
              style: const TextStyle(color: kMuted, height: 1.5, fontSize: 13),
            ),
            const SizedBox(height: 10),
            OutlinedButton(onPressed: () => _ask(items), child: const Text('اطلب استبدال أو استرجاع')),
          ],
        ],
      ),
    );
  }

  Widget _request(Map<String, dynamic> r) {
    final state = _status['${r['status']}'] ?? ('${r['status']}', kMuted);
    final open = r['status'] == 'new' || r['status'] == 'approved';
    final answer = '${r['answer'] ?? ''}';
    final names = _maps(r['items']).map((i) {
      final want = '${i['want'] ?? ''}'.split(' · ').map((w) => w.startsWith('#') ? colorNameOf(w) : (w.isEmpty ? '' : sizeLabel(w))).where((w) => w.isNotEmpty).join(' · ');
      return '${Bilingual.fromJson(i['name']).pick()}${want.isEmpty ? '' : ' ← $want'}';
    }).join('، ');
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(state.$1, style: TextStyle(color: state.$2, fontWeight: FontWeight.w800, fontSize: 13)),
          const SizedBox(height: 4),
          Text('${r['kind'] == 'exchange' ? 'استبدال' : 'استرجاع'}: $names', style: const TextStyle(fontWeight: FontWeight.w600, color: kNavy, height: 1.5)),
          if (open) Text(r['shipBy'] == 'shop' ? 'الشحن علينا.' : 'مصاريف الشحن عليك.', style: const TextStyle(color: kMuted, fontSize: 13)),
          if (answer.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(answer, style: const TextStyle(height: 1.5))),
          if (r['status'] == 'new' && r['id'] is num)
            TextButton(
              onPressed: () => _withdraw((r['id'] as num).toInt()),
              style: TextButton.styleFrom(foregroundColor: kMuted, padding: EdgeInsets.zero),
              child: const Text('الغي الطلب ده'),
            ),
        ],
      ),
    );
  }
}

class _Pick {
  int qty = 1;
  int? want;
}

class _ReturnSheet extends StatefulWidget {
  const _ReturnSheet({required this.token, required this.items});

  final String token;
  final List<Map<String, dynamic>> items;

  @override
  State<_ReturnSheet> createState() => _ReturnSheetState();
}

class _ReturnSheetState extends State<_ReturnSheet> {
  String _kind = 'exchange';
  String? _reason;
  final _picked = <int, _Pick>{};
  final _note = TextEditingController();
  final _photos = <Uint8List>[];
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  static int _id(Map<String, dynamic> i) => (i['itemId'] as num).toInt();

  static List<String> _reasonsOf(Map<String, dynamic> i) => i['reasons'] is List ? (i['reasons'] as List).map((e) => '$e').toList() : const [];

  List<Map<String, dynamic>> get _open => widget.items.where((i) => i['itemId'] is num && (_reason == null || _reasonsOf(i).contains(_reason))).toList();

  Future<void> _addPhoto() async {
    try {
      final file = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1400, imageQuality: 82);
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (mounted && _photos.length < 3) setState(() => _photos.add(bytes));
    } catch (_) {
      if (mounted) setState(() => _error = 'مقدرناش نفتح الصور. اتأكد من الإذن وحاول تاني.');
    }
  }

  Future<void> _send() async {
    final reason = _reason;
    final items = [
      for (final i in _open)
        if (_picked[_id(i)] != null)
          {
            'itemId': _id(i),
            'qty': _picked[_id(i)]!.qty,
            if (_kind == 'exchange' && _picked[_id(i)]!.want != null) 'wantVariantId': _picked[_id(i)]!.want,
          },
    ];
    final problem = reason == null
        ? 'اختار السبب.'
        : items.isEmpty
            ? 'اختار القطعة.'
            : reason == 'defect' && _photos.isEmpty && _note.text.trim().isEmpty
                ? 'صوّر العيب أو اكتبه عشان نحلها أسرع.'
                : null;
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final d = await context.read<Repository>().askReturn(widget.token, kind: _kind, reason: reason!, note: _note.text.trim(), itemsJson: jsonEncode(items), photos: _photos);
      if (mounted) Navigator.of(context).pop(d);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = switch (e) {
          ApiException(code: 'want_sold_out') => 'المقاس ده خلص، اختار غيره.',
          ApiException(code: 'return_closed') => 'القطعة دي مدتها خلصت أو عليها طلب مفتوح.',
          _ => errorText(e),
        };
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final fault = _reason == 'defect' || _reason == 'wrong';
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('استبدال أو استرجاع', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              children: [
                for (final k in const [('exchange', 'أبدّلها'), ('return', 'أرجّعها')])
                  ChoiceChip(label: Text(k.$2), selected: _kind == k.$1, onSelected: _busy ? null : (_) => setState(() => _kind = k.$1)),
              ],
            ),
            const SizedBox(height: 14),
            const Text('السبب', style: TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final r in _reasons.entries)
                  if (widget.items.any((i) => _reasonsOf(i).contains(r.key)))
                    ChoiceChip(label: Text(r.value), selected: _reason == r.key, onSelected: _busy ? null : (_) => setState(() => _reason = r.key)),
              ],
            ),
            const SizedBox(height: 14),
            const Text('القطعة', style: TextStyle(fontWeight: FontWeight.w700)),
            for (final i in _open) _item(i),
            const SizedBox(height: 12),
            TextField(
              controller: _note,
              enabled: !_busy,
              minLines: 2,
              maxLines: 4,
              maxLength: 600,
              decoration: InputDecoration(hintText: _reason == 'defect' ? 'إيه العيب؟' : 'حابب تقول حاجة؟ (اختياري)'),
            ),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (var k = 0; k < _photos.length; k++)
                  GestureDetector(
                    onTap: _busy ? null : () => setState(() => _photos.removeAt(k)),
                    child: Stack(
                      children: [
                        ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(_photos[k], width: 72, height: 72, fit: BoxFit.cover)),
                        const PositionedDirectional(top: 3, end: 3, child: CircleAvatar(radius: 11, backgroundColor: Colors.black54, child: Icon(Icons.close, size: 14, color: Colors.white))),
                      ],
                    ),
                  ),
                if (_photos.length < 3) OutlinedButton.icon(onPressed: _busy ? null : _addPhoto, icon: const Icon(Icons.add_a_photo_outlined, size: 18), label: const Text('ضيف صورة')),
              ],
            ),
            if (_reason != null) ...[
              const SizedBox(height: 14),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(12)),
                child: Text(fault ? 'الشحن علينا في الحالة دي.' : 'مصاريف الشحن عليك في الحالة دي، وهنقولك المبلغ قبل ما المندوب يتحرك.', style: const TextStyle(fontWeight: FontWeight.w600, height: 1.5)),
              ),
            ],
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600))),
            const SizedBox(height: 16),
            SizedBox(width: double.infinity, child: FilledButton(onPressed: _busy ? null : _send, child: Text(_busy ? 'بيتبعت…' : 'ابعت الطلب'))),
          ],
        ),
      ),
    );
  }

  Widget _item(Map<String, dynamic> i) {
    final id = _id(i);
    final pick = _picked[id];
    final max = i['qty'] is num ? (i['qty'] as num).toInt() : 1;
    final options = _maps(i['options']).where((o) => o['variantId'] is num).toList();
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: pick == null ? kLine : kNavy)),
      child: Column(
        children: [
          InkWell(
            onTap: _busy ? null : () => setState(() => pick == null ? _picked[id] = _Pick() : _picked.remove(id)),
            child: Row(
              children: [
                Icon(pick == null ? Icons.check_box_outline_blank_rounded : Icons.check_box_rounded, color: pick == null ? kMuted : kNavy),
                const SizedBox(width: 8),
                OrderItemPhoto(image: MediaImage.fromJson(i['image']), size: 46),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(Bilingual.fromJson(i['name']).pick(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                      Text(_choice(i['size'], i['color']), style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (pick != null && max > 1)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: DropdownButtonFormField<int>(
                initialValue: pick.qty,
                decoration: const InputDecoration(labelText: 'كام قطعة؟', isDense: true),
                items: [for (var n = 1; n <= max; n++) DropdownMenuItem(value: n, child: Text('$n'))],
                onChanged: (v) => pick.qty = v ?? 1,
              ),
            ),
          if (pick != null && _kind == 'exchange' && options.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: DropdownButtonFormField<int>(
                initialValue: pick.want ?? 0,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'عايزها إيه؟', isDense: true),
                items: [
                  const DropdownMenuItem(value: 0, child: Text('هنتفق على الموبايل')),
                  for (final o in options) DropdownMenuItem(value: (o['variantId'] as num).toInt(), child: Text(_choice(o['size'], o['color']))),
                ],
                onChanged: (v) => pick.want = v == null || v == 0 ? null : v,
              ),
            ),
        ],
      ),
    );
  }
}
