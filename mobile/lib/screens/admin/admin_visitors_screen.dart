import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

const _ranges = [('today', 'النهاردة'), ('yesterday', 'امبارح'), ('7d', '٧ أيام'), ('30d', '٣٠ يوم')];
const _filters = [('all', 'الكل'), ('live', 'دلوقتي'), ('search', 'بحثوا'), ('zero', 'بحث من غير نتيجة'), ('error', 'عندهم مشكلة'), ('abandoned', 'سابوا السلة'), ('ordered', 'طلبوا')];

String _where(Map<String, dynamic> s) {
  final declared = _t(s['declared_place']);
  final parts = [declared.isNotEmpty ? declared : _t(s['city']), _t(s['region'])].where((e) => e.isNotEmpty).toList();
  return parts.isEmpty ? 'مكان غير معروف' : parts.join('، ');
}

/// Visitor journeys: every visit with what it searched, whether it hit an error, abandoned the cart or ordered.
class AdminVisitorsScreen extends StatefulWidget {
  const AdminVisitorsScreen({super.key});

  @override
  State<AdminVisitorsScreen> createState() => _AdminVisitorsScreenState();
}

class _AdminVisitorsScreenState extends State<AdminVisitorsScreen> {
  String _range = 'today';
  String _filter = 'all';
  String _term = '';
  int _page = 1;
  Timer? _debounce;
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().visitors(range: _range, filter: _filter, q: _term, page: _page);

  Future<void> _refresh({bool resetPage = true}) async {
    if (resetPage) _page = 1;
    final next = _load();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  void _open(Map<String, dynamic> s) => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        builder: (_) => _VisitSheet(sid: _t(s['id']), title: _where(s)),
      );

  Widget _chips<T>(List<(String, String)> items, String value, void Function(String) onPick) => SizedBox(
        height: 44,
        child: ListView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
          children: [
            for (final r in items)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 8),
                child: ChoiceChip(label: Text(r.$2), selected: value == r.$1, onSelected: (_) => onPick(r.$1)),
              ),
          ],
        ),
      );

  Widget _stat(String label, Object? v, {Color? color}) => Container(
        width: 92,
        margin: const EdgeInsetsDirectional.only(end: 8),
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
        child: Column(children: [
          FittedBox(fit: BoxFit.scaleDown, child: Text('${_n(v)}', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: color ?? kNavy))),
          Text(label, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11)),
        ]),
      );

  Widget _tag(String text, Color color) => Container(
        margin: const EdgeInsetsDirectional.only(end: 6, top: 4),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: color.withValues(alpha: .12), borderRadius: BorderRadius.circular(8)),
        child: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 11.5)),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'رحلة الزوار', subtitle: 'كل زيارة على حدة'),
      body: Column(children: [
        _chips<String>(_ranges, _range, (v) {
          _range = v;
          _refresh();
        }),
        _chips<String>(_filters, _filter, (v) {
          _filter = v;
          _refresh();
        }),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 0, 12, 6),
          child: TextField(
            decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر بالمدينة أو كلمة بحث أو صفحة', isDense: true),
            onChanged: (v) {
              _debounce?.cancel();
              _debounce = Timer(const Duration(milliseconds: 450), () {
                _term = v.trim();
                _refresh();
              });
            },
          ),
        ),
        Expanded(
          child: FutureBuilder<Map<String, dynamic>>(
            future: _future,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) return const LoadingView();
              if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
              final d = snap.requireData;
              final sessions = _l(d['sessions']);
              final cards = _m(_m(d['stats'])['cards']);
              final pages = _n(d['pages']).toInt();
              return RefreshIndicator(
                onRefresh: _refresh,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(12, 4, 12, 40),
                  children: [
                    if (cards.isNotEmpty)
                      SizedBox(
                        height: 78,
                        child: ListView(scrollDirection: Axis.horizontal, children: [
                          _stat('دلوقتي', cards['live'], color: kOk),
                          _stat('زيارات', cards['sessions']),
                          _stat('زوار', cards['visitors']),
                          _stat('بحثوا', cards['searched']),
                          _stat('بحث فاضي', cards['zero'], color: kSale),
                          _stat('مشاكل', cards['errors'], color: kSale),
                          _stat('سابوا السلة', cards['abandoned'], color: kOrangeInk),
                          _stat('طلبوا', cards['ordered'], color: kOk),
                        ]),
                      ),
                    const SizedBox(height: 8),
                    if (sessions.isEmpty)
                      const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('مفيش زيارات بالفلتر ده.', style: TextStyle(color: kMuted)))),
                    for (final s in sessions)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () => _open(s),
                          child: Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Row(children: [
                                if (s['live'] == true) const Padding(padding: EdgeInsetsDirectional.only(end: 6), child: Icon(Icons.circle, size: 10, color: kOk)),
                                Expanded(child: Text(_where(s), style: const TextStyle(fontWeight: FontWeight.w800))),
                                Text(formatDateTime(_t(s['last_seen'])), style: const TextStyle(color: kMuted, fontSize: 11.5)),
                              ]),
                              const SizedBox(height: 2),
                              Text('${_n(s['pages'])} صفحة${_n(s['prior']) > 0 ? ' · زائر راجع' : ' · أول زيارة'}${_t(s['last_path']).isNotEmpty ? ' · ${_t(s['last_path'])}' : ''}', maxLines: 1, overflow: TextOverflow.ellipsis, textDirection: TextDirection.rtl, style: const TextStyle(color: kMuted, fontSize: 12)),
                              if (_t(s['queries']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text('بحث: ${_t(s['queries'])}', style: const TextStyle(fontSize: 12.5))),
                              Wrap(children: [
                                if (_n(s['orders']) > 0) _tag('طلب ${_n(s['orders'])}', kOk),
                                if ((_n(s['carts']) > 0 || _n(s['checkouts']) > 0) && _n(s['orders']) == 0) _tag('سابوا السلة', kOrangeInk),
                                if (_n(s['zero_searches']) > 0) _tag('بحث من غير نتيجة', kSale),
                                if (_n(s['errors']) > 0) _tag(_t(s['first_error']).isNotEmpty ? 'مشكلة: ${_t(s['first_error'])}' : 'مشكلة', kSale),
                              ]),
                            ]),
                          ),
                        ),
                      ),
                    if (pages > 1)
                      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                        IconButton(onPressed: _page > 1 ? () { _page -= 1; _refresh(resetPage: false); } : null, icon: const Icon(Icons.chevron_right)),
                        Text('$_page / $pages'),
                        IconButton(onPressed: _page < pages ? () { _page += 1; _refresh(resetPage: false); } : null, icon: const Icon(Icons.chevron_left)),
                      ]),
                  ],
                ),
              );
            },
          ),
        ),
      ]),
    );
  }
}

class _VisitSheet extends StatefulWidget {
  const _VisitSheet({required this.sid, required this.title});

  final String sid;
  final String title;

  @override
  State<_VisitSheet> createState() => _VisitSheetState();
}

class _VisitSheetState extends State<_VisitSheet> {
  late final Future<Map<String, dynamic>> _future = context.read<AdminRepository>().visitorDetail(widget.sid);

  (IconData, Color) _icon(String type) {
    switch (type) {
      case 'search':
        return (Icons.search, kNavy);
      case 'error':
      case 'api_error':
        return (Icons.error_outline, kSale);
      case 'cart':
      case 'add_to_cart':
        return (Icons.shopping_bag_outlined, kOrangeInk);
      case 'order':
        return (Icons.check_circle_outline, kOk);
      default:
        return (Icons.touch_app_outlined, kMuted);
    }
  }

  Future<void> _offer(Map<String, dynamic> session) => startVisitorOffer(
        context,
        sid: widget.sid,
        name: _t(session['name']),
        items: _t(session['items']),
        total: _n(session['cart_value']),
        hasPhone: _t(session['phone']).isNotEmpty,
      );

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: MediaQuery.of(context).size.height * .8,
      child: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => Navigator.pop(context));
          final d = snap.requireData;
          final s = _m(d['session']);
          final events = _l(d['events']);
          final earlier = _l(d['earlier']);
          final phone = _t(s['buyer_phone']);
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 30),
            children: [
              Text(widget.title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
              Text('بدأت ${formatDateTime(_t(s['started_at']))}${_t(s['landing']).isNotEmpty ? ' · دخل من ${_t(s['landing'])}' : ''}', textDirection: TextDirection.rtl, style: const TextStyle(color: kMuted, fontSize: 12)),
              if (_t(s['buyer_name']).isNotEmpty || phone.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('عميل مسجّل: ${_t(s['buyer_name'])} ${phone.isNotEmpty ? '· $phone' : ''}', style: const TextStyle(fontWeight: FontWeight.w700))),
              if (_n(s['orders']) == 0)
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: OutlinedButton.icon(
                    onPressed: () => _offer(s),
                    icon: const Icon(Icons.card_giftcard_outlined, size: 18),
                    label: const Text('ابعت له عرض'),
                  ),
                ),
              const SizedBox(height: 12),
              const Text('اللي عمله خطوة بخطوة', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 6),
              if (events.isEmpty) const Text('مفيش حركات متسجلة.', style: TextStyle(color: kMuted)),
              for (final e in events)
                Builder(builder: (_) {
                  final (icon, color) = _icon(_t(e['type']));
                  final label = _t(e['label']).isNotEmpty ? _t(e['label']) : _t(e['path']);
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 5),
                    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Icon(icon, size: 18, color: color),
                      const SizedBox(width: 8),
                      Expanded(child: Text(label, style: TextStyle(color: color == kMuted ? kInk : color, fontSize: 13.5))),
                      Text(_t(e['ts']).length >= 16 ? _t(e['ts']).substring(11, 16) : '', style: const TextStyle(color: kMuted, fontSize: 11.5)),
                    ]),
                  );
                }),
              if (earlier.isNotEmpty) ...[
                const Divider(height: 28),
                Text('زيارات سابقة لنفس الزائر (${earlier.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                for (final e in earlier) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${formatDateTime(_t(e['started_at']))} · ${_n(e['pages'])} صفحة${_n(e['orders']) > 0 ? ' · طلب' : ''}', style: const TextStyle(color: kMuted, fontSize: 12.5))),
              ],
            ],
          );
        },
      ),
    );
  }
}

/// The whole «ابعت عرض» flow, shared by the visitor page and the home card: compose → send → show the result with a WhatsApp shortcut.
Future<void> startVisitorOffer(BuildContext context, {required String sid, String name = '', String items = '', num total = 0, bool hasPhone = false}) async {
  final sent = await showDialog<Map<String, dynamic>>(context: context, builder: (_) => _OfferDialog(sid: sid, name: name, items: items, total: total, hasPhone: hasPhone));
  if (sent == null || !context.mounted) return;
  final phone = _t(sent['phone']);
  final code = _t(sent['code']);
  final text = _t(sent['text']);
  await showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('العرض جاهز ✅'),
      content: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(sent['pushed'] == true ? 'وصله إشعار على جهازه.' : 'مفيش إشعار وصل (الزائر مش مفعّل الإشعارات).', style: const TextStyle(fontWeight: FontWeight.w700)),
          if (sent['wa_sent'] == true) const Padding(padding: EdgeInsets.only(top: 6), child: Text('اتبعتت واتساب من رقم الشركة ✅', style: TextStyle(fontWeight: FontWeight.w700, color: kOk))),
          if (sent['wa_sent'] == false) Padding(padding: const EdgeInsets.only(top: 6), child: Text('مقدرناش نبعت من رقم الشركة: ${_t(sent['wa_error'])}. ابعتها يدوي بزرار واتساب.', style: const TextStyle(fontWeight: FontWeight.w700, color: kSale))),
          if (code.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('الكود: $code · لزائر واحد ولمرة واحدة', style: const TextStyle(color: kMuted))),
          const SizedBox(height: 10),
          Container(width: double.infinity, padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(12)), child: Text(text, style: const TextStyle(height: 1.6, fontSize: 13))),
        ]),
      ),
      actions: [
        if (phone.isNotEmpty)
          TextButton(
            onPressed: () => openAppLink(context, 'https://wa.me/2$phone?text=${Uri.encodeComponent(text)}', external: true),
            child: const Text('افتح واتساب'),
          ),
        FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('تمام')),
      ],
    ),
  );
}

/// Compose and send a come-back offer: type, value, how long it lasts and the message (ready-made wording to pick from).
class _OfferDialog extends StatefulWidget {
  const _OfferDialog({required this.sid, this.name = '', this.items = '', this.total = 0, this.hasPhone = false});

  final String sid;
  final bool hasPhone;
  final String name;
  final String items;
  final num total;

  @override
  State<_OfferDialog> createState() => _OfferDialogState();
}

class _OfferDialogState extends State<_OfferDialog> {
  String _kind = 'percentage';
  final _value = TextEditingController(text: '10');
  final _days = TextEditingController(text: '3');
  static const _link = 'https://twistegy.com/market-cart?src=whatsapp&camp=cart_recovery';
  // With a discount the link carries the code, so the app / website applies it by itself.
  static const _dlink = '$_link&coupon={code}';
  int _tpl = 0;
  late final _msg = TextEditingController(text: _templates('percentage')[0].$2);

  /// Ready wording per kind: (label, text). {code} {discount} {days} are filled by the server.
  List<(String, String)> _templates(String kind) {
    final first = widget.name.trim().split(' ').first;
    final who = first.isEmpty ? 'يا فندم' : first;
    final items = widget.items.isEmpty ? 'منتجاتك' : widget.items;
    final tot = widget.total > 0 ? '\nإجمالي السلة ${widget.total.round()} ج.م.' : '';
    if (kind == 'none') {
      return [
        ('تذكير لطيف', 'أهلاً $who 👋\nأنا من فريق Twist.\nلاحظنا إن سلتك لسه فيها:\n$items$tot\nلو واقفلك أي حاجة (مقاس، لون، توصيل أو دفع) ابعتلي هنا وأخلصهالك فورًا.\n\nكمّل طلبك في أقل من دقيقة 👇\n$_link'),
        ('الكمية محدودة', 'أهلاً $who ✨\nاللي اخترته في سلتك عليه إقبال كبير:\n$items\nالكمية ممكن تخلص في أي وقت، وإحنا حجزناها لك لحد دلوقتي.\n\nأكّد طلبك قبل ما يخلص 👇\n$_link'),
        ('عرض مساعدة', 'أهلاً $who،\nحصلتلك أي مشكلة وانت بتكمّل طلبك؟ 🙏\nسلتك ($items) لسه محفوظة، وفريق Twist جاهز يساعدك في أي خطوة.\n\nارجع لسلتك من هنا 👇\n$_link'),
      ];
    }
    return [
      ('هدية للعودة', 'أهلاً $who 🎁\nجهزنا لك هدية على سلتك:\n$items\n\n✅ {discount} بكود {code}\n⏳ صالح لمدة {days} أيام ولمرة واحدة ليك إنت بس.\n\nافتح سلتك واستلم هديتك 👇\n$_dlink'),
      ('مستعجل', '$who، عرضك بيخلص قريب ⏳\n{discount} على طلبك:\n$items\nالكود: {code} (صالح {days} أيام بس).\nاستخدمه عند الدفع قبل ما يخلص 👇\n$_dlink'),
      ('قصيرة ومباشرة', 'أهلاً $who 👋 {discount} على سلتك بكود {code}.\nكمّل طلبك من هنا 👇\n$_dlink'),
    ];
  }

  void _pickKind(String k) => setState(() {
        _kind = k;
        _tpl = 0;
        _msg.text = _templates(k)[0].$2;
      });
  bool _busy = false;
  String? _error;
  Map<String, dynamic> _waStyles = const {};
  bool _useTpl = false;
  bool _urgent = false;

  @override
  void initState() {
    super.initState();
    if (widget.hasPhone) {
      context.read<AdminRepository>().waReady().then((r) {
        if (mounted && r['ready'] == true) setState(() => _waStyles = Map<String, dynamic>.from(r['styles'] as Map? ?? const {}));
      }).catchError((_) {});
    }
  }

  /// Template for this offer: calm for a message-only offer, gift (or urgent) when there is a discount.
  String get _waStyle => _kind == 'none' ? 'calm' : (_urgent && _waStyles['urgent'] == true ? 'urgent' : (_waStyles['gift'] == true ? 'gift' : 'urgent'));
  bool get _waOk => widget.hasPhone && _waStyles[_waStyle] == true;

  @override
  void dispose() {
    _value.dispose();
    _days.dispose();
    _msg.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final value = int.tryParse(_value.text.trim()) ?? 0;
    final days = int.tryParse(_days.text.trim()) ?? 3;
    if (_kind == 'percentage' && (value < 1 || value > 90)) return setState(() => _error = 'النسبة من 1 لـ 90.');
    if (_kind == 'fixed' && (value < 1 || value > 5000)) return setState(() => _error = 'القيمة من 1 لـ 5000.');
    if (days < 1 || days > 30) return setState(() => _error = 'المدة من 1 لـ 30 يوم.');
    if (_msg.text.trim().length < 3) return setState(() => _error = 'اكتب رسالة.');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await context.read<AdminRepository>().sendVisitorOffer(widget.sid, {
        'kind': _kind,
        'value': _kind == 'free_shipping' || _kind == 'none' ? 0 : value,
        'days': days,
        'message': _msg.text.trim(),
        if (_useTpl && _waOk) 'wa_style': _waStyle,
      });
      if (mounted) Navigator.pop(context, r);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = errorText(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('عرض للزائر'),
      content: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(spacing: 6, children: [
            for (final k in const [('percentage', 'نسبة ٪'), ('fixed', 'مبلغ'), ('free_shipping', 'شحن مجاني'), ('none', 'رسالة بس')])
              ChoiceChip(label: Text(k.$2), selected: _kind == k.$1, onSelected: (_) => _pickKind(k.$1)),
          ]),
          const SizedBox(height: 8),
          Wrap(spacing: 6, children: [
            for (final e in _templates(_kind).indexed)
              ActionChip(
                avatar: Icon(Icons.chat_bubble_outline, size: 14, color: _tpl == e.$1 ? kOrange : kMuted),
                label: Text(e.$2.$1),
                side: BorderSide(color: _tpl == e.$1 ? kOrange : kLine),
                onPressed: () => setState(() {
                  _tpl = e.$1;
                  _msg.text = e.$2.$2;
                }),
              ),
          ]),
          if (_kind == 'percentage' || _kind == 'fixed') ...[
            const SizedBox(height: 10),
            TextField(controller: _value, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: _kind == 'percentage' ? 'نسبة الخصم' : 'قيمة الخصم بالجنيه')),
          ],
          if (_kind != 'none') ...[
            const SizedBox(height: 10),
            TextField(controller: _days, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'صالح كام يوم')),
          ],
          const SizedBox(height: 10),
          TextField(controller: _msg, maxLines: 8, decoration: const InputDecoration(labelText: 'الرسالة', helperText: 'استخدم {code} و{discount} و{days}')),
          if (_waOk) ...[
            const SizedBox(height: 6),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: _useTpl,
              onChanged: (v) => setState(() => _useTpl = v ?? false),
              title: const Text('ابعتها واتساب من رقم الشركة', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
              subtitle: const Text('بقالب Meta المعتمد، وكل رسالة بتتحاسب. بتتبعت بس لو علّمت هنا.', style: TextStyle(fontSize: 12)),
            ),
            if (_useTpl && _kind != 'none' && _waStyles['gift'] == true && _waStyles['urgent'] == true)
              Wrap(spacing: 6, children: [
                ChoiceChip(label: const Text('هدية'), selected: !_urgent, onSelected: (_) => setState(() => _urgent = false)),
                ChoiceChip(label: const Text('مستعجل'), selected: _urgent, onSelected: (_) => setState(() => _urgent = true)),
              ]),
          ],
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
        ]),
      ),
      actions: [
        TextButton(onPressed: _busy ? null : () => Navigator.pop(context), child: const Text('إلغاء')),
        FilledButton(onPressed: _busy ? null : _send, child: Text(_busy ? 'بيتبعت…' : 'ابعت')),
      ],
    );
  }
}
