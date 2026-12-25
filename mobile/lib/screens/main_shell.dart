import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../push/push_service.dart';
import '../state/cart.dart';
import '../util/app_links.dart';

import '../theme.dart';
import '../widgets/push_banner.dart';
import 'account_screen.dart';
import 'cart_screen.dart';
import 'departments_screen.dart';
import 'home_screen.dart';
import 'twila_screen.dart';

/// The shopper app frame: a custom bottom bar like the website's phone layout
/// (home, sections, basket, Twila, account).
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;
  final _opened = <int>{};
  StreamSubscription<RemoteMessage>? _msgSub;
  StreamSubscription<RemoteMessage>? _openSub;
  StreamSubscription<Uri>? _linkSub;
  bool _disposed = false;

  @override
  void initState() {
    super.initState();
    final push = context.read<PushService>();
    push.listen((m) {
      if (mounted) showPushBanner(context, m);
    }).then((s) => _disposed ? s?.cancel() : _msgSub = s);
    // Tapping an alert opens what it is about (the order, the product, the cart with its coupon); without a link: «حسابي».
    push.listenOpened((m) {
      if (!mounted) return;
      final url = '${m.data['url'] ?? ''}';
      if (url.startsWith('/')) {
        openAppLink(context, url);
      } else {
        setState(() => _index = _pages.length - 1);
      }
    }).then((s) => _disposed ? s?.cancel() : _openSub = s);
    _listenLinks();
    shellPage.addListener(_onShellPage);
  }

  /// A link asked for one of the bottom-bar pages.
  void _onShellPage() {
    final page = shellPage.value;
    if (page == null || !mounted) return;
    shellPage.value = null;
    setState(() => _index = page);
  }

  /// Website links (a WhatsApp / push cart link) open in the app when it is installed.
  Future<void> _listenLinks() async {
    try {
      final links = AppLinks();
      final first = await links.getInitialLink();
      if (first != null) WidgetsBinding.instance.addPostFrameCallback((_) => _openLink(first));
      final sub = links.uriLinkStream.listen(_openLink);
      if (_disposed) {
        sub.cancel();
      } else {
        _linkSub = sub;
      }
    } catch (_) {
      // Links are a bonus: never stop the app from opening.
    }
  }

  void _openLink(Uri uri) {
    if (mounted) openAppLink(context, uri.toString());
  }

  @override
  void dispose() {
    _disposed = true;
    shellPage.removeListener(_onShellPage);
    _linkSub?.cancel();
    _msgSub?.cancel();
    _openSub?.cancel();
    super.dispose();
  }

  static const _pages = <Widget>[
    HomeScreen(),
    DepartmentsScreen(),
    AccountScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    _opened.add(_index);
    return Scaffold(
      extendBody: true,
      body: IndexedStack(
        index: _index,
        children: [
          // a tab is built the first time it is opened, and its animations stop while it is hidden
          for (var i = 0; i < _pages.length; i++)
            _opened.contains(i)
                ? TickerMode(enabled: i == _index, child: _pages[i])
                : const SizedBox.shrink(),
        ],
      ),
      bottomNavigationBar: _BottomBar(
        index: _index,
        // The basket and Twila open on top; the other three swap the tab.
        onTap: (i) {
          final page = _items[i].page;
          if (page != null) {
            setState(() => _index = page);
            return;
          }
          Navigator.of(context).push(MaterialPageRoute(
              builder: (_) =>
                  i == _twilaSlot ? const TwilaScreen() : const CartScreen()));
        },
      ),
    );
  }
}

class _Item {
  const _Item(this.label, this.icon, {this.page});

  final String label;
  final IconData icon;

  /// Index among the pages; null for the ones that open on top (basket, Twila).
  final int? page;
}

const _cartSlot = 2;
const _twilaSlot = 3;

const _items = <_Item>[
  _Item('الرئيسية', LucideIcons.house, page: 0),
  _Item('الأقسام', LucideIcons.layoutGrid, page: 1),
  _Item('السلة', LucideIcons.shoppingBag),
  _Item('تويلا', LucideIcons.messageCircle),
  _Item('حسابي', LucideIcons.user, page: 2),
];

/// A floating navy pill: icons rest quietly, the open tab grows into an orange capsule with its name.
class _BottomBar extends StatelessWidget {
  const _BottomBar({required this.index, required this.onTap});

  /// Index among the pages.
  final int index;
  final ValueChanged<int> onTap;

  bool _selected(int slot) => _items[slot].page == index;

  @override
  Widget build(BuildContext context) {
    final inCart = context.watch<CartState>().count;
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(18, 0, 18, 12),
        child: Container(
          height: 64,
          padding: const EdgeInsets.symmetric(horizontal: 8),
          decoration: BoxDecoration(
            color: kNavy,
            borderRadius: BorderRadius.circular(32),
            boxShadow: const [
              BoxShadow(
                  color: Color(0x5503244D),
                  blurRadius: 26,
                  offset: Offset(0, 12))
            ],
          ),
          child: Row(
            children: [
              for (var i = 0; i < _items.length; i++)
                Expanded(
                  flex: _selected(i) ? 4 : 2,
                  child: _Tab(
                      item: _items[i],
                      selected: _selected(i),
                      isTwila: i == _twilaSlot,
                      badge: i == _cartSlot ? inCart : 0,
                      onTap: () => onTap(i)),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab(
      {required this.item,
      required this.selected,
      required this.isTwila,
      required this.badge,
      required this.onTap});

  final _Item item;
  final bool selected;
  final bool isTwila;
  final int badge;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Widget icon = isTwila
        ? Container(
            width: 34,
            height: 34,
            padding: const EdgeInsets.all(1.5),
            decoration:
                const BoxDecoration(color: kOrange, shape: BoxShape.circle),
            child: ClipOval(
                child: Image.asset('assets/brand/twila.webp',
                    fit: BoxFit.cover, alignment: Alignment.topCenter)),
          )
        : Badge(
            isLabelVisible: badge > 0,
            backgroundColor: kOrange,
            textColor: Colors.white,
            label: Text(badge > 99 ? '99+' : '$badge',
                style: const TextStyle(fontWeight: FontWeight.w800)),
            child: Icon(item.icon,
                size: 22,
                color: selected ? Colors.white : const Color(0xFF9FB0C8)),
          );
    return Semantics(
      button: true,
      selected: selected,
      label: item.label,
      excludeSemantics: true,
      onTap: onTap,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Center(
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 260),
            curve: Curves.easeOutCubic,
            height: 46,
            padding: EdgeInsets.symmetric(horizontal: selected ? 14 : 0),
            decoration: BoxDecoration(
              color: selected ? kOrange : Colors.transparent,
              borderRadius: BorderRadius.circular(23),
              boxShadow: selected
                  ? const [
                      BoxShadow(
                          color: Color(0x66F8620A),
                          blurRadius: 14,
                          offset: Offset(0, 5))
                    ]
                  : null,
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                icon,
                if (selected) ...[
                  const SizedBox(width: 7),
                  Flexible(
                    child: Text(
                      item.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: Colors.white),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
