import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import 'admin_silent_screen.dart';
import 'admin_visit_sheet.dart';
import 'admin_visitor_insights.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

const _ranges = [('today', 'النهاردة'), ('yesterday', 'امبارح'), ('7d', '٧ أيام'), ('30d', '٣٠ يوم')];

/// Everything about the people on the site, in four short pages: every visit, the carts left behind, why orders are lost, and the automatic reminder.
class AdminVisitorsScreen extends StatefulWidget {
  const AdminVisitorsScreen({super.key, this.initialTab = 0});

  /// 0 visits · 1 left carts · 2 analysis · 3 automatic reminder
  final int initialTab;

  @override
  State<AdminVisitorsScreen> createState() => _AdminVisitorsScreenState();
}

class _AdminVisitorsScreenState extends State<AdminVisitorsScreen> {
  late String _range = widget.initialTab == 1 ? '7d' : 'today';

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 4,
      initialIndex: widget.initialTab,
      child: Scaffold(
        backgroundColor: kBg,
        appBar: navyAppBar(title: 'الزوار', actions: [
          IconButton(tooltip: 'من غير إشعارات', icon: const Icon(Icons.notifications_off_outlined, color: Colors.white), onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const AdminSilentScreen()))),
          PopupMenuButton<String>(
            tooltip: 'الفترة',
            initialValue: _range,
            onSelected: (v) => setState(() => _range = v),
            itemBuilder: (_) => [for (final r in _ranges) PopupMenuItem(value: r.$1, child: Text(r.$2))],
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Text(_ranges.firstWhere((r) => r.$1 == _range).$2, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13)),
                const Icon(Icons.arrow_drop_down, color: Colors.white),
              ]),
            ),
          ),
        ]),
        body: Column(children: [
          const Material(
            color: Colors.white,
            child: TabBar(isScrollable: true, tabAlignment: TabAlignment.center, tabs: [Tab(text: 'الزيارات'), Tab(text: 'السلات المتروكة'), Tab(text: 'التحليل'), Tab(text: 'التذكير التلقائي')]),
          ),
          Expanded(
            child: TabBarView(children: [
              _VisitsPage(key: ValueKey('v$_range'), range: _range),
              _CartsPage(key: ValueKey('c$_range'), range: _range),
              VisitorInsightsPage(key: ValueKey('i$_range'), range: _range),
              const VisitorAutoPage(),
            ]),
          ),
        ]),
      ),
    );
  }
}

/* ------------------------------------------------------------- the visits */

class _VisitsPage extends StatefulWidget {
  const _VisitsPage({super.key, required this.range});

  final String range;

  @override
  State<_VisitsPage> createState() => _VisitsPageState();
}

const _sorts = <String, String>{'recent': 'الأحدث', 'score': 'الأكثر اهتمامًا', 'cart': 'أكبر سلة', 'long': 'الأطول وقتًا', 'pages': 'الأكثر تصفحًا', 'follow': 'ميعاد المتابعة'};
const _filterGroups = <(String, String, Map<String, String>)>[
  ('heat', 'الاهتمام', {'hot': 'مهتم جدًا', 'warm': 'مهتم'}),
  ('crm', 'المتابعة', {'due': 'ميعادها جه', 'none': 'محدش كلمهم', 'contacted': 'اتكلمنا معاه', 'waiting': 'مستني رده', 'won': 'اشترى', 'lost': 'مش مهتم', 'starred': 'مهمين', 'note': 'عليهم ملاحظة'}),
  ('contact', 'التواصل', {'phone': 'ليه رقم', 'none': 'من غير رقم'}),
  ('push', 'الإشعارات', {'yes': 'مفعّلها', 'no': 'مش مفعّلها'}),
  ('kind', 'الزائر', {'new': 'أول مرة', 'back': 'راجع تاني'}),
  ('source', 'جاي من', {'app': 'الأبلكيشن', 'facebook': 'فيسبوك', 'instagram': 'إنستجرام', 'whatsapp': 'واتساب', 'tiktok': 'تيك توك', 'google': 'جوجل', 'push': 'إشعار', 'direct': 'مباشر', 'other': 'موقع تاني'}),
  ('device', 'الجهاز', {'mobile': 'موبايل', 'desktop': 'كمبيوتر', 'tablet': 'تابلت'}),
  ('min_cart', 'قيمة السلة', {'300': 'من 300 ج.م', '1000': 'من 1000 ج.م', '2000': 'من 2000 ج.م'}),
];

/// Ready-made questions the team asks every day.
const _views = <(String, Map<String, String>)>[
  ('محتاجين مكالمة', {'filter': 'abandoned', 'contact': 'phone', 'crm': 'none', 'sort': 'cart', 'people': '1'}),
  ('مهتمين جدًا', {'heat': 'hot', 'sort': 'score', 'people': '1'}),
  ('متابعات النهاردة', {'crm': 'due', 'sort': 'follow', 'people': '1'}),
];

class _VisitsPageState extends State<_VisitsPage> with AutomaticKeepAliveClientMixin {
  final _items = <Map<String, dynamic>>[];
  final _picked = <String>{};
  Map<String, dynamic> _cards = {};
  Map<String, dynamic> _prev = {};
  List<Map<String, dynamic>> _alerts = [];
  int _unseen = 0;

  /// filter, sort, people and every filter group; only what is set.
  Map<String, String> _q = {};
  String _term = '';
  int _total = 0;
  int _page = 0;
  int _pages = 1;
  int _gen = 0;
  bool _busy = false;
  Object? _error;
  Timer? _debounce;

  int get _active => _filterGroups.where((g) => _q[g.$1] != null).length + (_q['people'] != null ? 1 : 0) + (_q['sort'] != null ? 1 : 0);

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _load(reset: true);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _load({bool reset = false}) async {
    if (!reset && _busy) return;
    final gen = ++_gen;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final d = _m(await context.read<AdminRepository>().adminCall('GET', '/visitors', query: {..._q, 'range': widget.range, 'page': '${reset ? 1 : _page + 1}', if (_term.isNotEmpty) 'q': _term}));
      if (!mounted || gen != _gen) return;
      setState(() {
        if (reset) {
          _items.clear();
          _picked.clear();
        }
        _items.addAll(_l(d['sessions']));
        _total = _n(d['total']).toInt();
        _page = _n(d['page']).toInt();
        _pages = _n(d['pages']).toInt();
        if (d['stats'] is Map) {
          _cards = _m(_m(d['stats'])['cards']);
          _prev = _m(_m(d['stats'])['prev']);
        }
        if (d['alerts'] is Map) {
          _alerts = _l(_m(d['alerts'])['items']);
          _unseen = _n(_m(d['alerts'])['unseen']).toInt();
        }
        _busy = false;
      });
    } catch (e) {
      if (!mounted || gen != _gen) return;
      setState(() {
        _error = e;
        _busy = false;
      });
    }
  }

  void _set(Map<String, String> q) {
    _q = q;
    _load(reset: true);
  }

  void _pick(String f) => _set({..._q}
    ..remove('filter')
    ..addAll(f == 'all' ? const {} : {'filter': f}));

  void _toggle(String id) => setState(() {
        if (!_picked.remove(id)) _picked.add(id);
      });

  Future<void> _seen() async {
    setState(() => _unseen = 0);
    try {
      await context.read<AdminRepository>().adminCall('POST', '/visitors/alerts/seen', body: <String, dynamic>{});
    } catch (_) {
      // It stays unread on the server and shows again next time.
    }
  }

  Future<void> _message() async {
    final messenger = ScaffoldMessenger.of(context);
    final r = await showSiteMessageSheet(context, _picked.toList());
    if (r == null || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text('الرسالة مستنية ${_n(r['count']).toInt()} زائر${_t(r['code']).isEmpty ? '' : ' · الكود ${_t(r['code'])}'}')));
    setState(_picked.clear);
  }

  Future<void> _filters() async {
    var q = {..._q};
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (s) => StatefulBuilder(builder: (s, setS) {
        Widget group(String key, String title, Map<String, String> options) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Padding(padding: const EdgeInsets.only(top: 12, bottom: 4), child: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
              Wrap(spacing: 7, children: [
                for (final e in options.entries)
                  ChoiceChip(
                    showCheckmark: false,
                    label: Text(e.value),
                    selected: (q[key] ?? (key == 'sort' ? 'recent' : '')) == e.key,
                    onSelected: (on) => setS(() => on && !(key == 'sort' && e.key == 'recent') ? q[key] = e.key : q.remove(key)),
                  ),
              ]),
            ]);
        return SafeArea(
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(s).height * .85),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Flexible(
                child: ListView(shrinkWrap: true, padding: const EdgeInsets.symmetric(horizontal: 18), children: [
                  const Text('فلاتر وترتيب', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    activeThumbColor: kOrange,
                    title: const Text('شخص مرة واحدة', style: TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: const Text('آخر زيارة لكل شخص بدل كل زياراته'),
                    value: q['people'] == '1',
                    onChanged: (v) => setS(() => v ? q['people'] = '1' : q.remove('people')),
                  ),
                  group('sort', 'الترتيب', _sorts),
                  for (final g in _filterGroups) group(g.$1, g.$2, g.$3),
                  const SizedBox(height: 12),
                ]),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: Row(children: [
                  Expanded(child: OutlinedButton(onPressed: () => setS(() => q = {if (q['filter'] != null) 'filter': q['filter']!}), child: const Text('امسح الكل'))),
                  const SizedBox(width: 10),
                  Expanded(flex: 2, child: FilledButton(onPressed: () => Navigator.pop(s, true), child: const Text('اعرض'))),
                ]),
              ),
            ]),
          ),
        );
      }),
    );
    if (ok == true && mounted) _set(q);
  }

  /// A number with its change against the period before; tapping it filters the list.
  Widget _kpi(String label, String value, String? prevKey, String hint, {String? filter, bool inverse = false}) {
    final was = prevKey == null ? 0 : _n(_prev[prevKey]);
    final now = prevKey == null ? 0 : _n(_cards[prevKey]);
    final delta = was < 5 ? null : ((now - was) / was * 100).round();
    final good = delta != null && (inverse ? delta <= 0 : delta >= 0);
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 8),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: filter == null ? null : () => _pick(filter),
          child: Container(
            width: 146,
            padding: const EdgeInsets.fromLTRB(12, 9, 12, 8),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text(label, style: const TextStyle(color: kMuted, fontSize: 12))),
                if (delta != null) Icon(delta >= 0 ? Icons.arrow_upward_rounded : Icons.arrow_downward_rounded, size: 13, color: good ? kOk : kSale),
                if (delta != null) Text('${delta.abs()}%', style: TextStyle(color: good ? kOk : kSale, fontWeight: FontWeight.w800, fontSize: 11.5)),
              ]),
              FittedBox(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 21, color: kNavy, height: 1.35))),
              Text(hint, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 10.5)),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _stage(String key, String label, Object? n) => Padding(
        padding: const EdgeInsetsDirectional.only(end: 6),
        child: ChoiceChip(showCheckmark: false, label: Text('$label ${_n(n).toInt()}'), selected: (_q['filter'] ?? 'all') == key, onSelected: (_) => _pick(key)),
      );

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final c = _cards;
    return Column(children: [
      Expanded(
        child: RefreshIndicator(
          onRefresh: () => _load(reset: true),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 40),
            children: [
              if (c.isNotEmpty)
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(children: [
                    _kpi('الزيارات', '${_n(c['sessions']).toInt()}', 'sessions', '${_n(c['visitors']).toInt()} شخص', filter: 'all'),
                    _kpi('سابوا سلة', '${_n(c['abandoned']).toInt()}', 'abandoned', 'بقيمة ${formatEgp(_n(c['lostValue']))}', filter: 'abandoned', inverse: true),
                    _kpi('طلبوا', '${_n(c['ordered']).toInt()}', 'ordered', '${_n(c['realOrders']).toInt()} طلب في النظام', filter: 'ordered'),
                    _kpi('نسبة الشراء', c['convRate'] == null ? '-' : '${c['convRate']}%', null, 'متوسط ${c['avgPages'] ?? 0} صفحة'),
                    _kpi('حصلتلهم مشكلة', '${_n(c['errors']).toInt()}', 'errors', 'خطأ أو طلب فشل', filter: 'error', inverse: true),
                  ]),
                ),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(
                  child: TextField(
                    decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'اسم، رقم، منتج، مدينة، ملاحظة', isDense: true),
                    onChanged: (v) {
                      _debounce?.cancel();
                      _debounce = Timer(const Duration(milliseconds: 450), () {
                        _term = v.trim();
                        _load(reset: true);
                      });
                    },
                  ),
                ),
                const SizedBox(width: 6),
                Badge(isLabelVisible: _active > 0, label: Text('$_active'), child: IconButton.filledTonal(tooltip: 'فلاتر وترتيب', onPressed: _filters, icon: const Icon(Icons.tune_rounded))),
              ]),
              const SizedBox(height: 6),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(children: [
                  for (final v in _views)
                    Padding(
                      padding: const EdgeInsetsDirectional.only(end: 6),
                      child: FilterChip(
                        avatar: const Icon(Icons.bookmark_outline_rounded, size: 16),
                        showCheckmark: false,
                        label: Text(v.$2['crm'] == 'due' && _n(c['due']) > 0 ? '${v.$1} (${_n(c['due']).toInt()})' : v.$1),
                        selected: mapEquals(_q, v.$2),
                        onSelected: (on) => _set(on ? {...v.$2} : {}),
                      ),
                    ),
                ]),
              ),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(children: [
                  _stage('all', 'الكل', c['sessions']),
                  _stage('live', 'دلوقتي', c['live']),
                  _stage('abandoned', 'سابوا السلة', c['abandoned']),
                  _stage('checkout', 'وقفوا في الدفع', c['checkout']),
                  _stage('ordered', 'طلبوا', c['ordered']),
                  _stage('zero', 'بحثوا ومالقوش', c['zero']),
                  _stage('error', 'مشاكل', c['errors']),
                  _stage('bounced', 'مشيوا على طول', c['bounced']),
                ]),
              ),
              if (_unseen > 0 && _alerts.isNotEmpty)
                Container(
                  margin: const EdgeInsets.only(top: 6),
                  padding: const EdgeInsetsDirectional.only(start: 12, end: 4),
                  decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(14)),
                  child: Row(children: [
                    const Icon(Icons.notifications_active_outlined, size: 19, color: kOrangeInk),
                    const SizedBox(width: 8),
                    Expanded(
                      child: InkWell(
                        onTap: _t(_alerts.first['sid']).isEmpty ? null : () => showVisitSheet(context, _t(_alerts.first['sid'])),
                        child: Text(_t(_alerts.first['text']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                      ),
                    ),
                    TextButton(onPressed: _seen, child: Text(_unseen > 1 ? 'شفت الـ $_unseen' : 'شفته')),
                  ]),
                ),
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Text('$_total ${_q['people'] == '1' ? 'شخص' : 'زيارة'} · ${_sorts[_q['sort'] ?? 'recent']} · اضغط مطوّل للتحديد', style: const TextStyle(color: kMuted, fontSize: 12)),
              ),
              if (_busy && _items.isEmpty) const Padding(padding: EdgeInsets.all(40), child: LoadingView()),
              if (_error != null && _items.isEmpty) ErrorView(message: errorText(_error), onRetry: () => _load(reset: true)),
              if (!_busy && _error == null && _items.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('مفيش حد بالفلتر ده.', style: TextStyle(color: kMuted)))),
              for (final s in _items)
                VisitCard(
                  visit: s,
                  picked: _picked.contains(_t(s['id'])),
                  onLongPress: () => _toggle(_t(s['id'])),
                  onTap: () => _picked.isNotEmpty ? _toggle(_t(s['id'])) : showVisitSheet(context, _t(s['id'])),
                ),
              if (_items.isNotEmpty && _page < _pages) OutlinedButton(onPressed: _busy ? null : _load, child: Text(_busy ? 'ثواني…' : 'اعرض أكتر')),
            ],
          ),
        ),
      ),
      if (_picked.isNotEmpty)
        Material(
          color: Colors.white,
          elevation: 8,
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(6, 8, 12, 8),
              child: Row(children: [
                IconButton(tooltip: 'إلغاء التحديد', onPressed: () => setState(_picked.clear), icon: const Icon(Icons.close)),
                Expanded(child: Text('${_picked.length} متحددين', style: const TextStyle(fontWeight: FontWeight.w800))),
                FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size(0, 44)),
                  onPressed: _picked.length > 200 ? null : _message,
                  icon: const Icon(Icons.send_rounded, size: 17),
                  label: const Text('رسالة على الموقع'),
                ),
              ]),
            ),
          ),
        ),
    ]);
  }
}

/* ---------------------------------------------------------- the left carts */

class _CartsPage extends StatefulWidget {
  const _CartsPage({super.key, required this.range});

  final String range;

  @override
  State<_CartsPage> createState() => _CartsPageState();
}

class _CartsPageState extends State<_CartsPage> with AutomaticKeepAliveClientMixin {
  late Future<Map<String, dynamic>> _future = _load();
  String _show = 'all';

  @override
  bool get wantKeepAlive => true;

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().abandonedCarts(limit: 40, range: widget.range);

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {
      // Shown by the builder.
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return RefreshIndicator(
      onRefresh: _refresh,
      child: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return scrollableState(context, const LoadingView());
          if (snap.hasError) return scrollableState(context, ErrorView(message: errorText(snap.error), onRetry: _refresh));
          final d = snap.requireData;
          final all = _l(d['items']);
          bool phone(Map<String, dynamic> v) => _t(v['phone']).isNotEmpty;
          bool offered(Map<String, dynamic> v) => _t(v['offer_at']).isNotEmpty;
          final filters = <(String, String, bool Function(Map<String, dynamic>))>[
            ('all', 'الكل', (_) => true),
            ('new', 'لسه ماتبعتلهمش', (v) => !offered(v)),
            ('phone', 'ليهم رقم', phone),
            ('big', 'فوق 1000', (v) => _n(v['cart_value']) >= 1000),
            ('sent', 'اتبعتلهم', offered),
          ];
          final items = all.where(filters.firstWhere((f) => f.$1 == _show).$3).toList();
          return ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 40),
            children: [
              Text('${_n(d['total']).toInt()} سلة بقيمة ${formatEgp(_n(d['value']))} · ${_n(d['reachable']).toInt()} نقدر نكلمهم', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
              const SizedBox(height: 8),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(children: [
                  for (final f in filters)
                    Padding(
                      padding: const EdgeInsetsDirectional.only(end: 8),
                      child: ChoiceChip(showCheckmark: false, label: Text('${f.$2} (${all.where(f.$3).length})'), selected: _show == f.$1, onSelected: (_) => setState(() => _show = f.$1)),
                    ),
                ]),
              ),
              const SizedBox(height: 8),
              if (items.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('مفيش سلات هنا 👌', style: TextStyle(color: kMuted)))),
              for (final v in items) CartCard(cart: v, onChanged: _refresh),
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
          Text(sent['pushed'] == true ? 'وصله إشعار على جهازه.' : (sent['on_site'] == true ? 'مش مفعّل الإشعارات: العرض هيظهرله كارت على الموقع أول ما يرجع.' : 'مفيش إشعار وصل (الزائر مش مفعّل الإشعارات).'), style: const TextStyle(fontWeight: FontWeight.w700)),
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
