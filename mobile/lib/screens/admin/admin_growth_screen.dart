import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

class _F {
  const _F(this.key, this.label, {this.suffix, this.hint, this.options});
  final String key;
  final String label;
  final String? suffix;
  final String? hint;
  final List<(String, String)>? options;
}

/// Growth tools: invite a friend, Twist cashback, hour deal, win-back, friends' room, plus search by photo.
/// Every tool starts OFF; each shows what it has really cost and its worst case.
class AdminGrowthScreen extends StatefulWidget {
  const AdminGrowthScreen({super.key});

  @override
  State<AdminGrowthScreen> createState() => _AdminGrowthScreenState();
}

class _AdminGrowthScreenState extends State<AdminGrowthScreen> {
  Map<String, dynamic>? _d;
  Map<String, dynamic> _visual = {};
  List<Map<String, dynamic>> _invites = [];
  Object? _error;
  String _tab = 'referral';
  bool _busy = false;

  AdminRepository get _repo => context.read<AdminRepository>();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await _repo.growthTools();
      Map<String, dynamic> v = {};
      List<Map<String, dynamic>> inv = [];
      try {
        v = await _repo.visualSearchStatus();
      } catch (_) {}
      try {
        inv = await _repo.growthInvites();
      } catch (_) {}
      if (!mounted) return;
      setState(() {
        _d = d;
        _visual = v;
        _invites = inv;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _run(Future<Map<String, dynamic>?> Function() f, {String? ok}) async {
    setState(() => _busy = true);
    try {
      final r = await f();
      if (r != null && mounted) setState(() => _d = {...?_d, ...r});
      if (ok != null) _toast(ok);
    } catch (e) {
      _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  static const _tabs = [('referral', 'ادعُ صاحبك'), ('cashback', 'رصيد تويست'), ('hourDeal', 'عرض الساعة'), ('dormant', 'وحشتنا'), ('rooms', 'غرفة الصحاب'), ('visual', 'بحث بالصورة')];

  @override
  Widget build(BuildContext context) {
    final d = _d;
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'أدوات النمو', subtitle: 'كلها مقفولة لحد ما تشغّلها'),
      body: d == null
          ? (_error != null ? ErrorView(message: errorText(_error), onRetry: _load) : const LoadingView())
          : RefreshIndicator(onRefresh: _load, child: _body(d)),
    );
  }

  Widget _body(Map<String, dynamic> d) {
    final cfg = _m(d['cfg']);
    final stats = _m(d['stats']);
    final ex = _m(d['exposure']);
    bool on(String k) => k == 'visual' ? _visual['enabled'] == true : _m(cfg[k])['on'] == true;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(14, 10, 14, 40),
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(children: [
            for (final t in _tabs)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 8),
                child: ChoiceChip(
                  avatar: Icon(Icons.circle, size: 10, color: on(t.$1) ? kOk : kMuted.withValues(alpha: .4)),
                  label: Text(t.$2),
                  selected: _tab == t.$1,
                  onSelected: (_) => setState(() => _tab = t.$1),
                ),
              ),
          ]),
        ),
        const SizedBox(height: 12),
        if (_tab == 'referral') ...[
          _tool(
            id: 'referral',
            icon: Icons.group_add_outlined,
            title: 'ادعُ صاحبك',
            desc: 'العميل بياخد رابط يبعته لصحابه، وبياخد كوبون لما صاحبه (عميل جديد) يستلم أول طلب فعلًا. مفيش مكافأة على طلب اتلغى.',
            how: 'الداعي بيتكافأ بعد تسليم طلب صاحبه بس. الكوبونات خصم من عمولتك والمحل بياخد حقه كامل، وفيه حد أقصى للدعوات لكل داعي، وتقدر تلغي أي دعوة مشكوك فيها قبل ما تتكافأ.',
            cfg: _m(cfg['referral']),
            stats: {for (final k in ['minted', 'used', 'cost', 'open']) k: _n(_m(stats['referral_invitee'])[k]) + _n(_m(stats['referral_inviter'])[k]) + _n(_m(stats['referral_milestone'])[k])},
            fields: const [
              _F('inviteeValue', 'خصم الصاحب الجديد (صفر = مفيش)', suffix: 'ج.م'),
              _F('inviteeMin', 'أقل طلب للصاحب عشان الداعي يتكافأ', suffix: 'ج.م'),
              _F('inviterValue', 'مكافأة الداعي عن كل دعوة', suffix: 'ج.م'),
              _F('inviterMin', 'أقل طلب لمكافأة الداعي', suffix: 'ج.م'),
              _F('days', 'صلاحية الكوبون', suffix: 'يوم'),
              _F('milestoneCount', 'مكافأة إضافية كل كام دعوة (صفر = مقفولة)', suffix: 'دعوة'),
              _F('milestoneValue', 'قيمة المكافأة الإضافية', suffix: 'ج.م'),
              _F('maxPerInviter', 'أقصى مكافآت للداعي الواحد', hint: 'بيحميك من الاحتيال'),
            ],
            worst: 'كل دعوة ناجحة بتكلّفك ${formatEgp(_n(ex['referralPerSuccess']))}، وكل داعي لحد ${_n(_m(cfg['referral'])['maxPerInviter']).toInt()} دعوة ناجحة.',
          ),
          _funnel(_m(d['referral'])),
          _invitesBox(),
        ],
        if (_tab == 'cashback')
          _tool(
            id: 'cashback',
            icon: Icons.account_balance_wallet_outlined,
            title: 'رصيد تويست (كاش باك)',
            desc: 'بعد ما العميل يستلم طلبه، بياخد كوبون بنسبة من قيمة الطلب يستخدمه في الطلب الجاي. بيشتغل على الطلبات من لحظة التشغيل بس.',
            how: 'الرصيد خصم من عمولتك وله سقف وصلاحية ولمرة واحدة. الطلب اللي اتخصم عليه كوبون مبياخدش رصيد.',
            cfg: _m(cfg['cashback']),
            stats: _m(stats['cashback']),
            fields: const [_F('pct', 'نسبة الرصيد', suffix: '٪ من الطلب'), _F('cap', 'أقصى رصيد للطلب', suffix: 'ج.م'), _F('min', 'أقل طلب يستحق رصيد', suffix: 'ج.م'), _F('days', 'صلاحية الرصيد', suffix: 'يوم')],
            worst: 'الرصيد على الطلب الواحد مش هيعدّي ${formatEgp(_n(ex['cashbackPerOrderMax']))}.',
          ),
        if (_tab == 'hourDeal') _hourDeal(cfg, stats, ex, d),
        if (_tab == 'dormant')
          _tool(
            id: 'dormant',
            icon: Icons.favorite_outline_rounded,
            title: 'وحشتنا (العملاء اللي اختفوا)',
            desc: 'العميل اللي ما طلبش من 90 يوم (أو المدة اللي تحددها) بيوصله إشعار في حسابه بكوبون يرجّعه. مرة واحدة في الفترة وبحد يومي.',
            how: 'بيشتغل لوحده كل نص ساعة. التكلفة الفعلية بس للي يرجع ويطلب.',
            cfg: _m(cfg['dormant']),
            stats: _m(stats['dormant']),
            fields: const [_F('days', 'ما طلبش من', suffix: 'يوم'), _F('value', 'قيمة الكوبون', suffix: 'ج.م'), _F('min', 'أقل طلب', suffix: 'ج.م'), _F('validDays', 'صلاحية الكوبون', suffix: 'يوم'), _F('perDay', 'أقصى عدد في اليوم')],
            worst: 'أقصى كوبونات بتتوزع في اليوم ${_n(_m(cfg['dormant'])['perDay']).toInt()} بقيمة ${formatEgp(_n(ex['dormantPerDayMax']))}.',
            extra: _m(cfg['dormant'])['on'] == true
                ? OutlinedButton.icon(
                    onPressed: _busy
                        ? null
                        : () async {
                            setState(() => _busy = true);
                            try {
                              final n = await _repo.runDormantNow();
                              _toast('اتبعت لـ$n عميل');
                              await _load();
                            } catch (e) {
                              _toast(errorText(e));
                            } finally {
                              if (mounted) setState(() => _busy = false);
                            }
                          },
                    icon: const Icon(Icons.send_rounded, size: 18),
                    label: const Text('ابعت دلوقتي'),
                  )
                : null,
          ),
        if (_tab == 'rooms')
          _tool(
            id: 'rooms',
            icon: Icons.groups_outlined,
            title: 'غرفة الصحاب',
            desc: 'العملاء بيجمّعوا صحابهم في نفس المنطقة والشحن بينزل لكل واحد. بتجيبلك عملاء جداد من غير إعلان.',
            how: 'غرفة بعضو واحد مبتكلفش حاجة. الكوبونات بتتوزع لما الغرفة تقفل بعضوين أو أكتر.',
            cfg: _m(cfg['rooms']),
            stats: _m(stats['room']),
            fields: const [
              _F('hours', 'مدة الغرفة', suffix: 'ساعة'),
              _F('max', 'أقصى عدد أعضاء'),
              _F('off2', 'خصم لو دخلوا 2', suffix: 'ج.م'),
              _F('off3', 'خصم لو دخلوا 3', suffix: 'ج.م'),
              _F('off4', 'خصم لو دخلوا 4 فأكتر', suffix: 'ج.م'),
              _F('hostBonus', 'مكافأة صاحب الغرفة', suffix: 'ج.م'),
              _F('min', 'أقل طلب للكوبون', suffix: 'ج.م'),
              _F('days', 'صلاحية الكوبون', suffix: 'يوم'),
              _F('cooldownDays', 'فترة الانتظار بعد المكافأة', suffix: 'يوم'),
            ],
            worst: 'الغرفة الكاملة (${_n(_m(cfg['rooms'])['max']).toInt()} أعضاء) بتكلّف لحد ${formatEgp(_n(ex['roomMax']))}.',
          ),
        if (_tab == 'visual') _visualCard(),
        const SizedBox(height: 8),
        const Text('لو قفلت أي أداة، الكوبونات اللي اتوزعت بتفضل شغالة لحد ما تنتهي.', style: TextStyle(color: kMuted, fontSize: 12)),
      ],
    );
  }

  Widget _visualCard() {
    final on = _visual['enabled'] == true;
    return Container(
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: on ? kOk : kLine)),
      child: SwitchListTile(
        value: on,
        activeThumbColor: kOrange,
        contentPadding: const EdgeInsets.fromLTRB(16, 8, 10, 8),
        title: const Text('البحث بالصورة', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
        subtitle: Padding(padding: const EdgeInsets.only(top: 4), child: Text(on ? 'شغّال: العميل يصوّر ويلاقي منتجات شبهها.' : 'موقوف دلوقتي.', style: const TextStyle(height: 1.5))),
        onChanged: (v) async {
          try {
            await _repo.setVisualSearch(v);
            await _load();
          } catch (e) {
            _toast(errorText(e));
          }
        },
      ),
    );
  }

  Widget _hourDeal(Map<String, dynamic> cfg, Map<String, dynamic> stats, Map<String, dynamic> ex, Map<String, dynamic> d) {
    final hc = _m(cfg['hourDeal']);
    final deal = d['hourDeal'] is Map ? _m(d['hourDeal']) : null;
    final pct = hc['type'] != 'fixed';
    final endsAt = deal == null ? null : DateTime.fromMillisecondsSinceEpoch(_n(deal['endsAt']).toInt());
    final left = endsAt == null ? 0 : endsAt.difference(DateTime.now()).inMinutes.clamp(0, 9999);
    return _tool(
      id: 'hourDeal',
      icon: Icons.bolt_rounded,
      title: 'عرض الساعة',
      desc: 'إنت بتبدأ عرض بخصم محدود لمدة قصيرة وبيظهر للعملاء شريط بعدّاد تنازلي. بيقف لوحده لما الوقت أو الاستخدامات تخلص.',
      how: 'عدد الاستخدامات هو اللي بيحدد أقصى تكلفة، وكل عميل يستخدمه مرة واحدة، وبيبدأ بس لما تدوس إنت.',
      cfg: hc,
      stats: _m(stats['hour_deal']),
      fields: [
        const _F('type', 'نوع الخصم', options: [('percentage', 'نسبة %'), ('fixed', 'مبلغ ثابت')]),
        _F('value', pct ? 'النسبة %' : 'قيمة الخصم', suffix: pct ? '٪' : 'ج.م'),
        if (pct) const _F('max_discount', 'أقصى خصم للطلب', suffix: 'ج.م'),
        const _F('min_subtotal', 'أقل طلب', suffix: 'ج.م'),
        const _F('minutes', 'مدة العرض', suffix: 'دقيقة'),
        const _F('maxUses', 'أقصى عدد استخدامات', hint: 'بيحدد أقصى تكلفة'),
      ],
      worst: 'أقصى تكلفة للعرض الواحد ${formatEgp(_n(ex['hourDealMax']))} (عدد الاستخدامات × أقصى خصم).',
      extra: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(14)),
        child: deal != null
            ? Row(children: [
                const Icon(Icons.timer_outlined, color: kOrange),
                const SizedBox(width: 8),
                Expanded(child: Text('عرض شغّال بالكود ${deal['code']}\nفاضل $left دقيقة${deal['left'] != null ? ' · فاضل ${_n(deal['left']).toInt()} استخدام' : ''}', style: const TextStyle(height: 1.5, fontSize: 13))),
                FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44), backgroundColor: kSale), onPressed: _busy ? null : () => _run(() => _repo.stopHourDeal(), ok: 'اتوقف العرض'), child: const Text('وقّف')),
              ])
            : Row(children: [
                const Expanded(child: Text('مفيش عرض شغّال دلوقتي.', style: TextStyle(color: kMuted, fontSize: 13))),
                FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: _busy || hc['on'] != true ? null : () => _run(() => _repo.startHourDeal(), ok: 'العرض بدأ'), child: const Text('ابدأ عرض الساعة')),
              ]),
      ),
    );
  }

  Widget _funnel(Map<String, dynamic> r) {
    if (r.isEmpty) return const SizedBox.shrink();
    String pct(num a, num b) => b == 0 ? '—' : '${(a / b * 100).round()}٪';
    Widget cell(String l, num v, [String? hint]) => Expanded(
          child: Container(
            margin: const EdgeInsets.all(3),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(12)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(l, style: const TextStyle(color: kMuted, fontSize: 11)), Text('${v.toInt()}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)), if (hint != null) Text(hint, style: const TextStyle(color: kMuted, fontSize: 10.5))]),
          ),
        );
    return _box('قمع الدعوات', Column(children: [
      Row(children: [cell('معاهم رابط', _n(r['joined'])), cell('فتحوا الرابط', _n(r['opened']))]),
      Row(children: [cell('سجّلوا رقمهم', _n(r['invites']), pct(_n(r['invites']), _n(r['opened']))), cell('استلموا طلبهم', _n(r['rewarded']), pct(_n(r['rewarded']), _n(r['invites'])))]),
    ]));
  }

  Widget _invitesBox() {
    if (_invites.isEmpty) return const SizedBox.shrink();
    const st = {'pending': 'منتظر أول طلب', 'rewarded': 'اتكافأ', 'capped': 'وصل الحد', 'void': 'ملغي'};
    return _box('آخر الدعوات', Column(children: [
      for (final i in _invites.take(15))
        ListTile(
          contentPadding: EdgeInsets.zero,
          dense: true,
          title: Text('${i['inviter_phone']} ← ${i['invitee_phone']}', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 13)),
          subtitle: Text('${st['${i['status']}'] ?? i['status']} · ${formatDateTime('${i['created_at']}')}', style: const TextStyle(fontSize: 11.5)),
          trailing: i['status'] == 'pending'
              ? TextButton(
                  onPressed: () async {
                    try {
                      await _repo.voidGrowthInvite(_n(i['id']).toInt());
                      await _load();
                    } catch (e) {
                      _toast(errorText(e));
                    }
                  },
                  child: const Text('إلغاء', style: TextStyle(color: kSale)))
              : null,
        ),
    ]));
  }

  Widget _box(String title, Widget child) => Container(
        margin: const EdgeInsets.only(top: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)), const SizedBox(height: 8), child]),
      );

  Widget _tool({
    required String id,
    required IconData icon,
    required String title,
    required String desc,
    required String how,
    required Map<String, dynamic> cfg,
    required Map<String, dynamic> stats,
    required List<_F> fields,
    required String worst,
    Widget? extra,
  }) {
    final on = cfg['on'] == true;
    return _ToolCard(
      key: ValueKey('$id-${cfg.toString()}'),
      icon: icon,
      title: title,
      desc: desc,
      how: how,
      cfg: cfg,
      stats: stats,
      fields: fields,
      worst: worst,
      extra: extra,
      on: on,
      busy: _busy,
      onSave: (body, ok) => _run(() => _repo.saveGrowthSection(id, body), ok: ok),
    );
  }
}

class _ToolCard extends StatefulWidget {
  const _ToolCard({super.key, required this.icon, required this.title, required this.desc, required this.how, required this.cfg, required this.stats, required this.fields, required this.worst, required this.on, required this.busy, required this.onSave, this.extra});

  final IconData icon;
  final String title, desc, how, worst;
  final Map<String, dynamic> cfg, stats;
  final List<_F> fields;
  final bool on, busy;
  final Widget? extra;
  final Future<void> Function(Map<String, dynamic> body, String ok) onSave;

  @override
  State<_ToolCard> createState() => _ToolCardState();
}

class _ToolCardState extends State<_ToolCard> {
  late final Map<String, TextEditingController> _c = {for (final f in widget.fields.where((f) => f.options == null)) f.key: TextEditingController(text: '${widget.cfg[f.key] ?? ''}')};
  late final Map<String, String> _opt = {for (final f in widget.fields.where((f) => f.options != null)) f.key: '${widget.cfg[f.key] ?? f.options!.first.$1}'};

  @override
  void dispose() {
    for (final c in _c.values) {
      c.dispose();
    }
    super.dispose();
  }

  bool get _dirty => widget.fields.any((f) => f.options != null ? _opt[f.key] != '${widget.cfg[f.key]}' : _c[f.key]!.text.trim() != '${widget.cfg[f.key] ?? ''}');

  @override
  Widget build(BuildContext context) {
    final st = widget.stats;
    Widget stat(String l, String v) => Expanded(
          child: Container(
            margin: const EdgeInsets.all(3),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(12)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(l, style: const TextStyle(color: kMuted, fontSize: 11)), Text(v, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy))]),
          ),
        );
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: widget.on ? const Color(0xFFF1FBF5) : Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: widget.on ? kOk.withValues(alpha: .5) : kLine)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          CircleAvatar(backgroundColor: widget.on ? kOk : kBg, child: Icon(widget.icon, color: widget.on ? Colors.white : kMuted)),
          const SizedBox(width: 10),
          Expanded(child: Text(widget.title, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))),
          Switch(value: widget.on, activeThumbColor: kOrange, onChanged: widget.busy ? null : (v) => widget.onSave({'on': v}, v ? 'اتشغّل' : 'اتقفل')),
        ]),
        const SizedBox(height: 6),
        Text(widget.desc, style: const TextStyle(color: kMuted, height: 1.6, fontSize: 13)),
        const SizedBox(height: 6),
        Text(widget.how, style: const TextStyle(color: kMuted, height: 1.6, fontSize: 12)),
        const SizedBox(height: 12),
        for (final f in widget.fields)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: f.options != null
                ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(f.label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                    const SizedBox(height: 6),
                    Wrap(spacing: 8, children: [for (final o in f.options!) ChoiceChip(label: Text(o.$2), selected: _opt[f.key] == o.$1, onSelected: (_) => setState(() => _opt[f.key] = o.$1))]),
                  ])
                : TextField(
                    controller: _c[f.key],
                    keyboardType: TextInputType.number,
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(labelText: f.label, helperText: f.hint, suffixText: f.suffix, isDense: true, border: OutlineInputBorder(borderRadius: BorderRadius.circular(12))),
                  ),
          ),
        if (_dirty)
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48), backgroundColor: kOrange),
            onPressed: widget.busy
                ? null
                : () => widget.onSave({
                      for (final f in widget.fields) f.key: f.options != null ? _opt[f.key] : (num.tryParse(_c[f.key]!.text.trim()) ?? 0),
                    }, 'اتحفظ'),
            child: const Text('حفظ الأرقام'),
          ),
        const SizedBox(height: 8),
        Row(children: [
          stat('كوبونات اتوزعت', '${_n(st['minted']).toInt()}'),
          stat('اتستخدمت', '${_n(st['used']).toInt()}'),
        ]),
        Row(children: [
          stat('التكلفة الفعلية', formatEgp(_n(st['cost']))),
          stat('لسه مفتوحة', formatEgp(_n(st['open']))),
        ]),
        Container(
          width: double.infinity,
          margin: const EdgeInsets.only(top: 8),
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(color: const Color(0xFFFFF6E0), borderRadius: BorderRadius.circular(12)),
          child: Text('أسوأ حالة: ${widget.worst}', style: const TextStyle(fontSize: 12.5, height: 1.6, color: Color(0xFF7A5200))),
        ),
        if (widget.extra != null) Padding(padding: const EdgeInsets.only(top: 10), child: widget.extra!),
      ]),
    );
  }
}
