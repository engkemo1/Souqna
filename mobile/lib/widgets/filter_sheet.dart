import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models/search.dart';
import '../theme.dart';
import '../util/size_label.dart';

/// Which part of the filters a quick button opens.
enum FilterSection { all, size, color, price }

/// Opens the filters; null = closed without applying.
Future<SearchFilters?> showFilterSheet(BuildContext context, {required SearchFilters initial, required SearchFacets facets, FilterSection section = FilterSection.all}) =>
    showModalBottomSheet<SearchFilters>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _FilterSheet(initial: initial, facets: facets, section: section),
    );

class _FilterSheet extends StatefulWidget {
  const _FilterSheet({required this.initial, required this.facets, required this.section});

  final SearchFilters initial;
  final SearchFacets facets;
  final FilterSection section;

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late SearchFilters _f = widget.initial;
  late final _min = TextEditingController(text: widget.initial.min);
  late final _max = TextEditingController(text: widget.initial.max);

  static const _bands = <(String, String, String)>[
    ('', '200', 'لحد 200'),
    ('200', '500', '200 – 500'),
    ('500', '1000', '500 – 1000'),
    ('1000', '2000', '1000 – 2000'),
    ('2000', '', 'أكتر من 2000'),
  ];
  static const _sizeGroups = <String, String>{'letters': 'مقاس حروف', 'num': 'مقاس رقمي', 'shoes': 'مقاس الحذاء', 'age': 'العمر (أطفال ورضع)'};

  @override
  void dispose() {
    _min.dispose();
    _max.dispose();
    super.dispose();
  }

  bool _shows(FilterSection s) => widget.section == FilterSection.all || widget.section == s;

  Set<String> _toggled(Set<String> set, String v) => set.contains(v) ? ({...set}..remove(v)) : {...set, v};

  void _setPrice(String min, String max) {
    _min.text = min;
    _max.text = max;
    setState(() => _f = _f.copyWith(min: min, max: max));
  }

  /// Clears only what this sheet shows.
  void _clear() {
    setState(() {
      _f = switch (widget.section) {
        FilterSection.all => const SearchFilters(),
        FilterSection.size => _f.copyWith(sizes: const {}),
        FilterSection.color => _f.copyWith(colors: const {}),
        FilterSection.price => _f.copyWith(min: '', max: ''),
      };
      _min.text = _f.min;
      _max.text = _f.max;
    });
  }

  void _apply() {
    // «من» bigger than «إلى» is a slip, not an empty result
    final a = int.tryParse(_f.min);
    final b = int.tryParse(_f.max);
    Navigator.pop(context, a != null && b != null && a > b ? _f.copyWith(min: '$b', max: '$a') : _f);
  }

  @override
  Widget build(BuildContext context) {
    final title = switch (widget.section) {
      FilterSection.all => 'تصفية النتائج',
      FilterSection.size => 'اختار مقاسك',
      FilterSection.color => 'اختار اللون',
      FilterSection.price => 'السعر',
    };
    final all = widget.section == FilterSection.all;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.86),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 10, 4),
              child: Row(
                children: [
                  Expanded(child: Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy))),
                  TextButton(onPressed: _clear, child: const Text('مسح')),
                ],
              ),
            ),
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (all && widget.facets.audiences.length > 1) ..._audience(),
                    if (_shows(FilterSection.size)) ..._sizes(titled: all),
                    if (_shows(FilterSection.color)) ..._colors(titled: all),
                    if (_shows(FilterSection.price)) ..._price(titled: all),
                    if (all) ..._more(),
                  ],
                ),
              ),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 14),
                child: FilledButton(onPressed: _apply, child: const Text('عرض النتائج')),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _title(String text) => Padding(
        padding: const EdgeInsets.only(top: 16, bottom: 10),
        child: Text(text, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
      );

  Widget _chip(String label, bool on, VoidCallback onTap) => ChoiceChip(
        label: Text(label),
        selected: on,
        showCheckmark: false,
        labelStyle: TextStyle(fontFamily: kFont, fontWeight: FontWeight.w700, color: on ? Colors.white : kNavy),
        onSelected: (_) => onTap(),
      );

  Widget _options(List<FilterOption> options, Set<String> chosen, void Function(String key) onTap) => Wrap(
        spacing: 8,
        runSpacing: 4,
        children: [for (final o in options) _chip(o.count > 0 ? '${o.label} (${o.count})' : o.label, chosen.contains(o.key), () => onTap(o.key))],
      );

  List<Widget> _audience() => [
        _title('لمين؟'),
        _options(widget.facets.audiences, {_f.audience}, (k) => setState(() => _f = _f.copyWith(audience: _f.audience == k ? '' : k))),
      ];

  List<Widget> _sizes({required bool titled}) {
    final known = widget.facets.sizes;
    // a chosen size stays visible even when another filter emptied it, so it can be taken off
    final lost = _f.sizes.where((s) => !known.any((k) => k.size == s)).toList();
    if (known.isEmpty && lost.isEmpty) return titled ? const [] : [const Text('النتائج دي مفيهاش مقاسات مسجّلة.', style: TextStyle(color: kMuted))];
    final groups = [for (final g in _sizeGroups.keys) if (known.any((k) => k.group == g)) g];
    return [
      if (titled) _title('المقاس'),
      for (final g in groups) ...[
        if (groups.length > 1) Padding(padding: const EdgeInsets.only(top: 6, bottom: 4), child: Text(_sizeGroups[g]!, style: const TextStyle(color: kMuted, fontSize: 12.5, fontWeight: FontWeight.w600))),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          children: [
            for (final s in known.where((k) => k.group == g)) _chip(sizeLabel(s.size), _f.sizes.contains(s.size), () => setState(() => _f = _f.copyWith(sizes: _toggled(_f.sizes, s.size)))),
          ],
        ),
      ],
      if (lost.isNotEmpty)
        Wrap(spacing: 8, children: [for (final s in lost) _chip(sizeLabel(s), true, () => setState(() => _f = _f.copyWith(sizes: _toggled(_f.sizes, s))))]),
    ];
  }

  List<Widget> _colors({required bool titled}) {
    final byHex = {for (final c in widget.facets.colors) c.hex.toUpperCase(): c.name ?? ''};
    for (final h in _f.colors) {
      byHex.putIfAbsent(h, () => '');
    }
    if (byHex.isEmpty) return titled ? const [] : [const Text('النتائج دي مفيهاش ألوان مسجّلة.', style: TextStyle(color: kMuted))];
    return [
      if (titled) _title('اللون'),
      Wrap(
        spacing: 6,
        runSpacing: 10,
        children: [
          for (final c in byHex.entries)
            Semantics(
              button: true,
              selected: _f.colors.contains(c.key),
              label: c.value,
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: () => setState(() => _f = _f.copyWith(colors: _toggled(_f.colors, c.key))),
                child: SizedBox(
                  width: 62,
                  child: Column(
                    children: [
                      Container(
                        width: 42,
                        height: 42,
                        padding: const EdgeInsets.all(3),
                        decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: _f.colors.contains(c.key) ? kOrange : kLine, width: _f.colors.contains(c.key) ? 2.5 : 1)),
                        child: DecoratedBox(decoration: BoxDecoration(shape: BoxShape.circle, color: _colorOf(c.key), border: Border.all(color: const Color(0x1F000000)))),
                      ),
                      const SizedBox(height: 3),
                      Text(c.value, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11, color: _f.colors.contains(c.key) ? kNavy : kMuted, fontWeight: FontWeight.w600)),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    ];
  }

  Color _colorOf(String hex) => Color(0xFF000000 | (int.tryParse(hex.replaceAll('#', ''), radix: 16) ?? 0xE2E8F0));

  List<Widget> _price({required bool titled}) {
    Widget field(TextEditingController c, String hint, void Function(String) onChanged) => Expanded(
          child: TextField(
            controller: c,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(7)],
            decoration: InputDecoration(hintText: hint, suffixText: 'ج.م'),
            onChanged: onChanged,
          ),
        );
    return [
      if (titled) _title('السعر'),
      Wrap(
        spacing: 8,
        runSpacing: 4,
        children: [
          for (final b in _bands) _chip(b.$3, _f.hasPrice && _f.min == b.$1 && _f.max == b.$2, () => _f.min == b.$1 && _f.max == b.$2 ? _setPrice('', '') : _setPrice(b.$1, b.$2)),
        ],
      ),
      const SizedBox(height: 12),
      Row(
        children: [
          field(_min, 'من', (v) => setState(() => _f = _f.copyWith(min: v))),
          const SizedBox(width: 10),
          field(_max, 'إلى', (v) => setState(() => _f = _f.copyWith(max: v))),
        ],
      ),
    ];
  }

  List<Widget> _more() => [
        _title('الخصم'),
        Wrap(
          spacing: 8,
          children: [for (final d in const [20, 30, 50, 70]) _chip('$d% أو أكتر', _f.discount == d, () => setState(() => _f = _f.copyWith(discount: _f.discount == d ? 0 : d)))],
        ),
        if (widget.facets.materials.isNotEmpty) ...[
          _title('الخامة'),
          _options(widget.facets.materials.take(12).toList(), _f.materials, (k) => setState(() => _f = _f.copyWith(materials: _toggled(_f.materials, k)))),
        ],
        for (final a in widget.facets.attrs)
          if (a.options.isNotEmpty) ...[
            _title(a.name),
            _options(
              a.options.take(12).toList(),
              _f.attrs[a.key] ?? const {},
              (k) => setState(() => _f = _f.copyWith(attrs: {..._f.attrs, a.key: _toggled(_f.attrs[a.key] ?? const {}, k)})),
            ),
          ],
        const SizedBox(height: 8),
        _switch('المتاح في المخزون بس', _f.inStock, (v) => _f.copyWith(inStock: v)),
        _switch('وصل حديثاً', _f.isNew, (v) => _f.copyWith(isNew: v)),
        _switch('تقييم 4 نجوم أو أكتر', _f.rating4, (v) => _f.copyWith(rating4: v)),
      ];

  Widget _switch(String title, bool value, SearchFilters Function(bool) change) => SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: Text(title),
        value: value,
        onChanged: (v) => setState(() => _f = change(v)),
      );
}
