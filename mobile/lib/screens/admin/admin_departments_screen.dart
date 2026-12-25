import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';
import '../../widgets/pick.dart';

/// The platform's section tree: shop-owner requests, add / edit / reorder / delete, show or hide.
class AdminDepartmentsScreen extends StatefulWidget {
  const AdminDepartmentsScreen({super.key});

  @override
  State<AdminDepartmentsScreen> createState() => _AdminDepartmentsScreenState();
}

class _AdminDepartmentsScreenState extends State<AdminDepartmentsScreen> with PickMany {
  List<Map<String, dynamic>> _all = [];
  List<Map<String, dynamic>> _requests = [];
  final Set<String> _open = {};
  String _q = '';
  bool _loading = true;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  AdminRepository get _repo => context.read<AdminRepository>();

  Future<void> _load() async {
    setState(() {
      _loading = _all.isEmpty;
      _error = null;
    });
    try {
      final r = await Future.wait([_repo.departments(), _repo.categoryRequests()]);
      _all = r[0];
      _requests = r[1];
    } catch (e) {
      _error = e;
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _guard(Future<void> Function() f) async {
    try {
      await f();
    } catch (e) {
      if (mounted) _toast(errorText(e));
    }
  }

  List<Map<String, dynamic>> get _real => _all.where((d) => d['pending'] != true).toList();
  List<Map<String, dynamic>> get _pendingOld {
    final slugs = _requests.map((r) => '${r['department_slug'] ?? ''}').toSet();
    return _all.where((d) => d['pending'] == true && !slugs.contains('${d['slug']}')).toList();
  }

  String _nm(Map d) => '${d['name_ar'] ?? (d['name'] is Map ? d['name']['ar'] : '') ?? ''}';
  List<Map<String, dynamic>> _kids(String? parent) {
    final slugs = _real.map((d) => '${d['slug']}').toSet();
    return _real.where((d) {
      final pp = d['parent'] == null ? null : '${d['parent']}';
      return parent == null ? (pp == null || !slugs.contains(pp)) : pp == parent;
    }).toList();
  }

  bool _matches(Map<String, dynamic> d) {
    if (_q.isEmpty) return true;
    final t = '${_nm(d)} ${d['name_en'] ?? ''} ${d['slug']}'.toLowerCase();
    return t.contains(_q.toLowerCase()) || _kids('${d['slug']}').any(_matches);
  }

  int _count(Map<String, dynamic> d) => ((d['products_count'] ?? 0) as num).toInt() + _kids('${d['slug']}').fold<int>(0, (a, c) => a + _count(c));

  Future<void> _move(Map<String, dynamic> d, int dir) => _guard(() async {
        final parent = d['parent'] == null ? null : '${d['parent']}';
        final sib = _kids(parent);
        final i = sib.indexWhere((x) => x['id'] == d['id']);
        final j = i + dir;
        if (i < 0 || j < 0 || j >= sib.length) return;
        final ids = sib.map((x) => (x['id'] as num).toInt()).toList();
        final t = ids[i];
        ids[i] = ids[j];
        ids[j] = t;
        final r = await _repo.reorderDepartments(ids);
        setState(() => _all = r);
      });

  Future<void> _toggle(Map<String, dynamic> d, bool v) => _guard(() async {
        await _repo.setDepartmentActive((d['id'] as num).toInt(), v);
        await _load();
      });

  Future<void> _edit(Map<String, dynamic>? d, {String? parent}) async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _DeptSheet(dept: d, defaultParent: parent, all: _real, repo: _repo),
    );
    if (saved == true) await _load();
  }

  Future<void> _delete(Map<String, dynamic> d) async {
    final count = ((d['products_count'] ?? 0) as num).toInt();
    String? target;
    if (count > 0) {
      final others = _real.where((x) => x['id'] != d['id'] && x['active'] == true && _kids('${x['slug']}').isEmpty).toList();
      target = await showDialog<String>(
        context: context,
        builder: (ctx) => SimpleDialog(
          title: Text('فيه $count منتج. انقلهم لأنهي قسم؟'),
          children: [
            SizedBox(
              height: 320,
              width: 300,
              child: ListView(children: [for (final o in others) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, '${o['slug']}'), child: Text(_nm(o)))]),
            ),
          ],
        ),
      );
      if (target == null) return;
    } else {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text('حذف «${_nm(d)}»؟'),
          content: const Text('القسم فاضي. الحذف نهائي.'),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('احذف'))],
        ),
      );
      if (ok != true) return;
    }
    await _guard(() async {
      final moved = await _repo.deleteDepartment((d['id'] as num).toInt(), reassignTo: target);
      _toast(moved > 0 ? 'اتحذف واتنقل $moved منتج' : 'اتحذف');
      await _load();
    });
  }

  Future<void> _approveRequest(Map<String, dynamic> r) async {
    var parent = r['parent_slug'] == null || '${r['parent_slug']}'.isEmpty ? null : '${r['parent_slug']}';
    final go = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => AlertDialog(
          title: Text('قبول «${r['name_ar']}»'),
          content: DropdownButtonFormField<String?>(
            initialValue: parent,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'تحت قسم'),
            items: [const DropdownMenuItem(value: null, child: Text('قسم رئيسي')), for (final d in _real) DropdownMenuItem(value: '${d['slug']}', child: Text(_nm(d)))],
            onChanged: (v) => set(() => parent = v),
          ),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('قبول وإضافة'))],
        ),
      ),
    );
    if (go != true) return;
    await _guard(() async {
      await _repo.approveCategoryRequest((r['id'] as num).toInt(), parent);
      _toast('اتقبل واتضاف القسم والتاجر اتبلّغ');
      await _load();
    });
  }

  Future<void> _rejectRequest(Map<String, dynamic> r) async {
    final c = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('سبب الرفض (هيوصل للتاجر)'),
        content: TextField(controller: c, maxLines: 3),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(ctx, c.text.trim()), child: const Text('رفض'))],
      ),
    );
    c.dispose();
    if (reason == null || reason.length < 2) return;
    await _guard(() async {
      await _repo.rejectCategoryRequest((r['id'] as num).toInt(), reason);
      _toast('اترفض والتاجر اتبلّغ');
      await _load();
    });
  }

  Widget _requestsBox() {
    final old = _pendingOld;
    if (_requests.isEmpty && old.isEmpty) return const SizedBox.shrink();
    Widget card(String title, String sub, VoidCallback ok, VoidCallback no) => Container(
          margin: const EdgeInsets.only(bottom: 8),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14)),
          child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)), if (sub.isNotEmpty) Text(sub, style: const TextStyle(color: kMuted, fontSize: 12))])),
            IconButton.filled(onPressed: ok, icon: const Icon(Icons.check_rounded), style: IconButton.styleFrom(backgroundColor: kOk)),
            IconButton(onPressed: no, icon: const Icon(Icons.close_rounded, color: kSale)),
          ]),
        );
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: const Color(0xFFFFF6E0), borderRadius: BorderRadius.circular(18), border: Border.all(color: const Color(0xFFF5C26B))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('طلبات أقسام من التجار (${_requests.length + old.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
        const SizedBox(height: 8),
        for (final r in _requests) card('${r['name_ar']}', 'من: ${r['store_name'] ?? ''}${(r['note'] ?? '').toString().isNotEmpty ? ' — ${r['note']}' : ''}', () => _approveRequest(r), () => _rejectRequest(r)),
        for (final d in old)
          card(_nm(d), 'طلب من: ${((d['requesters'] ?? []) as List).join('، ')}', () => _guard(() async {
                await _repo.decideDepartment((d['id'] as num).toInt(), true);
                await _load();
              }), () => _guard(() async {
                await _repo.decideDepartment((d['id'] as num).toInt(), false);
                await _load();
              })),
      ]),
    );
  }

  /// The rows open on the screen: «حدد الكل» never touches a closed branch.
  List<Map<String, dynamic>> _shown(String? parent) => [
        for (final d in _kids(parent).where(_matches)) ...[
          d,
          if (_q.isNotEmpty || _open.contains('${d['slug']}')) ..._shown('${d['slug']}'),
        ],
      ];

  int _id(Map<String, dynamic> d) => (d['id'] as num).toInt();

  List<Widget> _rows(String? parent, int level) {
    final out = <Widget>[];
    for (final d in _kids(parent).where(_matches)) {
      final slug = '${d['slug']}';
      final kids = _kids(slug);
      final expanded = _q.isNotEmpty || _open.contains(slug);
      final active = d['active'] == true;
      out.add(Container(
        margin: EdgeInsetsDirectional.only(start: level * 18.0, bottom: 8),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(children: [
          ListTile(
            contentPadding: const EdgeInsetsDirectional.only(start: 6, end: 8),
            leading: kids.isEmpty
                ? pickBox(_id(d))
                : Row(mainAxisSize: MainAxisSize.min, children: [pickBox(_id(d)), IconButton(visualDensity: VisualDensity.compact, icon: Icon(expanded ? Icons.expand_more_rounded : Icons.chevron_left_rounded), onPressed: () => setState(() => expanded ? _open.remove(slug) : _open.add(slug)))]),
            title: Text(_nm(d), style: TextStyle(fontWeight: level == 0 ? FontWeight.w900 : FontWeight.w700, color: active ? kNavy : kMuted)),
            subtitle: Text('${_count(d)} منتج · ${d['stores_count'] ?? 0} محل${d['visibility'] == 'hidden' ? ' · مخفي' : ''}', style: const TextStyle(fontSize: 12, color: kMuted)),
            trailing: Switch(value: active, activeThumbColor: kOrange, onChanged: (v) => _toggle(d, v)),
            onTap: () => _edit(d),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 0, 8, 6),
            child: Row(children: [
              IconButton(visualDensity: VisualDensity.compact, tooltip: 'لأعلى', onPressed: () => _move(d, -1), icon: const Icon(Icons.arrow_upward_rounded, size: 20)),
              IconButton(visualDensity: VisualDensity.compact, tooltip: 'لأسفل', onPressed: () => _move(d, 1), icon: const Icon(Icons.arrow_downward_rounded, size: 20)),
              const Spacer(),
              if (level < 2) TextButton.icon(onPressed: () => _edit(null, parent: slug), icon: const Icon(Icons.add_rounded, size: 18), label: const Text('قسم تحته')),
              TextButton.icon(onPressed: () => _edit(d), icon: const Icon(Icons.edit_outlined, size: 18), label: const Text('تعديل')),
              IconButton(visualDensity: VisualDensity.compact, onPressed: () => _delete(d), icon: const Icon(Icons.delete_outline_rounded, size: 20, color: kSale)),
            ]),
          ),
        ]),
      ));
      if (expanded) out.addAll(_rows(slug, level + 1));
    }
    return out;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الأقسام', subtitle: 'شجرة أقسام المنصة'),
      floatingActionButton: picking ? null : FloatingActionButton.extended(onPressed: () => _edit(null), backgroundColor: kOrange, foregroundColor: Colors.white, icon: const Icon(Icons.add_rounded), label: const Text('قسم جديد')),
      body: _loading
          ? const LoadingView()
          : _error != null && _all.isEmpty
              ? ErrorView(message: errorText(_error), onRetry: _load)
              : withPickBar<Map<String, dynamic>>(
                  items: _shown(null),
                  idOf: _id,
                  onDone: _load,
                  actions: [
                    PickAction(label: 'تفعيل', icon: Icons.play_arrow_outlined, only: (d) => d['active'] != true, run: (d, _) => _repo.setDepartmentActive(_id(d), true), done: 'اتفعّلوا'),
                    PickAction(label: 'إيقاف', icon: Icons.pause_outlined, only: (d) => d['active'] == true, confirm: (_) => 'الأقسام دي مش هتظهر للعملاء ولا للمحلات الجديدة لحد ما تفعّلها تاني.', run: (d, _) => _repo.setDepartmentActive(_id(d), false), done: 'اتوقفوا'),
                    PickAction(label: 'إخفاء من القوايم', icon: Icons.visibility_off_outlined, only: (d) => d['visibility'] != 'hidden', run: (d, _) => _repo.saveDepartment(_id(d), {'visibility': 'hidden'}), done: 'اتخفوا'),
                    PickAction(label: 'إظهار في القوايم', icon: Icons.visibility_outlined, only: (d) => d['visibility'] == 'hidden', run: (d, _) => _repo.saveDepartment(_id(d), {'visibility': 'visible'}), done: 'ظهروا'),
                  ],
                  child: RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(14, 12, 14, 110),
                    children: [
                      _requestsBox(),
                      TextField(
                        onChanged: (v) => setState(() => _q = v.trim()),
                        decoration: InputDecoration(isDense: true, hintText: 'دوّر في الأقسام', prefixIcon: const Icon(Icons.search_rounded), filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(14))),
                      ),
                      const SizedBox(height: 12),
                      ..._rows(null, 0),
                    ],
                  ),
                  ),
                ),
    );
  }
}

class _DeptSheet extends StatefulWidget {
  const _DeptSheet({required this.dept, required this.defaultParent, required this.all, required this.repo});

  final Map<String, dynamic>? dept;
  final String? defaultParent;
  final List<Map<String, dynamic>> all;
  final AdminRepository repo;

  @override
  State<_DeptSheet> createState() => _DeptSheetState();
}

class _DeptSheetState extends State<_DeptSheet> {
  late final bool _isNew = widget.dept == null;
  late final _ar = TextEditingController(text: '${widget.dept?['name_ar'] ?? ''}');
  late final _en = TextEditingController(text: '${widget.dept?['name_en'] ?? ''}');
  late final _descAr = TextEditingController(text: '${(widget.dept?['description'] as Map?)?['ar'] ?? ''}');
  late final _descEn = TextEditingController(text: '${(widget.dept?['description'] as Map?)?['en'] ?? ''}');
  late String? _parent = widget.dept != null ? (widget.dept!['parent'] == null ? null : '${widget.dept!['parent']}') : widget.defaultParent;
  late bool _visible = (widget.dept?['visibility'] ?? 'visible') != 'hidden';
  late bool _showEmpty = widget.dept?['show_empty'] == true;
  late bool _active = widget.dept == null ? true : widget.dept!['active'] == true;
  late final _seoTitleAr = TextEditingController(text: '${((widget.dept?['seo'] as Map?)?['title'] as Map?)?['ar'] ?? ''}');
  late final _seoTitleEn = TextEditingController(text: '${((widget.dept?['seo'] as Map?)?['title'] as Map?)?['en'] ?? ''}');
  late final _seoDescAr = TextEditingController(text: '${((widget.dept?['seo'] as Map?)?['description'] as Map?)?['ar'] ?? ''}');
  late final _seoDescEn = TextEditingController(text: '${((widget.dept?['seo'] as Map?)?['description'] as Map?)?['en'] ?? ''}');
  late String? _profile = (widget.dept?['profile'] ?? '') == '' ? null : '${widget.dept!['profile']}';
  late String? _image = widget.dept?['image'] == null ? null : '${widget.dept!['image']}';
  late final List<_AttrDraft> _attrs = [
    for (final a in (widget.dept?['attrs'] is List ? widget.dept!['attrs'] as List : const []))
      if (a is Map) _AttrDraft.from(Map<String, dynamic>.from(a)),
  ];
  bool _attrsTouched = false;
  bool _busy = false;

  static const _profiles = <String, String>{
    'women': 'أزياء حريمي',
    'men': 'أزياء رجالي',
    'modest': 'أزياء محتشمة',
    'hijab': 'حجاب وإيشاربات',
    'kids': 'أطفال وبيبي',
    'sport': 'ملابس رياضية',
    'shoes': 'أحذية',
    'accessories': 'إكسسوارات',
    'perfume': 'عطور',
    'beauty': 'مكياج وعناية',
  };

  Future<void> _pickImage() async {
    final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2000, imageQuality: 88);
    if (x == null) return;
    setState(() => _busy = true);
    try {
      final list = await widget.repo.uploadDepartmentImage((widget.dept!['id'] as num).toInt(), await x.readAsBytes(), x.name);
      _syncImage(list);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _removeImage() async {
    setState(() => _busy = true);
    try {
      _syncImage(await widget.repo.deleteDepartmentImage((widget.dept!['id'] as num).toInt()));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
    if (mounted) setState(() => _busy = false);
  }

  void _syncImage(List<Map<String, dynamic>> list) {
    final me = list.where((d) => d['id'] == widget.dept!['id']);
    _image = me.isEmpty || me.first['image'] == null ? null : '${me.first['image']}';
  }

  @override
  void dispose() {
    for (final a in _attrs) {
      a.dispose();
    }
    for (final c in [_ar, _en, _descAr, _descEn, _seoTitleAr, _seoTitleEn, _seoDescAr, _seoDescEn]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_ar.text.trim().length < 2 || _en.text.trim().length < 2) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اكتب الاسم بالعربي والإنجليزي')));
      return;
    }
    setState(() => _busy = true);
    try {
      await widget.repo.saveDepartment(
        _isNew ? null : (widget.dept!['id'] as num).toInt(),
        {
          'parent': _parent,
          'name_ar': _ar.text.trim(),
          'name_en': _en.text.trim(),
          'description_ar': _descAr.text.trim(),
          'description_en': _descEn.text.trim(),
          'visibility': _visible ? 'visible' : 'hidden',
          'show_empty': _showEmpty,
          'profile': _profile,
          'seo_title_ar': _seoTitleAr.text.trim(),
          'seo_title_en': _seoTitleEn.text.trim(),
          'seo_desc_ar': _seoDescAr.text.trim(),
          'seo_desc_en': _seoDescEn.text.trim(),
          if (_attrsTouched) 'attrs': [for (final a in _attrs) a.toJson()],
          if (!_isNew) 'active': _active,
          if (_isNew) 'sizes': <String>[],
        },
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final self = widget.dept == null ? null : '${widget.dept!['slug']}';
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Text(_isNew ? 'قسم جديد' : 'تعديل: ${widget.dept!['name_ar']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
          const SizedBox(height: 12),
          TextField(controller: _ar, decoration: const InputDecoration(labelText: 'الاسم (عربي)')),
          const SizedBox(height: 10),
          TextField(controller: _en, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'الاسم (English)')),
          const SizedBox(height: 10),
          DropdownButtonFormField<String?>(
            initialValue: widget.all.any((d) => '${d['slug']}' == _parent) ? _parent : null,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'تحت قسم', helperText: 'سيبه فاضي لو ده قسم رئيسي'),
            items: [const DropdownMenuItem(value: null, child: Text('قسم رئيسي')), for (final d in widget.all.where((d) => '${d['slug']}' != self)) DropdownMenuItem(value: '${d['slug']}', child: Text('${d['name_ar']}'))],
            onChanged: (v) => setState(() => _parent = v),
          ),
          const SizedBox(height: 10),
          TextField(controller: _descAr, maxLines: 2, maxLength: 300, decoration: const InputDecoration(labelText: 'وصف القسم (عربي)')),
          TextField(controller: _descEn, maxLines: 2, maxLength: 300, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'Description (English)')),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _visible, onChanged: (v) => setState(() => _visible = v), title: const Text('ظاهر للتجار والعملاء'), subtitle: const Text('لو اتقفل القسم بيفضل بمنتجاته بس مش بيظهر في القوائم')),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _showEmpty, onChanged: (v) => setState(() => _showEmpty = v), title: const Text('اعرضه حتى لو فاضي')),
          if (!_isNew) SwitchListTile(contentPadding: EdgeInsets.zero, value: _active, onChanged: (v) => setState(() => _active = v), title: const Text('القسم مفعّل')),
          const Divider(height: 28),
          const Text('تجربة التسوق', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
          const SizedBox(height: 8),
          DropdownButtonFormField<String?>(
            initialValue: _profiles.containsKey(_profile) ? _profile : null,
            isExpanded: true,
            decoration: InputDecoration(
              labelText: 'شكل عرض القسم للعميل',
              helperText: _profile == null ? 'بيورّث شكل القسم الأب' : 'شكل الكروت والفلاتر بيتغيّر حسب النوع',
            ),
            items: [
              const DropdownMenuItem(value: null, child: Text('وارث من القسم الأب')),
              for (final e in _profiles.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
            ],
            onChanged: (v) => setState(() => _profile = v),
          ),
          if (!_isNew) ...[
            const Divider(height: 28),
            const Text('صورة القسم', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
            const SizedBox(height: 8),
            Row(children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: SizedBox(
                  width: 84,
                  height: 84,
                  child: _image == null ? Container(color: kSurface, child: const Icon(LucideIcons.image, color: kMuted)) : NetImage(url: _image!),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Wrap(spacing: 8, runSpacing: 8, children: [
                  OutlinedButton.icon(onPressed: _busy ? null : _pickImage, icon: const Icon(LucideIcons.upload, size: 16), label: Text(_image == null ? 'ارفع صورة' : 'غيّر الصورة')),
                  if (_image != null) TextButton(onPressed: _busy ? null : _removeImage, child: const Text('شيل الصورة')),
                ]),
              ),
            ]),
          ],
          const Divider(height: 28),
          const Text('SEO (ظهور القسم في جوجل)', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
          const SizedBox(height: 8),
          TextField(controller: _seoTitleAr, maxLength: 70, decoration: const InputDecoration(labelText: 'عنوان الصفحة (عربي)')),
          TextField(controller: _seoTitleEn, maxLength: 70, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'Page title (English)')),
          TextField(controller: _seoDescAr, maxLength: 170, maxLines: 2, decoration: const InputDecoration(labelText: 'وصف الصفحة (عربي)')),
          TextField(controller: _seoDescEn, maxLength: 170, maxLines: 2, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'Page description (English)')),
          const Divider(height: 28),
          Row(children: [
            const Expanded(child: Text('خصائص القسم (فلاتر وبيانات المنتج)', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy))),
            TextButton.icon(
              onPressed: () => setState(() {
                _attrs.add(_AttrDraft.empty());
                _attrsTouched = true;
              }),
              icon: const Icon(LucideIcons.plus, size: 16),
              label: const Text('خاصية'),
            ),
          ]),
          if (_attrs.isEmpty) const Padding(padding: EdgeInsets.only(bottom: 6), child: Text('مفيش خصائص خاصة بالقسم ده (بياخد الخصائص الافتراضية للنوع)', style: TextStyle(color: kMuted, fontSize: 12))),
          for (var i = 0; i < _attrs.length; i++)
            _AttrCard(
              key: ObjectKey(_attrs[i]),
              draft: _attrs[i],
              onChanged: () => setState(() => _attrsTouched = true),
              onDelete: () => setState(() {
                _attrs.removeAt(i).dispose();
                _attrsTouched = true;
              }),
            ),
          const SizedBox(height: 8),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: kOrange), onPressed: _busy ? null : _save, child: Text(_busy ? 'بيتحفظ...' : 'حفظ')),
        ]),
      ),
    );
  }
}

/// One attribute definition being edited (a filter / product field of the section).
class _AttrDraft {
  _AttrDraft({required String key, required String ar, required String en, required this.type, required this.required, required this.filterable, required this.merchantOnly, required String options})
      : key = TextEditingController(text: key),
        ar = TextEditingController(text: ar),
        en = TextEditingController(text: en),
        options = TextEditingController(text: options);

  factory _AttrDraft.empty() => _AttrDraft(key: '', ar: '', en: '', type: 'select', required: false, filterable: true, merchantOnly: false, options: '');

  factory _AttrDraft.from(Map<String, dynamic> a) => _AttrDraft(
        key: '${a['key'] ?? ''}',
        ar: '${a['ar'] ?? ''}',
        en: '${a['en'] ?? ''}',
        type: const ['text', 'select', 'multi', 'number', 'boolean'].contains(a['type']) ? '${a['type']}' : 'select',
        required: a['required'] == true,
        filterable: a['filterable'] != false,
        merchantOnly: a['merchant_only'] == true,
        options: [
          for (final o in (a['options'] is List ? a['options'] as List : const []))
            if (o is Map) '${o['ar'] ?? ''} | ${o['en'] ?? ''} | ${o['v'] ?? ''}',
        ].join('\n'),
      );

  final TextEditingController key, ar, en, options;
  String type;
  bool required, filterable, merchantOnly;

  bool get hasOptions => type == 'select' || type == 'multi';

  void dispose() {
    for (final c in [key, ar, en, options]) {
      c.dispose();
    }
  }

  Map<String, dynamic> toJson() {
    final opts = <Map<String, String>>[];
    if (hasOptions) {
      for (final line in options.text.split('\n')) {
        final p = line.split('|').map((e) => e.trim()).toList();
        if (p.isEmpty || p[0].isEmpty) continue;
        final en0 = p.length > 1 && p[1].isNotEmpty ? p[1] : p[0];
        var v = p.length > 2 ? p[2] : '';
        if (v.isEmpty) v = en0.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '_').replaceAll(RegExp(r'^_+|_+$'), '');
        if (v.isEmpty) v = 'o${opts.length + 1}';
        opts.add({'v': v, 'ar': p[0], 'en': en0});
      }
    }
    return {
      'key': key.text.trim().toLowerCase(),
      'ar': ar.text.trim(),
      'en': en.text.trim().isEmpty ? ar.text.trim() : en.text.trim(),
      'type': type,
      'required': required,
      'filterable': merchantOnly ? false : filterable,
      'merchant_only': merchantOnly,
      if (hasOptions) 'options': opts,
    };
  }
}

class _AttrCard extends StatelessWidget {
  const _AttrCard({super.key, required this.draft, required this.onChanged, required this.onDelete});

  final _AttrDraft draft;
  final VoidCallback onChanged;
  final VoidCallback onDelete;

  static const _types = <String, String>{'select': 'اختيار واحد', 'multi': 'اختيار متعدد', 'text': 'نص', 'number': 'رقم', 'boolean': 'نعم / لا'};

  @override
  Widget build(BuildContext context) {
    return StatefulBuilder(builder: (context, setS) {
      void touch(VoidCallback f) {
        setS(f);
        onChanged();
      }

      return Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: TextField(controller: draft.ar, onChanged: (_) => onChanged(), decoration: const InputDecoration(labelText: 'الاسم (عربي)', isDense: true))),
            const SizedBox(width: 8),
            Expanded(child: TextField(controller: draft.en, onChanged: (_) => onChanged(), textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'English', isDense: true))),
            IconButton(onPressed: onDelete, icon: const Icon(LucideIcons.trash2, size: 18, color: kSale)),
          ]),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(child: TextField(controller: draft.key, onChanged: (_) => onChanged(), textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'المفتاح (a-z)', isDense: true))),
            const SizedBox(width: 8),
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: draft.type,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'النوع', isDense: true),
                items: [for (final e in _types.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
                onChanged: (v) => touch(() => draft.type = v ?? draft.type),
              ),
            ),
          ]),
          if (draft.hasOptions) ...[
            const SizedBox(height: 8),
            TextField(
              controller: draft.options,
              onChanged: (_) => onChanged(),
              maxLines: 4,
              decoration: const InputDecoration(labelText: 'الاختيارات (سطر لكل اختيار)', helperText: 'عربي | English | كود اختياري', isDense: true),
            ),
          ],
          SwitchListTile(dense: true, contentPadding: EdgeInsets.zero, value: draft.required, onChanged: (v) => touch(() => draft.required = v), title: const Text('إجباري عند إضافة المنتج')),
          SwitchListTile(dense: true, contentPadding: EdgeInsets.zero, value: draft.merchantOnly ? false : draft.filterable, onChanged: draft.merchantOnly ? null : (v) => touch(() => draft.filterable = v), title: const Text('فلتر للعميل')),
          SwitchListTile(dense: true, contentPadding: EdgeInsets.zero, value: draft.merchantOnly, onChanged: (v) => touch(() => draft.merchantOnly = v), title: const Text('للتاجر بس (مش بيظهر للعميل)')),
        ]),
      );
    });
  }
}
