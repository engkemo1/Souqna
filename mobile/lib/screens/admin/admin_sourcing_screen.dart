import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../config/app_config.dart';
import '../../config/contact.dart';
import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/egypt_areas.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';

/// The status that comes next, and the words on its button.
const _next = <String, (String, String)>{'approved': ('ordered', 'طلبته من المورّد'), 'ordered': ('arrived', 'وصل عندنا'), 'arrived': ('delivered', 'العميل استلمه')};

/// 01xxxxxxxxx -> 201xxxxxxxxx for wa.me
String waNumber(String phone) {
  final d = phone.replaceAll(RegExp(r'\D'), '');
  if (d.startsWith('20')) return d;
  if (d.startsWith('0')) return '2$d';
  return d.isEmpty ? Contact.whatsapp : d;
}

String _wa(String phone, String text) => 'https://wa.me/${waNumber(phone)}?text=${Uri.encodeComponent(text)}';

int? _number(String v) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  final latin = v.split('').map((c) => ar.contains(c) ? '${ar.indexOf(c)}' : c).join();
  return int.tryParse(latin.replaceAll(RegExp(r'[^0-9]'), ''));
}

String _text(Object? v) => v == null ? '' : '$v';
String _govAr(String g) => g.isEmpty ? '' : govName(g);

/// The WhatsApp text that fits where the request stands now, so nothing is typed again.
String _customerText(AdminRequest r) {
  final page = '${AppConfig.apiBase}${r.trackPath}';
  if (r.asks.isNotEmpty) return 'أهلاً ${r.name}، بخصوص طلبك «${r.title}» من Twist، محتاجين منك:\n${r.asks.map((k) => '• ${sourcingAskLabels[k]}').join('\n')}\n\nكمّلهم من هنا:\n$page';
  if (r.status == 'quoted' && r.price != null) return 'أهلاً ${r.name}، «${r.title}» متاح بـ ${formatEgp(r.price!)}${r.quoteDays == null ? '' : '، ويوصلك خلال ${r.quoteDays} يوم'}. بتعاينه قبل ما تدفع.\nوافق أو اطلب تعديل من هنا:\n$page';
  if (r.status == 'arrived') return 'أهلاً ${r.name}، «${r.title}» وصل. تحب تستلمه إمتى؟';
  return 'أهلاً ${r.name}، بخصوص طلبك «${r.title}» من Twist. تابعه من هنا:\n$page';
}

/// What a shop is asked: the product and its photo. Never the customer's budget, name, phone or page.
String _shopText(AdminRequest r, String shop) => [
      'أهلاً $shop،',
      'عندنا طلب من عميل وعايزين نعرف لو متاح عندكم:',
      'المنتج: ${r.title}',
      if (r.extra.isNotEmpty) r.extra,
      if (r.details.isNotEmpty) 'التفاصيل: ${r.details}',
      if (r.link.isNotEmpty) 'لينك المنتج: ${r.link}',
      if (r.sharePhotos.isNotEmpty) 'الصورة: ${AppConfig.apiBase}${r.sharePhotos.first}',
      'لو متاح ابعتلنا سعره وصورته. شكراً من Twist.',
    ].join('\n');

/// One request in the list: enough to know the item at a glance, what is missing, and the one thing to do next.
class SourcingCard extends StatelessWidget {
  const SourcingCard({super.key, required this.request, required this.pick, required this.onOpen});

  final AdminRequest request;
  final Widget pick;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final r = request;
    final have = r.askedShops.where((s) => s['answer'] == 'yes').length;
    final open = r.status == 'new' || r.status == 'info';
    final todo = r.unread
        ? 'شوف رده'
        : r.status == 'new'
            ? (r.missing.isNotEmpty ? 'كمّل التفاصيل' : have > 0 ? 'ابعت السعر' : r.askedShops.isNotEmpty ? 'سجّل ردود المحلات' : 'اسأل المحلات')
            : r.status == 'info'
                ? 'تابع مع العميل'
                : 'افتح الطلب';
    return Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: r.unread ? kOrange : kLine, width: r.unread ? 1.5 : 1)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: SizedBox(
                      width: 92,
                      height: 104,
                      child: r.pictures.isEmpty ? const ColoredBox(color: kSurface, child: Icon(Icons.image_not_supported_outlined, color: kMuted)) : NetImage(url: '${AppConfig.apiBase}${r.pictures.first}'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(r.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15.5)),
                        Text(r.unread ? 'رد جديد من العميل' : sourcingStatusLabels[r.status] ?? r.status, style: TextStyle(color: r.unread || r.status == 'new' ? kOrangeInk : kMuted, fontWeight: FontWeight.w700, fontSize: 13)),
                        if (r.extra.isNotEmpty) Text(r.extra, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13)),
                        Text([r.name, _govAr(_text(r.raw['governorate'])), formatDateTime(r.createdAt)].where((e) => e.isNotEmpty).join(' · '), style: const TextStyle(color: kMuted, fontSize: 12.5)),
                        Text(
                          [
                            if (r.budget.isNotEmpty) 'ميزانيته ${r.budget} ج.م',
                            if (r.price != null) 'سعرك ${formatEgp(r.price!)}',
                            if (r.askedShops.isNotEmpty) have > 0 ? 'عند $have من ${r.askedShops.length} محل' : 'اتسأل ${r.askedShops.length} محل',
                          ].join(' · '),
                          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                        ),
                      ],
                    ),
                  ),
                  pick,
                ],
              ),
              if (open && r.missing.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text('ناقص: ${r.missing.map((k) => sourcingAskLabels[k]).join('، ')}', style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 13)),
                ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: onOpen, child: Text(todo))),
                  IconButton(tooltip: 'واتساب بالكلام جاهز', onPressed: () => openAppLink(context, _wa(r.phone, _customerText(r)), external: true), icon: const Icon(Icons.chat_outlined, color: Color(0xFF1FA855))),
                  IconButton(tooltip: 'اتصل', onPressed: () => openAppLink(context, 'tel:${r.phone}', external: true), icon: const Icon(Icons.phone_outlined, color: kNavy)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Everything about one request: what the product is, asking the customer, the shops' answers, and the price.
class AdminSourcingScreen extends StatefulWidget {
  const AdminSourcingScreen({super.key, required this.request});

  final AdminRequest request;

  @override
  State<AdminSourcingScreen> createState() => _AdminSourcingScreenState();
}

class _AdminSourcingScreenState extends State<AdminSourcingScreen> {
  late AdminRequest r = widget.request;
  late int _tab = r.unread || r.missing.isNotEmpty || r.status == 'info' ? 0 : (r.status == 'new' && !r.askedShops.any((s) => s['answer'] == 'yes') ? 1 : 2);
  late final Set<String> _ask = r.asks.isEmpty ? {...r.missing} : <String>{};
  final _question = TextEditingController();
  final _message = TextEditingController();
  late final _price = TextEditingController(text: _text(r.price));
  late final _days = TextEditingController(text: _text(r.quoteDays));
  late final _cost = TextEditingController(text: _text(r.cost));
  late final _supplier = TextEditingController(text: r.supplier);
  late final _note = TextEditingController(text: r.note);
  late final _team = TextEditingController(text: r.teamNote);
  String _busy = '';

  @override
  void initState() {
    super.initState();
    if (r.unread) _seen();
  }

  Future<void> _seen() async {
    try {
      await context.read<AdminRepository>().adminCall('POST', '/sourcing/${r.id}/seen');
    } catch (_) {
      // it stays marked as unread
    }
  }

  @override
  void dispose() {
    for (final c in [_question, _message, _price, _days, _cost, _supplier, _note, _team]) {
      c.dispose();
    }
    super.dispose();
  }

  void _say(String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  Future<bool> _run(String key, Future<AdminRequest> Function(AdminRepository repo) job, String done) async {
    setState(() => _busy = key);
    try {
      final next = await job(context.read<AdminRepository>());
      if (!mounted) return true;
      setState(() {
        r = next;
        _busy = '';
      });
      _say(done);
      return true;
    } catch (e) {
      if (!mounted) return false;
      setState(() => _busy = '');
      _say(errorText(e));
      return false;
    }
  }

  Future<bool> _call(String key, String method, String path, Object? body, String done) => _run(key, (repo) => repo.sourcingCall(r.id, method, path, body), done);

  void _zoom(String path) => showDialog<void>(
        context: context,
        builder: (dialog) => GestureDetector(
          onTap: () => Navigator.pop(dialog),
          child: InteractiveViewer(maxScale: 5, child: Center(child: Image.network('${AppConfig.apiBase}$path', fit: BoxFit.contain))),
        ),
      );

  void _web(String url) => openAppLink(context, url, external: true);

  Widget _spinnerOr(String key, String label) => _busy == key ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : Text(label);

  @override
  Widget build(BuildContext context) {
    final next = _next[r.status];
    return Scaffold(
      appBar: AppBar(
        backgroundColor: kNavy,
        foregroundColor: Colors.white,
        title: Text(r.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
        actions: [
          PopupMenuButton<String>(
            tooltip: 'غيّر الحالة',
            icon: const Icon(Icons.checklist),
            onSelected: (s) => _call('status', 'PATCH', '', {'status': s}, 'اتغيّرت الحالة والعميل اتبلّغ'),
            itemBuilder: (_) => [for (final e in sourcingStatusLabels.entries) CheckedPopupMenuItem<String>(value: e.key, checked: r.status == e.key, child: Text(e.value))],
          ),
        ],
      ),
      bottomNavigationBar: next == null
          ? null
          : SafeArea(
              minimum: const EdgeInsets.fromLTRB(16, 8, 16, 12),
              child: FilledButton(onPressed: _busy.isEmpty ? () => _call('next', 'PATCH', '', {'status': next.$1}, 'اتسجّل والعميل اتبلّغ') : null, child: _spinnerOr('next', next.$2)),
            ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        children: [
          Text('${_text(r.raw['number'])} · ${sourcingStatusLabels[r.status] ?? r.status} · ${formatDateTime(r.createdAt)}', style: const TextStyle(color: kMuted, fontSize: 13)),
          const SizedBox(height: 10),
          ..._product(),
          const SizedBox(height: 20),
          SegmentedButton<int>(
            showSelectedIcon: false,
            segments: [
              ButtonSegment(value: 0, label: Text(r.missing.isEmpty ? 'العميل' : 'العميل (${r.missing.length})')),
              ButtonSegment(value: 1, label: Text(r.askedShops.isEmpty ? 'المحلات' : 'المحلات (${r.askedShops.length})')),
              const ButtonSegment(value: 2, label: Text('السعر')),
            ],
            selected: {_tab},
            onSelectionChanged: (s) => setState(() => _tab = s.first),
          ),
          const SizedBox(height: 16),
          ...switch (_tab) { 0 => _customer(), 1 => _shops(), _ => _pricing() },
          const Divider(height: 36, color: kLine),
          TextField(controller: _team, minLines: 1, maxLines: 4, maxLength: 1000, decoration: const InputDecoration(labelText: 'ملاحظة لينا بس، العميل مش بيشوفها', prefixIcon: Icon(Icons.lock_outline))),
          OutlinedButton(onPressed: _busy.isEmpty ? () => _call('team', 'PATCH', '', {'team_note': _team.text.trim().isEmpty ? null : _team.text.trim()}, 'اتحفظت') : null, child: const Text('حفظ الملاحظة')),
        ],
      ),
    );
  }

  Widget _title(String t) => Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 16)));

  // ------------------------------------------------------------------ the product
  List<Widget> _product() {
    final share = r.sharePhotos.isEmpty ? '' : '${AppConfig.apiBase}${r.sharePhotos.first}';
    final words = [_text(r.raw['brand']), r.title, _text(r.raw['color'])].where((e) => e.isNotEmpty).join(' ');
    final facts = [
      ('النوع', sourcingKindLabels[_text(r.raw['kind'])] ?? ''),
      ('لمين', sourcingAudienceLabels[_text(r.raw['audience'])] ?? ''),
      ('الماركة', _text(r.raw['brand'])),
      ('المقاس', _text(r.raw['size'])),
      ('اللون', _text(r.raw['color'])),
      ('الكمية', _text(r.raw['qty'])),
      ('ميزانيته', r.budget.isEmpty ? '' : '${r.budget} ج.م'),
    ];
    return [
      if (r.pictures.isEmpty)
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(16)),
          child: const Text('العميل ما بعتش صورة. اطلبها منه من «العميل».', textAlign: TextAlign.center, style: TextStyle(color: kMuted)),
        )
      else
        SizedBox(
          height: 200,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: r.pictures.length,
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (_, i) => GestureDetector(
              onTap: () => _zoom(r.pictures[i]),
              child: ClipRRect(borderRadius: BorderRadius.circular(16), child: SizedBox(width: 170, height: 200, child: NetImage(url: '${AppConfig.apiBase}${r.pictures[i]}'))),
            ),
          ),
        ),
      const SizedBox(height: 14),
      Row(
        children: [
          Expanded(child: _title('تفاصيل المنتج')),
          TextButton.icon(onPressed: _edit, icon: const Icon(Icons.edit_outlined, size: 18), label: const Text('عدّل')),
        ],
      ),
      Wrap(
        spacing: 18,
        runSpacing: 10,
        children: [
          for (final f in facts)
            SizedBox(
              width: 92,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(f.$1, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                  Text(f.$2.isEmpty ? 'مش معروف' : f.$2, style: TextStyle(fontWeight: f.$2.isEmpty ? FontWeight.w400 : FontWeight.w700, color: f.$2.isEmpty ? kMuted : kNavy)),
                ],
              ),
            ),
        ],
      ),
      if (r.details.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: SelectableText(r.details, style: const TextStyle(height: 1.6))),
      const SizedBox(height: 12),
      Wrap(
        spacing: 8,
        runSpacing: 4,
        children: [
          if (share.isNotEmpty) ActionChip(avatar: const Icon(Icons.image_search, size: 18, color: kNavy), label: const Text('دوّر بالصورة على جوجل'), onPressed: () => _web('https://lens.google.com/uploadbyurl?url=${Uri.encodeComponent(share)}')),
          ActionChip(avatar: const Icon(Icons.search, size: 18, color: kNavy), label: const Text('أسعاره على جوجل'), onPressed: () => _web('https://www.google.com/search?tbm=shop&q=${Uri.encodeComponent(words)}')),
          ActionChip(avatar: const Icon(Icons.storefront_outlined, size: 18, color: kNavy), label: const Text('شبهه على تويست'), onPressed: () => _web('${AppConfig.apiBase}/search?q=${Uri.encodeComponent(r.title)}')),
          if (share.isNotEmpty) ActionChip(avatar: const Icon(Icons.auto_awesome, size: 18, color: kNavy), label: Text(_busy == 'read' ? 'بيقرا…' : 'اقرا الصورة'), onPressed: _busy.isEmpty ? _read : null),
          if (r.link.isNotEmpty) ActionChip(avatar: const Icon(Icons.link, size: 18, color: kNavy), label: const Text('افتح اللينك'), onPressed: () => _web(r.link)),
        ],
      ),
    ];
  }

  Future<void> _edit([Map<String, String> seed = const {}]) async {
    final body = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _EditProduct(request: r, seed: seed),
    );
    if (body != null && body.isNotEmpty && mounted) await _call('edit', 'PATCH', '', body, 'اتحفظت التفاصيل');
  }

  /// The assistant reads the photo. It only suggests: the team reviews it before saving.
  Future<void> _read() async {
    setState(() => _busy = 'read');
    Object? answer;
    try {
      answer = await context.read<AdminRepository>().adminCall('POST', '/sourcing/${r.id}/identify');
    } catch (e) {
      if (mounted) _say(errorText(e));
    }
    if (!mounted) return;
    setState(() => _busy = '');
    final s = answer is Map ? answer['suggestion'] : null;
    if (s is! Map) return;
    final title = _text(s['title']);
    final details = [r.details, _text(s['details'])].where((e) => e.isNotEmpty).join('\n');
    await _edit({if (title.isNotEmpty) 'title': title, if (details.isNotEmpty) 'details': details.length > 800 ? details.substring(0, 800) : details});
  }

  // ------------------------------------------------------------------ the customer
  List<Widget> _customer() {
    final open = const ['new', 'info', 'quoted'].contains(r.status);
    return [
      Text('${r.name} · ${r.phone}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
      Text([_text(r.raw['address']), _text(r.raw['city']), _govAr(_text(r.raw['governorate']))].where((e) => e.isNotEmpty).join('، '), style: const TextStyle(color: kMuted)),
      const SizedBox(height: 8),
      Row(
        children: [
          Expanded(child: OutlinedButton.icon(onPressed: () => _web(_wa(r.phone, _customerText(r))), icon: const Icon(Icons.chat_outlined, size: 18), label: const Text('واتساب جاهز'))),
          IconButton(tooltip: 'اتصل', onPressed: () => _web('tel:${r.phone}'), icon: const Icon(Icons.phone_outlined, color: kNavy)),
          IconButton(
            tooltip: 'انسخ لينك طلبه',
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: '${AppConfig.apiBase}${r.trackPath}'));
              if (mounted) _say('اتنسخ');
            },
            icon: const Icon(Icons.copy_outlined, color: kNavy),
          ),
        ],
      ),
      if (open) ...[
        const SizedBox(height: 18),
        _title('اطلب منه اللي ناقص'),
        if (r.asks.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text('مستنيين منه: ${r.asks.map((k) => sourcingAskLabels[k]).join('، ')}', style: const TextStyle(color: kMuted))),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          children: [
            for (final e in sourcingAskLabels.entries)
              FilterChip(
                label: Text(e.value, style: TextStyle(color: _ask.contains(e.key) ? Colors.white : kNavy)),
                selected: _ask.contains(e.key),
                onSelected: (on) => setState(() {
                  on ? _ask.add(e.key) : _ask.remove(e.key);
                }),
              ),
          ],
        ),
        const SizedBox(height: 8),
        TextField(controller: _question, minLines: 1, maxLines: 3, maxLength: 600, decoration: const InputDecoration(labelText: 'سؤال تاني (اختياري)')),
        FilledButton(
          onPressed: _busy.isEmpty
              ? () async {
                  final note = _question.text.trim();
                  if (_ask.isEmpty && note.isEmpty) {
                    _say('اختار اللي عاوز تعرفه أو اكتبه');
                    return;
                  }
                  final ok = await _call('ask', 'POST', '/ask', {'fields': _ask.toList(), if (note.isNotEmpty) 'note': note}, 'اتبعتله، وهيكمّلها من صفحة طلبه');
                  if (ok && mounted) {
                    setState(() {
                      _ask.clear();
                      _question.clear();
                    });
                  }
                }
              : null,
          child: _spinnerOr('ask', 'اسأله'),
        ),
      ],
      const SizedBox(height: 22),
      _title('الرسايل'),
      if (r.messages.isEmpty) const Text('مفيش رسايل لسه.', style: TextStyle(color: kMuted)),
      for (final m in r.messages) _bubble(m),
      const SizedBox(height: 8),
      Row(
        children: [
          IconButton(tooltip: 'ابعت صورة', onPressed: _busy.isEmpty ? _sendPhoto : null, icon: const Icon(Icons.add_photo_alternate_outlined, color: kNavy)),
          Expanded(child: TextField(controller: _message, minLines: 1, maxLines: 4, decoration: const InputDecoration(hintText: 'رد على العميل'))),
          IconButton(
            tooltip: 'ابعت',
            onPressed: _busy.isEmpty
                ? () async {
                    final body = _message.text.trim();
                    if (body.isEmpty) return;
                    if (await _call('msg', 'POST', '/message', {'body': body}, 'اتبعت') && mounted) _message.clear();
                  }
                : null,
            icon: const Icon(Icons.send, color: kOrange),
          ),
        ],
      ),
    ];
  }

  Widget _bubble(Map<String, dynamic> m) {
    final his = m['who'] == 'customer';
    final image = _text(m['image']);
    return Align(
      alignment: his ? AlignmentDirectional.centerStart : AlignmentDirectional.centerEnd,
      child: Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.75),
        decoration: BoxDecoration(color: his ? const Color(0xFFFFF3EB) : kSurface, borderRadius: BorderRadius.circular(14)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (image.isNotEmpty)
              GestureDetector(
                onTap: () => _zoom(image),
                child: ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 180, height: 140, child: NetImage(url: '${AppConfig.apiBase}$image'))),
              ),
            if (_text(m['body']).isNotEmpty) Text(_text(m['body']), style: const TextStyle(height: 1.5)),
            Text(formatDateTime(_text(m['createdAt'])), style: const TextStyle(color: kMuted, fontSize: 11.5)),
          ],
        ),
      ),
    );
  }

  Future<void> _sendPhoto() async {
    final file = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1400, imageQuality: 85);
    final bytes = await file?.readAsBytes();
    if (bytes == null || !mounted) return;
    await _run('msg', (repo) => repo.sourcingPhoto(r.id, bytes), 'اتبعت');
  }

  // ------------------------------------------------------------------ the shops
  List<Widget> _shops() {
    final asked = [...r.askedShops]..sort((a, b) => (b['answer'] == 'yes' ? 1 : 0) - (a['answer'] == 'yes' ? 1 : 0));
    return [
      const Text('المحل بيوصله المنتج وصورته بس، من غير ميزانية العميل ولا بياناته.', style: TextStyle(color: kMuted, fontSize: 13)),
      const SizedBox(height: 10),
      FilledButton.icon(onPressed: _busy.isEmpty ? _pickShops : null, icon: const Icon(Icons.chat_outlined, size: 20), label: Text(asked.isEmpty ? 'اسأل محل على واتساب' : 'اسأل محل تاني')),
      if (asked.isNotEmpty) ...[const SizedBox(height: 20), _title('ردود المحلات')],
      for (final a in asked)
        _ShopAnswer(
          key: ValueKey('${a['id']}-${a['answer']}-${a['price']}'),
          shop: a,
          busy: _busy.isNotEmpty,
          onSave: (answer, price, note) => _call('shop', 'PUT', '/stores/${a['id']}', {'answer': answer, 'price': price, 'note': note}, 'اتسجّل'),
          onPrice: () => setState(() {
            _cost.text = _text(a['price']);
            _supplier.text = _text(a['name']);
            _tab = 2;
          }),
        ),
    ];
  }

  Future<void> _pickShops() async {
    final shop = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _ShopPicker(asked: r.askedShops.map((a) => a['id']).toSet()),
    );
    if (shop == null || !mounted) return;
    final name = _text(shop['name_ar']).isEmpty ? _text(shop['name_en']) : _text(shop['name_ar']);
    final phone = _text(shop['whatsapp']).isEmpty ? _text(shop['phone']) : _text(shop['whatsapp']);
    await openAppLink(context, _wa(phone, _shopText(r, name)), external: true);
    if (mounted) await _call('shop', 'POST', '/stores', {'storeIds': [shop['id']]}, 'اتسجّل إنه اتسأل. لما يرد سجّل رده هنا.');
  }

  // ------------------------------------------------------------------ the price
  List<Widget> _pricing() {
    if (const ['ordered', 'arrived', 'delivered'].contains(r.status)) {
      final gain = r.price != null && r.cost != null ? r.price! - r.cost! : null;
      return [
        if (r.price != null) Text('السعر: ${formatEgp(r.price!)}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: kNavy)),
        if (r.cost != null) Text('التكلفة: ${formatEgp(r.cost!)}'),
        if (gain != null) Text('المكسب: ${formatEgp(gain)}', style: const TextStyle(color: kOk, fontWeight: FontWeight.w700)),
        if (r.supplier.isNotEmpty) Text('المورّد: ${r.supplier}'),
      ];
    }
    final price = _number(_price.text) ?? 0;
    final cost = _number(_cost.text) ?? 0;
    final gain = price - cost;
    final budget = _number(r.budget);
    return [
      if (r.price != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text('آخر سعر اتبعت: ${formatEgp(r.price!)}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy))),
      Row(
        children: [
          Expanded(child: TextField(controller: _cost, keyboardType: TextInputType.number, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'هيتكلف عليك'))),
          const SizedBox(width: 10),
          Expanded(child: TextField(controller: _supplier, decoration: const InputDecoration(labelText: 'هتجيبه منين'))),
        ],
      ),
      const Padding(padding: EdgeInsets.only(top: 4, bottom: 10), child: Text('التكلفة والمورّد العميل مش بيشوفهم.', style: TextStyle(color: kMuted, fontSize: 12.5))),
      if (cost > 0)
        Wrap(
          spacing: 8,
          runSpacing: 4,
          children: [
            for (final p in const [10, 15, 20, 30])
              ActionChip(
                label: Text('$p% (${formatEgp(((cost * (100 + p) / 100) / 5).ceil() * 5)})'),
                onPressed: () => setState(() {
                  _price.text = '${((cost * (100 + p) / 100) / 5).ceil() * 5}';
                }),
              ),
          ],
        ),
      const SizedBox(height: 10),
      Row(
        children: [
          Expanded(child: TextField(controller: _price, keyboardType: TextInputType.number, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'السعر للعميل'))),
          const SizedBox(width: 10),
          Expanded(child: TextField(controller: _days, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'يوصله في كام يوم'))),
        ],
      ),
      if (price > 0 && cost > 0)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text(gain > 0 ? 'هتكسب ${formatEgp(gain)}' : gain < 0 ? 'هتخسر ${formatEgp(-gain)}' : 'من غير مكسب', style: TextStyle(fontWeight: FontWeight.w700, color: gain > 0 ? kOk : kSale)),
        ),
      if (budget != null && price > budget) Padding(padding: const EdgeInsets.only(top: 4), child: Text('أعلى من ميزانيته بـ ${formatEgp(price - budget)}', style: const TextStyle(color: kOrangeInk))),
      const SizedBox(height: 10),
      TextField(controller: _note, minLines: 1, maxLines: 4, maxLength: 600, decoration: const InputDecoration(labelText: 'كلمة مع السعر، العميل هيشوفها')),
      FilledButton(
        onPressed: _busy.isEmpty
            ? () {
                if (price < 1) {
                  _say('اكتب السعر للعميل');
                  return;
                }
                final days = _number(_days.text);
                _call('quote', 'POST', '/quote', {
                  'price': price,
                  if (days != null) 'days': days,
                  if (cost > 0) 'cost': cost,
                  if (_supplier.text.trim().isNotEmpty) 'supplier': _supplier.text.trim(),
                  'note': _note.text.trim(),
                }, 'السعر وصل للعميل');
              }
            : null,
        child: _spinnerOr('quote', 'ابعت السعر للعميل'),
      ),
      if (r.status == 'quoted') ...[
        const SizedBox(height: 8),
        OutlinedButton.icon(onPressed: () => _web(_wa(r.phone, _customerText(r))), icon: const Icon(Icons.chat_outlined, size: 18), label: const Text('فكّره على واتساب')),
      ],
    ];
  }
}

/// What one shop said: has it or not, for how much, and a note.
class _ShopAnswer extends StatefulWidget {
  const _ShopAnswer({super.key, required this.shop, required this.busy, required this.onSave, required this.onPrice});

  final Map<String, dynamic> shop;
  final bool busy;
  final void Function(String? answer, int? price, String note) onSave;
  final VoidCallback onPrice;

  @override
  State<_ShopAnswer> createState() => _ShopAnswerState();
}

class _ShopAnswerState extends State<_ShopAnswer> {
  late final _price = TextEditingController(text: _text(widget.shop['price']));
  late final _note = TextEditingController(text: _text(widget.shop['note']));

  @override
  void dispose() {
    _price.dispose();
    _note.dispose();
    super.dispose();
  }

  void _answer(String? answer) => widget.onSave(answer, answer == 'yes' ? _number(_price.text) : null, _note.text.trim());

  @override
  Widget build(BuildContext context) {
    final answer = widget.shop['answer'];
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: answer == 'yes' ? kOk : kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(_text(widget.shop['name']), style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
          Text('اتسأل ${formatDateTime(_text(widget.shop['at']))}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            children: [
              for (final (value, label) in const [('yes', 'عنده'), ('no', 'مش عنده')])
                ChoiceChip(
                  label: Text(label, style: TextStyle(color: answer == value ? Colors.white : kNavy)),
                  selected: answer == value,
                  onSelected: widget.busy ? null : (on) => _answer(on ? value : null),
                ),
            ],
          ),
          if (answer == 'yes') ...[
            const SizedBox(height: 8),
            Row(
              children: [
                SizedBox(width: 110, child: TextField(controller: _price, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'سعره', isDense: true))),
                const SizedBox(width: 8),
                Expanded(child: TextField(controller: _note, maxLength: 300, decoration: const InputDecoration(labelText: 'ملاحظة', isDense: true, counterText: ''))),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(child: OutlinedButton(onPressed: widget.busy ? null : () => _answer('yes'), child: const Text('حفظ'))),
                if (widget.shop['price'] != null) ...[
                  const SizedBox(width: 8),
                  Expanded(child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: widget.onPrice, child: const Text('سعّر منه'))),
                ],
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _ShopPicker extends StatefulWidget {
  const _ShopPicker({required this.asked});

  final Set<Object?> asked;

  @override
  State<_ShopPicker> createState() => _ShopPickerState();
}

class _ShopPickerState extends State<_ShopPicker> {
  late Future<List<Map<String, dynamic>>> _stores = context.read<AdminRepository>().adminStoreList();
  String _term = '';

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.of(context).viewInsets.bottom),
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.65,
        child: Column(
          children: [
            TextField(decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر على محل', isDense: true), onChanged: (v) => setState(() => _term = v.trim().toLowerCase())),
            const SizedBox(height: 8),
            Expanded(
              child: FutureBuilder<List<Map<String, dynamic>>>(
                future: _stores,
                builder: (context, snap) {
                  if (snap.connectionState != ConnectionState.done) return const LoadingView();
                  if (snap.hasError) {
                    return ErrorView(
                      message: errorText(snap.error),
                      onRetry: () => setState(() {
                        _stores = context.read<AdminRepository>().adminStoreList();
                      }),
                    );
                  }
                  final items = snap.requireData.where((s) => s['status'] == 'active' && (_text(s['whatsapp']).isNotEmpty || _text(s['phone']).isNotEmpty) && '${_text(s['name_ar'])} ${_text(s['name_en'])}'.toLowerCase().contains(_term)).toList();
                  if (items.isEmpty) return const EmptyView(message: 'مفيش محل بالاسم ده');
                  return ListView.builder(
                    itemCount: items.length,
                    itemBuilder: (_, i) {
                      final s = items[i];
                      return ListTile(
                        title: Text(_text(s['name_ar']).isEmpty ? _text(s['name_en']) : _text(s['name_ar']), style: const TextStyle(fontWeight: FontWeight.w600)),
                        trailing: widget.asked.contains(s['id']) ? const Text('اتسأل', style: TextStyle(color: kOk, fontSize: 13)) : const Icon(Icons.chat_outlined, color: Color(0xFF1FA855)),
                        onTap: () => Navigator.pop(context, s),
                      );
                    },
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Correcting the product. Returns only what changed.
class _EditProduct extends StatefulWidget {
  const _EditProduct({required this.request, required this.seed});

  final AdminRequest request;
  final Map<String, String> seed;

  @override
  State<_EditProduct> createState() => _EditProductState();
}

class _EditProductState extends State<_EditProduct> {
  static const _fields = [('title', 'اسم المنتج'), ('brand', 'الماركة'), ('size', 'المقاس'), ('color', 'اللون'), ('qty', 'الكمية'), ('budget', 'ميزانية العميل'), ('link', 'لينك المنتج'), ('details', 'الوصف')];
  late final Map<String, TextEditingController> _text0 = {for (final f in _fields) f.$1: TextEditingController(text: widget.seed[f.$1] ?? _text(widget.request.raw[f.$1]))};
  late String _kind = _text(widget.request.raw['kind']);
  late String _audience = _text(widget.request.raw['audience']);

  @override
  void dispose() {
    for (final c in _text0.values) {
      c.dispose();
    }
    super.dispose();
  }

  void _save() {
    final raw = widget.request.raw;
    final body = <String, dynamic>{};
    for (final (key, _) in _fields) {
      final v = _text0[key]!.text.trim();
      if (v == _text(raw[key]) || (key == 'title' && v.length < 2)) continue;
      body[key] = key == 'qty' || key == 'budget' ? _number(v) : (v.isEmpty ? null : v);
    }
    if (_kind != _text(raw['kind'])) body['kind'] = _kind.isEmpty ? null : _kind;
    if (_audience != _text(raw['audience'])) body['audience'] = _audience.isEmpty ? null : _audience;
    Navigator.pop(context, body);
  }

  Widget _chips(Map<String, String> options, String value, ValueChanged<String> onChanged) => Wrap(
        spacing: 8,
        runSpacing: 4,
        children: [
          for (final e in options.entries)
            ChoiceChip(label: Text(e.value, style: TextStyle(color: value == e.key ? Colors.white : kNavy)), selected: value == e.key, onSelected: (on) => onChanged(on ? e.key : '')),
        ],
      );

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('تفاصيل المنتج', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 12),
            _chips(sourcingKindLabels, _kind, (v) => setState(() => _kind = v)),
            const SizedBox(height: 8),
            _chips(sourcingAudienceLabels, _audience, (v) => setState(() => _audience = v)),
            for (final (key, label) in _fields)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: TextField(
                  controller: _text0[key],
                  minLines: key == 'details' ? 2 : 1,
                  maxLines: key == 'details' ? 5 : 1,
                  keyboardType: key == 'qty' || key == 'budget' ? TextInputType.number : key == 'link' ? TextInputType.url : null,
                  decoration: InputDecoration(labelText: label),
                ),
              ),
            const SizedBox(height: 14),
            FilledButton(onPressed: _save, child: const Text('حفظ')),
          ],
        ),
      ),
    );
  }
}
