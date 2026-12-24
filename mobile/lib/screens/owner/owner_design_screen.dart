import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

const _templates = <(String, String, String)>[
  ('classic', 'الكلاسيك (الحالي)', 'الشكل المعتاد للمتجر: متوازن ومناسب لأي محل.'),
  ('banner_card', 'بنر وكارت الهوية', 'بنر عريض بعرض الصفحة وفوقه كارت فيه اللوجو والاسم وزر التسوّق، وتحته دواير التصنيفات. مناسب لأي محل عنده بنر حلو.'),
  ('storefront', 'واجهة المحل (صورة كاملة)', 'صورة الغلاف كاملة بدون قص، والاسم والأزرار فوقها على الموبايل وجنبها على الكمبيوتر. للمحلات اللي صورتها واجهة المحل أو صورة طولية.'),
  ('editorial', 'تحريري بسيط', 'أسلوب المجلات: صورة كبيرة، خط رفيع، منتجات من غير حدود. للمحلات الراقية الهادية.'),
  ('lookbook', 'لوك بوك', 'التصنيفات الكبيرة الأول وبنرات أسلوب حياة. للمحلات اللي عندها صور تنسيقات حلوة.'),
  ('streetwear', 'ستريت وير دروب', 'خلفية داكنة، خط تقيل، شريط متحرك وعدّاد للدروب الجديد. للشباب والكاجوال.'),
  ('boutique', 'بوتيك ناعم', 'ألوان هادية، كروت مدورة وتصنيفات في دواير. للبوتيكات الحريمي.'),
  ('deals', 'عروض مزدحمة', 'شبكة كثيفة والعروض الأول وشارات. للمحلات اللي بتبيع بالعروض والكمية.'),
  ('atelier', 'أتيليه فاخر', 'داكن وذهبي، كروت كبيرة ومنتجات قليلة. للفساتين والبدل والمناسبات.'),
  ('playground', 'عالم الأطفال', 'ألوان مبهجة وأشكال مدورة وخط طفولي، كروت ملونة وتصنيفات فقاعات. لمحلات لبس الأطفال.'),
  ('modest', 'أزياء محتشمة', 'هادي وراقي: صور طويلة، تصنيفات دواير (عبايات، جلاليب، قفاطين) وموسم رمضان والعيد بارز. لمحلات العبايات والمحتشم.'),
  ('hijab_studio', 'استوديو الطرح', 'شبكة كثيفة وصور مربعة وألوان الطرح تظهر على الكارت، والتصنيفات حسب الخامة. لمحلات الطرح والإيشاربات.'),
  ('beauty', 'مكياج وعناية', 'نضيف ومضيء: تصنيفات دواير (شفايف، عيون، بشرة)، كروت من غير حدود وعروض بارزة. لمحلات المكياج والعناية.'),
  ('fragrance', 'عطور فاخرة', 'داكن وهادي، القصة أولًا وكروت قليلة كبيرة، وتصنيفات حسب النوع (حريمي، رجالي، للجنسين). لمحلات العطور.'),
  ('footwear', 'أحذية وسنيكرز', 'شبكة كثيفة وكروت بحدود وشريط متحرك ودروب جديدة، وتصنيفات حسب النوع (كوتشيات، بوت، صنادل). لمحلات الأحذية.'),
  ('activewear', 'ملابس رياضية', 'حيوي وجريء: خط تقيل، شبكة كثيفة، عروض وخصومات أولًا. لمحلات الملابس الرياضية والجيم.'),
  ('accessories', 'إكسسوارات وشنط', 'مفصّل ونظيف: كروت كبيرة وتصنيفات مربعة (شنط، ساعات، مجوهرات). لمحلات الإكسسوارات والشنط.'),
  ('menswear', 'رجالي كلاسيك', 'زوايا حادة وتصنيفات بدل/قميص/جزمة. للمحلات الرجالي والبدل.'),
];
const _seasons = <(String, String, String)>[
  ('ramadan', 'رمضان', '🌙'),
  ('eid', 'العيد', '🎉'),
  ('white_friday', 'الجمعة البيضاء', '🏷️'),
  ('back_to_school', 'العودة للمدارس', '🎒'),
  ('winter', 'الشتاء', '🧥'),
  ('summer', 'الصيف', '☀️'),
];

const _sectionLabels = <String, String>{
  'hero': 'الغلاف (الهيرو)',
  'ticker': 'الشريط المتحرك',
  'free_shipping': 'شريط الشحن المجاني',
  'flash': 'عدّاد العرض',
  'trust': 'شريط المزايا',
  'new_arrivals': 'وصل حديثًا',
  'categories': 'التصنيفات',
  'best_sellers': 'الأكثر مبيعًا',
  'offers': 'الكوبونات',
  'on_sale': 'التخفيضات',
  'story': 'قصة المحل',
  'visit': 'العنوان والخريطة',
};
const _optionalSections = ['ticker', 'flash'];

const _optionGroups = <(String, String, List<(String, String)>)>[
  ('hero', 'شكل الغلاف', [('cover', 'صورة غلاف'), ('slider', 'بنرات'), ('split', 'مقسوم'), ('compact', 'مضغوط'), ('playful', 'مرح للأطفال'), ('full', 'صورة كاملة')]),
  ('card', 'شكل كارت المنتج', [('round', 'مدوّر'), ('flat', 'حاد بدون حدود'), ('soft', 'ناعم بخلفية'), ('bordered', 'بإطار'), ('bubble', 'ملوّن فقاعات')]),
  ('cat', 'شكل التصنيفات', [('tiles', 'مربعات كبيرة'), ('circles', 'دواير'), ('list', 'أزرار نصية'), ('bubbles', 'فقاعات ملونة')]),
  ('grid', 'كثافة المنتجات', [('cozy', 'متوازن'), ('dense', 'كثيف'), ('airy', 'واسع')]),
  ('type', 'الخط', [('normal', 'عادي'), ('light', 'خفيف وأنيق'), ('bold', 'تقيل وجريء'), ('rounded', 'مدوّر طفولي')]),
];

const _flashTargets = [('sale', 'التخفيضات'), ('new', 'الوصل الجديد'), ('shop', 'المتجر كله')];

Map<String, dynamic> _asMap(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

/// Store designer: ready layout, season, look of cards/categories/hero, order of home sections, offer countdown, smart WhatsApp.
class OwnerDesignScreen extends StatefulWidget {
  const OwnerDesignScreen({super.key});

  @override
  State<OwnerDesignScreen> createState() => _OwnerDesignScreenState();
}

class _OwnerDesignScreenState extends State<OwnerDesignScreen> {
  late Future<void> _future = _load();
  String _template = 'classic';
  String? _season;
  final Map<String, String> _over = {};
  List<String> _order = [];
  final Set<String> _hidden = {};
  bool _flashOn = false;
  String _flashTarget = 'sale';
  DateTime? _flashEnds;
  final _flashTitle = TextEditingController();
  bool _waOn = false;
  final _waMsg = TextEditingController();
  bool _busy = false;
  bool _dirty = false;
  String? _error;

  @override
  void dispose() {
    _flashTitle.dispose();
    _waMsg.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final store = await context.read<Repository>().ownerStore();
    final cz = _asMap(store['customization']);
    final d = _asMap(cz['design']);
    _template = _templates.any((t) => t.$1 == d['template']) ? '${d['template']}' : 'classic';
    _season = _seasons.any((s) => s.$1 == d['season']) ? '${d['season']}' : null;
    _over
      ..clear()
      ..addEntries(_asMap(d['overrides']).entries.where((e) => '${e.value}'.isNotEmpty).map((e) => MapEntry(e.key, '${e.value}')));
    final explicit = (cz['sectionsOrder'] is List ? (cz['sectionsOrder'] as List).map((e) => '$e').where(_sectionLabels.containsKey).toList() : <String>[]);
    final base = explicit.isEmpty ? _sectionLabels.keys.where((k) => !_optionalSections.contains(k)).toList() : explicit;
    final full = <String>[...base];
    for (final k in _sectionLabels.keys) {
      if (!full.contains(k)) full.add(k);
    }
    _order = full;
    _hidden
      ..clear()
      ..addAll((cz['hiddenSections'] is List ? (cz['hiddenSections'] as List).map((e) => '$e') : const <String>[]))
      ..addAll(_optionalSections.where((o) => !explicit.contains(o)));
    final f = _asMap(cz['flash']);
    _flashOn = f['enabled'] == true;
    _flashTarget = _flashTargets.any((t) => t.$1 == f['target']) ? '${f['target']}' : 'sale';
    _flashTitle.text = '${f['title_ar'] ?? ''}';
    _flashEnds = DateTime.tryParse('${f['endsAt'] ?? ''}')?.toLocal();
    final w = _asMap(cz['whatsapp']);
    _waOn = w['enabled'] == true;
    _waMsg.text = '${w['message_ar'] ?? ''}';
    _dirty = false;
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  void _touch(VoidCallback f) => setState(() {
        f();
        _dirty = true;
      });

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = context.read<Repository>();
    try {
      await repo.saveOwnerDesign(
        design: {'template': _template, 'season': _season, 'overrides': Map<String, String>.from(_over)},
        flash: {'enabled': _flashOn, 'title_ar': _flashTitle.text.trim(), 'title_en': '', 'endsAt': _flashEnds?.toUtc().toIso8601String() ?? '', 'target': _flashTarget},
        whatsapp: {'enabled': _waOn, 'message_ar': _waMsg.text.trim(), 'message_en': ''},
      );
      await repo.saveOwnerLayout(_order, _hidden.toList());
      if (!mounted) return;
      setState(() => _dirty = false);
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتحفظ تصميم المتجر')));
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickEnds() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, initialDate: _flashEnds ?? now.add(const Duration(days: 1)), firstDate: now, lastDate: now.add(const Duration(days: 365)));
    if (d == null || !mounted) return;
    final t = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(_flashEnds ?? now));
    if (t == null) return;
    _touch(() => _flashEnds = DateTime(d.year, d.month, d.day, t.hour, t.minute));
  }

  String _fmt(DateTime d) => '${d.day}/${d.month}/${d.year}  ${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';

  Widget _title(String t, {String? sub}) => Padding(
        padding: const EdgeInsets.only(top: 18, bottom: 8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: kNavy)),
          if (sub != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text(sub, style: const TextStyle(fontSize: 12, color: kMuted))),
        ]),
      );

  Widget _box(List<Widget> children) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'مصمّم المتجر'),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(_error!, style: const TextStyle(color: kSale, fontSize: 12.5))),
            SizedBox(
              width: double.infinity,
              height: 48,
              child: FilledButton(onPressed: _busy || !_dirty ? null : _save, child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('احفظ التصميم')),
            ),
          ]),
        ),
      ),
      body: FutureBuilder<void>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
            children: [
              _title('القالب', sub: 'اختار الشكل العام. تقدر تعدّل تفاصيله تحت.'),
              for (final t in _templates)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: () => _touch(() => _template = t.$1),
                    child: Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: t.$1 == _template ? const Color(0xFFFFF0E4) : Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: t.$1 == _template ? kOrange : kLine, width: t.$1 == _template ? 1.6 : 1)),
                      child: Row(children: [
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(t.$2, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                            const SizedBox(height: 3),
                            Text(t.$3, maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: kMuted, height: 1.4)),
                          ]),
                        ),
                        if (t.$1 == _template) const Padding(padding: EdgeInsetsDirectional.only(start: 8), child: Icon(Icons.check_circle, color: kOrange)),
                      ]),
                    ),
                  ),
                ),
              _title('موسم أو مناسبة', sub: 'بيغيّر الألوان ويضيف رسالة المناسبة.'),
              Wrap(spacing: 8, runSpacing: 6, children: [
                ChoiceChip(label: const Text('من غير موسم'), selected: _season == null, onSelected: (_) => _touch(() => _season = null)),
                for (final s in _seasons) ChoiceChip(label: Text('${s.$3} ${s.$2}'), selected: _season == s.$1, onSelected: (_) => _touch(() => _season = s.$1)),
              ]),
              _title('تفاصيل الشكل', sub: '«حسب القالب» يسيب الاختيار للقالب نفسه.'),
              _box([
                for (final g in _optionGroups) ...[
                  Text(g.$2, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                  const SizedBox(height: 6),
                  Wrap(spacing: 8, runSpacing: 4, children: [
                    ChoiceChip(label: const Text('حسب القالب'), selected: !_over.containsKey(g.$1), onSelected: (_) => _touch(() => _over.remove(g.$1))),
                    for (final o in g.$3) ChoiceChip(label: Text(o.$2), selected: _over[g.$1] == o.$1, onSelected: (_) => _touch(() => _over[g.$1] = o.$1)),
                  ]),
                  const SizedBox(height: 12),
                ],
              ]),
              _title('ترتيب أقسام الصفحة الرئيسية', sub: 'اسحب للترتيب، والعين للإظهار والإخفاء.'),
              Container(
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                child: ReorderableListView(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  onReorder: (a, b) => _touch(() {
                    if (b > a) b -= 1;
                    _order.insert(b, _order.removeAt(a));
                  }),
                  children: [
                    for (final id in _order)
                      ListTile(
                        key: ValueKey(id),
                        dense: true,
                        leading: const Icon(Icons.drag_indicator, color: kMuted),
                        title: Text(_sectionLabels[id] ?? id, style: TextStyle(fontWeight: FontWeight.w700, color: _hidden.contains(id) ? kMuted : kNavy, decoration: _hidden.contains(id) ? TextDecoration.lineThrough : null)),
                        trailing: IconButton(
                          tooltip: _hidden.contains(id) ? 'إظهار' : 'إخفاء',
                          onPressed: () => _touch(() => _hidden.contains(id) ? _hidden.remove(id) : _hidden.add(id)),
                          icon: Icon(_hidden.contains(id) ? Icons.visibility_off_outlined : Icons.visibility_outlined, color: _hidden.contains(id) ? kMuted : kOrange),
                        ),
                      ),
                  ],
                ),
              ),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  onPressed: () => _touch(() {
                    _order = _sectionLabels.keys.toList();
                    _hidden
                      ..clear()
                      ..addAll(_optionalSections);
                  }),
                  icon: const Icon(Icons.restart_alt, size: 18),
                  label: const Text('رجّع الترتيب الافتراضي'),
                ),
              ),
              _title('عدّاد العرض', sub: 'عدّاد تنازلي بيظهر في الصفحة الرئيسية. فعّل قسم «عدّاد العرض» من فوق كمان.'),
              _box([
                SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('شغّل العدّاد'), value: _flashOn, onChanged: (v) => _touch(() => _flashOn = v)),
                if (_flashOn) ...[
                  TextField(controller: _flashTitle, maxLength: 70, onChanged: (_) => _touch(() {}), decoration: const InputDecoration(labelText: 'عنوان العرض', hintText: 'مثلاً: خصم نهاية الأسبوع')),
                  OutlinedButton.icon(onPressed: _pickEnds, icon: const Icon(Icons.event), label: Text(_flashEnds == null ? 'ينتهي إمتى؟' : _fmt(_flashEnds!))),
                  const SizedBox(height: 10),
                  Wrap(spacing: 8, children: [for (final t in _flashTargets) ChoiceChip(label: Text(t.$2), selected: _flashTarget == t.$1, onSelected: (_) => _touch(() => _flashTarget = t.$1))]),
                ],
              ]),
              _title('واتساب ذكي', sub: 'رسالة جاهزة بتتفتح مع العميل لما يضغط واتساب.'),
              _box([
                SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('فعّل الرسالة الجاهزة'), value: _waOn, onChanged: (v) => _touch(() => _waOn = v)),
                if (_waOn) TextField(controller: _waMsg, maxLength: 140, maxLines: 2, onChanged: (_) => _touch(() {}), decoration: const InputDecoration(labelText: 'الرسالة', hintText: 'أهلاً، عايز أسأل عن...')),
              ]),
            ],
          );
        },
      ),
    );
  }
}
