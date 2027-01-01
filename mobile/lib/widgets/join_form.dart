import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api/api_client.dart';
import '../data/repository.dart';
import '../models/media.dart';
import '../theme.dart';
import '../util/phone.dart';
import '../util/store_join.dart';
import 'app_states.dart';
import 'net_image.dart';

String _t(Object? v) => v == null ? '' : v.toString();
final _mapLink = RegExp(r'https://(www\.)?(google\.[a-z.]+/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl/maps)\S*', caseSensitive: false);

/// The details of a shop's join request. [steps]: two small screens, mostly taps, each saved by itself and each can be left for later.
/// Otherwise everything on one page (to fix a request, or to send it again), with the extras. Same questions as the website's JoinForm.jsx.
class JoinForm extends StatefulWidget {
  const JoinForm({super.key, required this.d, required this.onSaved, this.steps = false, this.rejected = false, this.onCancel});

  final Map<String, dynamic> d;
  final bool steps;
  final bool rejected;
  final Future<void> Function(Map<String, dynamic>) onSaved;
  final VoidCallback? onCancel;

  @override
  State<JoinForm> createState() => _JoinFormState();
}

class _JoinFormState extends State<JoinForm> {
  static const _titles = ['بتبيع إيه؟', 'بتبيع منين؟'];
  static const _needs = [
    ['kind', 'pieces'],
    ['where', 'address', 'page'],
  ];
  static final _times = [for (var i = 0; i < 48; i++) '${(i ~/ 2).toString().padLeft(2, '0')}:${i.isOdd ? '30' : '00'}'];

  late final _name = TextEditingController(text: _t(widget.d['storeName']));
  late final _address = TextEditingController(text: _t(widget.d['address']));
  late final _map = TextEditingController(text: _t(widget.d['mapUrl']));
  late final _page = TextEditingController(text: _t(widget.d['instagram']));
  late final _phone2 = TextEditingController(text: _t(widget.d['phone2']));
  late final _note = TextEditingController(text: _t(widget.d['note']));
  late final Set<String> _kinds = splitJoinKinds(_t(widget.d['kind'])).toSet();
  late String _pieces = _t(widget.d['pieces']);
  late String _from = _t(widget.d['sellsFrom']);
  late String _city = _t(widget.d['city']);
  late String _open = _t(_hours['open']);
  late String _close = _t(_hours['close']);
  late int _off = _hours['off'] is num ? (_hours['off'] as num).toInt() : -1; // -1 = every day
  late MediaImage? _logo = MediaImage.fromJson(widget.d['logo']);
  late int _at = _firstStep();
  bool _busy = false;
  bool _logoBusy = false;
  bool _more = false; // the extras, on the one-page form
  Map<String, String> _bad = const {};
  String? _error;

  Map<String, dynamic> get _hours => widget.d['hours'] is Map ? Map<String, dynamic>.from(widget.d['hours'] as Map) : const {};

  int _firstStep() {
    final m = widget.d['missing'];
    final keys = m is List ? m.whereType<Map>().map((x) => _t(x['key'])).toSet() : <String>{};
    final i = _needs.indexWhere((n) => n.any(keys.contains));
    return i < 0 ? 0 : i;
  }

  @override
  void dispose() {
    for (final c in [_name, _address, _map, _page, _phone2, _note]) {
      c.dispose();
    }
    super.dispose();
  }

  Map<String, dynamic> _body(int? step) => {
        if (step == null) 'store_name': _name.text.trim(),
        if (step == null || step == 0) ...{
          'kind': joinKinds.where(_kinds.contains).followedBy(_kinds.where((k) => !joinKinds.contains(k))).join('، '),
          'pieces': _pieces,
        },
        if (step == null || step == 1) ...{
          'sells_from': _from,
          'city': _city,
          'address': _address.text.trim(),
          if (step == 1 && _from == 'online') 'instagram': _page.text.trim(),
          if (_from == 'street') 'map_url': _map.text.trim(),
          if (_from == 'street') 'hours': _open.isEmpty || _close.isEmpty ? null : {'open': _open, 'close': _close, 'off': _off < 0 ? null : _off},
        },
        if (step == null) ...{'instagram': _page.text.trim(), 'phone2': _phone2.text.trim().isEmpty ? '' : cleanPhone(_phone2.text), 'note': _note.text.trim()},
      };

  Future<void> _save() async {
    if (_busy) return;
    if (!widget.steps && _name.text.trim().length < 2) {
      setState(() => _bad = {'store_name': 'اكتب اسم المحل'});
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
      _bad = const {};
    });
    try {
      final d = await context.read<Repository>().sendOwnerApplication(_body(widget.steps ? _at : null));
      if (!mounted) return;
      final last = !widget.steps || _at == _titles.length - 1;
      setState(() {
        _busy = false;
        if (!last) _at++;
      });
      if (last) await widget.onSaved(d);
    } catch (e) {
      if (!mounted) return;
      const words = {'map_url_invalid': 'انسخ اللينك من خرائط جوجل: «مشاركة» وبعدها «نسخ الرابط».', 'phone_invalid': 'الرقم ناقص. راجعه.', 'name_taken': 'فيه محل بنفس الاسم ده. غيّر الاسم شوية.'};
      final fields = e is ApiException ? e.fields : null;
      final bad = <String, String>{
        if (fields != null)
          for (final f in fields.entries)
            if (words[_t(f.value)] != null) f.key: words[_t(f.value)]!,
      };
      setState(() {
        _busy = false;
        _bad = bad;
        if (bad.containsKey('map_url') || bad.containsKey('phone2')) _more = true;
        _error = bad.isEmpty ? errorText(e) : null;
      });
    }
  }

  void _skip() {
    if (_at < _titles.length - 1) {
      setState(() {
        _at++;
        _error = null;
        _bad = const {};
      });
    } else {
      widget.onCancel?.call();
    }
  }

  Future<void> _pickLogo() async {
    final repo = context.read<Repository>();
    try {
      final f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1200, imageQuality: 85);
      if (f == null || !mounted) return;
      setState(() {
        _logoBusy = true;
        _error = null;
      });
      final d = await repo.sendApplicationLogo(f.name.isEmpty ? 'logo.jpg' : f.name, await f.readAsBytes());
      if (mounted) setState(() => _logo = MediaImage.fromJson(d['logo']));
    } catch (_) {
      if (mounted) setState(() => _error = 'الصورة مترفعتش. جرّب صورة تانية.');
    } finally {
      if (mounted) setState(() => _logoBusy = false);
    }
  }

  /// Google Maps shares «اسم المحل + لينك»: only the link is kept.
  Future<void> _pasteMap() async {
    final text = (await Clipboard.getData(Clipboard.kTextPlain))?.text ?? '';
    final link = _mapLink.firstMatch(text)?.group(0);
    if (!mounted) return;
    setState(() {
      if (link != null) _map.text = link;
      _bad = {..._bad}..remove('map_url');
      if (link == null) _bad = {..._bad, 'map_url': 'مفيش لينك خريطة منسوخ. افتح الخرائط وانسخه الأول.'};
    });
  }

  Widget _title(String text, [String hint = '']) => Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: Text.rich(TextSpan(text: text, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy), children: [if (hint.isNotEmpty) TextSpan(text: ' $hint', style: const TextStyle(fontWeight: FontWeight.w400, color: kMuted))])),
      );

  Widget _chip(String label, bool on, VoidCallback onTap) => ChoiceChip(label: Text(label), selected: on, selectedColor: kOrange.withValues(alpha: 0.18), onSelected: (_) => setState(onTap));

  Widget _sell() => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _title(widget.steps ? 'نوع البضاعة' : 'بتبيع إيه؟', '(اختار كل اللي ينطبق)'),
          Wrap(spacing: 8, runSpacing: 4, children: [for (final k in joinKinds) _chip(k, _kinds.contains(k), () => _kinds.contains(k) ? _kinds.remove(k) : _kinds.add(k))]),
          const SizedBox(height: 18),
          _title('عندك كام قطعة تقريبًا؟'),
          Wrap(spacing: 8, runSpacing: 4, children: [for (final p in joinPieces.entries) _chip(p.value, _pieces == p.key, () => _pieces = p.key)]),
        ],
      );

  Widget _fromCard(String key, IconData icon, String hint) {
    final on = _from == key;
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => setState(() => _from = key),
        child: Container(
          height: 108,
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
          decoration: BoxDecoration(color: on ? kOrange.withValues(alpha: 0.08) : Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: on ? kOrange : kLine, width: 2)),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, color: on ? kOrangeInk : kMuted, size: 24),
              const SizedBox(height: 5),
              FittedBox(fit: BoxFit.scaleDown, child: Text(joinSellsFrom[key]!, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13.5))),
              Text(hint, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5, height: 1.3)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _drop<T>(String label, T? value, Map<T, String> items, ValueChanged<T?>? onChanged) => Expanded(
        child: DropdownButtonFormField<T>(
          key: ValueKey('$label-$value'),
          initialValue: items.containsKey(value) ? value : null,
          isExpanded: true,
          decoration: InputDecoration(labelText: label, contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 14)),
          items: [for (final i in items.entries) DropdownMenuItem<T>(value: i.key, child: Text(i.value, maxLines: 1, overflow: TextOverflow.ellipsis))],
          onChanged: onChanged,
        ),
      );

  Widget _place() {
    final cities = {...joinCities, if (_city.isNotEmpty && !joinCities.containsKey(_city)) _city: _city};
    final street = _from == 'street';
    final times = {for (final t in _times) t: joinTime(t)};
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (!widget.steps) _title('بتبيع منين؟'),
        Row(
          children: [
            _fromCard('street', LucideIcons.store, 'الزباين بتيجي تشتري'),
            const SizedBox(width: 8),
            _fromCard('home', LucideIcons.house, 'من غير محل'),
            const SizedBox(width: 8),
            _fromCard('online', LucideIcons.globe, 'فيسبوك أو انستجرام'),
          ],
        ),
        if (_from.isNotEmpty) ...[
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
            initialValue: _city.isEmpty ? null : _city,
            decoration: const InputDecoration(labelText: 'المدينة'),
            items: [for (final c in cities.entries) DropdownMenuItem(value: c.key, child: Text(c.value))],
            onChanged: (v) => setState(() => _city = v ?? _city),
          ),
        ],
        if (street || _from == 'home') ...[
          const SizedBox(height: 14),
          TextField(
            controller: _address,
            maxLength: 200,
            decoration: InputDecoration(
              labelText: street ? 'عنوان المحل' : 'المنطقة',
              helperText: street ? 'الشارع وأقرب علامة' : 'المنطقة بس، من غير رقم البيت. العنوان بيظهر في صفحة محلك.',
              helperMaxLines: 2,
              counterText: '',
            ),
          ),
        ],
        if ((widget.steps || !_more) && _from == 'online') ...[
          const SizedBox(height: 14),
          TextField(controller: _page, maxLength: 400, autocorrect: false, decoration: const InputDecoration(labelText: 'اسم صفحتك', helperText: 'زي ما هو مكتوب على فيسبوك أو انستجرام', counterText: '')),
        ],
        if (street && !widget.steps && _more) ...[
          const SizedBox(height: 14),
          _title('المكان على الخريطة', '(اختياري)'),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46), padding: const EdgeInsets.symmetric(horizontal: 8)),
                  onPressed: () => launchUrl(Uri.parse('https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent('${_name.text} ${_address.text} ${joinCityName(_city)}'.trim())}'), mode: LaunchMode.externalApplication),
                  icon: const Icon(LucideIcons.mapPin, size: 17),
                  label: const Text('افتح الخرائط'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46), padding: const EdgeInsets.symmetric(horizontal: 8)),
                  onPressed: _pasteMap,
                  icon: Icon(_map.text.isEmpty ? Icons.content_paste_rounded : Icons.check_rounded, size: 17),
                  label: Text(_map.text.isEmpty ? 'الصق اللينك' : 'المكان اتحدد'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(_bad['map_url'] ?? 'افتح الخرائط، دوس «مشاركة» وانسخ الرابط، وارجع الصقه هنا.', style: TextStyle(color: _bad['map_url'] != null ? kSale : kMuted, fontSize: 12.5, height: 1.5)),
          const SizedBox(height: 14),
          _title('المواعيد', '(اختياري)'),
          Row(
            children: [
              _drop<String>('بيفتح', _open, times, (v) => setState(() {
                    _open = v ?? '';
                    if (_close.isEmpty) _close = '22:00';
                  })),
              const SizedBox(width: 6),
              _drop<String>('بيقفل', _close, times, (v) => setState(() {
                    _close = v ?? '';
                    if (_open.isEmpty) _open = '10:00';
                  })),
              const SizedBox(width: 6),
              _drop<int>('الإجازة', _off, {-1: 'مفيش', for (final i in const [6, 0, 1, 2, 3, 4, 5]) i: joinDays[i]}, _open.isEmpty ? null : (v) => setState(() => _off = v ?? -1)),
            ],
          ),
        ],
      ],
    );
  }

  Widget _show() => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(controller: _page, maxLength: 400, autocorrect: false, decoration: const InputDecoration(labelText: 'صفحة المحل (اختياري)', helperText: 'الاسم أو اللينك', counterText: '')),
          const SizedBox(height: 16),
          Row(
            children: [
              Container(
                width: 68,
                height: 68,
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                child: _logoBusy ? const Padding(padding: EdgeInsets.all(20), child: CircularProgressIndicator(strokeWidth: 2)) : (_logo == null ? const Icon(LucideIcons.imagePlus, color: kMuted) : NetImage.media(_logo!)),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _title('اللوجو أو صورة المحل', '(اختياري)'),
                    OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: _logoBusy ? null : _pickLogo, child: Text(_logo == null ? 'اختار صورة' : 'غيّر الصورة')),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          TextField(controller: _phone2, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: InputDecoration(labelText: 'رقم تاني نكلمك عليه (اختياري)', helperText: 'لفريق تويست بس، مش بيظهر للزباين', errorText: _bad['phone2'])),
          const SizedBox(height: 14),
          TextField(controller: _note, maxLength: 400, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'حاجة تحب نعرفها؟ (اختياري)', counterText: '')),
        ],
      );

  @override
  Widget build(BuildContext context) {
    final last = _at == _titles.length - 1;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.steps) ...[
          Row(
            children: [
              Expanded(child: Text('خطوة ${_at + 1} من ${_titles.length}', style: const TextStyle(color: kMuted, fontSize: 13))),
              if (_at > 0) TextButton(onPressed: _busy ? null : () => setState(() => _at--), child: const Text('رجوع')),
            ],
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              for (var i = 0; i < _titles.length; i++)
                Expanded(child: Container(height: 6, margin: EdgeInsetsDirectional.only(end: i == _titles.length - 1 ? 0 : 6), decoration: BoxDecoration(color: i <= _at ? kOrange : kLine, borderRadius: BorderRadius.circular(6)))),
            ],
          ),
          const SizedBox(height: 16),
          Text(_titles[_at], style: const TextStyle(color: kNavy, fontSize: 19, fontWeight: FontWeight.w900)),
          const SizedBox(height: 14),
          [_sell, _place][_at](),
        ] else ...[
          TextField(controller: _name, maxLength: 60, decoration: InputDecoration(labelText: 'اسم المحل', errorText: _bad['store_name'], counterText: '')),
          const SizedBox(height: 18),
          _sell(),
          const SizedBox(height: 22),
          _place(),
          const SizedBox(height: 10),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton(
              onPressed: () => setState(() => _more = !_more),
              child: Text(_more ? 'اخفي الإضافات' : _from == 'street' ? 'ضيف الخريطة والمواعيد واللوجو (اختياري)' : 'ضيف الصفحة واللوجو (اختياري)'),
            ),
          ),
          if (_more) ...[const SizedBox(height: 10), _show()],
        ],
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
        const SizedBox(height: 20),
        Row(
          children: [
            Expanded(
              child: FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 50)),
                onPressed: _busy || _logoBusy ? null : _save,
                child: _busy
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : Text(widget.rejected ? 'ابعت الطلب تاني' : !widget.steps ? 'احفظ البيانات' : last ? 'خلصت' : 'التالي'),
              ),
            ),
            if (widget.steps) TextButton(onPressed: _busy ? null : _skip, child: const Text('بعدين')) else if (widget.onCancel != null) TextButton(onPressed: _busy ? null : widget.onCancel, child: const Text('إلغاء')),
          ],
        ),
      ],
    );
  }
}
