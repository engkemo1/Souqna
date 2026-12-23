import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';

Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);

class _Aud {
  const _Aud(this.type, this.group, this.label, {this.store = false, this.phone = false});
  final String type;
  final String group;
  final String label;
  final bool store;
  final bool phone;
}

const _auds = <_Aud>[
  _Aud('customers_all', 'customers', 'كل العملاء'),
  _Aud('customers_recent', 'customers', 'اشتروا آخر ٣٠ يوم'),
  _Aud('customers_inactive', 'customers', 'اختفوا +٣٠ يوم'),
  _Aud('followers', 'customers', 'متابعين محل', store: true),
  _Aud('customer', 'customers', 'عميل واحد', phone: true),
  _Aud('stores_all', 'stores', 'كل المحلات'),
  _Aud('store', 'stores', 'محل واحد', store: true),
];

/// Notification centre: send an alert to shoppers or shops (everyone, a segment, or one), with ready-made messages.
class AdminNotifyScreen extends StatelessWidget {
  const AdminNotifyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        backgroundColor: kBg,
        appBar: AppBar(
          backgroundColor: kNavy,
          foregroundColor: Colors.white,
          title: const Text('مركز الإشعارات'),
          bottom: const TabBar(indicatorColor: kOrange, labelColor: Colors.white, unselectedLabelColor: Color(0xFFC2CAD6), tabs: [Tab(text: 'إرسال'), Tab(text: 'السجل')]),
        ),
        body: const TabBarView(children: [_SendTab(), _HistoryTab()]),
      ),
    );
  }
}

class _SendTab extends StatefulWidget {
  const _SendTab();

  @override
  State<_SendTab> createState() => _SendTabState();
}

class _SendTabState extends State<_SendTab> {
  Map<String, dynamic> _tpl = {};
  List<Map<String, dynamic>> _stores = [];
  String _type = 'customers_all';
  int? _storeId;
  final _phone = TextEditingController();
  final _title = TextEditingController();
  final _body = TextEditingController();
  Map<String, dynamic>? _est;
  String? _estErr;
  bool _busy = false;
  Timer? _debounce;

  AdminRepository get _repo => context.read<AdminRepository>();
  _Aud get _aud => _auds.firstWhere((a) => a.type == _type);
  bool get _ready => (!_aud.store || _storeId != null) && (!_aud.phone || _phone.text.replaceAll(RegExp(r'\D'), '').length >= 8);

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _phone.dispose();
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final t = _m(await _repo.adminCall('GET', '/notify/templates'));
      final s = _m(await _repo.adminCall('GET', '/notify/stores'));
      if (mounted) {
        setState(() {
          _tpl = t;
          _stores = _l(s['stores']);
        });
      }
    } catch (_) {}
    _estimate();
  }

  Map<String, dynamic> get _audience => {'type': _type, if (_storeId != null) 'storeId': _storeId, if (_phone.text.trim().isNotEmpty) 'phone': _phone.text.trim()};

  void _estimate() {
    _debounce?.cancel();
    setState(() {
      _est = null;
      _estErr = null;
    });
    if (!_ready) return;
    _debounce = Timer(const Duration(milliseconds: 350), () async {
      try {
        final e = _m(await _repo.adminCall('POST', '/notify/estimate', body: {'audience': _audience}));
        if (mounted) setState(() => _est = e);
      } catch (e) {
        if (mounted) setState(() => _estErr = errorText(e));
      }
    });
  }

  Future<void> _send() async {
    final bulk = const {'customers_all', 'customers_recent', 'customers_inactive', 'followers', 'stores_all'}.contains(_type);
    final who = _est == null
        ? _aud.label
        : _t(_est!['kind']) == 'stores'
            ? '${_t(_est!['label'])} (${_n(_est!['stores']).round()} محل)'
            : '${_t(_est!['label'])} (${_n(_est!['accounts']).round()} حساب · ${_n(_est!['phones']).round()} موبايل)';
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('تأكيد الإرسال'),
        content: Text('هتبعت إلى: $who\n\n«${_title.text.trim()}»\n${_body.text.trim()}'),
        actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('لأ')), FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('ابعت'))],
      ),
    );
    if (ok != true) return;
    setState(() => _busy = true);
    try {
      final r = _m(await _repo.adminCall('POST', '/notify/send', body: {'audience': _audience, 'title': _title.text.trim(), 'body': _body.text.trim(), 'confirm': bulk}));
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_n(r['stores']) > 0 ? 'اتبعت لـ ${_n(r['stores']).round()} محل' : 'اتبعت لـ ${_n(r['accounts']).round()} حساب و${_n(r['phones']).round()} موبايل')));
      _title.clear();
      _body.clear();
      setState(() {});
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _card(Widget child) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
        child: child,
      );

  @override
  Widget build(BuildContext context) {
    final tpls = _l(_aud.group == 'stores' ? _tpl['stores'] : _tpl['customers']);
    final can = _ready && _title.text.trim().length >= 2 && _body.text.trim().length >= 2 && !_busy;
    return ListView(padding: const EdgeInsets.all(14), children: [
      _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('١. هتبعت لمين؟', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
        const SizedBox(height: 10),
        for (final g in const ['customers', 'stores']) ...[
          Text(g == 'customers' ? 'العملاء' : 'المحلات', style: const TextStyle(color: kMuted, fontWeight: FontWeight.w700, fontSize: 12.5)),
          Wrap(spacing: 8, runSpacing: 4, children: [
            for (final a in _auds.where((a) => a.group == g))
              ChoiceChip(
                label: Text(a.label),
                selected: _type == a.type,
                onSelected: (_) {
                  setState(() => _type = a.type);
                  _estimate();
                },
              ),
          ]),
          const SizedBox(height: 8),
        ],
        if (_aud.store)
          DropdownButtonFormField<int>(
            key: ValueKey('store$_type'),
            initialValue: _storeId,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'المحل', isDense: true),
            items: [for (final s in _stores) DropdownMenuItem(value: _n(s['id']).toInt(), child: Text(_t(s['name'])))],
            onChanged: (v) {
              setState(() => _storeId = v);
              _estimate();
            },
          ),
        if (_aud.phone)
          TextField(controller: _phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'تليفون العميل', isDense: true), onChanged: (_) => _estimate()),
        const SizedBox(height: 8),
        Text(
          _estErr ??
              (_est == null
                  ? (_ready ? 'بنحسب…' : 'كمّل البيانات عشان نعرف هيوصل لكام واحد.')
                  : _t(_est!['kind']) == 'stores'
                      ? 'هيوصل لـ ${_n(_est!['stores']).round()} محل'
                      : 'هيوصل لـ ${_n(_est!['accounts']).round()} حساب و${_n(_est!['phones']).round()} موبايل'),
          style: TextStyle(color: _estErr != null ? kSale : kNavy, fontWeight: FontWeight.w700),
        ),
      ])),
      _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('٢. اكتب الرسالة', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
        const SizedBox(height: 4),
        const Text('اختار قالب جاهز وعدّل عليه، أو اكتب من عندك.', style: TextStyle(color: kMuted, fontSize: 12.5)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 4, children: [
          for (final t in tpls)
            ActionChip(
              label: Text('${_t(t['icon'])} ${_t(t['name'])}'),
              onPressed: () => setState(() {
                _title.text = _t(t['title']);
                _body.text = _t(t['body']);
              }),
            ),
        ]),
        const SizedBox(height: 8),
        TextField(controller: _title, maxLength: 65, decoration: const InputDecoration(labelText: 'العنوان', isDense: true), onChanged: (_) => setState(() {})),
        TextField(controller: _body, maxLength: 220, maxLines: 3, decoration: const InputDecoration(labelText: 'الرسالة', isDense: true), onChanged: (_) => setState(() {})),
      ])),
      _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('شكلها على الموبايل', style: TextStyle(color: kMuted, fontSize: 12)),
        const SizedBox(height: 8),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const CircleAvatar(radius: 18, backgroundColor: kNavy, child: Icon(Icons.notifications_none_rounded, color: Colors.white, size: 20)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(_title.text.isEmpty ? 'عنوان الإشعار' : _title.text, style: const TextStyle(fontWeight: FontWeight.w800)),
              Text(_body.text.isEmpty ? 'نص الرسالة هيظهر هنا' : _body.text, style: const TextStyle(color: kMuted, height: 1.4)),
            ]),
          ),
        ]),
      ])),
      FilledButton.icon(
        style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
        onPressed: can ? _send : null,
        icon: const Icon(Icons.send_rounded),
        label: Text(_busy ? 'بيبعت…' : 'ابعت الإشعار'),
      ),
      const SizedBox(height: 6),
      const Text('لازم تستنى ٥ دقايق قبل ما تبعت لنفس الجمهور تاني، عشان ما تزعجش العملاء.', style: TextStyle(color: kMuted, fontSize: 12)),
      const SizedBox(height: 30),
    ]);
  }
}

class _HistoryTab extends StatefulWidget {
  const _HistoryTab();

  @override
  State<_HistoryTab> createState() => _HistoryTabState();
}

class _HistoryTabState extends State<_HistoryTab> {
  List<Map<String, dynamic>>? _items;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final j = _m(await context.read<AdminRepository>().adminCall('GET', '/notify/history'));
      if (mounted) setState(() => _items = _l(j['items']));
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return Center(child: Text(_error!));
    final items = _items;
    if (items == null) return const LoadingView();
    if (items.isEmpty) return const Center(child: Text('لسه ما بعتّش أي إشعار.', style: TextStyle(color: kMuted)));
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(padding: const EdgeInsets.all(14), children: [
        for (final n in items)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: kLine)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(_t(n['title']), style: const TextStyle(fontWeight: FontWeight.w800)),
              Text(_t(n['body']), style: const TextStyle(color: kMuted, height: 1.4)),
              const SizedBox(height: 4),
              Text('${_t(n['label'])} · ${_n(n['stores']) > 0 ? '${_n(n['stores']).round()} محل' : '${_n(n['buyers']).round()} حساب${_n(n['devices']) > 0 ? ' · ${_n(n['devices']).round()} موبايل' : ''}'}', style: const TextStyle(color: kMuted, fontSize: 12)),
            ]),
          ),
      ]),
    );
  }
}
