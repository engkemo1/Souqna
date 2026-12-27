import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../api/api_client.dart';
import '../../config/contact.dart';
import '../../data/repository.dart';
import '../../state/session.dart';
import '../../theme.dart';
import '../../util/store_join.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();

/// What a shop sees until the Twist team approves it: where its request stands, the details (to complete or fix), and WhatsApp.
/// Nothing can be added from here; the server refuses it too. The shop area opens by itself once the request is approved.
class OwnerWaitingScreen extends StatefulWidget {
  const OwnerWaitingScreen({super.key});

  @override
  State<OwnerWaitingScreen> createState() => _OwnerWaitingScreenState();
}

class _OwnerWaitingScreenState extends State<OwnerWaitingScreen> with WidgetsBindingObserver {
  late final SessionState _session = context.read<SessionState>();
  Map<String, dynamic>? _data;
  String? _error;
  bool _edit = false;
  bool _checking = false;
  Timer? _timer;
  String _seen = '';

  String get _stamp => '${_session.storeStatus}|${_session.reviewNote ?? ''}';

  @override
  void initState() {
    super.initState();
    _seen = _stamp;
    WidgetsBinding.instance.addObserver(this);
    _session.addListener(_onSession);
    _timer = Timer.periodic(const Duration(seconds: 30), (_) => _session.refreshStatus());
    _load();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _session.removeListener(_onSession);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _session.refreshStatus();
  }

  /// The team answered while this screen was open.
  void _onSession() {
    if (_stamp == _seen) return;
    _seen = _stamp;
    if (_session.waiting) _load();
  }

  Future<void> _load() async {
    try {
      final d = await context.read<Repository>().ownerApplication();
      if (!mounted) return;
      setState(() {
        _data = d;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    }
  }

  Future<void> _refresh() async {
    await _session.refreshStatus();
    if (mounted && _session.waiting) await _load();
  }

  Future<void> _check() async {
    setState(() => _checking = true);
    final before = _session.storeStatus;
    await _refresh();
    if (!mounted) return;
    setState(() => _checking = false);
    if (_session.storeStatus == before) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(before == 'rejected' ? 'الطلب لسه محتاج تعديل. عدّل البيانات وابعته تاني.' : 'لسه بنراجع الطلب. الشاشة دي هتفتح محلك لوحدها أول ما نوافق.')));
    }
  }

  Future<void> _saved(Map<String, dynamic> d) async {
    final again = _session.storeStatus == 'rejected';
    setState(() {
      _data = d;
      _edit = false;
    });
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(again ? 'طلبك اتبعت تاني. هنراجعه ونبلغك.' : 'البيانات اتحفظت')));
    await _session.refreshStatus();
  }

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    final rejected = session.storeStatus == 'rejected';
    final d = _data;
    final name = _t(d?['storeName']).isNotEmpty ? _t(d?['storeName']) : (session.store?.name.pick() ?? '');
    final canEdit = session.staffPerm == null;
    final thin = d != null && (_t(d['kind']).isEmpty || _t(d['address']).isEmpty);
    final form = canEdit && (rejected || _edit);
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(
        title: name.isEmpty ? 'طلب محلك' : name,
        subtitle: 'طلب الانضمام',
        actions: [IconButton(tooltip: 'تسجيل الخروج', onPressed: () => _session.logout(), icon: const Icon(Icons.logout_rounded, size: 20, color: Colors.white))],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              children: [
                _Box(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(rejected ? 'طلبك محتاج تعديل بسيط' : 'طلبك وصلنا وبنراجعه', style: const TextStyle(color: kNavy, fontSize: 22, fontWeight: FontWeight.w900, height: 1.3)),
                      const SizedBox(height: 6),
                      Text(
                        rejected ? 'عدّل المطلوب وابعت الطلب تاني، وهنراجعه من جديد.' : 'هنرد عليك خلال ساعات، وهيوصلك إشعار على الموبايل ده. أول ما نوافق تقدر تضيف منتجاتك.',
                        style: const TextStyle(color: kMuted, height: 1.6),
                      ),
                      if (rejected && (session.reviewNote ?? '').isNotEmpty) ...[
                        const SizedBox(height: 12),
                        _Note('رد فريق تويست: ${session.reviewNote}', color: kSale, back: const Color(0xFFFDECEC)),
                      ],
                      const SizedBox(height: 20),
                      _Steps(rejected: rejected),
                      if (!rejected && agoText(d?['appliedAt']).isNotEmpty) ...[
                        const SizedBox(height: 14),
                        Text('اتبعت ${agoText(d?['appliedAt'])}', textAlign: TextAlign.center, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                      ],
                      const SizedBox(height: 16),
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46), padding: const EdgeInsets.symmetric(horizontal: 8)),
                              onPressed: _checking ? null : _check,
                              icon: _checking ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(LucideIcons.refreshCw, size: 17),
                              label: const Text('شوف الحالة'),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46), padding: const EdgeInsets.symmetric(horizontal: 8)),
                              onPressed: () => launchUrl(Uri.parse(Contact.whatsappLink('أهلاً Twist، بخصوص طلب محل «$name» (${_t(d?['phone'])}).')), mode: LaunchMode.externalApplication),
                              icon: const Icon(LucideIcons.messageCircle, size: 17),
                              label: const Text('كلّمنا واتساب'),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                _Box(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          const Expanded(child: Text('بيانات الطلب', style: TextStyle(color: kNavy, fontSize: 17, fontWeight: FontWeight.w800))),
                          if (d != null && canEdit && !form)
                            TextButton.icon(onPressed: () => setState(() => _edit = true), icon: const Icon(LucideIcons.pencil, size: 16), label: Text(thin ? 'كمّلها' : 'عدّلها')),
                        ],
                      ),
                      const SizedBox(height: 8),
                      if (d == null && _error != null)
                        ErrorView(message: _error!, onRetry: _load)
                      else if (d == null)
                        const SizedBox(height: 180, child: LoadingView())
                      else if (form)
                        _RequestForm(key: ValueKey('${d['status']}-${d['times']}'), d: d, rejected: rejected, onSaved: _saved, onCancel: rejected ? null : () => setState(() => _edit = false))
                      else ...[
                        if (thin && canEdit) const _Note('كمّل نوع البضاعة والعنوان عشان نوافق أسرع.', color: Color(0xFF9A3412), back: Color(0xFFFFF1E6)),
                        for (final (k, v) in [
                          ('صاحب المحل', _t(d['owner'])),
                          ('الموبايل', _t(d['phone'])),
                          ('بيبيع', _t(d['kind'])),
                          ('المدينة', joinCityName(_t(d['city']))),
                          ('العنوان', _t(d['address'])),
                          ('انستجرام أو فيسبوك', _t(d['instagram'])),
                          ('ملاحظة', _t(d['note'])),
                        ])
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 9),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(k, style: const TextStyle(color: kMuted, fontSize: 13.5)),
                                const SizedBox(width: 16),
                                Expanded(child: Text(v.isEmpty ? 'لسه مش مكتوب' : v, textAlign: TextAlign.end, style: TextStyle(color: v.isEmpty ? kMuted : kNavy, fontSize: 13.5, fontWeight: FontWeight.w700))),
                              ],
                            ),
                          ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Box extends StatelessWidget {
  const _Box({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(kRadius), border: Border.all(color: kLine)),
        child: child,
      );
}

class _Note extends StatelessWidget {
  const _Note(this.text, {required this.color, required this.back});
  final String text;
  final Color color;
  final Color back;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 6),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        decoration: BoxDecoration(color: back, borderRadius: BorderRadius.circular(kRadiusSm)),
        child: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w700, fontSize: 13.5, height: 1.5)),
      );
}

class _Steps extends StatelessWidget {
  const _Steps({required this.rejected});
  final bool rejected;

  @override
  Widget build(BuildContext context) {
    Widget dot(IconData icon, Color back, Color ink) => CircleAvatar(radius: 18, backgroundColor: back, child: Icon(icon, size: 17, color: ink));
    Widget line(Color c) => Expanded(child: Container(height: 2, margin: const EdgeInsets.only(top: 17), color: c));
    Widget step(Widget d, String label, {bool dim = false}) => SizedBox(
          width: 78,
          child: Column(children: [d, const SizedBox(height: 6), Text(label, textAlign: TextAlign.center, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: dim ? kMuted : kNavy))]),
        );
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        step(dot(LucideIcons.check, kOk, Colors.white), 'الطلب وصلنا'),
        line(kOk),
        step(rejected ? dot(Icons.warning_amber_rounded, kSale, Colors.white) : dot(Icons.schedule_rounded, kOrange, Colors.white), rejected ? 'محتاج تعديل' : 'بنراجعه'),
        line(kLine),
        step(dot(LucideIcons.store, kSurface, kMuted), 'محلك يتفعّل', dim: true),
      ],
    );
  }
}

class _RequestForm extends StatefulWidget {
  const _RequestForm({super.key, required this.d, required this.rejected, required this.onSaved, this.onCancel});
  final Map<String, dynamic> d;
  final bool rejected;
  final Future<void> Function(Map<String, dynamic>) onSaved;
  final VoidCallback? onCancel;

  @override
  State<_RequestForm> createState() => _RequestFormState();
}

class _RequestFormState extends State<_RequestForm> {
  late final _name = TextEditingController(text: _t(widget.d['storeName']));
  late final _address = TextEditingController(text: _t(widget.d['address']));
  late final _page = TextEditingController(text: _t(widget.d['instagram']));
  late final _note = TextEditingController(text: _t(widget.d['note']));
  late String _kind = _t(widget.d['kind']);
  late String _city = _t(widget.d['city']);
  bool _busy = false;
  String? _nameError;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _address.dispose();
    _page.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    if (_name.text.trim().length < 2) {
      setState(() => _nameError = 'اكتب اسم المحل');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
      _nameError = null;
    });
    try {
      final d = await context.read<Repository>().sendOwnerApplication({
        'store_name': _name.text.trim(),
        'kind': _kind,
        'city': _city,
        'address': _address.text.trim(),
        'instagram': _page.text.trim(),
        'note': _note.text.trim(),
      });
      if (!mounted) return;
      setState(() => _busy = false);
      await widget.onSaved(d);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        if (e is ApiException && _t(e.fields?['store_name']) == 'name_taken') {
          _nameError = 'فيه محل بنفس الاسم ده. غيّر الاسم شوية.';
        } else {
          _error = errorText(e);
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final cities = {...joinCities, if (_city.isNotEmpty && !joinCities.containsKey(_city)) _city: _city};
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextField(controller: _name, maxLength: 60, decoration: InputDecoration(labelText: 'اسم المحل', errorText: _nameError, counterText: '')),
        const SizedBox(height: 14),
        const Text('بتبيع إيه؟', style: TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final k in joinKinds)
              ChoiceChip(label: Text(k), selected: _kind == k, selectedColor: kOrange.withValues(alpha: 0.18), onSelected: (_) => setState(() => _kind = _kind == k ? '' : k)),
          ],
        ),
        const SizedBox(height: 14),
        DropdownButtonFormField<String>(
          initialValue: _city.isEmpty ? null : _city,
          decoration: const InputDecoration(labelText: 'المدينة'),
          items: [for (final c in cities.entries) DropdownMenuItem(value: c.key, child: Text(c.value))],
          onChanged: (v) => setState(() => _city = v ?? _city),
        ),
        const SizedBox(height: 14),
        TextField(controller: _address, maxLength: 200, decoration: const InputDecoration(labelText: 'العنوان', helperText: 'الشارع وأقرب علامة', counterText: '')),
        const SizedBox(height: 14),
        TextField(controller: _page, maxLength: 120, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'انستجرام أو فيسبوك المحل', counterText: '')),
        const SizedBox(height: 14),
        TextField(controller: _note, maxLength: 400, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'حاجة تحب نعرفها؟', hintText: 'عندك كام قطعة تقريبًا، ومواعيد المحل', counterText: '')),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
        const SizedBox(height: 18),
        Row(
          children: [
            Expanded(
              child: FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 50)),
                onPressed: _busy ? null : _save,
                child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : Text(widget.rejected ? 'ابعت الطلب تاني' : 'احفظ البيانات'),
              ),
            ),
            if (widget.onCancel != null) TextButton(onPressed: _busy ? null : widget.onCancel, child: const Text('إلغاء')),
          ],
        ),
      ],
    );
  }
}
