import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../config/app_config.dart';
import '../data/repository.dart';
import '../models/bride.dart';
import '../theme.dart';
import '../util/format.dart';
import '../util/my_custom_requests.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/net_image.dart';
import '../widgets/qty_stepper.dart';

String _photo(String path) => path.startsWith('http') ? path : '${AppConfig.apiBase}$path';

/// Her own page: the choices for each thing, what she picked, and how it sits against her budget.
class BrideBoxScreen extends StatefulWidget {
  const BrideBoxScreen({super.key, required this.token, this.fresh = false});

  final String token;
  final bool fresh;

  @override
  State<BrideBoxScreen> createState() => _BrideBoxScreenState();
}

class _BrideBoxScreenState extends State<BrideBoxScreen> with WidgetsBindingObserver {
  final _message = TextEditingController();
  BrideRequest? _r;
  Object? _error;
  bool _busy = false;
  bool _todoOnly = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _message.dispose();
    super.dispose();
  }

  // she comes back from WhatsApp or an alert: show what is new
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && !_busy) _load();
  }

  Future<void> _load() async {
    try {
      final r = await context.read<Repository>().bride(widget.token);
      if (!mounted) return;
      setState(() {
        _r = r;
        _error = null;
      });
      unawaited(rememberBride(number: r.number, token: r.token));
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<bool> _do(Future<BrideRequest> Function(Repository repo) call, {String? done}) async {
    if (_busy) return false;
    setState(() => _busy = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      final r = await call(context.read<Repository>());
      if (!mounted) return false;
      setState(() => _r = r);
      if (done != null) messenger.showSnackBar(SnackBar(content: Text(done)));
      return true;
    } catch (e) {
      if (mounted) {
        messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
        unawaited(_load());
      }
      return false;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _zoom(BrideOption o) => showDialog<void>(
        context: context,
        builder: (dialog) => Dialog.fullscreen(
          backgroundColor: Colors.black,
          child: SafeArea(
            child: Stack(
              children: [
                PageView(children: [for (final p in o.images) InteractiveViewer(maxScale: 5, child: Center(child: NetImage(url: _photo(p), fit: BoxFit.contain, fullSize: true)))]),
                PositionedDirectional(top: 8, end: 8, child: IconButton.filled(style: IconButton.styleFrom(backgroundColor: Colors.white24), tooltip: 'اقفلي', onPressed: () => Navigator.pop(dialog), icon: const Icon(Icons.close, color: Colors.white))),
              ],
            ),
          ),
        ),
      );

  Future<void> _askMore(BrideItem it) async {
    final note = await _ask('عاوزة غيرهم في ${it.name}؟', 'قوليلنا إيه اللي مش عاجبك أو عاوزة إيه بالظبط', 'ابعتي');
    if (note != null) await _do((repo) => repo.brideMore(widget.token, it.id, note), done: 'تمام، هنجهّزلك اختيارات تانية');
  }

  Future<String?> _ask(String title, String hint, String action) {
    final c = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(title),
        content: TextField(controller: c, autofocus: true, minLines: 1, maxLines: 4, maxLength: 300, decoration: InputDecoration(hintText: hint, counterText: '')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => Navigator.pop(dialog, c.text.trim()), child: Text(action)),
        ],
      ),
    );
  }

  Future<void> _addItem() async {
    final name = await _ask('ضيفي حاجة', 'اسم الحاجة', 'ضيفي');
    if (name != null && name.length > 1) await _do((repo) => repo.brideAddItem(widget.token, {'name': name, 'qty': 1, 'group': 'other'}), done: 'اتضافت لقايمتك');
  }

  Future<void> _edit(BrideItem it) async {
    var qty = it.qty;
    final action = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Colors.white,
      builder: (sheet) => StatefulBuilder(
        builder: (context, setSheet) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(it.name, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy))),
                    QtyStepper(value: qty, onChanged: (v) => setSheet(() => qty = v)),
                  ],
                ),
                const SizedBox(height: 18),
                FilledButton(onPressed: () => Navigator.pop(sheet, 'save'), child: const Text('حفظ العدد')),
                TextButton.icon(onPressed: () => Navigator.pop(sheet, 'remove'), icon: const Icon(Icons.delete_outline, color: kSale), label: const Text('شيليها من القايمة', style: TextStyle(color: kSale))),
              ],
            ),
          ),
        ),
      ),
    );
    if (action == 'save' && qty != it.qty) await _do((repo) => repo.brideEditItem(widget.token, it.id, {'qty': qty}));
    if (action == 'remove') await _do((repo) => repo.brideRemoveItem(widget.token, it.id));
  }

  Future<void> _review(BrideRequest r) async {
    final picked = [
      for (final it in r.items)
        for (final o in it.options)
          if (o.picked > 0) (it, o),
    ];
    final left = r.items.length - r.chosen;
    final yes = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      builder: (sheet) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.85),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 18, 20, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('راجعي اختياراتك', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 8),
                Flexible(
                  child: ListView(
                    shrinkWrap: true,
                    children: [
                      for (final (it, o) in picked)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: ClipRRect(borderRadius: BorderRadius.circular(8), child: SizedBox(width: 44, height: 54, child: NetImage(url: o.images.isEmpty ? '' : _photo(o.images.first)))),
                          title: Text(o.title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                          subtitle: Text('${it.name} · ${o.picked} × ${formatEgp(o.price)}'),
                          trailing: Text(formatEgp(o.picked * o.price), style: const TextStyle(fontWeight: FontWeight.w800)),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                _BudgetBar(r),
                const SizedBox(height: 8),
                if (left > 0) Text('لسه $left حاجة من قايمتك من غير اختيار. تقدري تأكدي دلوقتي ونكمّلهم بعدين.', style: const TextStyle(color: kOrangeInk, fontSize: 13)),
                const Text('مفيش دفع دلوقتي. هنكلمك نتفق على الدفع والتسليم.', style: TextStyle(color: kMuted, fontSize: 12.5)),
                const SizedBox(height: 12),
                FilledButton(onPressed: () => Navigator.pop(sheet, true), child: const Text('أكّدي الاختيارات')),
              ],
            ),
          ),
        ),
      ),
    );
    if (yes == true) await _do((repo) => repo.brideConfirm(widget.token), done: 'تمام، وصلتنا اختياراتك');
  }

  Future<void> _send() async {
    final text = _message.text.trim();
    if (text.isNotEmpty && await _do((repo) => repo.brideMessage(widget.token, text))) _message.clear();
  }

  @override
  Widget build(BuildContext context) {
    final r = _r;
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(
        title: const Text('جهازك'),
        actions: [
          if (r != null) IconButton(tooltip: 'شاركيها مع حد', onPressed: () => Share.share('شوفي معايا اختيارات جهازي:\n${AppConfig.apiBase}/bride/${r.token}'), icon: const Icon(Icons.ios_share, size: 21)),
        ],
      ),
      body: r == null
          ? (_error == null ? const LoadingView() : ErrorView(message: errorText(_error), onRetry: _load))
          : RefreshIndicator(onRefresh: _load, child: _content(r)),
      bottomNavigationBar: r == null || r.status != 'ready' || r.total == 0
          ? null
          : Material(
              color: Colors.white,
              elevation: 12,
              child: SafeArea(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                  child: Row(
                    children: [
                      Expanded(child: _BudgetBar(r)),
                      const SizedBox(width: 14),
                      FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 48)), onPressed: _busy ? null : () => _review(r), child: Text('أكّدي (${r.chosen})')),
                    ],
                  ),
                ),
              ),
            ),
    );
  }

  Widget _content(BrideRequest r) {
    final todo = r.items.where((i) => i.options.isNotEmpty && i.picked == 0).length;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
      children: [
        if (widget.fresh && r.status == 'new')
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: const Color(0xFFE2F6EC), borderRadius: BorderRadius.circular(18)),
            child: Text('ألف مبروك يا ${r.firstName}! وصلنا طلبك. هنجهّزلك الاختيارات وهتلاقيها هنا بالصور والأسعار، وهيوصلك إشعار.', style: const TextStyle(color: kOk, height: 1.6, fontWeight: FontWeight.w600)),
          ),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text([r.number, if (r.weddingDate.isNotEmpty) 'الفرح ${brideMonth(r.weddingDate)}'].join(' · '), style: const TextStyle(color: kMuted, fontSize: 12.5)),
              const SizedBox(height: 2),
              Text('جهاز ${r.firstName}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: kNavy)),
              Text(brideStatusForHer[r.status] ?? r.status, style: TextStyle(color: r.status == 'cancelled' ? kSale : kOrangeInk, fontWeight: FontWeight.w700)),
              const SizedBox(height: 14),
              _BudgetBar(r, big: true),
              if (r.deposit > 0 && !r.open) Padding(padding: const EdgeInsets.only(top: 8), child: Text('العربون: ${formatEgp(r.deposit)}')),
              if (r.status == 'buying') Padding(padding: const EdgeInsets.only(top: 8), child: Text('جهز ${r.bought} من ${r.chosen}', style: const TextStyle(color: kOk, fontWeight: FontWeight.w700))),
            ],
          ),
        ),
        if (r.open && todo > 0) ...[
          const SizedBox(height: 12),
          Align(alignment: AlignmentDirectional.centerStart, child: FilterChip(label: Text('مستنية اختيارك ($todo)'), selected: _todoOnly, onSelected: (v) => setState(() => _todoOnly = v))),
        ],
        for (final g in r.grouped) ..._group(r, g.key, g.value, todo),
        if (r.open)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: OutlinedButton.icon(style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: _busy ? null : _addItem, icon: const Icon(Icons.add), label: const Text('ضيفي حاجة تانية')),
          ),
        const SizedBox(height: 18),
        const Text('كلّمينا', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 8),
        for (final m in r.messages)
          Align(
            alignment: m['who'] == 'customer' ? AlignmentDirectional.centerStart : AlignmentDirectional.centerEnd,
            child: Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.75),
              decoration: BoxDecoration(color: m['who'] == 'customer' ? kNavy : Colors.white, borderRadius: BorderRadius.circular(16)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if ('${m['image'] ?? ''}'.isNotEmpty) ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 200, height: 160, child: NetImage(url: _photo('${m['image']}')))),
                  if ('${m['body'] ?? ''}'.isNotEmpty) Text('${m['body']}', style: TextStyle(color: m['who'] == 'customer' ? Colors.white : kNavy, height: 1.5)),
                ],
              ),
            ),
          ),
        Row(
          children: [
            Expanded(child: TextField(controller: _message, minLines: 1, maxLines: 4, decoration: const InputDecoration(hintText: 'اكتبي رسالتك'))),
            const SizedBox(width: 8),
            IconButton.filled(tooltip: 'ابعتي', onPressed: _busy ? null : _send, icon: const Icon(Icons.send)),
          ],
        ),
      ],
    );
  }

  List<Widget> _group(BrideRequest r, String key, List<BrideItem> all, int todo) {
    final items = [...all.where((i) => i.options.isNotEmpty), ...all.where((i) => i.options.isEmpty)].where((i) => !_todoOnly || todo == 0 || (i.options.isNotEmpty && i.picked == 0)).toList();
    if (items.isEmpty) return const [];
    return [
      Padding(padding: const EdgeInsets.only(top: 18, bottom: 8), child: Text(brideGroups[key] ?? '', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy))),
      for (final it in items) _item(r, it),
    ];
  }

  Widget _item(BrideRequest r, BrideItem it) {
    // once confirmed she sees what she picked, not what she left
    final options = r.open ? it.options : it.options.where((o) => o.picked > 0).toList();
    final state = it.bought
        ? 'جهزت'
        : it.picked > 0
            ? 'اخترتي ${it.picked} من ${it.qty}'
            : it.options.isEmpty && r.open
                ? 'بنجهّزها'
                : '';
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(vertical: 10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsetsDirectional.only(start: 14, end: 4),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${it.name} × ${it.qty}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15)),
                      if (it.note.isNotEmpty) Text(it.note, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    ],
                  ),
                ),
                if (state.isNotEmpty)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                    decoration: BoxDecoration(color: it.bought || it.picked >= it.qty ? const Color(0xFFE2F6EC) : kSurface, borderRadius: BorderRadius.circular(20)),
                    child: Text(state, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: it.bought || it.picked >= it.qty ? kOk : kMuted)),
                  ),
                if (r.open) IconButton(tooltip: 'عدّلي', onPressed: _busy ? null : () => _edit(it), icon: const Icon(Icons.edit_outlined, size: 19, color: kMuted)) else const SizedBox(width: 10),
              ],
            ),
          ),
          if (options.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 14),
                child: IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [for (final o in options) Padding(padding: const EdgeInsetsDirectional.only(end: 10), child: _option(r, it, o))],
                  ),
                ),
              ),
            ),
          if (r.open && it.options.isNotEmpty)
            it.moreNote.isNotEmpty
                ? const Padding(padding: EdgeInsets.fromLTRB(14, 10, 14, 4), child: Text('بنجهّزلك غيرهم', style: TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 13)))
                : TextButton.icon(onPressed: _busy ? null : () => _askMore(it), icon: const Icon(Icons.refresh, size: 18), label: const Text('مش عاجبني، عاوزة غيرهم')),
        ],
      ),
    );
  }

  Widget _option(BrideRequest r, BrideItem it, BrideOption o) {
    final on = o.picked > 0;
    final left = it.qty - it.picked;
    return Container(
      width: 164,
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), border: Border.all(color: on ? kOrange : kLine, width: on ? 2 : 1)),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GestureDetector(
            onTap: o.images.isEmpty ? null : () => _zoom(o),
            child: SizedBox(
              width: 164,
              height: 196,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  NetImage(url: o.images.isEmpty ? '' : _photo(o.images.first)),
                  if (o.images.length > 1) PositionedDirectional(bottom: 6, end: 6, child: _Tag('${o.images.length} صور', Colors.black54)),
                  if (on) const PositionedDirectional(top: 6, start: 6, child: _Tag('اخترتيه', kOrangeInk)),
                ],
              ),
            ),
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(o.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5, color: kNavy)),
                  if (o.note.isNotEmpty) Text(o.note, maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12, height: 1.4)),
                  const Spacer(),
                  const SizedBox(height: 6),
                  Text(formatEgp(o.price), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5, color: kNavy)),
                  if (it.qty > 1) Text('الـ${on ? o.picked : it.qty} بـ ${formatEgp(o.price * (on ? o.picked : it.qty))}', style: const TextStyle(color: kMuted, fontSize: 11.5)),
                  const SizedBox(height: 8),
                  if (!r.open)
                    Text('العدد: ${o.picked}', style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700))
                  else if (on)
                    QtyStepper(value: o.picked, min: 0, onChanged: _busy ? null : (v) => _do((repo) => repo.bridePick(widget.token, o.id, v)))
                  else
                    FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(42)), onPressed: _busy ? null : () => _do((repo) => repo.bridePick(widget.token, o.id, left > 0 ? left : 1)), child: const Text('اختاري')),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag(this.text, this.color);

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(20)),
      child: Text(text, style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w700)),
    );
  }
}

/// Her picks against her budget. Going over is said calmly: she decides.
class _BudgetBar extends StatelessWidget {
  const _BudgetBar(this.r, {this.big = false});

  final BrideRequest r;
  final bool big;

  @override
  Widget build(BuildContext context) {
    final over = r.total - r.budget;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Wrap(
          spacing: 10,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(formatEgp(r.total), style: TextStyle(fontSize: big ? 24 : 17, fontWeight: FontWeight.w800, color: kNavy)),
            if (r.budget > 0) Text(over > 0 ? 'زيادة ${formatEgp(over)} عن ميزانيتك' : 'فاضل ${formatEgp(-over)}', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: over > 0 ? kSale : kOk)),
          ],
        ),
        if (r.budget > 0) ...[
          const SizedBox(height: 6),
          ClipRRect(borderRadius: BorderRadius.circular(8), child: LinearProgressIndicator(value: (r.total / r.budget).clamp(0, 1).toDouble(), minHeight: 7, backgroundColor: kSurface, color: over > 0 ? kSale : kOrange)),
          if (big) Padding(padding: const EdgeInsets.only(top: 6), child: Text('ميزانيتك ${formatEgp(r.budget)}', style: const TextStyle(color: kMuted, fontSize: 12.5))),
        ],
      ],
    );
  }
}
