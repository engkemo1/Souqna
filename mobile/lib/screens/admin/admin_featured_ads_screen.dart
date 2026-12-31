import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';

Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
String _t(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_t(v)) ?? 0);
String _ar(Object? v) => v is Map ? _t(v['ar']).isNotEmpty ? _t(v['ar']) : _t(v['en']) : _t(v);

const _states = <String, String>{
  'all': 'الكل',
  'active': 'شغالة',
  'scheduled': 'مجدولة',
  'paused': 'موقوفة',
  'draft': 'مسودة',
  'resting': 'في راحة',
  'expired': 'خلصت',
  'archived': 'مؤرشفة',
};

Color _stateColor(String s) {
  switch (s) {
    case 'active':
      return kOk;
    case 'paused':
    case 'resting':
      return const Color(0xFFB45309);
    case 'expired':
    case 'archived':
      return kMuted;
    case 'scheduled':
      return kNavy;
    default:
      return kOrangeInk;
  }
}

const _health = <String, String>{
  'offer_unavailable': 'العرض المربوط مش شغال',
  'store_inactive': 'المحل مش نشط',
  'advertiser_hidden': 'المعلن مخفي أو من غير موافقة',
};

/// Paid / featured ads: campaigns (list, lifecycle, analytics, edit, create) and outside advertisers (web: «الإعلانات والعروض المميزة»).
class AdminFeaturedAdsScreen extends StatelessWidget {
  const AdminFeaturedAdsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        backgroundColor: kBg,
        appBar: AppBar(
          backgroundColor: kNavy,
          foregroundColor: Colors.white,
          surfaceTintColor: Colors.transparent,
          title: const Text('الإعلانات والعروض المميزة', style: TextStyle(fontWeight: FontWeight.w800)),
          bottom: const TabBar(labelColor: Colors.white, unselectedLabelColor: Colors.white70, indicatorColor: kOrange, tabs: [Tab(text: 'الحملات'), Tab(text: 'المعلنون الخارجيون')]),
        ),
        body: const TabBarView(children: [_CampaignsTab(), _AdvertisersTab()]),
      ),
    );
  }
}

/// Shared helpers.
Future<String?> _pickAndUpload(BuildContext context, {String kind = 'bg'}) async {
  final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2400, imageQuality: 88);
  if (x == null || !context.mounted) return null;
  final bytes = await x.readAsBytes();
  if (!context.mounted) return null;
  final r = await context.read<AdminRepository>().adminUpload('/featured/image?kind=$kind', x.name.isEmpty ? 'ad.jpg' : x.name, bytes);
  final url = _t(_m(r)['image']);
  if (url.isEmpty) throw Exception('الصورة ما اترفعتش، جرّب تاني.');
  return url;
}

String _stamp(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}T${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';

Future<String?> _pickStamp(BuildContext c, String current) async {
  final now = DateTime.now();
  final init = DateTime.tryParse(current) ?? now;
  final d = await showDatePicker(context: c, initialDate: init, firstDate: DateTime(now.year - 1), lastDate: DateTime(now.year + 3));
  if (d == null || !c.mounted) return null;
  final t = await showTimePicker(context: c, initialTime: TimeOfDay.fromDateTime(init));
  if (t == null) return null;
  return _stamp(DateTime(d.year, d.month, d.day, t.hour, t.minute));
}

// ------------------------------------------------------------------ campaigns

class _CampaignsTab extends StatefulWidget {
  const _CampaignsTab();

  @override
  State<_CampaignsTab> createState() => _CampaignsTabState();
}

class _CampaignsTabState extends State<_CampaignsTab> with AutomaticKeepAliveClientMixin {
  String _state = 'all';
  late Future<Map<String, dynamic>> _future = _load();
  bool _busy = false;

  @override
  bool get wantKeepAlive => true;

  Future<Map<String, dynamic>> _load() async => _m(await context.read<AdminRepository>().adminCall('GET', '/featured/campaigns', query: _state == 'all' ? null : {'state': _state}));

  void _reload() => setState(() {
    _future = _load();
  });

  void _say(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _act(String verb, Map<String, dynamic> c, String done) async {
    final repo = context.read<AdminRepository>();
    setState(() => _busy = true);
    try {
      if (verb == 'delete') {
        await repo.adminCall('DELETE', '/featured/campaigns/${c['id']}');
      } else {
        await repo.adminCall('POST', '/featured/campaigns/${c['id']}/$verb', body: {});
      }
      if (mounted) {
        _say(done);
        _reload();
      }
    } catch (e) {
      if (mounted) _say(errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmDelete(Map<String, dynamic> c) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح الحملة نهائي؟'),
        content: const Text('هتتمسح الحملة وإحصائياتها ومش هترجع. لو مش متأكد أرشفها بدل المسح.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))],
      ),
    );
    if (ok == true && mounted) await _act('delete', c, 'اتمسحت الحملة');
  }

  Future<void> _edit([Map<String, dynamic>? c]) async {
    final saved = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, showDragHandle: true, builder: (_) => _CampaignEditor(campaign: c));
    if (saved == true) _reload();
  }

  Future<void> _analytics(Map<String, dynamic> c) => showModalBottomSheet<void>(context: context, isScrollControlled: true, showDragHandle: true, builder: (_) => _CampaignAnalytics(campaign: c));

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return Scaffold(
      backgroundColor: kBg,
      floatingActionButton: FloatingActionButton.extended(backgroundColor: kOrange, foregroundColor: Colors.white, onPressed: () => _edit(), icon: const Icon(Icons.add), label: const Text('حملة جديدة')),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          final counts = _m(snap.data?['counts']);
          return Column(children: [
            SizedBox(
              height: 50,
              child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 8), children: [
                for (final e in _states.entries)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 7),
                    child: ChoiceChip(
                      label: Text(e.key == 'all' ? e.value : '${e.value}${counts.containsKey(e.key) ? ' (${counts[e.key]})' : ''}'),
                      selected: _state == e.key,
                      onSelected: (_) {
                        _state = e.key;
                        _reload();
                      },
                    ),
                  ),
              ]),
            ),
            if (_busy) const LinearProgressIndicator(minHeight: 2),
            Expanded(
              child: () {
                if (snap.connectionState != ConnectionState.done) return const LoadingView();
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
                final items = _l(snap.requireData['items']);
                if (items.isEmpty) return const EmptyState(icon: Icons.campaign_outlined, title: 'مفيش حملات هنا', body: 'اضغط «حملة جديدة» وابدأ.');
                return RefreshIndicator(
                  onRefresh: () async {
                    _reload();
                    try {
                      await _future;
                    } catch (_) {}
                  },
                  child: ListView.builder(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(12, 4, 12, 100),
                    itemCount: items.length,
                    itemBuilder: (_, i) => _card(items[i]),
                  ),
                );
              }(),
            ),
          ]);
        },
      ),
    );
  }

  Widget _card(Map<String, dynamic> c) {
    final st = _t(c['state']);
    final stats = _m(c['stats']);
    final img = _t(c['desktopImage']).isNotEmpty ? _t(c['desktopImage']) : _t(c['mobileImage']);
    final health = _t(c['health']);
    final who = c['advertiser'] is Map ? _t(_m(c['advertiser'])['name_ar']) : (c['store'] is Map ? _ar(_m(c['store'])['name']) : '');
    final archived = st == 'archived';
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => _analytics(c),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (img.isNotEmpty) AspectRatio(aspectRatio: 16 / 6, child: NetImage(url: resolveMediaUrl(img))),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 4, 8),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(_ar(c['title']).isEmpty ? '(عرض متربط)' : _ar(c['title']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15))),
                    Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3), decoration: BoxDecoration(color: _stateColor(st).withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)), child: Text(_states[st] ?? st, style: TextStyle(color: _stateColor(st), fontSize: 11.5, fontWeight: FontWeight.w800))),
                  ]),
                  const SizedBox(height: 3),
                  Text([if (who.isNotEmpty) who, c['type'] == 'offer' ? 'عرض محل' : 'إعلان مخصص', '${_l(c['placements']).where((p) => p['enabled'] != false).length} أماكن'].join(' · '), style: const TextStyle(color: kMuted, fontSize: 12.5)),
                  const SizedBox(height: 4),
                  Text('${_n(stats['views']).round()} ظهور · ${_n(stats['clicks']).round()} ضغطة${stats['ctr'] == null ? '' : ' · ${stats['ctr']}٪'}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                  if (health.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text('⚠ ${_health[health] ?? health}', style: const TextStyle(color: kSale, fontSize: 12, fontWeight: FontWeight.w700))),
                ]),
              ),
              PopupMenuButton<String>(
                enabled: !_busy,
                onSelected: (v) {
                  switch (v) {
                    case 'edit':
                      _edit(c);
                    case 'stats':
                      _analytics(c);
                    case 'pause':
                      _act('pause', c, 'اتوقفت الحملة');
                    case 'resume':
                      _act('resume', c, 'اتشغلت الحملة');
                    case 'dup':
                      _act('duplicate', c, 'اتعمل نسخة مسودة');
                    case 'archive':
                      _act('archive', c, 'اتأرشفت');
                    case 'restore':
                      _act('restore', c, 'رجعت كمسودة');
                    case 'delete':
                      _confirmDelete(c);
                  }
                },
                itemBuilder: (_) => [
                  const PopupMenuItem(value: 'stats', child: Text('الإحصائيات')),
                  if (!archived) const PopupMenuItem(value: 'edit', child: Text('تعديل')),
                  if (st == 'active' || st == 'resting') const PopupMenuItem(value: 'pause', child: Text('إيقاف مؤقت')),
                  if (st == 'paused') const PopupMenuItem(value: 'resume', child: Text('تشغيل')),
                  const PopupMenuItem(value: 'dup', child: Text('نسخ')),
                  if (!archived) const PopupMenuItem(value: 'archive', child: Text('أرشفة')),
                  if (archived) const PopupMenuItem(value: 'restore', child: Text('استرجاع')),
                  const PopupMenuItem(value: 'delete', child: Text('مسح نهائي', style: TextStyle(color: kSale))),
                ],
              ),
            ]),
          ),
        ]),
      ),
    );
  }
}

class _CampaignAnalytics extends StatefulWidget {
  const _CampaignAnalytics({required this.campaign});

  final Map<String, dynamic> campaign;

  @override
  State<_CampaignAnalytics> createState() => _CampaignAnalyticsState();
}

class _CampaignAnalyticsState extends State<_CampaignAnalytics> {
  int _days = 30;
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() async => _m(await context.read<AdminRepository>().adminCall('GET', '/featured/campaigns/${widget.campaign['id']}/analytics', query: {'days': '$_days'}));

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SizedBox(
        height: MediaQuery.of(context).size.height * 0.7,
        child: Column(children: [
          Text(_ar(widget.campaign['title']), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
          Padding(
            padding: const EdgeInsets.all(10),
            child: SegmentedButton<int>(
              segments: const [ButtonSegment(value: 7, label: Text('٧')), ButtonSegment(value: 14, label: Text('١٤')), ButtonSegment(value: 30, label: Text('٣٠')), ButtonSegment(value: 90, label: Text('٩٠'))],
              selected: {_days},
              onSelectionChanged: (s) => setState(() {
                _days = s.first;
                _future = _load();
              }),
            ),
          ),
          Expanded(
            child: FutureBuilder<Map<String, dynamic>>(
              future: _future,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const LoadingView();
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => setState(() { _future = _load(); }));
                final d = snap.requireData;
                final t = _m(d['totals']);
                final daily = _l(d['daily']);
                final maxV = daily.fold<num>(1, (m, e) => _n(e['views']) > m ? _n(e['views']) : m);
                final places = _l(d['placements']);
                return ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 20), children: [
                  Row(children: [
                    for (final e in [('ظهور', '${_n(t['views']).round()}'), ('ضغطات', '${_n(t['clicks']).round()}'), ('نسبة الضغط', t['ctr'] == null ? '—' : '${t['ctr']}٪')])
                      Expanded(
                        child: Container(
                          margin: const EdgeInsetsDirectional.only(end: 8),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(12)),
                          child: Column(children: [Text(e.$2, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)), Text(e.$1, style: const TextStyle(color: kMuted, fontSize: 12))]),
                        ),
                      ),
                  ]),
                  const SizedBox(height: 14),
                  SizedBox(
                    height: 90,
                    child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                      for (final e in daily)
                        Expanded(child: Tooltip(message: '${e['day']}: ${_n(e['views']).round()} ظهور / ${_n(e['clicks']).round()} ضغطة', child: Container(margin: const EdgeInsets.symmetric(horizontal: 1), height: 4 + 82 * (_n(e['views']) / maxV).toDouble(), decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(3))))),
                    ]),
                  ),
                  const SizedBox(height: 14),
                  const Text('حسب المكان', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                  for (final p in places)
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      title: Text(_ar(_m(p['label'])).isEmpty ? _t(p['key']) : _ar(_m(p['label'])), maxLines: 2),
                      trailing: Text('${_n(p['views']).round()} / ${_n(p['clicks']).round()}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    ),
                ]);
              },
            ),
          ),
        ]),
      ),
    );
  }
}

class _CampaignEditor extends StatefulWidget {
  const _CampaignEditor({this.campaign});

  final Map<String, dynamic>? campaign;

  @override
  State<_CampaignEditor> createState() => _CampaignEditorState();
}

class _CampaignEditorState extends State<_CampaignEditor> {
  final _titleAr = TextEditingController();
  final _titleEn = TextEditingController();
  final _sub = TextEditingController();
  final _cta = TextEditingController();
  final _url = TextEditingController();
  final _bg = TextEditingController(text: '#0f172a');
  final _priority = TextEditingController(text: '50');
  String _desktop = '';
  String _mobile = '';
  String _starts = '';
  String _ends = '';
  bool _publish = false;
  bool _saving = false;
  bool _uploading = false;
  String? _error;
  final Set<String> _places = {};
  List<Map<String, dynamic>> _meta = [];
  bool _loadingMeta = true;

  bool get _isNew => widget.campaign == null;
  bool get _isOffer => _t(widget.campaign?['type']) == 'offer';

  @override
  void initState() {
    super.initState();
    final c = widget.campaign;
    if (c != null) {
      _titleAr.text = _t(_m(c['title'])['ar']);
      _titleEn.text = _t(_m(c['title'])['en']);
      _sub.text = _t(_m(c['subtitle'])['ar']);
      _cta.text = _t(_m(c['cta'])['ar']);
      _url.text = _t(c['destinationUrl']);
      _bg.text = _t(c['backgroundColor']).isEmpty ? '#0f172a' : _t(c['backgroundColor']);
      _priority.text = '${_n(c['priority']).round()}';
      _desktop = _t(c['desktopImage']);
      _mobile = _t(c['mobileImage']);
      _starts = _t(c['startsAt']);
      _ends = _t(c['endsAt']);
      _publish = _t(c['status']) == 'active' || _t(c['status']) == 'paused';
      for (final p in _l(c['placements'])) {
        if (p['enabled'] != false) _places.add(_t(p['key']));
      }
    }
    _loadMeta();
  }

  @override
  void dispose() {
    for (final c in [_titleAr, _titleEn, _sub, _cta, _url, _bg, _priority]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _loadMeta() async {
    try {
      final j = _m(await context.read<AdminRepository>().adminCall('GET', '/featured/meta'));
      if (mounted) {
        setState(() {
          _meta = _l(j['placements']);
          _loadingMeta = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _loadingMeta = false;
          _error = errorText(e);
        });
      }
    }
  }

  Future<void> _upload(bool desktop) async {
    setState(() => _uploading = true);
    try {
      final url = await _pickAndUpload(context);
      if (url != null && mounted) {
        setState(() {
          if (desktop) {
            _desktop = url;
          } else {
            _mobile = url;
          }
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  /// Rebuilds the server's snake_case body from the admin shape so a partial edit never drops the fields the form does not show.
  Map<String, dynamic> _body() {
    final c = widget.campaign ?? <String, dynamic>{};
    final old = {for (final p in _l(c['placements'])) _t(p['key']): p};
    final placements = [
      for (final k in _places) old[k] != null ? {...old[k]!, 'enabled': true} : {'key': k, 'enabled': true, 'order': 0, 'priority': int.tryParse(_priority.text.trim()) ?? 50},
    ];
    return {
      'type': _isNew ? 'custom' : _t(c['type']),
      'title_ar': _titleAr.text.trim(),
      'title_en': _titleEn.text.trim().isEmpty ? _titleAr.text.trim() : _titleEn.text.trim(),
      'subtitle_ar': _sub.text.trim(),
      'subtitle_en': _t(_m(c['subtitle'])['en']).isEmpty ? _sub.text.trim() : _t(_m(c['subtitle'])['en']),
      'cta_ar': _cta.text.trim(),
      'cta_en': _t(_m(c['cta'])['en']).isEmpty ? _cta.text.trim() : _t(_m(c['cta'])['en']),
      'badge_ar': _t(_m(c['badge'])['ar']),
      'badge_en': _t(_m(c['badge'])['en']),
      'destination_url': _url.text.trim(),
      'desktop_image': _desktop,
      'mobile_image': _mobile,
      'background_color': _bg.text.trim(),
      'text_color': _t(c['textColor']).isEmpty ? '#ffffff' : _t(c['textColor']),
      'text_align': _t(c['textAlign']).isEmpty ? 'start' : _t(c['textAlign']),
      'overlay': c['overlay'] ?? 65,
      'image_zoom': c['imageZoom'] ?? 100,
      'image_x': c['imageX'] ?? 50,
      'image_y': c['imageY'] ?? 50,
      'fg_image': _t(c['fgImage']),
      'fg_size': c['fgSize'] ?? 40,
      'fg_pos': _t(c['fgPos']).isEmpty ? 'end' : _t(c['fgPos']),
      'fg_shape': _t(c['fgShape']).isEmpty ? 'none' : _t(c['fgShape']),
      'fg_y': c['fgY'] ?? 100,
      'fg_out': c['fgOut'] == true,
      'layout_width': _t(c['layoutWidth']).isEmpty ? 'wide' : _t(c['layoutWidth']),
      'layout_height': _t(c['layoutHeight']).isEmpty ? 'm' : _t(c['layoutHeight']),
      'layout_align': _t(c['layoutAlign']).isEmpty ? 'center' : _t(c['layoutAlign']),
      'cta_style': _t(c['ctaStyle']).isEmpty ? 'solid' : _t(c['ctaStyle']),
      'advertiser_id': c['advertiserId'],
      'store_id': c['storeId'],
      'promotion_id': c['promotionId'],
      'product_id': c['productId'],
      'category_id': c['categoryId'],
      'priority': int.tryParse(_priority.text.trim()) ?? 50,
      'placements': placements,
      'targeting': c['targeting'] ?? {'stores': [], 'categories': [], 'audience': 'all'},
      'starts_at': _starts.isEmpty ? null : _starts,
      'ends_at': _ends.isEmpty ? null : _ends,
      'repeat': c['repeat'],
      'status': _publish ? 'active' : 'draft',
    };
  }

  Future<void> _save() async {
    if (_places.isEmpty) return setState(() => _error = 'اختار مكان واحد على الأقل يظهر فيه الإعلان.');
    if (_publish && !_isOffer && _titleAr.text.trim().isEmpty) return setState(() => _error = 'اكتب عنوان للإعلان.');
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final repo = context.read<AdminRepository>();
      final body = _body();
      if (_isNew) {
        await repo.adminCall('POST', '/featured/campaigns', body: {...body, 'publish': _publish});
      } else {
        // never let an edit silently stop a running campaign: status is only sent when publishing a draft or sending back to draft
        await repo.adminCall('PUT', '/featured/campaigns/${widget.campaign!['id']}', body: body);
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = errorText(e);
        });
      }
    }
  }

  Widget _imgBtn(String label, String url, bool desktop) => Expanded(
        child: Column(children: [
          AspectRatio(aspectRatio: 16 / 9, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: url.isEmpty ? Container(color: kSurface, child: const Icon(Icons.image_outlined, color: kMuted)) : NetImage(url: resolveMediaUrl(url)))),
          TextButton(onPressed: _uploading ? null : () => _upload(desktop), child: Text(url.isEmpty ? label : 'تغيير ($label)')),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.of(context).viewInsets.bottom;
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(18, 4, 18, 18 + bottom),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(_isNew ? 'حملة جديدة' : 'تعديل الحملة', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
          if (_isOffer) const Padding(padding: EdgeInsets.only(top: 4), child: Text('ده عرض محل: العنوان والصورة اختياريين، والعرض والمحل مربوطين من الويب.', style: TextStyle(color: kMuted, fontSize: 12.5))),
          const SizedBox(height: 12),
          TextField(controller: _titleAr, decoration: const InputDecoration(labelText: 'العنوان (عربي)')),
          const SizedBox(height: 10),
          TextField(controller: _titleEn, decoration: const InputDecoration(labelText: 'العنوان (إنجليزي) — اختياري')),
          const SizedBox(height: 10),
          TextField(controller: _sub, decoration: const InputDecoration(labelText: 'سطر وصف')),
          const SizedBox(height: 10),
          Row(children: [
            Expanded(child: TextField(controller: _cta, decoration: const InputDecoration(labelText: 'نص الزر'))),
            const SizedBox(width: 8),
            Expanded(child: TextField(controller: _bg, decoration: const InputDecoration(labelText: 'لون الخلفية #hex'))),
          ]),
          const SizedBox(height: 10),
          TextField(controller: _url, keyboardType: TextInputType.url, decoration: const InputDecoration(labelText: 'الرابط (مثلاً /search?sale=1 أو https://…)', hintText: '#none = إعلان مش بيتضغط')),
          const SizedBox(height: 12),
          Row(children: [_imgBtn('صورة الكمبيوتر', _desktop, true), const SizedBox(width: 10), _imgBtn('صورة الموبايل', _mobile, false)]),
          if (_uploading) const LinearProgressIndicator(minHeight: 2),
          const SizedBox(height: 8),
          TextField(controller: _priority, keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly], decoration: const InputDecoration(labelText: 'الأولوية (٠–١٠٠، الأعلى يظهر الأول)')),
          const SizedBox(height: 12),
          const Text('يظهر فين؟', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
          if (_loadingMeta) const Padding(padding: EdgeInsets.all(12), child: LinearProgressIndicator()),
          for (final p in _meta)
            CheckboxListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              value: _places.contains(_t(p['key'])),
              title: Text(_t(p['ar']).isEmpty ? _t(p['key']) : _t(p['ar'])),
              onChanged: (v) => setState(() => v == true ? _places.add(_t(p['key'])) : _places.remove(_t(p['key']))),
            ),
          const SizedBox(height: 6),
          Row(children: [
            Expanded(
              child: OutlinedButton(
                onPressed: () async {
                  final v = await _pickStamp(context, _starts);
                  if (v != null) setState(() => _starts = v);
                },
                onLongPress: () => setState(() => _starts = ''),
                child: Text(_starts.isEmpty ? 'يبدأ: فورًا' : 'يبدأ ${_starts.replaceFirst('T', ' ')}'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton(
                onPressed: () async {
                  final v = await _pickStamp(context, _ends);
                  if (v != null) setState(() => _ends = v);
                },
                onLongPress: () => setState(() => _ends = ''),
                child: Text(_ends.isEmpty ? 'ينتهي: مفتوح' : 'ينتهي ${_ends.replaceFirst('T', ' ')}'),
              ),
            ),
          ]),
          const Padding(padding: EdgeInsets.only(top: 4), child: Text('اضغط مطوّل على التاريخ لمسحه.', style: TextStyle(color: kMuted, fontSize: 11.5))),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _publish, activeThumbColor: kOrange, title: const Text('انشرها دلوقتي'), subtitle: const Text('لو مقفولة بتتحفظ مسودة.'), onChanged: (v) => setState(() => _publish = v)),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
          FilledButton(onPressed: _saving ? null : _save, child: _saving ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('حفظ')),
        ]),
      ),
    );
  }
}

// ------------------------------------------------------------------ advertisers

class _AdvertisersTab extends StatefulWidget {
  const _AdvertisersTab();

  @override
  State<_AdvertisersTab> createState() => _AdvertisersTabState();
}

class _AdvertisersTabState extends State<_AdvertisersTab> with AutomaticKeepAliveClientMixin {
  late Future<List<Map<String, dynamic>>> _future = _load();

  @override
  bool get wantKeepAlive => true;

  Future<List<Map<String, dynamic>>> _load() async => _l(_m(await context.read<AdminRepository>().adminCall('GET', '/featured/advertisers', query: {'days': '30'}))['items']);

  void _reload() => setState(() {
    _future = _load();
  });

  void _say(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Map<String, dynamic> _fromAdv(Map<String, dynamic> a) => {
        'name_ar': _t(a['nameAr']),
        'name_en': _t(a['nameEn']),
        'slug': _t(a['slug']),
        'tagline_ar': _t(a['taglineAr']),
        'about_ar': _t(a['aboutAr']),
        'logo': _t(a['logo']),
        'cover': _t(a['cover']),
        'gallery': a['gallery'] ?? [],
        'address_ar': _t(a['addressAr']),
        'hours_ar': _t(a['hoursAr']),
        'open_from': _t(a['openFrom']),
        'open_to': _t(a['openTo']),
        'open_days': a['openDays'] ?? [],
        'whatsapp': _t(a['whatsapp']),
        'phone': _t(a['phone']),
        'maps_url': _t(a['mapsUrl']),
        'lat': a['lat'] ?? '',
        'lng': a['lng'] ?? '',
        'instagram': _t(a['instagram']),
        'facebook': _t(a['facebook']),
        'tiktok': _t(a['tiktok']),
        'offer_text_ar': '',
        'offer_code': '',
        'consent': a['consent'] == true,
        'twist_orders': a['twistOrders'] == true,
        'status': _t(a['status']),
      };

  Future<void> _edit([Map<String, dynamic>? a]) async {
    final saved = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, showDragHandle: true, builder: (_) => _AdvertiserEditor(base: a == null ? null : _fromAdv(a), id: a?['id']));
    if (saved == true) _reload();
  }

  Future<void> _toggle(Map<String, dynamic> a) async {
    try {
      await context.read<AdminRepository>().adminCall('PUT', '/featured/advertisers/${a['id']}', body: {..._fromAdv(a), 'status': a['status'] == 'active' ? 'hidden' : 'active'});
      _reload();
    } catch (e) {
      if (mounted) _say(errorText(e));
    }
  }

  Future<void> _report(Map<String, dynamic> a) async {
    try {
      final r = _m(await context.read<AdminRepository>().adminCall('GET', '/featured/advertisers/${a['id']}/report', query: {'days': '7'}));
      await Clipboard.setData(ClipboardData(text: _t(r['text'])));
      if (mounted) _say('اتنسخ تقرير آخر ٧ أيام — ابعته للعميل على واتساب');
    } catch (e) {
      if (mounted) _say(errorText(e));
    }
  }

  Future<void> _delete(Map<String, dynamic> a) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text('مسح «${_t(a['nameAr'])}»؟'),
        content: const Text('هيتمسح نهائي. لو عليه إعلانات خبّيه بدل المسح.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('امسح'))],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<AdminRepository>().adminCall('DELETE', '/featured/advertisers/${a['id']}');
      if (mounted) _reload();
    } catch (e) {
      if (mounted) _say(errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return Scaffold(
      backgroundColor: kBg,
      floatingActionButton: FloatingActionButton.extended(backgroundColor: kOrange, foregroundColor: Colors.white, onPressed: () => _edit(), icon: const Icon(Icons.add), label: const Text('معلن جديد')),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
          final items = snap.requireData;
          if (items.isEmpty) return const EmptyState(icon: Icons.person_outline, title: 'لسه مفيش معلنين', body: 'ضيف أول معلن، وبعدها اعمله حملة من تاب «الحملات».');
          return RefreshIndicator(
            onRefresh: () async {
              _reload();
              try {
                await _future;
              } catch (_) {}
            },
            child: ListView.builder(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 100),
              itemCount: items.length,
              itemBuilder: (_, i) {
                final a = items[i];
                final s = _m(a['stats']);
                final logo = _t(a['logo']).isNotEmpty ? _t(a['logo']) : _t(a['cover']);
                final on = a['status'] == 'active';
                return Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      SizedBox(width: 52, height: 52, child: ClipRRect(borderRadius: BorderRadius.circular(12), child: NetImage(url: logo.isEmpty ? null : resolveMediaUrl(logo)))),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(_t(a['nameAr']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                          Text(on ? 'ظاهر' : 'مخفي', style: TextStyle(color: on ? kOk : kMuted, fontWeight: FontWeight.w700, fontSize: 12)),
                        ]),
                      ),
                    ]),
                    const SizedBox(height: 8),
                    Text('${_n(s['view']).round()} زيارة · ${_n(s['whatsapp']).round()} واتساب · ${_n(s['call']).round()} اتصال · ${_n(s['map']).round()} خريطة · ${_n(s['order']).round()} طلب', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    const SizedBox(height: 6),
                    Wrap(spacing: 6, children: [
                      ActionChip(label: const Text('تعديل'), onPressed: () => _edit(a)),
                      ActionChip(label: const Text('تقرير للعميل'), onPressed: () => _report(a)),
                      ActionChip(label: Text(on ? 'إخفاء' : 'إظهار'), onPressed: () => _toggle(a)),
                      ActionChip(label: const Text('مسح', style: TextStyle(color: kSale)), onPressed: () => _delete(a)),
                    ]),
                  ]),
                );
              },
            ),
          );
        },
      ),
    );
  }
}

class _AdvertiserEditor extends StatefulWidget {
  const _AdvertiserEditor({this.base, this.id});

  final Map<String, dynamic>? base;
  final Object? id;

  @override
  State<_AdvertiserEditor> createState() => _AdvertiserEditorState();
}

class _AdvertiserEditorState extends State<_AdvertiserEditor> {
  late final Map<String, dynamic> _f = {
    'name_ar': '', 'name_en': '', 'slug': '', 'tagline_ar': '', 'about_ar': '', 'logo': '', 'cover': '', 'gallery': [], 'address_ar': '', 'hours_ar': '', 'open_from': '', 'open_to': '', 'open_days': [],
    'whatsapp': '', 'phone': '', 'maps_url': '', 'lat': '', 'lng': '', 'instagram': '', 'facebook': '', 'tiktok': '', 'offer_text_ar': '', 'offer_code': '', 'consent': false, 'twist_orders': false, 'status': 'active',
    ...?widget.base,
  };
  final Map<String, TextEditingController> _c = {};
  bool _saving = false;
  bool _uploading = false;
  String? _error;

  static const _fields = <(String, String, TextInputType)>[
    ('name_ar', 'اسم المعلن', TextInputType.text),
    ('name_en', 'الاسم بالإنجليزي (اختياري)', TextInputType.text),
    ('tagline_ar', 'سطر تعريفي', TextInputType.text),
    ('about_ar', 'نبذة', TextInputType.multiline),
    ('address_ar', 'العنوان', TextInputType.text),
    ('hours_ar', 'مواعيد العمل (نص)', TextInputType.text),
    ('whatsapp', 'واتساب', TextInputType.phone),
    ('phone', 'تليفون', TextInputType.phone),
    ('maps_url', 'لينك الخريطة (https)', TextInputType.url),
    ('instagram', 'إنستجرام (https)', TextInputType.url),
    ('facebook', 'فيسبوك (https)', TextInputType.url),
    ('tiktok', 'تيك توك (https)', TextInputType.url),
  ];

  @override
  void initState() {
    super.initState();
    for (final f in _fields) {
      _c[f.$1] = TextEditingController(text: _t(_f[f.$1]));
    }
  }

  @override
  void dispose() {
    for (final c in _c.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _upload(String key) async {
    setState(() => _uploading = true);
    try {
      final url = await _pickAndUpload(context);
      if (url != null && mounted) setState(() => _f[key] = url);
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _save() async {
    if (_c['name_ar']!.text.trim().isEmpty) return setState(() => _error = 'اكتب اسم المعلن.');
    setState(() {
      _saving = true;
      _error = null;
    });
    final body = {..._f, for (final e in _c.entries) e.key: e.value.text.trim()};
    try {
      final repo = context.read<AdminRepository>();
      if (widget.id == null) {
        await repo.adminCall('POST', '/featured/advertisers', body: body);
      } else {
        await repo.adminCall('PUT', '/featured/advertisers/${widget.id}', body: body);
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = errorText(e);
        });
      }
    }
  }

  Widget _img(String label, String key) {
    final url = _t(_f[key]);
    return Expanded(
      child: Column(children: [
        SizedBox(height: 70, width: double.infinity, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: url.isEmpty ? Container(color: kSurface, child: const Icon(Icons.image_outlined, color: kMuted)) : NetImage(url: resolveMediaUrl(url)))),
        TextButton(onPressed: _uploading ? null : () => _upload(key), child: Text(url.isEmpty ? label : 'تغيير ($label)')),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.of(context).viewInsets.bottom;
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(18, 4, 18, 18 + bottom),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(widget.id == null ? 'معلن جديد' : 'تعديل المعلن', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
          const SizedBox(height: 12),
          Row(children: [_img('اللوجو', 'logo'), const SizedBox(width: 10), _img('الغلاف', 'cover')]),
          if (_uploading) const LinearProgressIndicator(minHeight: 2),
          for (final f in _fields)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: TextField(controller: _c[f.$1], keyboardType: f.$3, minLines: 1, maxLines: f.$3 == TextInputType.multiline ? 4 : 1, decoration: InputDecoration(labelText: f.$2)),
            ),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _f['consent'] == true, activeThumbColor: kOrange, title: const Text('المعلن موافق على النشر'), onChanged: (v) => setState(() => _f['consent'] = v)),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _f['status'] == 'active', activeThumbColor: kOrange, title: const Text('ظاهر للزوار'), onChanged: (v) => setState(() => _f['status'] = v ? 'active' : 'hidden')),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
          FilledButton(onPressed: _saving ? null : _save, child: _saving ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('حفظ')),
        ]),
      ),
    );
  }
}
