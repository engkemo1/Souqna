import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';
import '../../widgets/pick.dart';

String _t(Map b, String k, [String lang = 'ar']) => b[k] is Map ? ((b[k] as Map)[lang] ?? '').toString() : '';
int? _mid(Map b, String k) => b[k] is Map && (b[k] as Map)['id'] is num ? ((b[k] as Map)['id'] as num).toInt() : null;

Color? _hex(String v) {
  final h = v.trim().replaceFirst('#', '');
  if (!RegExp(r'^[0-9a-fA-F]{6}$').hasMatch(h)) return null;
  return Color(int.parse('FF$h', radix: 16));
}

/// The banners at the top of the store page: a small studio. Add, edit every detail with a live preview,
/// drag to reorder, switch on/off, delete.
class OwnerBannersScreen extends StatefulWidget {
  const OwnerBannersScreen({super.key});

  @override
  State<OwnerBannersScreen> createState() => _OwnerBannersScreenState();
}

class _OwnerBannersScreenState extends State<OwnerBannersScreen> with PickMany {
  late Future<List<Map<String, dynamic>>> _future = context.read<Repository>().ownerBanners();
  List<Map<String, dynamic>> _items = [];

  Future<void> _refresh() async {
    final next = context.read<Repository>().ownerBanners();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  void _say(Object e) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e is String ? e : errorText(e))));

  Future<void> _open([Map<String, dynamic>? banner]) async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => _BannerEditor(banner: banner)));
    if (saved == true) _refresh();
  }

  Future<void> _reorder(int from, int to) async {
    final list = [..._items];
    final moved = list.removeAt(from);
    list.insert(to, moved);
    setState(() => _items = list);
    try {
      await context.read<Repository>().reorderOwnerBanners([for (final b in list) (b['id'] as num).toInt()]);
    } catch (e) {
      if (mounted) {
        _say(e);
        _refresh();
      }
    }
  }

  Future<void> _delete(Map<String, dynamic> b) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح البانر؟'),
        content: const Text('مش هينفع ترجّعه.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('امسح')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<Repository>().deleteOwnerBanner((b['id'] as num).toInt());
      _refresh();
    } catch (e) {
      if (mounted) _say(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'البانرات'),
      floatingActionButton: picking ? null : FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: () => _open(),
        icon: const Icon(LucideIcons.plus),
        label: const Text('بانر جديد'),
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          _items = [...snap.requireData];
          if (_items.isEmpty) return const EmptyState(icon: Icons.image_outlined, title: 'مفيش بانرات', body: 'البانر صورة كبيرة بتظهر أول صفحة محلك. اضغط «بانر جديد».');
          final repo = context.read<Repository>();
          int idOf(Map<String, dynamic> b) => (b['id'] as num).toInt();
          return withPickBar<Map<String, dynamic>>(
            items: _items,
            idOf: idOf,
            onDone: _refresh,
            actions: [
              PickAction(label: 'تفعيل', icon: Icons.play_arrow_outlined, only: (b) => b['active'] != true, run: (b, _) => repo.setOwnerBannerActive(b, true), done: 'اتفعّلوا'),
              PickAction(label: 'إيقاف', icon: Icons.pause_outlined, only: (b) => b['active'] == true, run: (b, _) => repo.setOwnerBannerActive(b, false), done: 'اتوقفوا'),
              PickAction(label: 'مسح', icon: Icons.delete_outline, danger: true, run: (b, _) => repo.deleteOwnerBanner(idOf(b)), done: 'اتمسحوا'),
            ],
            child: RefreshIndicator(
            onRefresh: _refresh,
            child: ReorderableListView.builder(
              physics: const AlwaysScrollableScrollPhysics(),
              buildDefaultDragHandles: false,
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              itemCount: _items.length,
              onReorderItem: _reorder,
              header: const Padding(
                padding: EdgeInsets.only(bottom: 10),
                child: Text('اسحب المقبض لتغيير الترتيب، واضغط على البانر لتعديله.', style: TextStyle(color: kMuted, fontSize: 12.5)),
              ),
              itemBuilder: (context, i) {
                final b = _items[i];
                final active = b['active'] == true;
                return Container(
                  key: ValueKey(b['id']),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                  clipBehavior: Clip.antiAlias,
                  child: Column(children: [
                    InkWell(onTap: () => _open(b), child: Opacity(opacity: active ? 1 : 0.45, child: _BannerPreview.fromBanner(b))),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(4, 2, 6, 2),
                      child: Row(children: [
                        ReorderableDragStartListener(index: i, child: const Padding(padding: EdgeInsets.all(10), child: Icon(Icons.drag_indicator, color: kMuted))),
                        pickBox(idOf(b)),
                        const SizedBox(width: 4),
                        Expanded(child: Text(_t(b, 'title').isEmpty ? 'بانر ${i + 1}' : _t(b, 'title'), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                        Switch(
                          value: active,
                          activeThumbColor: kOrange,
                          onChanged: (v) async {
                            try {
                              await context.read<Repository>().setOwnerBannerActive(b, v);
                              _refresh();
                            } catch (e) {
                              if (mounted) _say(e);
                            }
                          },
                        ),
                        IconButton(icon: const Icon(LucideIcons.pencil, size: 18, color: kNavy), onPressed: () => _open(b)),
                        IconButton(icon: const Icon(LucideIcons.trash2, size: 19, color: kSale), onPressed: () => _delete(b)),
                      ]),
                    ),
                  ]),
                );
              },
            ),
            ),
          );
        },
      ),
    );
  }
}

/// How the banner will look (approximately): picture, the text on it, its place and colour.
class _BannerPreview extends StatelessWidget {
  const _BannerPreview({this.url, this.localBytes, this.eyebrow = '', this.title = '', this.sub = '', this.cta = '', this.align = 'start', this.tone = 'dark', this.textColor = '', this.height = 'normal', this.fit = 'contain'});

  factory _BannerPreview.fromBanner(Map b) => _BannerPreview(
        url: MediaImage.fromJson(b['image'])?.url(preferred: 'md'),
        eyebrow: _t(b, 'eyebrow'),
        title: _t(b, 'title'),
        sub: _t(b, 'subtitle'),
        cta: _t(b, 'cta'),
        align: '${b['align'] ?? 'start'}',
        tone: '${b['tone'] ?? 'dark'}',
        textColor: '${b['textColor'] ?? ''}',
        height: '${b['height'] ?? 'normal'}',
        fit: '${b['fit'] ?? 'contain'}',
      );

  final String? url;
  final dynamic localBytes; // Uint8List of a photo just picked
  final String eyebrow, title, sub, cta, align, tone, textColor, height, fit;

  @override
  Widget build(BuildContext context) {
    final ratio = switch (height) { 'short' => 16 / 5, 'tall' => 16 / 10, _ => 16 / 7 };
    final fg = _hex(textColor) ?? (tone == 'light' ? kNavy : Colors.white);
    final alignment = switch (align) { 'center' => Alignment.center, 'end' => AlignmentDirectional.centerEnd, _ => AlignmentDirectional.centerStart };
    final cross = switch (align) { 'center' => CrossAxisAlignment.center, 'end' => CrossAxisAlignment.end, _ => CrossAxisAlignment.start };
    final hasText = eyebrow.isNotEmpty || title.isNotEmpty || sub.isNotEmpty || cta.isNotEmpty;
    final boxFit = fit == 'cover' ? BoxFit.cover : BoxFit.contain;
    return AspectRatio(
      aspectRatio: ratio,
      child: Stack(fit: StackFit.expand, children: [
        const ColoredBox(color: kSurface),
        if (localBytes != null) Image.memory(localBytes, fit: boxFit) else if (url != null) NetImage(url: url, fit: boxFit),
        if (hasText) DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: AlignmentDirectional.centerStart, end: AlignmentDirectional.centerEnd, colors: [tone == 'light' ? const Color(0x00FFFFFF) : const Color(0x66000000), const Color(0x00000000)]))),
        if (hasText)
          Align(
            alignment: alignment,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: FractionallySizedBox(
                widthFactor: 0.62,
                child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: cross, children: [
                  if (eyebrow.isNotEmpty) Text(eyebrow, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: fg, fontSize: 11, fontWeight: FontWeight.w700)),
                  if (title.isNotEmpty) Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: align == 'center' ? TextAlign.center : null, style: TextStyle(color: fg, fontSize: 18, fontWeight: FontWeight.w900, height: 1.2)),
                  if (sub.isNotEmpty) Text(sub, maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: align == 'center' ? TextAlign.center : null, style: TextStyle(color: fg, fontSize: 12)),
                  if (cta.isNotEmpty)
                    Container(
                      margin: const EdgeInsets.only(top: 6),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                      decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(20)),
                      child: Text(cta, style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w800)),
                    ),
                ]),
              ),
            ),
          ),
      ]),
    );
  }
}

class _BannerEditor extends StatefulWidget {
  const _BannerEditor({this.banner});

  final Map<String, dynamic>? banner;

  @override
  State<_BannerEditor> createState() => _BannerEditorState();
}

class _BannerEditorState extends State<_BannerEditor> {
  final _eyebrow = TextEditingController();
  final _title = TextEditingController();
  final _sub = TextEditingController();
  final _cta = TextEditingController(text: 'تسوّق دلوقتي');
  final _link = TextEditingController(text: '/shop');
  final _color = TextEditingController();

  String _align = 'start', _tone = 'dark', _fit = 'contain', _focus = 'center', _height = 'normal', _font = '';
  bool _mirror = false, _active = true;
  int? _imageId, _mobileId;
  String? _imageUrl, _mobileUrl;
  XFile? _newImage, _newMobile;
  dynamic _newImageBytes;
  bool _busy = false;
  String? _error;

  bool get _editing => widget.banner != null;

  @override
  void initState() {
    super.initState();
    final b = widget.banner;
    if (b == null) return;
    _eyebrow.text = _t(b, 'eyebrow');
    _title.text = _t(b, 'title');
    _sub.text = _t(b, 'subtitle');
    _cta.text = _t(b, 'cta');
    _link.text = '${b['link'] ?? '/shop'}';
    _color.text = '${b['textColor'] ?? ''}';
    _align = '${b['align'] ?? 'start'}';
    _tone = '${b['tone'] ?? 'dark'}';
    _fit = '${b['fit'] ?? 'contain'}';
    _focus = '${b['focus'] ?? 'center'}';
    _height = '${b['height'] ?? 'normal'}';
    _font = '${b['font'] ?? ''}';
    _mirror = b['mirrorRtl'] == true;
    _active = b['active'] != false;
    _imageId = _mid(b, 'image');
    _mobileId = _mid(b, 'mobileImage');
    _imageUrl = MediaImage.fromJson(b['image'])?.url(preferred: 'md');
    _mobileUrl = MediaImage.fromJson(b['mobileImage'])?.url(preferred: 'md');
  }

  @override
  void dispose() {
    for (final c in [_eyebrow, _title, _sub, _cta, _link, _color]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pick(bool mobile) async {
    final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2400, imageQuality: 88);
    if (x == null) return;
    final bytes = await x.readAsBytes();
    setState(() {
      if (mobile) {
        _newMobile = x;
      } else {
        _newImage = x;
        _newImageBytes = bytes;
      }
    });
  }

  Future<void> _save() async {
    final link = _link.text.trim().isEmpty ? '/shop' : _link.text.trim();
    if (!(link.startsWith('/') && !link.startsWith('//')) && !link.toLowerCase().startsWith('https://')) {
      setState(() => _error = 'الرابط لازم يبدأ بـ / أو https://');
      return;
    }
    final color = _color.text.trim();
    if (color.isNotEmpty && _hex(color) == null) {
      setState(() => _error = 'لون الكتابة لازم يكون زي #FFFFFF أو سيبه فاضي.');
      return;
    }
    if (_imageId == null && _newImage == null) {
      setState(() => _error = 'اختار صورة للبانر.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final repo = context.read<Repository>();
      var imageId = _imageId;
      var mobileId = _mobileId;
      Future<int> up(XFile f, String fallback) async {
        final ids = await repo.uploadOwnerPhotos([MapEntry(f.name.isEmpty ? fallback : f.name, await f.readAsBytes())], kind: 'banner');
        if (ids.isEmpty) throw 'الصورة ما اترفعتش، جرّب تاني.';
        return ids.first;
      }

      if (_newImage != null) imageId = await up(_newImage!, 'banner.jpg');
      if (_newMobile != null) mobileId = await up(_newMobile!, 'banner-mobile.jpg');
      String t(TextEditingController c) => c.text.trim();
      await repo.saveOwnerBanner({
        'media_id': imageId,
        'mobile_media_id': mobileId,
        'eyebrow_ar': t(_eyebrow), 'eyebrow_en': t(_eyebrow),
        'title_ar': t(_title), 'title_en': t(_title),
        'subtitle_ar': t(_sub), 'subtitle_en': t(_sub),
        'cta_ar': t(_cta), 'cta_en': t(_cta),
        'link': link,
        'align': _align,
        'tone': _tone,
        'mirror_rtl': _mirror,
        'fit': _fit,
        'focus': _focus,
        'height': _height,
        'text_color': color,
        'font': _font,
        'active': _active,
      }, id: _editing ? (widget.banner!['id'] as num).toInt() : null);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = e is String ? e : errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _seg(String label, String value, List<(String, String)> options, ValueChanged<String> onChanged) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label, style: const TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 4),
          Wrap(spacing: 8, runSpacing: 4, children: [
            for (final o in options) ChoiceChip(label: Text(o.$2), selected: value == o.$1, onSelected: (_) => setState(() => onChanged(o.$1))),
          ]),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: _editing ? 'تعديل البانر' : 'بانر جديد'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 40),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: _BannerPreview(
              url: _imageUrl,
              localBytes: _newImageBytes,
              eyebrow: _eyebrow.text.trim(),
              title: _title.text.trim(),
              sub: _sub.text.trim(),
              cta: _cta.text.trim(),
              align: _align,
              tone: _tone,
              textColor: _color.text.trim(),
              height: _height,
              fit: _fit,
            ),
          ),
          const SizedBox(height: 4),
          const Text('معاينة تقريبية، والخط والتركيز بيظهروا في المتجر نفسه.', style: TextStyle(color: kMuted, fontSize: 11.5)),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: _busy ? null : () => _pick(false),
            icon: const Icon(LucideIcons.image),
            label: Text(_newImage != null ? 'صورة جديدة اتختارت ✓' : (_imageUrl == null ? 'اختار صورة البانر' : 'غيّر الصورة')),
          ),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: _busy ? null : () => _pick(true),
            icon: const Icon(LucideIcons.smartphone),
            label: Text(_newMobile != null ? 'صورة الموبايل اتختارت ✓' : (_mobileUrl != null ? 'غيّر صورة الموبايل' : 'صورة مخصوصة للموبايل (اختياري)')),
          ),
          if (_mobileUrl != null && _newMobile == null)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(onPressed: () => setState(() {
                    _mobileId = null;
                    _mobileUrl = null;
                  }), child: const Text('شيل صورة الموبايل')),
            ),
          const SizedBox(height: 12),
          TextField(controller: _eyebrow, maxLength: 40, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'سطر صغير فوق العنوان (اختياري)')),
          TextField(controller: _title, maxLength: 80, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'العنوان')),
          TextField(controller: _sub, maxLength: 160, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'سطر تحت العنوان')),
          TextField(controller: _cta, maxLength: 30, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'كلمة الزرار (سيبها فاضية لو مفيش زرار)')),
          const SizedBox(height: 4),
          TextField(
            controller: _link,
            keyboardType: TextInputType.url,
            textDirection: TextDirection.ltr,
            decoration: InputDecoration(labelText: 'الرابط لما العميل يدوس', helperText: '/shop = المتجر كله، أو رابط يبدأ بـ https://', suffixIcon: TextButton(onPressed: () => setState(() => _link.text = '/shop'), child: const Text('المتجر'))),
          ),
          const SizedBox(height: 14),
          _seg('مكان الكتابة', _align, const [('start', 'البداية'), ('center', 'النص'), ('end', 'النهاية')], (v) => _align = v),
          _seg('لون الخلفية الأنسب', _tone, const [('dark', 'غامقة (كتابة فاتحة)'), ('light', 'فاتحة (كتابة غامقة)')], (v) => _tone = v),
          _seg('الارتفاع', _height, const [('short', 'قصير'), ('normal', 'عادي'), ('tall', 'طويل'), ('auto', 'تلقائي')], (v) => _height = v),
          _seg('الصورة', _fit, const [('contain', 'تظهر كاملة'), ('cover', 'تملا المساحة')], (v) => _fit = v),
          if (_fit == 'cover') _seg('الجزء اللي يفضل ظاهر', _focus, const [('top', 'فوق'), ('center', 'النص'), ('bottom', 'تحت')], (v) => _focus = v),
          DropdownButtonFormField<String>(
            initialValue: _font,
            decoration: const InputDecoration(labelText: 'الخط'),
            items: const [
              DropdownMenuItem(value: '', child: Text('الافتراضي')),
              DropdownMenuItem(value: 'cairo', child: Text('Cairo')),
              DropdownMenuItem(value: 'tajawal', child: Text('Tajawal')),
              DropdownMenuItem(value: 'almarai', child: Text('Almarai')),
              DropdownMenuItem(value: 'el_messiri', child: Text('El Messiri')),
              DropdownMenuItem(value: 'reem_kufi', child: Text('Reem Kufi')),
              DropdownMenuItem(value: 'lalezar', child: Text('Lalezar')),
            ],
            onChanged: (v) => setState(() => _font = v ?? ''),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _color,
            maxLength: 7,
            textDirection: TextDirection.ltr,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              labelText: 'لون الكتابة (اختياري) مثال #FFFFFF',
              prefixIcon: Padding(padding: const EdgeInsets.all(12), child: CircleAvatar(radius: 8, backgroundColor: _hex(_color.text) ?? kLine)),
            ),
          ),
          Wrap(spacing: 8, children: [
            for (final c in const ['#FFFFFF', '#03244D', '#F8620A', '#111111'])
              ActionChip(avatar: CircleAvatar(backgroundColor: _hex(c)), label: Text(c), onPressed: () => setState(() => _color.text = c)),
            ActionChip(label: const Text('تلقائي'), onPressed: () => setState(() => _color.text = '')),
          ]),
          SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('اعكس البانر في العربي'), subtitle: const Text('لو الصورة مصممة لليسار'), value: _mirror, onChanged: (v) => setState(() => _mirror = v)),
          SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('ظاهر في المتجر'), value: _active, onChanged: (v) => setState(() => _active = v)),
          if (_error != null) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
          const SizedBox(height: 8),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            onPressed: _busy ? null : _save,
            child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : Text(_editing ? 'احفظ التعديل' : 'انشر البانر'),
          ),
        ],
      ),
    );
  }
}
