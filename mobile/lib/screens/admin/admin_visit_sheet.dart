import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_item_photo.dart';
import 'admin_order_sheet.dart';
import 'admin_visitors_screen.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

/* ---------------------------------------------------------- plain-Arabic text */

const _sources = <String, String>{
  'app': 'الأبلكيشن',
  'push': 'إشعار على الموبايل',
  'whatsapp': 'واتساب',
  'instagram': 'إنستجرام',
  'facebook': 'فيسبوك',
  'tiktok': 'تيك توك',
  'youtube': 'يوتيوب',
  'google': 'بحث جوجل',
  'direct': 'دخول مباشر',
  'other': 'موقع تاني',
};
const _devices = <String, String>{'mobile': 'موبايل', 'tablet': 'تابلت', 'desktop': 'كمبيوتر'};
const _fields = <String, String>{'name': 'الاسم', 'phone': 'رقم الموبايل', 'governorate': 'المحافظة', 'city': 'المنطقة', 'address': 'العنوان', 'map': 'الخريطة', 'coupon': 'كود الخصم', 'notes': 'الملاحظات'};
const _pages = <String, String>{
  '/': 'الصفحة الرئيسية',
  '/stores': 'دليل المحلات',
  '/search': 'نتايج البحث',
  '/categories': 'كل الأقسام',
  '/market-cart': 'السلة',
  '/market-checkout': 'صفحة الدفع',
  '/market-order-success': 'تم الطلب ✅',
  '/favorites': 'المفضلة',
  '/compare': 'مقارنة منتجات',
  '/visual': 'بحث بالصورة',
  '/login': 'تسجيل الدخول',
  '/register': 'إنشاء حساب',
  '/track': 'تتبع طلب',
  '/account': 'حسابي',
  '/join': 'انضمام كمحل',
  '/request': 'طلب منتج',
  '/custom-design': 'تصميم خاص',
  '/services': 'الخدمات',
};

String visitSource(Object? v) => _sources[_t(v)] ?? _t(v);

String _decode(String s) {
  try {
    return Uri.decodeComponent(s);
  } catch (_) {
    return s;
  }
}

/// A readable name for a page address; the title the visitor saw wins for products and sections.
String visitPage(Object? path, [Object? title]) {
  final raw = _t(path);
  final p = raw.length > 1 && raw.endsWith('/') ? raw.substring(0, raw.length - 1) : raw;
  final name = _t(title).replaceFirst(RegExp(r'\s*[·|–-]\s*(تويست|Twist).*$'), '').trim();
  if (_pages[p] != null) return _pages[p]!;
  final parts = p.split('/').where((e) => e.isNotEmpty).map(_decode).toList();
  if (parts.isEmpty) return 'الصفحة الرئيسية';
  if (parts.first == 'c' && parts.length > 1) return name.isNotEmpty ? name : 'قسم ${parts[1]}';
  if (parts.first == 's' && parts.length > 1) {
    if (parts.length > 3 && parts[2] == 'p') return name.isNotEmpty ? 'منتج: $name' : 'منتج ${parts[3]}';
    return 'محل ${parts[1]}';
  }
  if (parts.first == 'track') return 'تتبع طلب';
  if (parts.first.startsWith('look')) return 'لوك / تنسيق';
  return name.isNotEmpty ? name : p;
}

String visitPlace(Map<String, dynamic> s) {
  final declared = _t(s['declared_place']);
  if (declared.isNotEmpty) return declared;
  final parts = <String>{_t(s['city']), _t(s['region'])}.where((e) => e.isNotEmpty).toList();
  return parts.isEmpty ? 'مكان غير معروف' : parts.join('، ');
}

String visitName(Map<String, dynamic> s) {
  for (final k in const ['contact_name', 'buyer_name', 'name']) {
    if (_t(s[k]).trim().isNotEmpty) return _t(s[k]).trim();
  }
  final vid = _t(s['vid']);
  return vid.length < 4 ? 'زائر' : 'زائر ${vid.substring(0, 4).toUpperCase()}';
}

String _phoneOf(Map<String, dynamic> s) {
  for (final k in const ['contact_phone', 'buyer_phone', 'phone']) {
    if (_t(s[k]).isNotEmpty) return _t(s[k]);
  }
  return '';
}

String visitAgo(Object? iso) {
  final raw = _t(iso);
  final d = DateTime.tryParse(raw.contains('T') ? raw : '${raw.replaceFirst(' ', 'T')}Z');
  if (d == null) return '';
  final m = DateTime.now().toUtc().difference(d.toUtc()).inMinutes;
  if (m < 1) return 'دلوقتي';
  if (m < 60) return 'من $m د';
  if (m < 1440) return 'من ${m ~/ 60} س';
  return 'من ${m ~/ 1440} يوم';
}

String _span(Object? from, Object? to) {
  final a = DateTime.tryParse(_t(from));
  final b = DateTime.tryParse(_t(to));
  if (a == null || b == null) return '';
  final s = b.difference(a).inSeconds;
  if (s < 5) return 'لحظات';
  if (s < 60) return '$s ث';
  if (s < 3600) return '${(s / 60).round()} د';
  return '${s ~/ 3600} س ${(s % 3600) ~/ 60} د';
}

const visitCrmLabels = <String, String>{'contacted': 'اتكلمنا معاه', 'waiting': 'مستني رده', 'won': 'اشترى', 'lost': 'مش مهتم'};

/// How close the visitor got: looked, cart, checkout, ordered.
class VisitStages extends StatelessWidget {
  const VisitStages({super.key, required this.visit, this.labels = false});

  final Map<String, dynamic> visit;
  final bool labels;

  @override
  Widget build(BuildContext context) {
    final ordered = _n(visit['orders']) > 0;
    final reached = ordered ? 3 : (_n(visit['checkouts']) > 0 ? 2 : (_n(visit['carts']) > 0 ? 1 : (_n(visit['product_views']) > 0 ? 0 : -1)));
    const names = ['اتفرج', 'سلة', 'دفع', 'طلب'];
    Widget bar(int i) => Container(height: 5, decoration: BoxDecoration(color: i <= reached ? (ordered ? kOk : kOrange) : kLine, borderRadius: BorderRadius.circular(4)));
    return Semantics(
      label: 'وصل لـ ${reached < 0 ? 'دخل بس' : names[reached]}',
      child: Row(mainAxisSize: labels ? MainAxisSize.max : MainAxisSize.min, children: [
        for (var i = 0; i < 4; i++)
          if (labels)
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 2),
                child: Column(children: [bar(i), const SizedBox(height: 4), Text(names[i], style: TextStyle(fontSize: 11, fontWeight: i <= reached ? FontWeight.w800 : FontWeight.w500, color: i <= reached ? kNavy : kMuted))]),
              ),
            )
          else
            Padding(padding: const EdgeInsetsDirectional.only(end: 3), child: SizedBox(width: 18, child: bar(i))),
      ]),
    );
  }
}

/// Where the team stands with this person: state, note, star and the day to come back to them.
class _FollowUp extends StatefulWidget {
  const _FollowUp({super.key, required this.sid, required this.crm, required this.onSaved});

  final String sid;
  final Map<String, dynamic> crm;
  final VoidCallback onSaved;

  @override
  State<_FollowUp> createState() => _FollowUpState();
}

class _FollowUpState extends State<_FollowUp> {
  late Map<String, dynamic> _crm = widget.crm;
  late final _note = TextEditingController(text: _t(widget.crm['note']));
  bool _busy = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _save(Map<String, dynamic> patch) async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      final r = _m(await context.read<AdminRepository>().adminCall('PUT', '/visitors/${widget.sid}/crm', body: patch));
      if (!mounted) return;
      setState(() => _crm = _m(r['crm']));
      widget.onSaved();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _day(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  Future<void> _pickDay() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, initialDate: now.add(const Duration(days: 1)), firstDate: now, lastDate: now.add(const Duration(days: 120)), helpText: 'ارجعله يوم');
    if (d != null && mounted) await _save({'follow_at': _day(d)});
  }

  @override
  Widget build(BuildContext context) {
    final follow = _t(_crm['follow_at']);
    final starred = _crm['starred'] == true;
    final changed = _note.text.trim() != _t(_crm['note']);
    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.fromLTRB(14, 6, 14, 12),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Expanded(child: Text('المتابعة', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
          if (_busy) const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2)),
          IconButton(tooltip: 'علّمه مهم', onPressed: _busy ? null : () => _save({'starred': !starred}), icon: Icon(starred ? Icons.star_rounded : Icons.star_border_rounded, color: starred ? kOrange : kMuted)),
        ]),
        Wrap(spacing: 6, children: [
          for (final e in visitCrmLabels.entries)
            ChoiceChip(showCheckmark: false, label: Text(e.value), selected: _t(_crm['status']) == e.key, onSelected: _busy ? null : (on) => _save({'status': on ? e.key : ''})),
        ]),
        const SizedBox(height: 6),
        TextField(
          controller: _note,
          minLines: 1,
          maxLines: 4,
          maxLength: 500,
          decoration: const InputDecoration(isDense: true, counterText: '', hintText: 'ملاحظة: قال إيه؟ محتاج إيه؟'),
          onChanged: (_) => setState(() {}),
        ),
        if (changed) Align(alignment: AlignmentDirectional.centerEnd, child: TextButton(onPressed: _busy ? null : () => _save({'note': _note.text.trim()}), child: const Text('احفظ الملاحظة'))),
        const SizedBox(height: 6),
        Wrap(spacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
          const Text('ارجعله', style: TextStyle(color: kMuted, fontSize: 12.5)),
          if (follow.isEmpty) ...[
            ActionChip(label: const Text('بكرة'), onPressed: _busy ? null : () => _save({'follow_at': _day(DateTime.now().add(const Duration(days: 1)))})),
            ActionChip(label: const Text('بعد 3 أيام'), onPressed: _busy ? null : () => _save({'follow_at': _day(DateTime.now().add(const Duration(days: 3)))})),
            ActionChip(avatar: const Icon(Icons.event_outlined, size: 16), label: const Text('يوم تاني'), onPressed: _busy ? null : _pickDay),
          ] else
            InputChip(avatar: const Icon(Icons.event_available_outlined, size: 16), label: Text(follow), onPressed: _busy ? null : _pickDay, onDeleted: _busy ? null : () => _save({'follow_at': null})),
        ]),
      ]),
    );
  }
}

String _cartText(String name, String items, num total) {
  final first = name.startsWith('زائر') ? '' : name.split(' ').first;
  return 'أهلاً ${first.isEmpty ? 'يا فندم' : first} 👋 سلتك على Twist لسه فيها: ${items.isEmpty ? 'منتجاتك' : items}${total > 0 ? ' (إجمالي ${total.round()} ج.م)' : ''}. محتاج مساعدة تكمّل طلبك؟\n'
      'كمّل طلبك من هنا: https://twistegy.com/market-cart?src=whatsapp&camp=cart_recovery';
}

Widget _tag(String text, Color color) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(color: color.withValues(alpha: .11), borderRadius: BorderRadius.circular(20)),
      child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: color, fontWeight: FontWeight.w700, fontSize: 11)),
    );

Widget _round(IconData icon, Color color, String tip, VoidCallback onTap) => IconButton.filled(
      tooltip: tip,
      visualDensity: VisualDensity.compact,
      style: IconButton.styleFrom(backgroundColor: color, foregroundColor: Colors.white),
      iconSize: 17,
      onPressed: onTap,
      icon: Icon(icon),
    );

/* ------------------------------------------------------------------- cards */

/// One visit in the list: who, from where, what happened. Two or three lines only.
class VisitCard extends StatelessWidget {
  const VisitCard({super.key, required this.visit, required this.onTap, this.onLongPress, this.picked = false});

  final VoidCallback? onLongPress;
  final bool picked;

  final Map<String, dynamic> visit;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final s = visit;
    final ordered = _n(s['orders']) > 0;
    final cart = _n(s['cart_value']);
    final live = s['live'] == true;
    final tags = <Widget>[
      if (ordered) _tag('طلب ${_t(s['order_numbers']).replaceAll(',', ' · ')}'.trim(), kOk),
      if (!ordered && s['heat'] == 'hot') _tag('مهتم جدًا', kSale),
      if (visitCrmLabels[_t(s['crm_status'])] != null) _tag(visitCrmLabels[_t(s['crm_status'])]!, const Color(0xFF1A56C4)),
      if (_t(s['follow_at']).isNotEmpty) _tag('متابعة ${_t(s['follow_at'])}', kOrangeInk),
      if (_t(s['offer_at']).isNotEmpty) _tag('اتبعتله عرض', const Color(0xFF1A56C4)),
      if (_n(s['zero_searches']) > 0) _tag('بحث ومالقاش', kSale),
      if (_n(s['errors']) > 0) _tag('حصلتله مشكلة', kSale),
      if (_n(s['prior']) > 0) _tag('زيارة رقم ${_n(s['prior']).toInt() + 1}', kMuted),
    ];
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: picked ? const Color(0xFFFFF4EC) : Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: picked ? kOrange : kLine, width: picked ? 1.6 : 1)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          onLongPress: onLongPress,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(color: live ? const Color(0xFFE6F6EC) : kSurface, borderRadius: BorderRadius.circular(12)),
                child: Icon(picked ? Icons.check_circle : (_t(s['device']) == 'desktop' ? Icons.computer_rounded : Icons.smartphone_rounded), size: 19, color: picked ? kOrange : (live ? kOk : kMuted)),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    if (_n(s['starred']) > 0) const Padding(padding: EdgeInsetsDirectional.only(end: 4), child: Icon(Icons.star_rounded, size: 16, color: kOrange, semanticLabel: 'مهم')),
                    Expanded(child: Text(visitName(s), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14))),
                    if (cart > 0) Text(formatEgp(cart), style: const TextStyle(fontWeight: FontWeight.w900, color: kOrangeInk, fontSize: 13.5)),
                  ]),
                  Text(
                    [live ? 'على الموقع دلوقتي' : visitAgo(s['last_seen']), visitPlace(s), visitSource(s['source']), '${_n(s['pages']).toInt()} صفحة'].where((e) => e.isNotEmpty).join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: live ? kOk : kMuted, fontSize: 12),
                  ),
                  if (_t(s['cart_items']).isNotEmpty)
                    Text(_t(s['cart_items']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5))
                  else if (_t(s['queries']).isNotEmpty)
                    Text('دوّر على: ${_t(s['queries'])}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5)),
                  const SizedBox(height: 6),
                  VisitStages(visit: s),
                  if (tags.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Wrap(spacing: 6, runSpacing: 4, children: tags)),
                ]),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}

/// One left cart with what is in it and the quick actions. Tap for the whole visit.
class CartCard extends StatelessWidget {
  const CartCard({super.key, required this.cart, required this.onChanged});

  final Map<String, dynamic> cart;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final v = cart;
    final name = visitName(v);
    final phone = _phoneOf(v);
    final value = _n(v['cart_value']);
    final items = _t(v['items']);
    final stopped = v['opted_out'] == true || _n(v['opted_out']) > 0;
    final state = _n(v['offer_used']) > 0
        ? ('اشترى بالعرض 🎉', kOk)
        : stopped
            ? ('موقّف الرسايل', kSale)
            : _t(v['offer_at']).isNotEmpty
                ? ('اتبعتله عرض ${visitAgo(v['offer_at'])}', const Color(0xFF1A56C4))
                : null;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => showVisitSheet(context, _t(v['id']), onChanged: onChanged),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 6, 10),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Flexible(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14))),
                    const SizedBox(width: 8),
                    Text(formatEgp(value), style: const TextStyle(fontWeight: FontWeight.w900, color: kOrangeInk, fontSize: 14)),
                  ]),
                  Text(items.isEmpty ? '—' : items, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5)),
                  Text(
                    [visitAgo(v['last_seen']), visitPlace(v), _n(v['checkouts']) > 0 ? 'وصل للدفع' : 'ساب السلة'].join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: kMuted, fontSize: 11.5),
                  ),
                  if (state != null) Padding(padding: const EdgeInsets.only(top: 4), child: _tag(state.$1, state.$2)),
                ]),
              ),
              if (!stopped)
                _round(Icons.card_giftcard, kOrange, 'ابعت عرض', () async {
                  await startVisitorOffer(context, sid: _t(v['id']), name: name.startsWith('زائر') ? '' : name, items: items, total: value, hasPhone: phone.isNotEmpty);
                  onChanged();
                }),
              if (!stopped && phone.isNotEmpty)
                _round(Icons.chat_outlined, const Color(0xFF128C4A), 'واتساب', () => openAppLink(context, '${whatsappLink(phone)}?text=${Uri.encodeComponent(_cartText(name, items, value))}', external: true)),
            ]),
          ),
        ),
      ),
    );
  }
}

/* --------------------------------------------------------- the whole visit */

/// Everything about one visit: who, contact, what is in the cart, where from, and every step with its time.
Future<void> showVisitSheet(BuildContext context, String sid, {VoidCallback? onChanged}) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => FractionallySizedBox(heightFactor: 0.88, child: _VisitSheet(sid: sid, onChanged: onChanged)),
    );

class _VisitSheet extends StatefulWidget {
  const _VisitSheet({required this.sid, this.onChanged});

  final String sid;
  final VoidCallback? onChanged;

  @override
  State<_VisitSheet> createState() => _VisitSheetState();
}

class _VisitSheetState extends State<_VisitSheet> {
  late Future<Map<String, dynamic>> _future = _load();
  bool _allSteps = false;

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().visitorDetail(widget.sid);

  void _reload() => setState(() {
    _future = _load();
  });

  Future<void> _openOrder(String number) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final r = await context.read<AdminRepository>().orders(term: number);
      final hit = r.items.where((o) => o.number == number).toList();
      if (!mounted) return;
      if (hit.isEmpty) {
        messenger.showSnackBar(const SnackBar(content: Text('الطلب ده مش موجود.')));
        return;
      }
      await showAdminOrderSheet(context, hit.first);
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  (IconData, Color, String) _step(Map<String, dynamic> e) {
    final label = _t(e['label']);
    final n = e['n'];
    switch (_t(e['type'])) {
      case 'page':
        return (Icons.touch_app_outlined, kMuted, visitPage(e['path'], label));
      case 'search':
        return n is num && n == 0 ? (Icons.search_off_rounded, kSale, 'دوّر على «$label» ومالقاش') : (Icons.search, const Color(0xFF1A56C4), 'دوّر على «$label»${n is num ? ' · ${n.toInt()} نتيجة' : ''}');
      case 'stylist':
        return (Icons.auto_awesome_outlined, const Color(0xFF7A3FE0), 'سأل تويلا: «$label»');
      case 'cart':
        return (Icons.add_shopping_cart_rounded, kOrangeInk, 'حط في السلة: ${label.isEmpty ? 'منتج' : label}');
      case 'checkout':
        return (Icons.credit_card_rounded, kOrangeInk, 'دخل صفحة الدفع');
      case 'field':
        return (Icons.edit_outlined, n == 0 || n == null ? kSale : kMuted, '${n == 0 || n == null ? 'دخل ومكتبش في' : 'كتب'} ${_fields[label] ?? label}');
      case 'place':
        return (Icons.place_outlined, kOk, 'حدد منطقته: $label');
      case 'order':
        return (Icons.check_circle_outline, kOk, 'كمّل الطلب ✅');
      case 'error':
        return (Icons.error_outline, kSale, 'خطأ في الصفحة: $label');
      case 'api_error':
        return (Icons.error_outline, kSale, 'فشل طلب: $label');
      case 'perf':
        return (Icons.speed_rounded, kMuted, 'أول صفحة فتحت في ${(_n(n) / 1000).toStringAsFixed(1)} ثانية');
      case 'leave':
        return (Icons.logout_rounded, kMuted, 'ساب الصفحة');
      case 'return':
        return (Icons.login_rounded, kMuted, 'رجع للموقع');
      default:
        return (Icons.circle_outlined, kMuted, label.isEmpty ? _t(e['type']) : label);
    }
  }

  Widget _info(String k, String v) => v.isEmpty
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(width: 84, child: Text(k, style: const TextStyle(color: kMuted, fontSize: 12.5))),
            Expanded(child: Text(v, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13))),
          ]),
        );

  Widget _box(String title, List<Widget> children, {Widget? trailing}) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(top: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))), if (trailing != null) trailing]),
          const SizedBox(height: 6),
          ...children,
        ]),
      );

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const LoadingView();
        if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
        final d = snap.requireData;
        final s = _m(d['session']);
        final events = _l(d['events']);
        final earlier = _l(d['earlier']);
        final name = visitName(s);
        final phone = _phoneOf(s);
        final value = _n(s['cart_value']);
        final ordered = _n(s['orders']) > 0;
        final numbers = _t(s['order_numbers']).split(',').map((e) => e.trim()).where((e) => e.isNotEmpty).toList();
        // the same product put in twice is one line with its count
        final cart = <String, (num, int)>{};
        for (final e in events.where((e) => e['type'] == 'cart')) {
          final k = _t(e['label']).isEmpty ? 'منتج' : _t(e['label']);
          cart[k] = (_n(e['n']), (cart[k]?.$2 ?? 0) + 1);
        }
        final items = cart.keys.take(4).join('، ');
        const shortList = 12;
        final steps = _allSteps || events.length <= shortList ? events : events.sublist(events.length - shortList);
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 30),
          children: [
            Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(name, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
                  Text(
                    [s['live'] == true ? 'على الموقع دلوقتي' : 'آخر حركة ${visitAgo(s['last_seen'])}', 'قعد ${_span(s['started_at'], s['last_seen'])}', '${_n(s['pages']).toInt()} صفحة'].join(' · '),
                    style: TextStyle(color: s['live'] == true ? kOk : kMuted, fontSize: 12.5),
                  ),
                ]),
              ),
              if (value > 0)
                Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                  Text(formatEgp(value), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kOrangeInk)),
                  Text(ordered ? 'اتطلبت' : 'قيمة السلة', style: const TextStyle(color: kMuted, fontSize: 11.5)),
                ]),
            ]),
            const SizedBox(height: 12),
            VisitStages(visit: s, labels: true),
            if (d['person'] is Map)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Row(children: [
                  for (final e in [('زيارات', '${_n(_m(d['person'])['visits']).toInt()}'), ('طلبات', '${_n(_m(d['person'])['orders']).toInt()}'), ('اشترى بـ', formatEgp(_n(_m(d['person'])['spent'])))])
                    Expanded(
                      child: Container(
                        margin: const EdgeInsets.symmetric(horizontal: 3),
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(12)),
                        child: Column(children: [FittedBox(child: Text(e.$2, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy))), Text(e.$1, style: const TextStyle(color: kMuted, fontSize: 11))]),
                      ),
                    ),
                ]),
              ),
            if (phone.isNotEmpty || !ordered) ...[
              const SizedBox(height: 12),
              Row(children: [
                if (!ordered)
                  Expanded(
                    flex: 2,
                    child: FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size.fromHeight(46)),
                      onPressed: () async {
                        await startVisitorOffer(context, sid: widget.sid, name: name.startsWith('زائر') ? '' : name, items: items, total: value, hasPhone: phone.isNotEmpty);
                        if (!mounted) return;
                        _reload();
                        widget.onChanged?.call();
                      },
                      icon: const Icon(Icons.card_giftcard, size: 18),
                      label: Text(_t(s['offer_at']).isEmpty ? 'ابعت عرض' : 'عرض تاني'),
                    ),
                  ),
                if (phone.isNotEmpty) ...[
                  if (!ordered) const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFF128C4A)),
                      onPressed: () => openAppLink(context, ordered ? whatsappLink(phone) : '${whatsappLink(phone)}?text=${Uri.encodeComponent(_cartText(name, items, value))}', external: true),
                      child: const Text('واتساب'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(child: OutlinedButton(onPressed: () => openAppLink(context, 'tel:$phone', external: true), child: const Text('اتصل'))),
                ],
              ]),
            ],
            if (phone.isNotEmpty)
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  onPressed: () async {
                    final messenger = ScaffoldMessenger.of(context);
                    await Clipboard.setData(ClipboardData(text: phone));
                    messenger.showSnackBar(const SnackBar(content: Text('اتنسخ الرقم')));
                  },
                  icon: const Icon(Icons.copy_rounded, size: 16),
                  label: Text(phone, textDirection: TextDirection.ltr),
                ),
              ),
            if (d['crm'] is Map) _FollowUp(key: ValueKey('crm-${widget.sid}'), sid: widget.sid, crm: _m(d['crm']), onSaved: () => widget.onChanged?.call()),
            for (final n in numbers)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: OutlinedButton.icon(onPressed: () => _openOrder(n), icon: const Icon(Icons.receipt_long_outlined, size: 18), label: Text('افتح الطلب $n')),
              ),
            if (_t(s['offer_at']).isNotEmpty)
              _box('العرض اللي اتبعت', [
                _info('إمتى', visitAgo(s['offer_at'])),
                _info('الكود', _t(s['offer_code']).isEmpty ? 'رسالة بس' : _t(s['offer_code'])),
                _info('النتيجة', _n(s['offer_used']) > 0 ? 'استخدمه واشترى 🎉' : 'لسه ماستخدمهوش'),
              ]),
            if (cart.isNotEmpty)
              _box('حط في السلة (${cart.length})', [
                for (final e in cart.entries)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(children: [
                      const Icon(Icons.shopping_bag_outlined, size: 17, color: kOrangeInk),
                      const SizedBox(width: 8),
                      Expanded(child: Text('${e.key}${e.value.$2 > 1 ? '  ×${e.value.$2}' : ''}', style: const TextStyle(fontSize: 13))),
                      if (e.value.$1 > 0) Text(formatEgp(e.value.$1), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                    ]),
                  ),
              ]),
            _box('بيانات الزيارة', [
              _info('المكان', '${visitPlace(s)}${_t(s['declared_place']).isEmpty ? ' (تقريبي)' : ' (أكّده بنفسه)'}'),
              _info('جاي من', [visitSource(s['source']), _t(s['camp']), _t(s['referrer'])].where((e) => e.isNotEmpty).join(' · ')),
              _info('الجهاز', [_devices[_t(s['device'])] ?? '', _t(s['os']), _t(s['browser'])].where((e) => e.isNotEmpty).join(' · ')),
              _info('الشبكة', _t(s['isp'])),
              _info('دخل من', visitPage(s['landing'])),
              _info('آخر صفحة', visitPage(s['last_path'])),
              _info('الدخول', formatDateTime(_t(s['started_at']))),
              _info('الإشعارات', _n(s['push_devices']) > 0 ? 'مفعّلة، هيوصله العرض' : 'مش مفعّلة'),
            ]),
            _box(
              'اللي عمله خطوة بخطوة',
              [
                if (events.isEmpty) const Text('مفيش حركات متسجلة.', style: TextStyle(color: kMuted)),
                for (final e in steps)
                  Builder(builder: (_) {
                    final (icon, color, text) = _step(e);
                    return Padding(
                      padding: const EdgeInsets.symmetric(vertical: 5),
                      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Icon(icon, size: 17, color: color),
                        const SizedBox(width: 8),
                        Expanded(child: Text(text, style: TextStyle(color: color == kMuted ? kNavy : color, fontSize: 13, height: 1.4))),
                        const SizedBox(width: 8),
                        Text(formatDateTime(_t(e['ts'])).split(' ').last, style: const TextStyle(color: kMuted, fontSize: 11.5)),
                      ]),
                    );
                  }),
              ],
              trailing: events.length <= shortList ? null : TextButton(onPressed: () => setState(() => _allSteps = !_allSteps), child: Text(_allSteps ? 'آخر $shortList بس' : 'كل الـ ${events.length}')),
            ),
            if (earlier.isNotEmpty)
              _box('زيارات قبل كده (${earlier.length})', [
                for (final e in earlier)
                  InkWell(
                    onTap: () => showVisitSheet(context, _t(e['id']), onChanged: widget.onChanged),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Row(children: [
                        Expanded(
                          child: Text(
                            [formatDateTime(_t(e['started_at'])), '${_n(e['pages']).toInt()} صفحة', if (_n(e['orders']) > 0) 'طلب ✅', if (_n(e['errors']) > 0) 'مشكلة'].join(' · '),
                            style: const TextStyle(fontSize: 12.5),
                          ),
                        ),
                        const Icon(Icons.chevron_left_rounded, size: 18, color: kMuted),
                      ]),
                    ),
                  ),
              ]),
          ],
        );
      },
    );
  }
}
