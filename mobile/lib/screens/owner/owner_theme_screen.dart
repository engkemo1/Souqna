import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

const _fields = ['primary', 'secondary', 'accent', 'background', 'text', 'button', 'header', 'footer'];

const _presets = <(String, String, Map<String, String>)>[
  ('noir', 'أسود أنيق', {'primary': '#111111', 'secondary': '#F3F1EC', 'accent': '#C2410C', 'background': '#FFFFFF', 'text': '#141414', 'button': '#111111', 'header': '#FFFFFF', 'footer': '#111111'}),
  ('ivory', 'عاجي دافي', {'primary': '#3F3A33', 'secondary': '#F4EEE4', 'accent': '#B4532A', 'background': '#FBF8F3', 'text': '#26221D', 'button': '#3F3A33', 'header': '#FBF8F3', 'footer': '#26221D'}),
  ('candy', 'برتقالي مرح', {'primary': '#FF6B3D', 'secondary': '#FFF1E6', 'accent': '#14B8A6', 'background': '#FFFCF8', 'text': '#1F2340', 'button': '#1F2340', 'header': '#FFFCF8', 'footer': '#1F2340'}),
  ('rose', 'وردي', {'primary': '#9F3A4D', 'secondary': '#FBEFF1', 'accent': '#C2185B', 'background': '#FFFFFF', 'text': '#2A1A1E', 'button': '#9F3A4D', 'header': '#FFFFFF', 'footer': '#2A1A1E'}),
  ('indigo', 'نيلي', {'primary': '#26338C', 'secondary': '#EEF0FA', 'accent': '#E0592A', 'background': '#FFFFFF', 'text': '#151933', 'button': '#26338C', 'header': '#FFFFFF', 'footer': '#151933'}),
  ('pine', 'أخضر صنوبر', {'primary': '#17483B', 'secondary': '#ECF3EF', 'accent': '#D97745', 'background': '#FFFFFF', 'text': '#13201C', 'button': '#17483B', 'header': '#FFFFFF', 'footer': '#0F2620'}),
  ('midnight', 'ليلي داكن', {'primary': '#E9D8B4', 'secondary': '#1C1C21', 'accent': '#E9A23B', 'background': '#0E0E11', 'text': '#F4F2EE', 'button': '#E9D8B4', 'header': '#0E0E11', 'footer': '#060608'}),
];

const _labels = {'primary': 'اللون الأساسي', 'accent': 'لون التمييز', 'background': 'الخلفية', 'button': 'لون الأزرار'};
const _advanced = {'header': 'خلفية الهيدر', 'footer': 'خلفية الفوتر', 'text': 'لون النص', 'secondary': 'خلفية ناعمة (كروت)'};
const _allLabels = {..._labels, ..._advanced};

const _swatches = ['#111111', '#3F3A33', '#26338C', '#17483B', '#9F3A4D', '#C2185B', '#E0592A', '#FF6B3D', '#E9A23B', '#14B8A6', '#E9D8B4', '#F3F1EC', '#FBF8F3', '#FFFFFF', '#0E0E11'];

Color? _hex(String v) {
  var h = v.trim().replaceAll('#', '');
  if (h.length == 3) h = h.split('').map((c) => c + c).join('');
  if (!RegExp(r'^[0-9a-fA-F]{6}$').hasMatch(h)) return null;
  return Color(int.parse('FF$h', radix: 16));
}

/// The shop's storefront colours: ready-made palettes, then the main colours by hand. The server fixes low contrast on save.
class OwnerThemeScreen extends StatefulWidget {
  const OwnerThemeScreen({super.key});

  @override
  State<OwnerThemeScreen> createState() => _OwnerThemeScreenState();
}

class _OwnerThemeScreenState extends State<OwnerThemeScreen> {
  late Future<void> _future = _load();
  final Map<String, String> _c = Map<String, String>.from(_presets.first.$3);
  final Map<String, TextEditingController> _ctl = {};
  bool _busy = false;
  Map<String, dynamic> _brand = {};
  String? _error;

  Future<void> _load() async {
    final repo = context.read<Repository>();
    final store = await repo.ownerStore();
    final theme = store['theme'];
    final input = theme is Map && theme['input'] is Map ? Map<String, dynamic>.from(theme['input'] as Map) : <String, dynamic>{};
    for (final f in _fields) {
      final v = '${input[f] ?? ''}';
      if (_hex(v) != null) _c[f] = v.startsWith('#') ? v.toUpperCase() : '#${v.toUpperCase()}';
    }
    try {
      _brand = await repo.brandPalette();
    } catch (_) {
      _brand = {};
    }
    _sync();
  }

  Future<void> _applyBrand(String variant) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<Repository>().applyBrandPalette(variant);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتطبّقت ألوان اللوجو على المحل')));
      await _reload();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _dismissBrand() async {
    try {
      await context.read<Repository>().dismissBrandPalette();
      if (mounted) setState(() => _brand = {..._brand, 'status': 'dismissed'});
    } catch (_) {}
  }

  Widget _brandCard() {
    final status = '${_brand['status'] ?? 'none'}';
    if (status == 'none' || status == 'dismissed' || _brand['variants'] is! List || (_brand['variants'] as List).isEmpty) return const SizedBox.shrink();
    final swatches = [
      for (final w in (_brand['swatches'] is List ? _brand['swatches'] as List : const []))
        if (_hex(w is Map ? '${w['hex'] ?? ''}' : '$w') != null) _hex(w is Map ? '${w['hex'] ?? ''}' : '$w')!
    ];
    final ids = [for (final v in _brand['variants'] as List) if (v is Map) '${v['id']}'];
    return Container(
      margin: const EdgeInsets.only(top: 16),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: const Color(0xFFFFF7F0), borderRadius: BorderRadius.circular(16), border: Border.all(color: const Color(0xFFFFD9BD))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('ألوان من لوجو محلك', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
        const SizedBox(height: 4),
        Text(status == 'applied' ? 'مطبّقة دلوقتي. تقدر تجرّب النسخة التانية.' : 'طلّعنا من اللوجو ألوان للمحل، فاتحة وداكنة، وكلها بتبان بوضوح.', style: const TextStyle(fontSize: 12.5, color: kMuted)),
        if (swatches.isNotEmpty) ...[
          const SizedBox(height: 8),
          Wrap(spacing: 8, children: [for (final c in swatches.take(6)) Container(width: 26, height: 26, decoration: BoxDecoration(color: c, shape: BoxShape.circle, border: Border.all(color: kLine)))]),
        ],
        const SizedBox(height: 10),
        Wrap(spacing: 8, children: [
          if (ids.contains('light')) FilledButton(onPressed: _busy ? null : () => _applyBrand('light'), child: const Text('طبّق الفاتح')),
          if (ids.contains('dark')) OutlinedButton(onPressed: _busy ? null : () => _applyBrand('dark'), child: const Text('طبّق الداكن')),
          if (status != 'applied') TextButton(onPressed: _dismissBrand, child: const Text('مش عايز')),
        ]),
      ]),
    );
  }

  void _sync() {
    for (final f in _allLabels.keys) {
      final t = _ctl.putIfAbsent(f, () => TextEditingController());
      if (t.text != _c[f]) t.text = _c[f] ?? '';
    }
  }

  @override
  void dispose() {
    for (final t in _ctl.values) {
      t.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    for (final f in _allLabels.keys) {
      if (_hex(_c[f] ?? '') == null) return setState(() => _error = 'لون "${_allLabels[f]}" مش صحيح. اكتبه زي #1B1B1B.');
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final report = await context.read<Repository>().saveOwnerTheme(_c);
      if (!mounted) return;
      final fixed = report.where((r) => r['level'] == 'fixed' || r['level'] == 'adjusted').length;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(fixed > 0 ? 'اتحفظ. عدّلنا $fixed لون تلقائياً عشان الكلام يبان واضح.' : 'اتحفظ شكل المتجر ✅')));
      await _reload();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Widget _colorField(String f, String label) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          TextField(
            controller: _ctl[f],
            textDirection: TextDirection.ltr,
            inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[#0-9a-fA-F]')), LengthTextInputFormatter(7)],
            decoration: InputDecoration(
              labelText: label,
              hintText: '#1B1B1B',
              suffixIcon: Padding(padding: const EdgeInsets.all(10), child: Container(width: 24, height: 24, decoration: BoxDecoration(color: _hex(_ctl[f]!.text) ?? Colors.transparent, shape: BoxShape.circle, border: Border.all(color: kLine)))),
            ),
            onChanged: (v) => setState(() => _c[f] = v.trim().startsWith('#') || v.trim().isEmpty ? v.trim() : '#${v.trim()}'),
          ),
          const SizedBox(height: 6),
          SizedBox(
            height: 30,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                for (final c in _swatches)
                  GestureDetector(
                    onTap: () => setState(() {
                      _c[f] = c;
                      _ctl[f]!.text = c;
                    }),
                    child: Container(
                      width: 30,
                      height: 30,
                      margin: const EdgeInsetsDirectional.only(end: 8),
                      decoration: BoxDecoration(color: _hex(c), shape: BoxShape.circle, border: Border.all(color: (_c[f] ?? '').toUpperCase() == c ? kOrange : kLine, width: (_c[f] ?? '').toUpperCase() == c ? 2.5 : 1)),
                    ),
                  ),
              ],
            ),
          ),
        ]),
      );

  Widget _preview() {
    final bg = _hex(_c['background'] ?? '') ?? Colors.white;
    final header = _hex(_c['header'] ?? '') ?? Colors.white;
    final text = _hex(_c['text'] ?? '') ?? Colors.black;
    final btn = _hex(_c['button'] ?? '') ?? Colors.black;
    final accent = _hex(_c['accent'] ?? '') ?? kOrange;
    final primary = _hex(_c['primary'] ?? '') ?? Colors.black;
    final soft = _hex(_c['secondary'] ?? '') ?? const Color(0xFFF3F1EC);
    Color on(Color c) => c.computeLuminance() > .5 ? Colors.black : Colors.white;
    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: Container(
        color: bg,
        child: Column(children: [
          Container(
            color: header,
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              Text('اسم محلك', style: TextStyle(color: on(header), fontWeight: FontWeight.w900)),
              const Spacer(),
              Icon(Icons.shopping_bag_outlined, color: on(header), size: 20),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.all(14),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(width: 70, height: 90, decoration: BoxDecoration(color: soft, borderRadius: BorderRadius.circular(10))),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('فستان صيفي', style: TextStyle(color: text, fontWeight: FontWeight.w800)),
                  Text('350 ج.م', style: TextStyle(color: primary, fontWeight: FontWeight.w900)),
                  const SizedBox(height: 8),
                  Row(children: [
                    Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8), decoration: BoxDecoration(color: btn, borderRadius: BorderRadius.circular(10)), child: Text('اطلب', style: TextStyle(color: on(btn), fontWeight: FontWeight.w800, fontSize: 13))),
                    const SizedBox(width: 8),
                    Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), decoration: BoxDecoration(color: accent, borderRadius: BorderRadius.circular(8)), child: Text('-20%', style: TextStyle(color: on(accent), fontWeight: FontWeight.w800, fontSize: 12))),
                  ]),
                ]),
              ),
            ]),
          ),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'شكل المتجر', subtitle: 'الألوان اللي العميل بيشوفها'),
      body: FutureBuilder<void>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 40),
            children: [
              _preview(),
              _brandCard(),
              const SizedBox(height: 18),
              const Text('قوالب جاهزة', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: kNavy)),
              const SizedBox(height: 8),
              SizedBox(
                height: 92,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  children: [
                    for (final p in _presets)
                      Padding(
                        padding: const EdgeInsetsDirectional.only(end: 10),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () => setState(() {
                            _c.addAll(p.$3);
                            _sync();
                          }),
                          child: Container(
                            width: 104,
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                              Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                                for (final k in const ['primary', 'accent', 'background', 'secondary'])
                                  Container(width: 18, height: 18, margin: const EdgeInsets.symmetric(horizontal: 2), decoration: BoxDecoration(color: _hex(p.$3[k]!), shape: BoxShape.circle, border: Border.all(color: kLine))),
                              ]),
                              const SizedBox(height: 8),
                              Text(p.$2, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                            ]),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              const Text('تخصيص الألوان', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: kNavy)),
              const SizedBox(height: 8),
              for (final f in _labels.keys) _colorField(f, _labels[f]!),
              Theme(
                data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                child: ExpansionTile(
                  tilePadding: EdgeInsets.zero,
                  title: const Text('ألوان متقدمة', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                  children: [for (final f in _advanced.keys) _colorField(f, _advanced[f]!)],
                ),
              ),
              const Text('لو لون مش واضح على الخلفية، بنعدّله تلقائياً وقت الحفظ عشان العميل يقدر يقرا.', style: TextStyle(color: kMuted, fontSize: 12)),
              if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
              const SizedBox(height: 16),
              FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                onPressed: _busy ? null : _save,
                child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('احفظ الشكل', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Caps a field at [max] characters.
class LengthTextInputFormatter extends TextInputFormatter {
  LengthTextInputFormatter(this.max);
  final int max;

  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) => newValue.text.length > max ? oldValue : newValue;
}
