import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import 'customers_screen.dart';
import 'orders_tab.dart';
import 'owner_restock_screen.dart';
import 'products_tab.dart';
import 'owner_questions_screen.dart';
import 'reviews_screen.dart';

class _Todo {
  const _Todo(this.icon, this.ink, this.tint, this.title, this.hint, this.open);
  final IconData icon;
  final Color ink;
  final Color tint;
  final String title;
  final String hint;
  final Widget Function() open;
}

const _redInk = Color(0xFFC62828), _redTint = Color(0xFFFDE8E8);
const _amberInk = Color(0xFFB27300), _amberTint = Color(0xFFFFF3D6);
const _calmTint = Color(0xFFE6EFFE), _calmInk = Color(0xFF1A56C4);

Widget _page(String title, Widget body) => Scaffold(appBar: navyAppBar(title: title), body: body);

final _todos = <String, _Todo>{
  'late': _Todo(Icons.schedule_rounded, _redInk, _redTint, 'طلبات متأخرة', 'جديدة من أكتر من ساعتين أو متأكدة من يوم', () => _page('طلبات متأخرة', const OrdersTab(initial: 'late'))),
  'pending': _Todo(Icons.notifications_active_rounded, _amberInk, _amberTint, 'طلبات جديدة مستنية تأكيدك', 'كل ما أكدت أسرع، الإلغاء بيقل', () => _page('طلبات جديدة', const OrdersTab(initial: 'pending'))),
  'questions': _Todo(Icons.question_answer_rounded, _amberInk, _amberTint, 'عملاء مستنيين ردك', 'سألوا عن قطعة، واللي بيسأل قرّب يشتري', () => const OwnerQuestionsScreen()),
  'lowReviews': _Todo(Icons.sms_failed_rounded, _redInk, _redTint, 'تقييمات 3 نجوم أو أقل من غير رد', 'ردك بيظهر لكل اللي بيقرا التقييم', () => const OwnerReviewsScreen(initial: 'low')),
  'flagged': _Todo(Icons.flag_rounded, _redInk, _redTint, 'منتجات موقوفة محتاجة تعديل', 'فريق Twist كاتب المطلوب', () => _page('محتاجة تعديل', const ProductsTab(initial: 'flagged'))),
  'outSelling': _Todo(Icons.remove_shopping_cart_rounded, _amberInk, _amberTint, 'منتجات خلصت', 'هات غيرها أو زوّد الكمية', () => const OwnerRestockScreen()),
  'low': _Todo(Icons.inventory_rounded, _amberInk, _amberTint, 'منتجات قربت تخلص', 'شوف بيتباع منها كام وهات كام', () => const OwnerRestockScreen()),
  'reviews': _Todo(Icons.star_rounded, _calmInk, _calmTint, 'تقييمات حلوة من غير رد', 'كلمة شكر بترجّع العميل', () => const OwnerReviewsScreen(initial: 'noreply')),
  'noPhoto': _Todo(Icons.hide_image_rounded, _amberInk, _amberTint, 'منتجات من غير صور', 'محدش بيشتري حاجة مش شايفها', () => _page('المنتجات', const ProductsTab())),
  'saleEnding': _Todo(Icons.hourglass_bottom_rounded, _calmInk, _calmTint, 'خصومات هتخلص خلال يومين', 'مدّدها أو سيبها تخلص', () => _page('المنتجات', const ProductsTab())),
  'slow': _Todo(Icons.trending_flat_rounded, _calmInk, _calmTint, 'منتجات واقفة من شهر', 'جرّب عليها خصم أو صورة أحسن', () => _page('واقفة من شهر', const ProductsTab(initial: 'slow'))),
  'quiet': _Todo(Icons.person_off_rounded, _calmInk, _calmTint, 'عملاء بقالهم فترة ماطلبوش', 'رسالة «وحشتنا» ممكن ترجّعهم', () => const OwnerCustomersScreen(segment: 'quiet')),
};

/// Top of the overview: what needs the owner right now, today against yesterday, and the month's goal.
class OwnerDeskCard extends StatefulWidget {
  const OwnerDeskCard({super.key});

  @override
  State<OwnerDeskCard> createState() => _OwnerDeskCardState();
}

class _OwnerDeskCardState extends State<OwnerDeskCard> {
  late Future<Map<String, dynamic>> _future = context.read<Repository>().ownerDesk();
  bool _all = false;

  num _n(Object? v) => v is num ? v : 0;
  Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

  Future<void> _open(_Todo t) async {
    await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => t.open()));
    if (mounted) setState(() { _future = context.read<Repository>().ownerDesk(); });
  }

  Future<void> _goal(Map<String, dynamic> g) async {
    final repo = context.read<Repository>();
    final messenger = ScaffoldMessenger.of(context);
    final target = await showModalBottomSheet<int>(context: context, isScrollControlled: true, showDragHandle: true, builder: (_) => _GoalSheet(target: _n(g['target']).toInt(), expected: _n(g['expected'])));
    if (target == null) return;
    try {
      await repo.saveOwnerGoal(target);
      if (mounted) setState(() { _future = repo.ownerDesk(); });
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Widget _box(Widget child) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(top: 12),
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
        child: Material(color: Colors.transparent, child: child),
      );

  Widget _todoRow(_Todo t, Map<String, dynamic> x) {
    final value = _n(x['value']);
    return InkWell(
      onTap: () => _open(t),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
        child: Row(children: [
          Container(width: 40, height: 40, decoration: BoxDecoration(color: t.tint, borderRadius: BorderRadius.circular(13)), child: Icon(t.icon, size: 21, color: t.ink)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(t.title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13.5)),
              Text(value > 0 ? 'بضاعة بـ ${formatEgp(value)} واقفة' : t.hint, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
            ]),
          ),
          const SizedBox(width: 8),
          Text('${_n(x['count'])}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
          const Icon(Icons.chevron_left_rounded, size: 20, color: kMuted),
        ]),
      ),
    );
  }

  Widget _goalBox(Map<String, dynamic> g, Map<String, dynamic> today, Map<String, dynamic> yesterday) {
    final target = _n(g['target']);
    final pct = _n(g['percent']);
    final diff = _n(today['sales']) - _n(yesterday['sales']);
    return _box(Padding(
      padding: const EdgeInsets.all(14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Expanded(child: Text('هدف الشهر', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15))),
          TextButton(onPressed: () => _goal(g), child: Text(target > 0 ? 'عدّل' : 'حط هدف')),
        ]),
        if (target > 0) ...[
          Row(children: [
            Expanded(child: Text(formatEgp(_n(g['sales'])), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy))),
            Text('من ${formatEgp(target)}', style: const TextStyle(color: kMuted)),
          ]),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: LinearProgressIndicator(value: (pct / 100).clamp(0, 1).toDouble(), minHeight: 9, color: pct >= 100 ? kOk : kOrange, backgroundColor: kSurface),
          ),
          const SizedBox(height: 8),
          Text(
            pct >= 100 ? 'وصلت لهدفك. مبروك!' : 'محتاج ${formatEgp(_n(g['perDay']))} في اليوم لمدة ${_n(g['daysLeft'])} يوم. بمعدلك الحالي هتقفل على ${formatEgp(_n(g['expected']))}.',
            style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.6),
          ),
        ] else
          Text('بعت الشهر ده بـ ${formatEgp(_n(g['sales']))}. حط هدف وتابع ناقصك كام كل يوم.', style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.6)),
        if (_n(today['orders']) > 0 || _n(yesterday['orders']) > 0) ...[
          const Divider(height: 22),
          Text.rich(TextSpan(style: const TextStyle(color: kMuted, fontSize: 12.5), children: [
            TextSpan(text: 'امبارح لحد نفس الوقت: ${formatEgp(_n(yesterday['sales']))}'),
            if (diff != 0) TextSpan(text: diff > 0 ? '، إنت أعلى بـ ${formatEgp(diff)}' : '، إنت أقل بـ ${formatEgp(-diff)}', style: TextStyle(fontWeight: FontWeight.w800, color: diff > 0 ? kOk : kSale)),
          ])),
        ],
      ]),
    ));
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        final d = snap.data;
        if (d == null) {
          return snap.hasError ? const SizedBox.shrink() : const Padding(padding: EdgeInsets.all(24), child: Center(child: SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.2))));
        }
        final todo = [
          for (final x in (d['todo'] is List ? d['todo'] as List : const []).whereType<Map>())
            if (_todos[x['key']] != null) (_todos[x['key']]!, _m(x)),
        ];
        final shown = _all ? todo : todo.take(4).toList();
        return Column(children: [
          _box(Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Padding(padding: EdgeInsets.fromLTRB(14, 2, 14, 4), child: Text('محتاج منك دلوقتي', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15))),
              if (todo.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(14),
                  child: Row(children: [Icon(Icons.check_circle_outline_rounded, color: kOk), SizedBox(width: 8), Expanded(child: Text('كله تمام، مفيش حاجة مستنياك.', style: TextStyle(color: kMuted)))]),
                ),
              for (final t in shown) _todoRow(t.$1, t.$2),
              if (todo.length > 4)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  child: TextButton(onPressed: () => setState(() => _all = !_all), child: Text(_all ? 'أقل' : 'كمان ${todo.length - 4}')),
                ),
            ]),
          )),
          _goalBox(_m(d['goal']), _m(d['today']), _m(d['yesterday'])),
        ]);
      },
    );
  }
}

class _GoalSheet extends StatefulWidget {
  const _GoalSheet({required this.target, required this.expected});

  final int target;
  final num expected;

  @override
  State<_GoalSheet> createState() => _GoalSheetState();
}

class _GoalSheetState extends State<_GoalSheet> {
  late final _c = TextEditingController(text: widget.target > 0 ? '${widget.target}' : '');

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final v = int.tryParse(_c.text.trim()) ?? 0;
    final ideas = [for (final x in const [1.1, 1.25, 1.5]) ((widget.expected * x) / 500).round() * 500].where((x) => x > 0).toList();
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('عايز تبيع بكام الشهر ده؟', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: kNavy)),
          const SizedBox(height: 10),
          TextField(controller: _c, keyboardType: TextInputType.number, maxLength: 9, onChanged: (_) => setState(() {}), decoration: const InputDecoration(suffixText: 'ج.م', counterText: '')),
          if (ideas.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text('بمعدلك الحالي هتوصل لحوالي ${formatEgp(widget.expected)}.', style: const TextStyle(color: kMuted, fontSize: 12.5)),
            Wrap(spacing: 8, children: [for (final x in ideas) ActionChip(label: Text(formatEgp(x)), onPressed: () => setState(() => _c.text = '$x'))]),
          ],
          const SizedBox(height: 14),
          FilledButton(onPressed: v > 0 ? () => Navigator.pop(context, v) : null, child: const Text('احفظ')),
          if (widget.target > 0) TextButton(onPressed: () => Navigator.pop(context, 0), child: const Text('شيل الهدف')),
        ]),
      ),
    );
  }
}
