import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../data/repository.dart';
import '../models/growth.dart';
import '../state/buyer.dart';
import '../theme.dart';
import '../util/format.dart';
import '../util/pending_coupon.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/copy_code.dart';
import 'buyer_auth_screen.dart';

const _messages = <String, String>{
  'visit_required': 'افتح رابط الدعوة تاني وجرّب',
  'referral_off': 'الدعوات مش شغالة دلوقتي',
  'phone_invalid': 'ضيف رقم موبايلك في حسابك الأول وجرّب تاني',
  'unauthorized': 'سجّل دخول الأول',
  'referral_self': 'مينفعش تدعو نفسك',
  'referral_not_new': 'الهدية للعملاء الجدد بس',
  'referral_code_invalid': 'كود الدعوة مش صحيح',
};

String _error(Object e) => e is ApiException ? (_messages[e.code] ?? errorText(e)) : errorText(e);

/// "ادعو صاحبك". Without [friendCode] it is the inviter's page (own link + rewards);
/// with it, the shopper came through a friend's link and can take the gift. Same rules as the website's /invite.
class InviteScreen extends StatefulWidget {
  const InviteScreen({super.key, this.friendCode});

  final String? friendCode;

  @override
  State<InviteScreen> createState() => _InviteScreenState();
}

class _InviteScreenState extends State<InviteScreen> {
  late Future<ReferralConfig> _config = context.read<Repository>().referralConfig();

  Future<void> _signIn() async {
    await Navigator.of(context).push<Object?>(MaterialPageRoute<Object?>(builder: (_) => const BuyerAuthScreen()));
  }

  @override
  Widget build(BuildContext context) {
    final signedIn = context.watch<BuyerState>().signedIn;
    final friend = (widget.friendCode ?? '').trim();
    return Scaffold(
      appBar: brandAppBar(title: Text(friend.isEmpty ? 'ادعو صاحبك' : 'هدية صاحبك')),
      body: FutureBuilder<ReferralConfig>(
        future: _config,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) {
            return ErrorView(
              message: errorText(snap.error),
              onRetry: () => setState(() => _config = context.read<Repository>().referralConfig()),
            );
          }
          final cfg = snap.requireData;
          if (!cfg.on) return const EmptyView(message: 'الدعوات مش شغالة دلوقتي. جرّب تاني قريب.', icon: Icons.card_giftcard_rounded);
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(22), border: Border.all(color: kLine)),
                child: friend.isEmpty
                    ? _Inviter(cfg: cfg, signedIn: signedIn, onSignIn: _signIn)
                    : _Friend(code: friend, cfg: cfg, signedIn: signedIn, onSignIn: _signIn),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Inviter extends StatefulWidget {
  const _Inviter({required this.cfg, required this.signedIn, required this.onSignIn});

  final ReferralConfig cfg;
  final bool signedIn;
  final VoidCallback onSignIn;

  @override
  State<_Inviter> createState() => _InviterState();
}

class _InviterState extends State<_Inviter> {
  static const _key = 'my_invite_v1';

  String? _code;
  ReferralStatus? _status;
  String? _problem;

  @override
  void initState() {
    super.initState();
    if (widget.signedIn) _load();
  }

  @override
  void didUpdateWidget(_Inviter old) {
    super.didUpdateWidget(old);
    if (widget.signedIn && !old.signedIn) _load();
  }

  Future<void> _load() async {
    final repo = context.read<Repository>();
    final buyer = context.read<BuyerState>();
    final owner = '${buyer.phone}|${buyer.name}'; // another account on this phone must not see this one's link
    setState(() => _problem = null);
    try {
      // The link never changes for an account; keeping it here spares the server's limit on asking for it.
      final prefs = await SharedPreferences.getInstance();
      ({String code, String token})? mine;
      try {
        final saved = jsonDecode(prefs.getString(_key) ?? 'null');
        if (saved is Map && saved['owner'] == owner && saved['code'] is String && saved['token'] is String) {
          mine = (code: saved['code'] as String, token: saved['token'] as String);
        }
      } catch (_) {
        // a broken saved value is simply asked for again
      }
      if (mine == null) {
        mine = await repo.referralJoin();
        await prefs.setString(_key, jsonEncode({'owner': owner, 'code': mine.code, 'token': mine.token}));
      }
      if (!mounted) return;
      final code = mine.code;
      setState(() => _code = code);
      final status = await repo.referralStatus(mine.token);
      if (mounted) setState(() => _status = status);
    } catch (e) {
      if (mounted && _code == null) setState(() => _problem = _error(e));
    }
  }

  void _share(String link) {
    final gift = widget.cfg.inviteeValue;
    final text = gift > 0
        ? '🎁 باعتلك هدية ${formatEgp(gift)} خصم على أول طلب ليك من Twist! كل المحلات اللي حواليك في مكان واحد والدفع عند الاستلام. افتح الرابط وخدها:'
        : '🎁 جرّب Twist: كل المحلات اللي حواليك في مكان واحد والدفع عند الاستلام. افتح الرابط:';
    Share.share('$text\n$link', subject: 'هدية من Twist');
  }

  @override
  Widget build(BuildContext context) {
    final cfg = widget.cfg;
    final code = _code;
    final link = 'https://twistegy.com/invite?ref=$code';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          cfg.inviteeValue > 0 ? 'ادعو صاحبك وخدوا هدية' : 'ادعو صاحبك وخد هدية',
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: kNavy),
        ),
        const SizedBox(height: 8),
        Text(
          '${cfg.inviteeValue > 0 ? 'صاحبك بياخد ${formatEgp(cfg.inviteeValue)} خصم على أول طلب، وانت' : 'ابعت الرابط لصاحبك، ولما يطلب أول طلب ويستلمه، انت'} بتاخد كوبون خصم ${formatEgp(cfg.inviterValue)} على طلبك الجاي.',
          style: const TextStyle(height: 1.7),
        ),
        const SizedBox(height: 4),
        Text(
          'الدعوة للعملاء الجدد بس${cfg.inviteeMin > 0 ? '، وطلب صاحبك لازم يكون من ${formatEgp(cfg.inviteeMin)} فأكتر' : ''}.',
          style: const TextStyle(color: kMuted, fontSize: 13, height: 1.6),
        ),
        const SizedBox(height: 18),
        if (!widget.signedIn)
          FilledButton(onPressed: widget.onSignIn, child: const Text('سجّل دخول وخد رابطك'))
        else if (_problem != null) ...[
          Text(_problem!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700)),
          TextButton(onPressed: _load, child: const Text('حاول تاني')),
        ] else if (code == null)
          const Center(child: Padding(padding: EdgeInsets.all(16), child: CircularProgressIndicator()))
        else ...[
          FilledButton.icon(onPressed: () => _share(link), icon: const Icon(Icons.share_rounded, size: 19), label: const Text('ابعته لصاحبك')),
          const SizedBox(height: 10),
          SizedBox(width: double.infinity, child: CopyCode(link)),
          if (_status != null) ..._rewards(_status!),
        ],
      ],
    );
  }

  List<Widget> _rewards(ReferralStatus s) => [
        const SizedBox(height: 18),
        Text('فتحوا رابطك: ${s.opened} · سجّلوا: ${s.joined} · اتكافأت عن: ${s.rewarded}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
        if (s.rewards.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(
            'كوبونات مكافأتك (خصم ${formatEgp(s.inviterValue)}${s.inviterMin > 0 ? ' للطلبات من ${formatEgp(s.inviterMin)}' : ''}):',
            style: const TextStyle(color: kMuted, fontSize: 13),
          ),
          const SizedBox(height: 6),
          Wrap(spacing: 8, runSpacing: 8, children: [for (final c in s.rewards) CopyCode(c)]),
        ],
        if (s.milestoneCount > 0 && s.milestoneValue > 0) ...[
          const SizedBox(height: 8),
          Text('وكل ${s.milestoneCount} دعوات ناجحة بتاخد كوبون إضافي ${formatEgp(s.milestoneValue)} 🎉', style: const TextStyle(fontSize: 13)),
        ],
        if (s.joined > s.rewarded) ...[
          const SizedBox(height: 8),
          const Text('المكافأة بتوصلك أول ما صاحبك يستلم طلبه.', style: TextStyle(color: kMuted, fontSize: 13)),
        ],
      ];
}

class _Friend extends StatefulWidget {
  const _Friend({required this.code, required this.cfg, required this.signedIn, required this.onSignIn});

  final String code;
  final ReferralConfig cfg;
  final bool signedIn;
  final VoidCallback onSignIn;

  @override
  State<_Friend> createState() => _FriendState();
}

class _FriendState extends State<_Friend> {
  String? _visit; // proof that the link was really opened; the claim needs it
  bool _busy = false;
  bool _done = false;
  String _coupon = '';
  String? _problem;

  @override
  void initState() {
    super.initState();
    _open();
  }

  Future<void> _open() async {
    final repo = context.read<Repository>();
    try {
      final prefs = await SharedPreferences.getInstance();
      final key = 'invite_visit_${widget.code}';
      final visit = await repo.referralVisit(widget.code, prefs.getString(key));
      await prefs.setString(key, visit);
      if (mounted) setState(() => _visit = visit);
    } catch (e) {
      if (mounted) setState(() => _problem = _error(e));
    }
  }

  Future<void> _claim() async {
    final visit = _visit;
    if (visit == null) return;
    setState(() {
      _busy = true;
      _problem = null;
    });
    try {
      final coupon = await context.read<Repository>().referralClaim(widget.code, visit);
      if (coupon.isNotEmpty) pendingCoupon.value = coupon; // checkout applies it by itself
      if (mounted) {
        setState(() {
          _done = true;
          _coupon = coupon;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _problem = _error(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cfg = widget.cfg;
    final gift = cfg.inviteeValue > 0;
    final min = cfg.inviteeMin > 0 ? ' (للطلبات من ${formatEgp(cfg.inviteeMin)})' : '';
    return Column(
      children: [
        const Text('🎁', style: TextStyle(fontSize: 46)),
        Text(
          gift ? 'صاحبك باعتلك ${formatEgp(cfg.inviteeValue)} خصم' : 'صاحبك دعاك لـ Twist',
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: kNavy),
        ),
        const SizedBox(height: 8),
        if (_done) ...[
          Text(
            _coupon.isEmpty ? 'اتسجّلت دعوة صاحبك ✅ اطلب أول طلب ليك، وأول ما تستلمه صاحبك بياخد هديته.' : 'هديتك جاهزة لأول طلب ليك$min. هتتطبّق لوحدها في صفحة الدفع، والكود هنا لو احتجته:',
            textAlign: TextAlign.center,
            style: const TextStyle(height: 1.7),
          ),
          if (_coupon.isNotEmpty) ...[const SizedBox(height: 10), CopyCode(_coupon)],
          const SizedBox(height: 16),
          FilledButton(onPressed: () => Navigator.of(context).popUntil((r) => r.isFirst), child: const Text('ابدأ التسوق')),
        ] else ...[
          Text(
            gift ? 'على أول طلب ليك$min. للعملاء الجدد بس.' : 'سجّل إنك جيت من دعوة صاحبك. للعملاء الجدد بس.',
            textAlign: TextAlign.center,
            style: const TextStyle(color: kMuted, height: 1.6),
          ),
          if (_problem != null) ...[
            const SizedBox(height: 10),
            Text(_problem!, textAlign: TextAlign.center, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700)),
          ],
          const SizedBox(height: 16),
          if (widget.signedIn)
            FilledButton(onPressed: _busy || _visit == null ? null : _claim, child: Text(_busy ? 'لحظة…' : (gift ? 'هات الهدية' : 'سجّل دعوتي')))
          else
            FilledButton(onPressed: widget.onSignIn, child: const Text('سجّل دخول وخد الهدية')),
        ],
      ],
    );
  }
}
