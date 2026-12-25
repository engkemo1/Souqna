import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_item_photo.dart';
import 'admin_visit_sheet.dart';
import 'admin_visitors_screen.dart';

String _t(Object? v) => v == null ? '' : v.toString();
int _i(Object? v) => v is num ? v.toInt() : (int.tryParse(_t(v)) ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];

const _ranges = <String, String>{'today': 'آخر 24 ساعة', '7d': '7 أيام', '30d': '30 يوم'};
const _segments = <String, String>{'cart': 'سابوا سلة', 'viewed': 'اتفرجوا على منتجات', 'all': 'كل اللي دخلوا'};
const _kinds = <String, String>{'none': 'رسالة بس', 'percentage': 'خصم ٪', 'fixed': 'خصم بمبلغ', 'free_shipping': 'شحن مجاني'};
const _states = <String, (String, Color)>{
  'waiting': ('الرسالة مستنياه', kOrangeInk),
  'seen': ('شاف الرسالة', Color(0xFF1A56C4)),
  'clicked': ('فتح العرض', kOk),
  'closed': ('قفل الرسالة', kMuted),
  'expired': ('الرسالة خلصت', kMuted),
};

/// «من غير إشعارات»: people who came in and never allowed notifications. Each one shows the best way to reach them,
/// and one message can wait on the site for the whole group.
class AdminSilentScreen extends StatefulWidget {
  const AdminSilentScreen({super.key});

  @override
  State<AdminSilentScreen> createState() => _AdminSilentScreenState();
}

class _AdminSilentScreenState extends State<AdminSilentScreen> {
  final _items = <Map<String, dynamic>>[];
  String _range = '7d';
  String _segment = 'cart';
  Map<String, dynamic> _data = {};
  int _page = 0;
  int _pages = 1;
  int _gen = 0;
  bool _loading = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load(reset: true);
  }

  Future<void> _load({bool reset = false}) async {
    if (_loading && !reset) return;
    final gen = ++_gen;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final d = _m(await context.read<AdminRepository>().adminCall('GET', '/visitors/silent', query: {'range': _range, 'segment': _segment, 'page': '${reset ? 1 : _page + 1}'}));
      if (!mounted || gen != _gen) return;
      setState(() {
        if (reset) _items.clear();
        _items.addAll(_l(d['items']));
        _data = d;
        _page = _i(d['page']);
        _pages = _i(d['pages']);
        _loading = false;
      });
    } catch (e) {
      if (!mounted || gen != _gen) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  Future<void> _auto(bool on) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await context.read<AdminRepository>().adminCall('PUT', '/visitors/auto', body: {'silent_on': on});
      if (mounted) setState(() => _data = {..._data, 'auto': on});
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _group() async {
    final count = _i(_m(_data['segments'])[_segment]);
    final messenger = ScaffoldMessenger.of(context);
    final r = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _GroupSheet(range: _range, segment: _segment, count: count),
    );
    if (r == null || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text('الرسالة مستنية ${_i(r['count'])} زائر${_t(r['code']).isEmpty ? '' : ' · الكود ${_t(r['code'])}'}')));
    _load(reset: true);
  }

  Widget _kpi(IconData icon, String value, String label, Color c) => Expanded(
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 3),
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
          child: Column(children: [
            Icon(icon, size: 19, color: c),
            const SizedBox(height: 3),
            FittedBox(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 16))),
            Text(label, textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 10.5)),
          ]),
        ),
      );

  Widget _person(Map<String, dynamic> v) {
    final name = _t(v['name']);
    final phone = _t(v['phone']);
    final cart = _i(v['cart_value']);
    final items = _t(v['items']);
    final stopped = v['opted_out'] == true;
    final state = _states[_t(_m(v['message'])['state'])];
    final first = name.trim().split(' ').first;
    final hello = 'أهلاً ${first.isEmpty ? 'يا فندم' : first}،';
    final text = cart > 0
        ? '$hello سلتك على Twist لسه فيها: ${items.isEmpty ? 'منتجاتك' : items} ($cart ج.م). محتاج مساعدة تكمّل طلبك؟\nhttps://twistegy.com/market-cart?src=whatsapp&camp=silent'
        : '$hello شكرًا إنك زرت Twist. محتاج مساعدة تلاقي حاجة معينة؟\nhttps://twistegy.com/?src=whatsapp&camp=silent';
    Widget tag(String t, Color c) => Text(t, style: TextStyle(color: c, fontSize: 11.5, fontWeight: FontWeight.w800));
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: Colors.white,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
        child: InkWell(
          onTap: () => showVisitSheet(context, _t(v['id']), onChanged: () => _load(reset: true)),
          child: Padding(
            padding: const EdgeInsetsDirectional.fromSTEB(13, 10, 6, 10),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Flexible(child: Text(name.isEmpty ? 'زائر مجهول' : name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                    if (cart > 0) Padding(padding: const EdgeInsetsDirectional.only(start: 8), child: Text(formatEgp(cart), style: const TextStyle(fontWeight: FontWeight.w900, color: kOrangeInk, fontSize: 13))),
                  ]),
                  Text([visitAgo(_t(v['last_seen'])), '${_i(v['pages'])} صفحة', _t(v['place']), items].where((e) => e.isNotEmpty).join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12)),
                  if (stopped || v['wa_asked'] == true || state != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 3),
                      child: Wrap(spacing: 10, children: [
                        if (stopped) tag('موقّف الرسايل', kSale),
                        if (v['wa_asked'] == true) tag('طلب تذكير واتساب', kOk),
                        if (state != null) tag(state.$1, state.$2),
                      ]),
                    ),
                ]),
              ),
              if (!stopped && cart > 0)
                IconButton(
                  tooltip: 'ابعت عرض',
                  icon: const Icon(Icons.card_giftcard_rounded, color: kOrange),
                  onPressed: () async {
                    await startVisitorOffer(context, sid: _t(v['id']), name: name, items: items, total: cart, hasPhone: phone.isNotEmpty);
                    if (mounted) _load(reset: true);
                  },
                ),
              if (_t(v['channel']) == 'whatsapp')
                IconButton(tooltip: 'واتساب', icon: const Icon(Icons.chat_rounded, color: Color(0xFF128C4A)), onPressed: () => openAppLink(context, '${whatsappLink(phone)}?text=${Uri.encodeComponent(text)}', external: true)),
            ]),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = _m(_data['people']);
    final r = _m(_data['results']);
    final segs = _m(_data['segments']);
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'من غير إشعارات', subtitle: 'ناس دخلت ومفعّلتش الإشعارات، ووصّلهم إزاي'),
      bottomNavigationBar: _i(segs[_segment]) == 0
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 6, 14, 10),
                child: FilledButton.icon(style: FilledButton.styleFrom(backgroundColor: kOrange), onPressed: _group, icon: const Icon(Icons.send_rounded, size: 18), label: Text('سيب رسالة لـ ${_i(segs[_segment])} زائر')),
              ),
            ),
      body: RefreshIndicator(
        onRefresh: () => _load(reset: true),
        child: _data.isEmpty
            ? scrollableState(context, _error != null ? ErrorView(message: errorText(_error), onRetry: () => _load(reset: true)) : const LoadingView())
            : ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(12, 12, 12, 24),
                children: [
                  Row(children: [
                    _kpi(Icons.notifications_off_rounded, '${_i(p['silent'])}', 'من غير إشعارات', kOrangeInk),
                    _kpi(Icons.chat_rounded, '${_i(p['whatsapp'])}', 'ليهم رقم', const Color(0xFF128C4A)),
                    _kpi(Icons.visibility_rounded, '${_i(r['seen'])}', 'شافوا رسالتنا', const Color(0xFF1A56C4)),
                    _kpi(Icons.shopping_bag_rounded, '${_i(r['orders'])}', 'طلبوا بالكود', kOk),
                  ]),
                  const SizedBox(height: 10),
                  Container(
                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                    child: Material(
                      color: Colors.transparent,
                      child: SwitchListTile(
                        value: _data['auto'] == true,
                        activeThumbColor: kOk,
                        title: const Text('تذكير تلقائي لما يرجع الموقع', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                        subtitle: const Text('كارت «سلتك لسه مستنياك» من غير خصم، مرة كل 3 أيام', style: TextStyle(fontSize: 12)),
                        onChanged: _auto,
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(spacing: 6, children: [
                    for (final e in _ranges.entries)
                      ChoiceChip(
                        showCheckmark: false,
                        label: Text(e.value),
                        selected: _range == e.key,
                        onSelected: (_) {
                          _range = e.key;
                          _load(reset: true);
                        },
                      ),
                  ]),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(children: [
                      for (final e in _segments.entries)
                        Padding(
                          padding: const EdgeInsetsDirectional.only(end: 6),
                          child: ChoiceChip(
                            showCheckmark: false,
                            label: Text('${e.value} (${_i(segs[e.key])})'),
                            selected: _segment == e.key,
                            onSelected: (_) {
                              _segment = e.key;
                              _load(reset: true);
                            },
                          ),
                        ),
                    ]),
                  ),
                  const SizedBox(height: 8),
                  if (_loading) const LinearProgressIndicator(minHeight: 2, color: kOrange),
                  if (_error != null) ErrorView(message: errorText(_error), onRetry: () => _load(reset: true)),
                  if (_items.isEmpty && !_loading && _error == null) const EmptyView(message: 'مفيش حد في المجموعة دي.', icon: Icons.notifications_active_outlined),
                  for (final v in _items) _person(v),
                  if (_page < _pages && !_loading) OutlinedButton(onPressed: _load, child: const Text('عرض المزيد')),
                ],
              ),
      ),
    );
  }
}

/// The «waits for them on the site» message for hand-picked visits. Answers {count, code} when it was sent.
Future<Map<String, dynamic>?> showSiteMessageSheet(BuildContext context, List<String> sids) => showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _GroupSheet(range: '30d', segment: 'all', count: sids.length, sids: sids),
    );

class _GroupSheet extends StatefulWidget {
  const _GroupSheet({required this.range, required this.segment, required this.count, this.sids});

  /// Hand-picked visits; null = the whole group.
  final List<String>? sids;

  final String range;
  final String segment;
  final int count;

  @override
  State<_GroupSheet> createState() => _GroupSheetState();
}

class _GroupSheetState extends State<_GroupSheet> {
  final _value = TextEditingController(text: '10');
  final _days = TextEditingController(text: '3');
  final _min = TextEditingController(text: '0');
  final _title = TextEditingController();
  final _body = TextEditingController();
  String _kind = 'none';
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _fill();
  }

  @override
  void dispose() {
    for (final c in [_value, _days, _min, _title, _body]) {
      c.dispose();
    }
    super.dispose();
  }

  void _fill() {
    final cart = widget.segment == 'cart';
    final offer = _kind != 'none';
    _title.text = offer ? (cart ? '{discount} على سلتك' : '{discount} على طلبك') : (cart ? 'سلتك لسه مستنياك' : 'رجعتلنا؟ في جديد');
    _body.text = offer
        ? (cart ? '{items}\nاستخدم الكود {code} خلال {days} أيام.' : 'الكود {code} شغال {days} أيام على أي محل.')
        : (cart ? '{items}\nكمّل طلبك من مكان ما وقفت.' : 'محلات بنها نزّلت حاجات جديدة. اتفرج عليها.');
  }

  String _show(String t) {
    final label = _kind == 'percentage' ? 'خصم ${_value.text}%' : (_kind == 'fixed' ? 'خصم ${_value.text} ج.م' : 'شحن مجاني');
    return t.replaceAll('{discount}', label).replaceAll('{days}', _days.text).replaceAll('{code}', 'WELCXXXX').replaceAll('{items}', 'فستان ستان، شنطة كروس');
  }

  Future<void> _send() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final nav = Navigator.of(context);
    try {
      final r = _m(await context.read<AdminRepository>().adminCall('POST', '/visitors/silent/message', body: {
        if (widget.sids != null) 'sids': widget.sids,
        'range': widget.range,
        'segment': widget.segment,
        'kind': _kind,
        'value': _kind == 'percentage' || _kind == 'fixed' ? (int.tryParse(_value.text.trim()) ?? 0) : 0,
        'days': int.tryParse(_days.text.trim()) ?? 3,
        'min_subtotal': int.tryParse(_min.text.trim()) ?? 0,
        'title': _title.text.trim(),
        'body': _body.text.trim(),
      }));
      nav.pop(r);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = errorText(e);
        });
      }
    }
  }

  Widget _num(TextEditingController c, String label) => Expanded(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 3),
          child: TextField(controller: c, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: label, isDense: true), onChanged: (_) => setState(() {})),
        ),
      );

  @override
  Widget build(BuildContext context) => SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('رسالة تستناهم على الموقع', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
            Text('${widget.sids != null ? 'اللي اخترتهم' : _segments[widget.segment]} · ${widget.count} زائر. بتظهر كارت أول ما يفتحوا Twist تاني.', style: const TextStyle(color: kMuted, fontSize: 12.5)),
            const SizedBox(height: 10),
            Wrap(spacing: 8, children: [
              for (final e in _kinds.entries)
                ChoiceChip(
                  showCheckmark: false,
                  label: Text(e.value),
                  selected: _kind == e.key,
                  onSelected: (_) => setState(() {
                    _kind = e.key;
                    if (_kind == 'fixed') _value.text = '30';
                    if (_kind == 'percentage') _value.text = '10';
                    _fill();
                  }),
                ),
            ]),
            if (_kind != 'none') ...[
              const SizedBox(height: 8),
              Row(children: [if (_kind != 'free_shipping') _num(_value, _kind == 'percentage' ? 'النسبة ٪' : 'المبلغ'), _num(_days, 'أيام'), _num(_min, 'أقل طلب')]),
            ],
            const SizedBox(height: 10),
            TextField(controller: _title, maxLength: 90, decoration: const InputDecoration(labelText: 'العنوان', isDense: true, counterText: ''), onChanged: (_) => setState(() {})),
            const SizedBox(height: 10),
            TextField(controller: _body, maxLength: 400, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'الرسالة', counterText: ''), onChanged: (_) => setState(() {})),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('هيشوفها كده', style: TextStyle(color: kMuted, fontSize: 11)),
                Text(_show(_title.text), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                Text(_show(_body.text), style: const TextStyle(color: kMuted, height: 1.6, fontSize: 13)),
              ]),
            ),
            if (_kind != 'none') Padding(padding: const EdgeInsets.only(top: 8), child: Text('الخصم على حساب Twist. كود واحد للمجموعة، مرة لكل رقم موبايل، وبحد أقصى ${widget.count} استخدام.', style: const TextStyle(color: kOrangeInk, fontSize: 12))),
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
            const SizedBox(height: 12),
            FilledButton(style: FilledButton.styleFrom(backgroundColor: kOrange), onPressed: _busy || _title.text.trim().length < 3 ? null : _send, child: Text(_busy ? 'لحظة…' : 'سيبها لـ ${widget.count} زائر')),
          ]),
        ),
      );
}
