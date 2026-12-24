import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';

/// Reviews from every shop: filter, edit, answer, hide or delete one by one or in bulk.
class AdminReviewsScreen extends StatefulWidget {
  const AdminReviewsScreen({super.key});

  @override
  State<AdminReviewsScreen> createState() => _AdminReviewsScreenState();
}

class _AdminReviewsScreenState extends State<AdminReviewsScreen> {
  String _filter = '';
  int _stars = 0;
  int _page = 1;
  final _search = TextEditingController();
  final Set<int> _sel = {};
  bool _busy = false;
  late Future<AdminReviewsPage> _future = _load();

  AdminRepository get _repo => context.read<AdminRepository>();

  Future<AdminReviewsPage> _load() {
    final status = _filter == 'published' || _filter == 'hidden' ? _filter : '';
    final flag = const {'photos', 'noreply', 'replied', 'edited'}.contains(_filter) ? _filter : '';
    return _repo.reviews(status: status, flag: flag, stars: _stars, term: _search.text.trim(), page: _page);
  }

  void _reload({bool resetPage = true}) => setState(() {
        if (resetPage) _page = 1;
        _sel.clear();
        _future = _load();
      });

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _run(Future<void> Function() f, String ok) async {
    setState(() => _busy = true);
    try {
      await f();
      _toast(ok);
      _reload(resetPage: false);
    } catch (e) {
      _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<bool> _confirm(String title, String body) async =>
      await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(title: Text(title), content: Text(body), actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لأ')), FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(ctx, true), child: const Text('أكّد'))]),
      ) ??
      false;

  Future<void> _bulk(String action, String ok) async {
    if (action == 'delete' && !await _confirm('مسح ${_sel.length} تقييم؟', 'مفيش رجوع بعد المسح.')) return;
    await _run(() => _repo.bulkReviews(_sel.toList(), action), ok);
  }

  Future<void> _edit(AdminReview r) async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _EditSheet(review: r, repo: _repo),
    );
    if (saved == true) _reload(resetPage: false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(
        title: 'التقييمات',
        subtitle: 'كل المحلات · اضغط مطوّلًا للتحديد',
        actions: [
          PopupMenuButton<String>(
            icon: const Icon(Icons.add_comment_rounded, color: Colors.white),
            tooltip: 'إضافة',
            onSelected: (v) async {
              final saved = await showModalBottomSheet<bool>(
                context: context,
                isScrollControlled: true,
                useSafeArea: true,
                backgroundColor: Colors.white,
                shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
                builder: (_) => v == 'add' ? _AddSheet(repo: _repo) : _RequestSheet(repo: _repo),
              );
              if (saved == true) _reload(resetPage: false);
            },
            itemBuilder: (_) => const [PopupMenuItem(value: 'add', child: Text('إضافة تقييم من عميل حقيقي')), PopupMenuItem(value: 'request', child: Text('اطلب تقييمات من العملاء'))],
          ),
        ],
      ),
      body: FutureBuilder<AdminReviewsPage>(
        future: _future,
        builder: (context, snap) {
          final page = snap.data;
          final c = page?.counts ?? const <String, int>{};
          String cnt(String k) => c[k] == null ? '' : ' (${c[k]})';
          final filters = [('', 'الكل${cnt('all')}'), ('published', 'ظاهر${cnt('published')}'), ('hidden', 'مخفي${cnt('hidden')}'), ('photos', 'بصور${cnt('photos')}'), ('noreply', 'من غير رد'), ('replied', 'اتردّ عليه${cnt('replied')}'), ('edited', 'معدّل${cnt('edited')}')];
          return Column(children: [
            Container(
              color: Colors.white,
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
              child: Row(children: [
                Expanded(child: TextField(controller: _search, textInputAction: TextInputAction.search, onSubmitted: (_) => _reload(), decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'اسم العميل أو النص أو المنتج أو المحل', isDense: true))),
                PopupMenuButton<int>(
                  tooltip: 'نجوم',
                  icon: Badge(isLabelVisible: _stars > 0, label: Text('$_stars'), child: const Icon(Icons.star_rate_rounded, color: Color(0xFFF5A623))),
                  onSelected: (v) {
                    _stars = v;
                    _reload();
                  },
                  itemBuilder: (_) => [const PopupMenuItem(value: 0, child: Text('كل النجوم')), for (var s = 5; s >= 1; s--) PopupMenuItem(value: s, child: Text('$s نجوم'))],
                ),
              ]),
            ),
            Container(
              color: Colors.white,
              height: 52,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                children: [
                  for (final f in filters)
                    Padding(
                      padding: const EdgeInsetsDirectional.only(end: 8),
                      child: ChoiceChip(
                        label: Text(f.$2),
                        selected: _filter == f.$1,
                        onSelected: (_) {
                          _filter = f.$1;
                          _reload();
                        },
                      ),
                    ),
                ],
              ),
            ),
            Expanded(child: _list(snap)),
            if (_sel.isNotEmpty)
              SafeArea(
                top: false,
                child: Container(
                  color: kNavy,
                  padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(children: [
                      Text('${_sel.length} تقييم', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                      TextButton(onPressed: () => setState(_sel.clear), child: const Text('إلغاء', style: TextStyle(color: Colors.white70))),
                      const SizedBox(width: 6),
                      _barBtn(Icons.visibility_outlined, 'إظهار', () => _bulk('show', 'اتظهروا')),
                      _barBtn(Icons.visibility_off_outlined, 'إخفاء', () => _bulk('hide', 'اتخفوا')),
                      _barBtn(Icons.speaker_notes_off_outlined, 'شيل الردود', () => _bulk('clear_reply', 'اتشالت الردود')),
                      _barBtn(Icons.delete_outline_rounded, 'مسح', () => _bulk('delete', 'اتمسحوا'), danger: true),
                    ]),
                  ),
                ),
              ),
          ]);
        },
      ),
    );
  }

  Widget _barBtn(IconData i, String t, VoidCallback f, {bool danger = false}) => Padding(
        padding: const EdgeInsetsDirectional.only(end: 6),
        child: FilledButton.icon(style: FilledButton.styleFrom(backgroundColor: danger ? kSale : Colors.white24, foregroundColor: Colors.white), onPressed: _busy ? null : f, icon: Icon(i, size: 17), label: Text(t)),
      );

  Widget _list(AsyncSnapshot<AdminReviewsPage> snap) {
    if (snap.connectionState != ConnectionState.done) return const LoadingView();
    if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
    final data = snap.requireData;
    final items = data.items;
    if (items.isEmpty) return const EmptyState(icon: Icons.star_outline_rounded, title: 'مفيش تقييمات', body: 'غيّر الفلتر أو البحث.');
    return RefreshIndicator(
      onRefresh: () async => _reload(resetPage: false),
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(12),
        itemCount: items.length + (data.pages > 1 ? 1 : 0),
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (context, i) {
          if (i == items.length) {
            return Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              IconButton(onPressed: _page > 1 ? () { _page--; _reload(resetPage: false); } : null, icon: const Icon(Icons.chevron_right_rounded)),
              Text('$_page / ${data.pages}'),
              IconButton(onPressed: _page < data.pages ? () { _page++; _reload(resetPage: false); } : null, icon: const Icon(Icons.chevron_left_rounded)),
            ]);
          }
          final r = items[i];
          final picked = _sel.contains(r.id);
          return GestureDetector(
            onLongPress: () => setState(() => picked ? _sel.remove(r.id) : _sel.add(r.id)),
            onTap: _sel.isNotEmpty ? () => setState(() => picked ? _sel.remove(r.id) : _sel.add(r.id)) : null,
            child: Opacity(
              opacity: r.hidden ? 0.6 : 1,
              child: Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(color: picked ? const Color(0xFFFFF3EA) : Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: picked ? kOrange : kLine, width: picked ? 1.6 : 1)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    for (var s = 1; s <= 5; s++) Icon(s <= r.rating ? Icons.star_rounded : Icons.star_outline_rounded, size: 17, color: const Color(0xFFF5A623)),
                    const SizedBox(width: 8),
                    Expanded(child: Text(r.name, style: const TextStyle(fontWeight: FontWeight.w700))),
                    if (r.hidden) const Text('مخفي ', style: TextStyle(color: kSale, fontSize: 11.5, fontWeight: FontWeight.w700)),
                    Text(formatDateTime(r.createdAt), style: const TextStyle(color: kMuted, fontSize: 11.5)),
                  ]),
                  Text('${r.store} · ${r.product}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                  if (r.comment.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(r.comment, style: const TextStyle(height: 1.6))),
                  if (r.photos.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Wrap(spacing: 8, runSpacing: 8, children: [
                        for (final p in r.photos)
                          GestureDetector(
                            onTap: () => showDialog<void>(context: context, builder: (_) => Dialog(child: InteractiveViewer(child: NetImage(url: p.url(preferred: 'lg'), fit: BoxFit.contain)))),
                            child: ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 64, height: 64, child: NetImage(url: p.url(preferred: 'sm')))),
                          ),
                      ]),
                    ),
                  if (r.reply != null) Container(width: double.infinity, margin: const EdgeInsets.only(top: 8), padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(10)), child: Text('رد المحل: ${r.reply}', style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.5))),
                  if (_sel.isEmpty)
                    Wrap(spacing: 4, children: [
                      TextButton.icon(onPressed: _busy ? null : () => _run(() => _repo.patchReview(r.id, {'status': r.hidden ? 'published' : 'hidden'}), r.hidden ? 'اتظهر' : 'اتخفى'), icon: Icon(r.hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined, size: 18), label: Text(r.hidden ? 'إظهار' : 'إخفاء')),
                      TextButton.icon(onPressed: () => _edit(r), icon: const Icon(Icons.edit_outlined, size: 18), label: Text(r.reply == null ? 'تعديل / رد' : 'تعديل / الرد')),
                      TextButton.icon(
                        style: TextButton.styleFrom(foregroundColor: kSale),
                        onPressed: _busy
                            ? null
                            : () async {
                                if (await _confirm('مسح التقييم؟', 'مفيش رجوع بعد المسح.')) await _run(() => _repo.deleteReview(r.id), 'اتمسح');
                              },
                        icon: const Icon(Icons.delete_outline_rounded, size: 18),
                        label: const Text('مسح'),
                      ),
                    ]),
                ]),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _EditSheet extends StatefulWidget {
  const _EditSheet({required this.review, required this.repo});

  final AdminReview review;
  final AdminRepository repo;

  @override
  State<_EditSheet> createState() => _EditSheetState();
}

class _EditSheetState extends State<_EditSheet> {
  late final _name = TextEditingController(text: widget.review.name);
  late final _comment = TextEditingController(text: widget.review.comment);
  late final _reply = TextEditingController(text: widget.review.reply ?? '');
  late int _rating = widget.review.rating;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _comment.dispose();
    _reply.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final r = widget.review;
    final body = <String, dynamic>{
      if (_name.text.trim() != r.name && _name.text.trim().isNotEmpty) 'name': _name.text.trim(),
      if (_rating != r.rating) 'rating': _rating,
      if (_comment.text.trim() != r.comment) 'comment': _comment.text.trim(),
      if (_reply.text.trim() != (r.reply ?? '')) 'reply': _reply.text.trim(),
    };
    if (body.isEmpty) {
      Navigator.pop(context, false);
      return;
    }
    setState(() => _busy = true);
    try {
      await widget.repo.patchReview(r.id, body);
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
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          const Text('تعديل التقييم والرد', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
          Text('${widget.review.store} · ${widget.review.product}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 12),
          TextField(controller: _name, maxLength: 40, decoration: const InputDecoration(labelText: 'اسم العميل (زي ما بيظهر)')),
          Row(children: [for (var s = 1; s <= 5; s++) IconButton(onPressed: () => setState(() => _rating = s), icon: Icon(s <= _rating ? Icons.star_rounded : Icons.star_outline_rounded, color: const Color(0xFFF5A623), size: 30))]),
          TextField(controller: _comment, maxLines: 4, decoration: const InputDecoration(labelText: 'نص التقييم')),
          const SizedBox(height: 10),
          TextField(controller: _reply, maxLines: 3, maxLength: 500, decoration: const InputDecoration(labelText: 'رد المحل (بيظهر للكل تحت التقييم)')),
          const SizedBox(height: 8),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: kOrange), onPressed: _busy ? null : _save, child: Text(_busy ? 'بيتحفظ...' : 'حفظ')),
        ]),
      ),
    );
  }
}

/// Pick one product (search by product or shop; products with no reviews come first).
class _ProductPicker extends StatefulWidget {
  const _ProductPicker({required this.repo, required this.value, required this.onChanged});

  final AdminRepository repo;
  final Map<String, dynamic>? value;
  final ValueChanged<Map<String, dynamic>?> onChanged;

  @override
  State<_ProductPicker> createState() => _ProductPickerState();
}

class _ProductPickerState extends State<_ProductPicker> {
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;
  int _seq = 0;

  @override
  void initState() {
    super.initState();
    _search('');
  }

  Future<void> _search(String q) async {
    final my = ++_seq;
    setState(() => _loading = true);
    try {
      final r = await widget.repo.reviewPickProducts(q.trim());
      if (mounted && my == _seq) setState(() => _items = r);
    } catch (_) {
    } finally {
      if (mounted && my == _seq) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final v = widget.value;
    if (v != null) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(color: const Color(0xFFFFF3EA), borderRadius: BorderRadius.circular(12), border: Border.all(color: kOrange)),
        child: Row(children: [Expanded(child: Text('${v['name']} · ${v['store']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700))), TextButton(onPressed: () => widget.onChanged(null), child: const Text('غيّر'))]),
      );
    }
    return Column(children: [
      TextField(onChanged: _search, decoration: InputDecoration(isDense: true, hintText: 'دوّر على المنتج أو المحل', prefixIcon: const Icon(Icons.search_rounded), border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
      const SizedBox(height: 6),
      SizedBox(
        height: 220,
        child: _loading && _items.isEmpty
            ? const Center(child: CircularProgressIndicator())
            : ListView(children: [
                for (final p in _items) ListTile(dense: true, title: Text('${p['name']}', maxLines: 1, overflow: TextOverflow.ellipsis), subtitle: Text('${p['store']} · ${p['reviews'] ?? 0} تقييم'), onTap: () => widget.onChanged(p)),
                if (_items.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Center(child: Text('مفيش نتايج.', style: TextStyle(color: kMuted)))),
              ]),
      ),
    ]);
  }
}

class _AddSheet extends StatefulWidget {
  const _AddSheet({required this.repo});

  final AdminRepository repo;

  @override
  State<_AddSheet> createState() => _AddSheetState();
}

class _AddSheetState extends State<_AddSheet> {
  Map<String, dynamic>? _prod;
  final _name = TextEditingController();
  final _comment = TextEditingController();
  int _rating = 0;
  String _source = 'whatsapp';
  String _fit = '';
  bool _consent = false;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _comment.dispose();
    super.dispose();
  }

  bool get _ok => _prod != null && _name.text.trim().isNotEmpty && _rating > 0 && _comment.text.trim().length >= 3 && _consent;

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      await widget.repo.addRealReview(productId: (_prod!['id'] as num).toInt(), name: _name.text.trim(), rating: _rating, comment: _comment.text.trim(), source: _source, fit: _fit);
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
    Widget pills(List<(String, String)> o, String cur, ValueChanged<String> on) => Wrap(spacing: 8, children: [for (final x in o) ChoiceChip(label: Text(x.$2), selected: cur == x.$1, onSelected: (_) => setState(() => on(x.$1)))]);
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          const Text('إضافة تقييم من عميل حقيقي', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
          const Text('للتقييمات اللي العميل بعتها فعلًا (واتساب، إنستجرام، في المحل)', style: TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 12),
          const Text('المنتج', style: TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          _ProductPicker(repo: widget.repo, value: _prod, onChanged: (v) => setState(() => _prod = v)),
          const SizedBox(height: 10),
          TextField(controller: _name, maxLength: 40, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'اسم العميل (زي ما هيظهر)', hintText: 'الاسم الأول كفاية')),
          Row(children: [for (var s = 1; s <= 5; s++) IconButton(onPressed: () => setState(() => _rating = s), icon: Icon(s <= _rating ? Icons.star_rounded : Icons.star_outline_rounded, color: const Color(0xFFF5A623), size: 32))]),
          TextField(controller: _comment, maxLines: 4, maxLength: 600, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'كلام العميل بالظبط')),
          const SizedBox(height: 6),
          const Text('وصلك منين؟', style: TextStyle(fontWeight: FontWeight.w700)),
          pills(const [('whatsapp', 'واتساب'), ('instagram', 'إنستجرام'), ('facebook', 'فيسبوك'), ('other', 'العميل')], _source, (v) => _source = v),
          const SizedBox(height: 8),
          const Text('المقاس (اختياري)', style: TextStyle(fontWeight: FontWeight.w700)),
          pills(const [('', 'مش محدد'), ('small', 'ضيق'), ('true', 'مضبوط'), ('large', 'واسع')], _fit, (v) => _fit = v),
          CheckboxListTile(contentPadding: EdgeInsets.zero, controlAffinity: ListTileControlAffinity.leading, value: _consent, onChanged: (v) => setState(() => _consent = v == true), title: const Text('ده تقييم حقيقي من عميل فعلي، ووافق إنه يتنشر', style: TextStyle(fontSize: 13))),
          Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(12)), child: const Text('بيظهر للزوار بعلامة مصدره (واتساب مثلًا) مش «مشتري موثّق». متكتبش تقييم من عندك: ده بيخالف سياسة جوجل وممكن يوقف النتايج.', style: TextStyle(color: kMuted, fontSize: 12, height: 1.6))),
          const SizedBox(height: 10),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: kOrange), onPressed: _ok && !_busy ? _save : null, child: Text(_busy ? 'بيتضاف...' : 'إضافة')),
        ]),
      ),
    );
  }
}

class _RequestSheet extends StatefulWidget {
  const _RequestSheet({required this.repo});

  final AdminRepository repo;

  @override
  State<_RequestSheet> createState() => _RequestSheetState();
}

class _RequestSheetState extends State<_RequestSheet> {
  Map<String, dynamic>? _prod;
  Map<String, dynamic>? _preview;
  Map<String, dynamic>? _result;
  bool _busy = false;

  num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);

  Future<void> _pick(Map<String, dynamic>? p) async {
    setState(() {
      _prod = p;
      _preview = null;
      _result = null;
    });
    if (p == null) return;
    try {
      final r = await widget.repo.reviewRequestPreview((p['id'] as num).toInt());
      if (mounted && _prod == p) setState(() => _preview = r);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _send() async {
    setState(() => _busy = true);
    try {
      final r = await widget.repo.sendReviewRequest((_prod!['id'] as num).toInt());
      if (mounted) setState(() => _result = r);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final pv = _preview;
    final eligible = pv == null ? 0 : _n(pv['eligible']).toInt();
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          const Text('اطلب تقييمات من العملاء', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
          const Text('بنبعت لكل عميل استلم المنتج ده ولسه ما قيّمهوش: إشعار على حسابه، أو واتساب لو مفيش حساب', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
          const SizedBox(height: 12),
          _ProductPicker(repo: widget.repo, value: _prod, onChanged: _pick),
          if (_prod != null && pv == null) const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator())),
          if (pv != null)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.only(top: 10),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(12)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(eligible > 0 ? '$eligible عميل مؤهلين: ${_n(pv['app']).toInt()} على حسابهم، و${_n(pv['whatsapp']).toInt()} على واتساب.' : 'مفيش عملاء مؤهلين دلوقتي.', style: const TextStyle(height: 1.6)),
                if (eligible > 40) const Text('هيتبعت لأول 40 في المرة الواحدة، وتقدر تكرر بعد كده للباقي.', style: TextStyle(color: kMuted, fontSize: 12)),
                if (_n(pv['already']) > 0) Text('${_n(pv['already']).toInt()} اتطلب منهم قبل كده.', style: const TextStyle(color: kMuted, fontSize: 12)),
                if (_n(pv['skipped']) > 0) Text('${_n(pv['skipped']).toInt()} عميل من غير حساب ومش هنقدر نوصلهم: واتساب العملاء مش متفعّل.', style: const TextStyle(color: Color(0xFFB7791F), fontSize: 12)),
              ]),
            ),
          if (_result != null)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.only(top: 10),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: const Color(0xFFE9F8EF), borderRadius: BorderRadius.circular(12)),
              child: Text('اتبعت لـ ${_n(_result!['sent']).toInt()} عميل${_n(_result!['left']) > 0 ? ' — فاضل ${_n(_result!['left']).toInt()} (اضغط تاني بعد شوية)' : ''}.', style: const TextStyle(color: Color(0xFF14663A), fontWeight: FontWeight.w700)),
            ),
          const SizedBox(height: 12),
          FilledButton.icon(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: kOrange),
            onPressed: _prod == null || pv == null || eligible == 0 || _result != null || _busy ? null : _send,
            icon: const Icon(Icons.send_rounded, size: 18),
            label: Text(eligible > 0 ? 'ابعت لـ ${eligible > 40 ? 40 : eligible} عميل' : 'ابعت'),
          ),
          const SizedBox(height: 8),
          const Text('بنطلب من كل عميل مرة واحدة بس لكل منتج. التقييمات اللي بترجع هتظهر «مشتري موثّق» لأنها من طلب فعلي.', style: TextStyle(color: kMuted, fontSize: 11.5, height: 1.6)),
        ]),
      ),
    );
  }
}
