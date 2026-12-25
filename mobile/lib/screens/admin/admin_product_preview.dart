import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';
import '../../widgets/order_item_photo.dart';
import '../../widgets/product_look.dart';
import 'admin_product_edit_screen.dart';

String _t(Object? v) => v == null ? '' : v.toString();
int _i(Object? v) => v is num ? v.toInt() : (int.tryParse(_t(v)) ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];

/// «المعاينة»: the product as the shopper will see it, with everything the reviewer needs. Swipe for the next one; approving moves on by itself.
/// Pops with true when something changed.
class AdminProductPreview extends StatefulWidget {
  const AdminProductPreview({super.key, required this.items, required this.index});

  final List<Map<String, dynamic>> items;
  final int index;

  @override
  State<AdminProductPreview> createState() => _AdminProductPreviewState();
}

class _AdminProductPreviewState extends State<AdminProductPreview> {
  late final _pages = PageController(initialPage: widget.index);
  late int _at = widget.index;
  final _loaded = <int, Future<Map<String, dynamic>>>{};
  bool _changed = false;
  bool _busy = false;

  Map<String, dynamic> get _row => widget.items[_at];
  int get _id => _i(_row['id']);

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  Future<Map<String, dynamic>> _detail(int id) => _loaded.putIfAbsent(id, () => context.read<AdminRepository>().adminProduct(id));

  void _forget(int id) => setState(() {
        _loaded.remove(id);
      });

  void _next() {
    if (_at < widget.items.length - 1) {
      _pages.nextPage(duration: const Duration(milliseconds: 260), curve: Curves.easeOut);
    } else {
      Navigator.of(context).pop(true);
    }
  }

  Future<bool> _run(Future<void> Function(AdminRepository) job, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    final id = _id;
    setState(() => _busy = true);
    try {
      await job(context.read<AdminRepository>());
      _changed = true;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(done), duration: const Duration(seconds: 2)));
      if (mounted) _forget(id);
      return true;
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
      return false;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _approve() async {
    final ok = await _run((r) => r.bulkProducts([_id], 'approve'), 'اتعتمد ✓');
    if (ok && mounted) _next();
  }

  Future<void> _edit() async {
    final id = _id;
    final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => AdminProductEditScreen(productId: id)));
    if (!mounted) return;
    if (changed == true) _changed = true;
    _forget(id);
  }

  Future<void> _more(Map<String, dynamic> p) async {
    final hidden = _t(p['status']) != 'active';
    final pinned = p['featured'] == true;
    final suggested = _m(_m(p['moderation'])['suggestedDepartment']);
    final store = _m(p['store']);
    final phone = _t(store['whatsapp']).isNotEmpty ? _t(store['whatsapp']) : _t(store['phone']);
    final pick = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (s) => SafeArea(
        child: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            if (_t(suggested['slug']).isNotEmpty)
              ListTile(leading: const Icon(Icons.swap_horiz_rounded), title: const Text('انقله للقسم المقترح'), subtitle: Text(_t(suggested['label']).isEmpty ? _t(suggested['slug']) : _t(suggested['label'])), onTap: () => Navigator.pop(s, 'suggested')),
            ListTile(leading: const Icon(Icons.auto_fix_high_outlined), title: const Text('إصلاح ذكي'), subtitle: const Text('الاسم والقسم والبيانات الناقصة'), onTap: () => Navigator.pop(s, 'fix')),
            ListTile(leading: const Icon(Icons.hd_outlined), title: const Text('حسّن جودة الصور'), onTap: () => Navigator.pop(s, 'photos')),
            ListTile(leading: Icon(pinned ? Icons.push_pin : Icons.push_pin_outlined), title: Text(pinned ? 'شيل التثبيت' : 'ثبّته أول صفحة المحل'), onTap: () => Navigator.pop(s, 'pin')),
            ListTile(leading: Icon(hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined), title: Text(hidden ? 'أظهره للعملاء' : 'اخفيه عن العملاء'), onTap: () => Navigator.pop(s, 'status')),
            ListTile(leading: const Icon(Icons.open_in_new_rounded), title: const Text('افتحه على الموقع'), onTap: () => Navigator.pop(s, 'site')),
            if (phone.isNotEmpty) ListTile(leading: const Icon(Icons.chat_outlined, color: Color(0xFF128C4A)), title: const Text('كلّم المحل عن المنتج ده'), onTap: () => Navigator.pop(s, 'wa')),
            ListTile(leading: const Icon(Icons.delete_outline, color: kSale), title: const Text('احذف المنتج', style: TextStyle(color: kSale)), onTap: () => Navigator.pop(s, 'delete')),
          ]),
        ),
      ),
    );
    if (pick == null || !mounted) return;
    final link = 'https://twistegy.com/s/${_t(store['slug'])}/p/${_t(p['slug'])}';
    switch (pick) {
      case 'suggested':
        await _run((r) => r.bulkProducts([_id], 'apply_suggested_department'), 'اتنقل للقسم المقترح');
      case 'fix':
        await _run((r) => r.smartFixProduct(_id), 'اتطبّق الإصلاح الذكي');
      case 'photos':
        await _run((r) => r.enhanceProductPhotos(_id), 'اتراجعت الصور');
      case 'pin':
        await _run((r) => r.pinStoreProduct(_t(store['slug']), _id, !pinned), pinned ? 'اتشال التثبيت' : 'اتثبّت أول صفحة المحل');
      case 'status':
        await _run((r) => r.bulkProducts([_id], 'set_status', status: hidden ? 'active' : 'draft'), hidden ? 'ظهر للعملاء' : 'اتخفى');
      case 'site':
        await launchUrl(Uri.parse(link), mode: LaunchMode.externalApplication);
      case 'wa':
        await openAppLink(context, '${whatsappLink(phone)}?text=${Uri.encodeComponent('أهلاً، بخصوص المنتج «${_t(p['name_ar'])}» على Twist:\n$link\n')}', external: true);
      case 'delete':
        await _delete();
    }
  }

  Future<void> _delete() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('حذف المنتج؟'),
        content: const Text('هيتشال من المحل. لو عليه طلبات قديمة بيتأرشف بدل ما يتمسح.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale, minimumSize: const Size(96, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('احذف')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final done = await _run((r) => r.deleteAdminProduct(_id), 'اتحذف');
    if (done && mounted) _next();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) Navigator.of(context).pop(_changed);
      },
      child: Scaffold(
        backgroundColor: kBg,
        appBar: navyAppBar(title: 'معاينة', subtitle: '${_at + 1} من ${widget.items.length} · اسحب للي بعده'),
        body: PageView.builder(
          controller: _pages,
          itemCount: widget.items.length,
          onPageChanged: (i) => setState(() => _at = i),
          itemBuilder: (_, i) {
            final id = _i(widget.items[i]['id']);
            return FutureBuilder<Map<String, dynamic>>(
              future: _detail(id),
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const LoadingView();
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => _forget(id));
                return _Body(product: snap.requireData);
              },
            );
          },
        ),
        bottomNavigationBar: SafeArea(
          child: FutureBuilder<Map<String, dynamic>>(
            future: _detail(_id),
            builder: (context, snap) {
              final p = snap.data ?? _row;
              final approved = _m(p['moderation'])['reviewStatus'] == 'approved' && _l(_m(p['moderation'])['issues']).isEmpty;
              return Container(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: kLine))),
                child: Row(children: [
                  IconButton.outlined(tooltip: 'المزيد', onPressed: _busy || !snap.hasData ? null : () => _more(p), icon: const Icon(Icons.more_horiz_rounded)),
                  const SizedBox(width: 8),
                  Expanded(child: OutlinedButton.icon(onPressed: _busy ? null : _edit, icon: const Icon(Icons.edit_outlined, size: 18), label: const Text('تعديل'))),
                  const SizedBox(width: 8),
                  Expanded(
                    flex: 2,
                    child: FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: kOk, minimumSize: const Size.fromHeight(48)),
                      onPressed: _busy ? null : (approved ? _next : _approve),
                      icon: Icon(approved ? Icons.arrow_forward_rounded : Icons.check_rounded, size: 19),
                      label: Text(approved ? 'اللي بعده' : 'اعتمد والتالي'),
                    ),
                  ),
                ]),
              );
            },
          ),
        ),
      ),
    );
  }
}

class _Body extends StatefulWidget {
  const _Body({required this.product});

  final Map<String, dynamic> product;

  @override
  State<_Body> createState() => _BodyState();
}

class _BodyState extends State<_Body> with AutomaticKeepAliveClientMixin {
  int _photo = 0;
  bool _fullText = false;
  final _gallery = PageController();

  @override
  void dispose() {
    _gallery.dispose();
    super.dispose();
  }

  void _show(int i) => _gallery.animateToPage(i, duration: const Duration(milliseconds: 220), curve: Curves.easeOut);

  @override
  bool get wantKeepAlive => true;

  void _zoom(MediaImage? img) {
    if (img == null) return;
    showDialog<void>(
      context: context,
      builder: (d) => Dialog.fullscreen(
        backgroundColor: Colors.black,
        child: Stack(children: [
          Positioned.fill(child: InteractiveViewer(maxScale: 5, child: Center(child: NetImage(url: img.url(preferred: 'lg'), fit: BoxFit.contain)))),
          PositionedDirectional(top: 12, end: 12, child: SafeArea(child: IconButton.filled(style: IconButton.styleFrom(backgroundColor: Colors.white24), onPressed: () => Navigator.pop(d), icon: const Icon(Icons.close, color: Colors.white)))),
        ]),
      ),
    );
  }

  Widget _box(List<Widget> children) => Container(
        width: double.infinity,
        margin: const EdgeInsets.fromLTRB(12, 10, 12, 0),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children),
      );

  Widget _head(String t) => Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)));

  Widget _fact(String k, String v) => v.isEmpty
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(width: 92, child: Text(k, style: const TextStyle(color: kMuted, fontSize: 12.5))),
            Expanded(child: Text(v, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13))),
          ]),
        );

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final p = widget.product;
    final photos = _l(p['media']).map(MediaImage.fromJson).whereType<MediaImage>().toList();
    final mod = _m(p['moderation']);
    final issues = _l(mod['issues']);
    final variants = _l(p['variants']);
    final colors = ProductColor.listFrom(p['colors']);
    String colorOf(String hex) => colors.where((c) => sameHex(c.hex, hex)).map((c) => c.name).firstOrNull ?? '';
    final price = _i(p['price']);
    final compare = _i(p['compare_at_price']);
    final status = _t(p['status']);
    final text = _t(p['description_ar']).trim();
    return ListView(
      padding: const EdgeInsets.only(bottom: 20),
      children: [
        SizedBox(
          height: MediaQuery.sizeOf(context).width * 1.05,
          child: Stack(children: [
            if (photos.isEmpty)
              const Positioned.fill(child: NetImage(url: null))
            else
              PageView.builder(
                controller: _gallery,
                itemCount: photos.length,
                onPageChanged: (i) => setState(() => _photo = i),
                itemBuilder: (_, i) => GestureDetector(onTap: () => _zoom(photos[i]), child: NetImage(url: photos[i].url(preferred: 'md'))),
              ),
            PositionedDirectional(
              bottom: 12,
              start: 12,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: const Color(0xB3000000), borderRadius: BorderRadius.circular(20)),
                child: Text(photos.isEmpty ? 'من غير صور' : '${_photo + 1} / ${photos.length}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12)),
              ),
            ),
            if (status != 'active')
              PositionedDirectional(
                top: 12,
                start: 12,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(20)),
                  child: Text(status == 'draft' ? 'مسودة: مش ظاهر للعملاء' : 'مؤرشف', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12)),
                ),
              ),
          ]),
        ),
        if (photos.length > 1) Padding(padding: const EdgeInsets.fromLTRB(12, 10, 12, 0), child: PhotoStrip(photos: photos, at: _photo, onTap: _show)),
        if (issues.isNotEmpty)
          Container(
            width: double.infinity,
            margin: const EdgeInsets.fromLTRB(12, 10, 12, 0),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(18)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              for (final it in issues)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Icon(Icons.error_outline, size: 17, color: kSale),
                    const SizedBox(width: 6),
                    Expanded(child: Text(_t(it['detail']).isEmpty ? _t(it['label']) : _t(it['detail']), style: const TextStyle(color: kSale, fontWeight: FontWeight.w700, fontSize: 12.5, height: 1.5))),
                  ]),
                ),
            ]),
          ),
        _box([
          Text(_t(p['name_ar']), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 17, height: 1.4)),
          const SizedBox(height: 4),
          Row(children: [
            Text(formatEgp(price), style: const TextStyle(fontWeight: FontWeight.w900, color: kOrangeInk, fontSize: 19)),
            if (compare > price) ...[
              const SizedBox(width: 8),
              Text(formatEgp(compare), style: const TextStyle(color: kMuted, decoration: TextDecoration.lineThrough)),
              const SizedBox(width: 8),
              Text('خصم ${((1 - price / compare) * 100).round()}٪', style: const TextStyle(color: kSale, fontWeight: FontWeight.w800, fontSize: 12.5)),
            ],
          ]),
          const Divider(height: 22),
          _fact('المحل', _t(_m(p['store'])['name_ar'])),
          _fact('القسم', _t(p['department_label']).isEmpty ? 'من غير قسم' : _t(p['department_label'])),
          _fact('نوع القطعة', _t(p['moda_label'])),
          _fact('الخامة', _t(p['material_ar'])),
          _fact('الكود', _t(p['sku'])),
          _fact('الأداء', '${_i(p['views'])} مشاهدة · ${_i(p['sold_count'])} اتباع'),
          _fact('اتضاف', formatDateTime(serverTimeIso(_t(p['created_at'])))),
        ]),
        _box([
          _head('الألوان${colors.isEmpty ? '' : ' (${colors.length})'}'),
          if (colors.isEmpty)
            const Text('المنتج مالوش ألوان متسجّلة. تقدر تضيفها من «تعديل».', style: TextStyle(color: kMuted, fontSize: 13))
          else ...[
            ColorChips(
              colors: colors,
              selected: photos.isEmpty ? null : photos[_photo.clamp(0, photos.length - 1)].colorHex,
              hasPhoto: (c) => photos.any((m) => sameHex(m.colorHex, c.hex)),
              onTap: (c) => _show(photos.indexWhere((m) => sameHex(m.colorHex, c.hex))),
            ),
            if (photos.any((m) => m.colorHex != null)) const Padding(padding: EdgeInsets.only(top: 8), child: Text('دوس على اللون تشوف صورته.', style: TextStyle(color: kMuted, fontSize: 12))),
          ],
        ]),
        _box([
          _head('المقاسات والمخزون'),
          if (variants.isEmpty)
            Text(p['track_stock'] == true ? 'المتاح ${_i(p['stock'])}' : 'المخزون مش متابَع', style: const TextStyle(fontSize: 13))
          else
            Wrap(spacing: 6, runSpacing: 6, children: [
              for (final v in variants)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(color: _i(v['stock']) > 0 ? kSurface : const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(12)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    OrderColorDot(_t(v['color'])),
                    Text('${[colorOf(_t(v['color'])), _t(v['size']).isEmpty ? 'مقاس واحد' : _t(v['size'])].where((x) => x.isNotEmpty).join(' ')} · ${_i(v['stock'])}', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5, color: _i(v['stock']) > 0 ? kNavy : kSale)),
                  ]),
                ),
            ]),
        ]),
        _box([
          _head('الوصف'),
          Text(text.isEmpty ? 'مفيش وصف.' : text, maxLines: _fullText ? null : 5, overflow: _fullText ? null : TextOverflow.ellipsis, style: TextStyle(color: text.isEmpty ? kSale : kInk, height: 1.7, fontSize: 13)),
          if (text.length > 220) TextButton(onPressed: () => setState(() => _fullText = !_fullText), child: Text(_fullText ? 'اقفل' : 'كمّل قراءة')),
        ]),
        if (_t(mod['reviewNote']).isNotEmpty) _box([_head('ملاحظة المراجعة'), Text(_t(mod['reviewNote']), style: const TextStyle(fontSize: 13))]),
      ],
    );
  }
}
