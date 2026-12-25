import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../config/contact.dart';
import '../data/repository.dart';
import '../models/growth.dart';
import '../state/buyer.dart';
import '../state/cart.dart';
import '../state/favorites.dart';
import '../state/saved.dart';
import '../widgets/app_chrome.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../widgets/app_states.dart';
import '../widgets/brand.dart';
import 'addresses_screen.dart';
import 'buyer_auth_screen.dart';
import 'cart_screen.dart';
import 'credits_screen.dart';
import 'edit_details_screen.dart';
import 'favorites_screen.dart';
import 'followed_stores_screen.dart';
import 'invite_screen.dart';
import 'my_orders_screen.dart';

/// "حسابي": orders, saved details, services, help and about. No login: everything lives on this phone.
class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  void _push(BuildContext context, Widget screen) =>
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  Future<void> _deleteAccount(BuildContext context) async {
    final buyer = context.read<BuyerState>();
    final messenger = ScaffoldMessenger.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('حذف الحساب نهائيًا'),
        content: const Text('هيتمسح حسابك وعناوينك وإشعاراتك ومحادثاتك مع تويلا، ومش هينفع ترجّعهم. سجل الطلبات اللي عملتها بيفضل عند المحلات من غير ما يبقى مربوط بحسابك.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لا، خليه')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: kSale),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('احذف حسابي'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await buyer.deleteAccount();
      messenger.showSnackBar(const SnackBar(content: Text('اتحذف حسابك.')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final saved = context.watch<SavedState>();
    final favorites = context.watch<FavoritesState>().count;
    final cartCount = context.watch<CartState>().count;
    final buyer = context.watch<BuyerState>();
    final name = buyer.signedIn ? buyer.name : (saved.customer?.name ?? '');
    final phone = buyer.signedIn && buyer.phone.isNotEmpty ? buyer.phone : (saved.customer?.phone ?? '');
    return Scaffold(
      appBar: tabAppBar(),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
        children: [
          // Who is shopping.
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(22)),
            child: Column(
              children: [
                Row(
                  children: [
                    Container(
                      width: 54,
                      height: 54,
                      alignment: Alignment.center,
                      decoration: const BoxDecoration(color: kOrange, shape: BoxShape.circle),
                      child: name.isEmpty
                          ? const Icon(Icons.person, color: Colors.white, size: 30)
                          : Text(
                              name.characters.first,
                              style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w800),
                            ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            name.isEmpty ? 'أهلاً بيك في Twist' : 'أهلاً يا ${name.split(' ').first}',
                            style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            phone.isEmpty ? 'اضف بياناتك علشان طلباتك تبقى أسرع' : phone,
                            textDirection: phone.isEmpty ? TextDirection.rtl : TextDirection.ltr,
                            style: const TextStyle(color: Color(0xFFC2CAD6), fontSize: 13),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                if (!buyer.signedIn) ...[
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton(
                          style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size.fromHeight(44)),
                          onPressed: () => _push(context, const BuyerAuthScreen()),
                          child: const Text('تسجيل دخول'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton(
                          style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Color(0x66FFFFFF)), minimumSize: const Size.fromHeight(44)),
                          onPressed: () => _push(context, const BuyerAuthScreen(startOnRegister: true)),
                          child: const Text('حساب جديد'),
                        ),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 14),
                Row(
                  children: [
                    _Stat(value: '${saved.orders.length}', label: 'طلباتي', onTap: () => _push(context, const MyOrdersScreen())),
                    _Stat(value: '$favorites', label: 'المفضلة', onTap: () => _push(context, const FavoritesScreen())),
                    _Stat(value: '$cartCount', label: 'في السلة', onTap: () => _push(context, const CartScreen())),
                  ],
                ),
              ],
            ),
          ),
          const _Group('طلباتك'),
          _Card(children: [
            _Row(
              icon: LucideIcons.receipt,
              title: 'طلباتي',
              subtitle: saved.orders.isEmpty ? 'تابع حالة طلباتك' : '${saved.orders.length} طلب على الموبايل ده',
              onTap: () => _push(context, const MyOrdersScreen()),
            ),
            _Row(
              icon: LucideIcons.heart,
              title: 'المفضلة',
              subtitle: favorites == 0 ? 'المنتجات اللي عجبتك' : '$favorites منتج محفوظ',
              onTap: () => _push(context, const FavoritesScreen()),
            ),
            _Row(
              icon: LucideIcons.shoppingBag,
              title: 'السلة',
              subtitle: cartCount == 0 ? 'السلة فاضية' : '$cartCount قطعة جاهزة للطلب',
              onTap: () => _push(context, const CartScreen()),
            ),
            _Row(
              icon: LucideIcons.packageSearch,
              title: 'تتبّع طلب بالرقم',
              subtitle: 'برقم الطلب ورقم الموبايل',
              onTap: () => openAppLink(context, '/track'),
            ),
            _Row(
              icon: LucideIcons.userRound,
              title: 'بياناتي وعنوان التوصيل',
              subtitle: name.isEmpty ? 'لسه ما اتحفظتش' : 'تعديل البيانات المحفوظة',
              onTap: () => _push(context, const EditDetailsScreen()),
            ),
            if (buyer.signedIn) ...[
              _Row(
                icon: LucideIcons.mapPin,
                title: 'عناويني',
                subtitle: 'البيت والشغل، وبتتملّى لوحدها وقت الطلب',
                onTap: () => _push(context, const AddressesScreen()),
              ),
              _Row(
                icon: LucideIcons.store,
                title: 'محلات بتتابعها',
                subtitle: 'يوصلك جديدها',
                onTap: () => _push(context, const FollowedStoresScreen()),
              ),
            ],
          ]),
          _Rewards(signedIn: buyer.signedIn),
          const _Group('خدماتنا'),
          _Card(children: [
            _Row(
              icon: LucideIcons.sparkles,
              title: 'كل خدمات Twist',
              subtitle: 'كل اللي نقدر نعملهولك في مكان واحد',
              onTap: () => openAppLink(context, '/services'),
            ),
            _Row(
              icon: LucideIcons.camera,
              title: 'بحث بصورة',
              subtitle: 'صوّر لبس عجبك ونلاقيلك شبهه',
              onTap: () => openAppLink(context, '/visual'),
            ),
            _Row(
              icon: LucideIcons.search,
              title: 'مش لاقيها؟ نوفرهالك',
              subtitle: 'ابعت اسم المنتج أو صورته',
              onTap: () => openAppLink(context, '/request'),
            ),
            _Row(
              icon: LucideIcons.scissors,
              title: 'تصميم خاص وتصنيع للغير',
              subtitle: 'يونيفورم، فساتين، بدل، تخرّج',
              onTap: () => openAppLink(context, '/custom-design'),
            ),
          ]),
          if (buyer.signedIn) ...[
            const _Group('الإشعارات'),
            const _Card(children: [_MarketingSwitch()]),
          ],
          const _Group('مساعدة'),
          _Card(children: [
            _Row(
              icon: LucideIcons.messageCircle,
              iconColor: const Color(0xFF1FA855),
              title: 'كلّمنا على واتساب',
              subtitle: 'خدمة العملاء بترد عليك',
              onTap: () => openAppLink(context, Contact.whatsappLink('أهلاً، محتاج مساعدة بخصوص طلبي على Twist'), external: true),
            ),
            _Row(
              icon: LucideIcons.phone,
              title: 'اتصل بينا',
              subtitle: Contact.phone,
              onTap: () => openAppLink(context, 'tel:${Contact.phone}', external: true),
            ),
            _Row(
              icon: LucideIcons.mail,
              title: 'ابعتلنا إيميل',
              subtitle: Contact.email,
              onTap: () => openAppLink(context, 'mailto:${Contact.email}', external: true),
            ),
          ]),
          const _Group('عن Twist'),
          _Card(children: [
            _Row(
              icon: LucideIcons.store,
              title: 'عندك محل؟ افتحه على Twist',
              subtitle: 'ابدأ تبيع أونلاين',
              onTap: () => openAppLink(context, '/join'),
            ),
            _Row(
              icon: LucideIcons.info,
              title: 'من نحن',
              onTap: () => openAppLink(context, '/about'),
            ),
            _Row(
              icon: LucideIcons.shieldCheck,
              title: 'سياسة الخصوصية',
              onTap: () => openAppLink(context, '/legal/privacy'),
            ),
            _Row(
              icon: LucideIcons.fileText,
              title: 'الشروط والأحكام',
              onTap: () => openAppLink(context, '/legal/terms'),
            ),
          ]),
          if (buyer.signedIn) ...[
            const SizedBox(height: 14),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(foregroundColor: kSale, side: const BorderSide(color: kLine)),
              onPressed: () async {
                final ok = await showDialog<bool>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    title: const Text('تسجيل الخروج'),
                    content: const Text('هتخرج من حسابك على الموبايل ده.'),
                    actions: [
                      TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لا')),
                      FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('خروج')),
                    ],
                  ),
                );
                if (ok == true && context.mounted) await context.read<BuyerState>().logout();
              },
              icon: const Icon(Icons.logout_rounded, size: 19),
              label: const Text('تسجيل الخروج'),
            ),
            TextButton(
              style: TextButton.styleFrom(foregroundColor: kMuted),
              onPressed: () => _deleteAccount(context),
              child: const Text('حذف الحساب نهائيًا'),
            ),
          ],
          const SizedBox(height: 22),
          const Center(child: BrandLogo(height: 44)),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              _Social(icon: Icons.facebook, onTap: () => openAppLink(context, Contact.facebook, external: true)),
              _Social(icon: Icons.camera_alt_outlined, onTap: () => openAppLink(context, Contact.instagram, external: true)),
              _Social(icon: Icons.music_note, onTap: () => openAppLink(context, Contact.tiktok, external: true)),
            ],
          ),
          const SizedBox(height: 6),
          Center(
            child: Text('© ${DateTime.now().year} Twist Store · ${Contact.address}', style: const TextStyle(color: kMuted, fontSize: 12)),
          ),
        ],
      ),
    );
  }
}

/// «ادعو صاحبك» (while the admin has it on) and «رصيد تويست» (while there are unused coupons). Nothing to show = no group.
class _Rewards extends StatefulWidget {
  const _Rewards({required this.signedIn});

  final bool signedIn;

  @override
  State<_Rewards> createState() => _RewardsState();
}

class _RewardsState extends State<_Rewards> {
  bool _invite = false;
  List<Credit> _credits = const [];

  @override
  void initState() {
    super.initState();
    _loadInvite();
    _loadCredits();
  }

  @override
  void didUpdateWidget(_Rewards old) {
    super.didUpdateWidget(old);
    if (widget.signedIn != old.signedIn) _loadCredits();
  }

  Future<void> _loadInvite() async {
    try {
      final cfg = await context.read<Repository>().referralConfig();
      if (mounted) setState(() => _invite = cfg.on);
    } catch (_) {
      // optional rows: the account page works without them
    }
  }

  Future<void> _loadCredits() async {
    if (!widget.signedIn) {
      _credits = const [];
      return;
    }
    try {
      final items = await context.read<Repository>().myCredits();
      if (mounted) setState(() => _credits = widget.signedIn ? items : const []);
    } catch (_) {
      // optional rows: the account page works without them
    }
  }

  void _open(Widget screen) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    if (!_invite && _credits.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const _Group('المكافآت'),
        _Card(children: [
          if (_credits.isNotEmpty)
            _Row(
              icon: LucideIcons.ticketPercent,
              title: 'رصيد تويست',
              subtitle: _credits.length == 1 ? 'كوبون واحد ليك' : '${_credits.length} كوبونات ليك',
              onTap: () async {
                await _loadCredits(); // a coupon may have been used since the page was built
                if (mounted && _credits.isNotEmpty) _open(CreditsScreen(items: _credits));
              },
            ),
          if (_invite)
            _Row(
              icon: LucideIcons.users,
              title: 'ادعو صاحبك',
              subtitle: 'ابعت رابطك وخد مكافأتك',
              onTap: () => _open(const InviteScreen()),
            ),
        ]),
      ],
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.value, required this.label, required this.onTap});

  final String value;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Column(
            children: [
              Text(value, style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800)),
              Text(label, style: const TextStyle(color: Color(0xFFC2CAD6), fontSize: 12)),
            ],
          ),
        ),
      ),
    );
  }
}

class _Group extends StatelessWidget {
  const _Group(this.title);

  final String title;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 22, 4, 8),
      child: Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: kMuted)),
    );
  }
}

class _Card extends StatelessWidget {
  const _Card({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: kLine),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const Divider(height: 1, indent: 62),
            children[i],
          ],
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.icon, required this.title, required this.onTap, this.subtitle, this.iconColor});

  final IconData icon;
  final String title;
  final String? subtitle;
  final Color? iconColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(color: const Color(0xFFF1F4F9), borderRadius: BorderRadius.circular(12)),
              child: Icon(icon, color: iconColor ?? kNavy, size: 21),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                  if (subtitle != null)
                    Text(subtitle!, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                ],
              ),
            ),
            const Icon(LucideIcons.chevronLeft, color: kMuted),
          ],
        ),
      ),
    );
  }
}

class _Social extends StatelessWidget {
  const _Social({required this.icon, required this.onTap});

  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return IconButton(onPressed: onTap, icon: Icon(icon, color: kNavy));
  }
}

/// Offers and cart reminders on/off. Order updates always continue.
class _MarketingSwitch extends StatefulWidget {
  const _MarketingSwitch();

  @override
  State<_MarketingSwitch> createState() => _MarketingSwitchState();
}

class _MarketingSwitchState extends State<_MarketingSwitch> {
  bool? _on;

  @override
  void initState() {
    super.initState();
    context.read<Repository>().buyerMarketing().then((v) {
      if (mounted) setState(() => _on = v);
    }).catchError((_) {});
  }

  Future<void> _set(bool v) async {
    final before = _on;
    setState(() => _on = v);
    try {
      await context.read<Repository>().setBuyerMarketing(v);
    } catch (_) {
      if (mounted) setState(() => _on = before);
    }
  }

  @override
  Widget build(BuildContext context) {
    return SwitchListTile(
      value: _on ?? true,
      onChanged: _on == null ? null : _set,
      activeThumbColor: kOrange,
      secondary: const Icon(LucideIcons.bell, color: kNavy),
      title: const Text('العروض وتذكير السلة', style: TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
      subtitle: const Text('تحديثات طلباتك بتوصلك دايمًا.', style: TextStyle(color: kMuted, fontSize: 12.5)),
    );
  }
}
