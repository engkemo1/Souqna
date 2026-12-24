import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../push/push_service.dart';
import '../util/app_links.dart';

import '../theme.dart';
import '../widgets/push_banner.dart';
import 'account_screen.dart';
import 'departments_screen.dart';
import 'home_screen.dart';
import 'services_screen.dart';
import 'twila_screen.dart';

/// The shopper app frame: a custom bottom bar like the website's phone layout
/// (home, sections, services, favourites, account).
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;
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
    _linkSub?.cancel();
    _msgSub?.cancel();
    _openSub?.cancel();
    super.dispose();
  }

  static const _pages = <Widget>[
    HomeScreen(),
    DepartmentsScreen(),
    ServicesScreen(),
    AccountScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      extendBody: true,
      body: IndexedStack(index: _index, children: _pages),
      bottomNavigationBar: _BottomBar(
        index: _index,
        // Twila is a chat page opened on top; the other four swap the tab.
        onTap: (i) {
          if (i == _twilaSlot) {
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const TwilaScreen()));
            return;
          }
          setState(() => _index = i > _twilaSlot ? i - 1 : i);
        },
      ),
    );
  }
}

class _Item {
  const _Item(this.label, this.icon, this.activeIcon);

  final String label;
  final IconData icon;
  final IconData activeIcon;
}

/// Position of Twila in the bar (the pages list has no entry for it).
const _twilaSlot = 3;

const _items = <_Item>[
  _Item('الرئيسية', LucideIcons.house, LucideIcons.house),
  _Item('الأقسام', LucideIcons.layoutGrid, LucideIcons.layoutGrid),
  _Item('الخدمات', LucideIcons.sparkles, LucideIcons.sparkles),
  _Item('تويلا', LucideIcons.messageCircle, LucideIcons.messageCircle),
  _Item('حسابي', LucideIcons.user, LucideIcons.user),
];

/// A floating navy pill: icons rest quietly, the open tab grows into an orange capsule with its name.
class _BottomBar extends StatelessWidget {
  const _BottomBar({required this.index, required this.onTap});

  /// Index among the pages (Twila is not one of them).
  final int index;
  final ValueChanged<int> onTap;

  bool _selected(int slot) =>
      slot != _twilaSlot && (slot > _twilaSlot ? slot - 1 : slot) == index;

  @override
  Widget build(BuildContext context) {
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
      required this.onTap});

  final _Item item;
  final bool selected;
  final bool isTwila;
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
        : Icon(item.icon,
            size: 22, color: selected ? Colors.white : const Color(0xFF9FB0C8));
    return GestureDetector(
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
    );
  }
}
