import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_states.dart';
import '../widgets/product_tile.dart';

class _Question {
  _Question(this.id, this.text, this.options);
  final String id;
  final String text;
  final List<({String label, Object? value})> options;
}

class _Group {
  _Group(this.title, this.subtotal, this.cards);
  final String? title;
  final num? subtotal;
  final List<ProductCard> cards;
}

class _Msg {
  _Msg.user(this.text)
      : mine = true,
        tips = const [],
        questions = const [],
        groups = const [],
        total = null,
        failed = false;
  _Msg.bot(this.text, {this.tips = const [], this.questions = const [], this.groups = const [], this.total, this.failed = false}) : mine = false;

  final bool mine;
  final String text;
  final List<String> tips;
  final List<_Question> questions;
  final List<_Group> groups;
  final num? total;
  final bool failed;
}

/// «تويلا»: Twist's shopping stylist. Ask for an outfit, a gift or a budget and she answers with real products
/// from Banha shops, the same assistant as the website.
class TwilaScreen extends StatefulWidget {
  const TwilaScreen({super.key});

  @override
  State<TwilaScreen> createState() => _TwilaScreenState();
}

class _TwilaScreenState extends State<TwilaScreen> {
  final _input = TextEditingController();
  final _scroll = ScrollController();
  final _msgs = <_Msg>[];
  Map<String, dynamic>? _session;
  List<String> _chips = const ['رشحلي إطلالة كاملة', 'لبس خروجة لشخص عنده فرح', 'هدية بميزانية 500 جنيه', 'طقم كاجوال شتوي'];
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    context.read<Repository>().stylistChips().then((c) {
      if (mounted && c.isNotEmpty) setState(() => _chips = c);
    });
  }

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _toEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(_scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
      }
    });
  }

  Future<void> _send(String text, {Map<String, dynamic>? answers}) async {
    final t = text.trim();
    if (t.isEmpty || _busy) return;
    _input.clear();
    setState(() {
      _msgs.add(_Msg.user(t));
      _busy = true;
    });
    _toEnd();
    final history = [
      for (final m in _msgs)
        if (m.text.trim().isNotEmpty && !m.failed) {'role': m.mine ? 'user' : 'assistant', 'content': m.text.length > 650 ? m.text.substring(0, 650) : m.text},
    ];
    try {
      final data = await context.read<Repository>().stylist(history, session: _session, answers: answers);
      if (!mounted) return;
      if (data['session'] is Map) _session = Map<String, dynamic>.from(data['session'] as Map);
      setState(() {
        _msgs.add(_parse(data));
        _busy = false;
      });
    } catch (e) {
      if (!mounted) return;
      final msg = errorText(e);
      setState(() {
        _msgs.add(_Msg.bot(msg.contains('quota') || msg.contains('Too many') ? 'وصلت للحد اليومي من الرسائل. جرّب بكرة أو كلّمنا على واتساب.' : 'معلش، حصلت مشكلة. جرّب تبعت تاني.', failed: true));
        _busy = false;
      });
    }
    _toEnd();
  }

  _Msg _parse(Map<String, dynamic> d) {
    List<ProductCard> cardsOf(Object? items) => [
          for (final i in (items is List ? items : const []))
            if (i is Map)
              ProductCard.fromJson(Map<String, dynamic>.from((i['card'] is Map ? i['card'] : i) as Map)),
        ];
    final groups = <_Group>[];
    final tabs = d['tabs'];
    if (tabs is List && tabs.isNotEmpty) {
      for (final tab in tabs.whereType<Map>()) {
        final cards = cardsOf(tab['items']);
        if (cards.isNotEmpty) groups.add(_Group(tab['label']?.toString(), tab['subtotal'] is num ? tab['subtotal'] as num : null, cards));
      }
    } else if (d['looks'] is List) {
      final all = <ProductCard>[];
      for (final look in (d['looks'] as List).whereType<Map>()) {
        all.addAll(cardsOf(look['items']));
      }
      if (all.isNotEmpty) groups.add(_Group(null, null, all));
    }
    final questions = <_Question>[];
    for (final q in (d['questions'] is List ? d['questions'] as List : const []).whereType<Map>()) {
      final opts = [
        for (final o in (q['options'] is List ? q['options'] as List : const []).whereType<Map>())
          if ((o['label'] ?? '').toString().isNotEmpty) (label: o['label'].toString(), value: o['value']),
      ];
      if (opts.isNotEmpty) questions.add(_Question((q['id'] ?? '').toString(), (q['text'] ?? '').toString(), opts));
    }
    final say = (d['say'] ?? '').toString();
    return _Msg.bot(
      say.isEmpty ? 'تمام، دي اقتراحاتي.' : say,
      tips: [for (final t in (d['tips'] is List ? d['tips'] as List : const [])) t.toString()].where((t) => t.isNotEmpty).take(3).toList(),
      questions: questions,
      groups: groups,
      total: groups.length > 1 && d['total'] is num && (d['total'] as num) > 0 ? d['total'] as num : null,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: AppBar(
        backgroundColor: kNavy,
        foregroundColor: Colors.white,
        centerTitle: false,
        titleSpacing: 0,
        title: Row(
          children: [
            Container(
              width: 42,
              height: 42,
              padding: const EdgeInsets.all(1.5),
              decoration: const BoxDecoration(color: kOrange, shape: BoxShape.circle),
              child: ClipOval(child: Image.asset('assets/brand/twila.webp', fit: BoxFit.cover, alignment: Alignment.topCenter)),
            ),
            const SizedBox(width: 10),
            const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('تويلا', style: TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800)),
                Text('مساعدة الستايل بتاعتك', style: TextStyle(color: Color(0xFFC2CAD6), fontSize: 11.5, fontWeight: FontWeight.w500)),
              ],
            ),
          ],
        ),
        actions: [
          if (_msgs.isNotEmpty)
            IconButton(
              tooltip: 'محادثة جديدة',
              icon: const Icon(LucideIcons.squarePen, size: 20),
              onPressed: _busy
                  ? null
                  : () => setState(() {
                        _msgs.clear();
                        _session = null;
                      }),
            ),
        ],
      ),
      body: Column(
        children: [
          Expanded(child: _msgs.isEmpty ? _welcome() : _list()),
          _composer(),
        ],
      ),
    );
  }

  Widget _welcome() => ListView(
        padding: EdgeInsets.zero,
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(24, 8, 24, 26),
            decoration: const BoxDecoration(
              gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [kNavy, Color(0xFF123B72)]),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(34)),
            ),
            child: Column(
              children: [
                Container(
                  width: 168,
                  height: 168,
                  decoration: const BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(colors: [Color(0x66FF8A3D), Color(0x00FF8A3D)]),
                  ),
                  child: Image.asset('assets/brand/twila.webp', fit: BoxFit.contain),
                ),
                const SizedBox(height: 6),
                const Text('أهلاً، أنا تويلا', textAlign: TextAlign.center, style: TextStyle(fontSize: 25, fontWeight: FontWeight.w900, color: Colors.white)),
                const SizedBox(height: 8),
                const Text(
                  'قولّي محتاجة لبس لإيه وميزانيتك، وأرشحلك إطلالة كاملة من المحلات اللي حواليك.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Color(0xFFC9D3E6), height: 1.6, fontSize: 14.5),
                ),
              ],
            ),
          ),
          const Padding(
            padding: EdgeInsets.fromLTRB(20, 22, 20, 10),
            child: Text('جرّب تسألني:', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 16)),
          ),
          for (final c in _chips)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
              child: Material(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => _send(c),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                    decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                    child: Row(
                      children: [
                        Container(
                          width: 34,
                          height: 34,
                          decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(11)),
                          child: const Icon(LucideIcons.sparkles, color: kOrange, size: 17),
                        ),
                        const SizedBox(width: 12),
                        Expanded(child: Text(c, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy))),
                        const Icon(LucideIcons.chevronLeft, color: kMuted, size: 18),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          const SizedBox(height: 16),
        ],
      );

  Widget _list() => ListView.builder(
        controller: _scroll,
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 10),
        itemCount: _msgs.length + (_busy ? 1 : 0),
        itemBuilder: (context, i) {
          if (i == _msgs.length) return const _Typing();
          final m = _msgs[i];
          return m.mine ? _userBubble(m) : _botBubble(m, last: i == _msgs.length - 1);
        },
      );

  Widget _userBubble(_Msg m) => Align(
        alignment: AlignmentDirectional.centerStart,
        child: Container(
          margin: const EdgeInsets.only(bottom: 10, left: 48),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: const BoxDecoration(
            color: kNavy,
            borderRadius: BorderRadiusDirectional.only(
              topStart: Radius.circular(4),
              topEnd: Radius.circular(18),
              bottomStart: Radius.circular(18),
              bottomEnd: Radius.circular(18),
            ),
          ),
          child: Text(m.text, style: const TextStyle(color: Colors.white, height: 1.5)),
        ),
      );

  Widget _botBubble(_Msg m, {required bool last}) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                children: [
                  ClipOval(child: Image.asset('assets/brand/twila.webp', width: 28, height: 28, fit: BoxFit.cover, alignment: Alignment.topCenter)),
                  const SizedBox(width: 8),
                  const Text('تويلا', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13)),
                ],
              ),
            ),
            Container(
              margin: const EdgeInsets.only(right: 24),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                border: Border.all(color: kLine),
                borderRadius: const BorderRadiusDirectional.only(
                  topStart: Radius.circular(18),
                  topEnd: Radius.circular(4),
                  bottomStart: Radius.circular(18),
                  bottomEnd: Radius.circular(18),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(m.text, style: const TextStyle(color: kNavy, height: 1.65)),
                  for (final t in m.tips)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(LucideIcons.lightbulb, size: 15, color: kOrange),
                          const SizedBox(width: 6),
                          Expanded(child: Text(t, style: const TextStyle(color: kMuted, fontSize: 13, height: 1.5))),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            for (final g in m.groups) ...[
              const SizedBox(height: 10),
              if (g.title != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(
                    children: [
                      Text(g.title!, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                      const Spacer(),
                      if (g.subtotal != null) Text(formatEgp(g.subtotal!), style: const TextStyle(color: kMuted, fontSize: 12.5, fontWeight: FontWeight.w700)),
                    ],
                  ),
                ),
              SizedBox(
                height: 300,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: g.cards.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 10),
                  itemBuilder: (context, i) => SizedBox(
                    width: 150,
                    child: ProductTile(product: g.cards[i], onTap: () => openProduct(context, g.cards[i])),
                  ),
                ),
              ),
            ],
            if (m.total != null)
              Container(
                margin: const EdgeInsets.only(top: 10),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(color: const Color(0xFFFFF4EC), borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFF8C9A8))),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text('إجمالي الإطلالة  ', style: TextStyle(color: kMuted)),
                    Text(formatEgp(m.total!), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                  ],
                ),
              ),
            if (last && !_busy)
              for (final q in m.questions) ...[
                const SizedBox(height: 10),
                if (q.text.trim().isNotEmpty && q.text.trim() != m.text.trim())
                  Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(q.text, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy))),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final o in q.options)
                      ActionChip(
                        label: Text(o.label, style: const TextStyle(fontWeight: FontWeight.w700, color: Color(0xFFB03A00))),
                        backgroundColor: const Color(0xFFFFF4EC),
                        side: const BorderSide(color: Color(0xFFF8C9A8)),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                        onPressed: () => _send(o.label, answers: {q.id: o.value}),
                      ),
                  ],
                ),
              ],
          ],
        ),
      );

  Widget _composer() => Container(
        decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: kLine))),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _input,
                    minLines: 1,
                    maxLines: 4,
                    maxLength: 600,
                    textInputAction: TextInputAction.send,
                    onSubmitted: _send,
                    decoration: InputDecoration(
                      counterText: '',
                      hintText: 'اسأل تويلا: إطلالة، هدية، ميزانية…',
                      filled: true,
                      fillColor: kSurface,
                      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(24), borderSide: BorderSide.none),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Material(
                  color: _busy ? const Color(0xFFCBD3DF) : kOrange,
                  shape: const CircleBorder(),
                  child: InkWell(
                    customBorder: const CircleBorder(),
                    onTap: _busy ? null : () => _send(_input.text),
                    child: const SizedBox(width: 48, height: 48, child: Icon(LucideIcons.send, color: Colors.white, size: 20)),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
}

class _Typing extends StatefulWidget {
  const _Typing();

  @override
  State<_Typing> createState() => _TypingState();
}

class _TypingState extends State<_Typing> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Align(
        alignment: AlignmentDirectional.centerStart,
        child: Container(
          margin: const EdgeInsets.only(bottom: 14),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Image.asset('assets/brand/st-twila-typing.webp', width: 44, height: 44, fit: BoxFit.contain),
              const SizedBox(width: 8),
              AnimatedBuilder(
            animation: _c,
            builder: (_, __) => Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (var i = 0; i < 3; i++)
                  Container(
                    margin: const EdgeInsets.symmetric(horizontal: 3),
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: kOrange.withValues(alpha: 0.3 + 0.7 * (((_c.value * 3) - i).clamp(0.0, 1.0) * (1 - ((_c.value * 3) - i - 1).clamp(0.0, 1.0)))),
                    ),
                  ),
              ],
            ),
          ),
            ],
          ),
        ),
      );
}
