import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../state/favorites.dart';
import '../theme.dart';
import 'account_screen.dart';
import 'departments_screen.dart';
import 'favorites_screen.dart';
import 'home_screen.dart';
import 'services_screen.dart';

/// The shopper app frame: a custom bottom bar like the website's phone layout
/// (home, sections, services, favourites, account).
class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;

  static const _pages = <Widget>[
    HomeScreen(),
    DepartmentsScreen(),
    ServicesScreen(),
    FavoritesScreen(),
    AccountScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    final favorites = context.watch<FavoritesState>().count;
    return Scaffold(
      body: IndexedStack(index: _index, children: _pages),
      bottomNavigationBar: _BottomBar(
        index: _index,
        onTap: (i) => setState(() => _index = i),
        favorites: favorites,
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

const _items = <_Item>[
  _Item('الرئيسية', LucideIcons.house, LucideIcons.house),
  _Item('الأقسام', LucideIcons.layoutGrid, LucideIcons.layoutGrid),
  _Item('الخدمات', LucideIcons.sparkles, LucideIcons.sparkles),
  _Item('المفضلة', LucideIcons.heart, LucideIcons.heart),
  _Item('حسابي', LucideIcons.user, LucideIcons.user),
];

class _BottomBar extends StatelessWidget {
  const _BottomBar({required this.index, required this.onTap, required this.favorites});

  final int index;
  final ValueChanged<int> onTap;
  final int favorites;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: kLine)),
        boxShadow: [BoxShadow(color: Color(0x14031E3F), blurRadius: 16, offset: Offset(0, -4))],
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 64,
          child: Row(
            children: [
              for (var i = 0; i < _items.length; i++)
                Expanded(
                  child: _Tab(
                    item: _items[i],
                    selected: i == index,
                    badge: i == 3 ? favorites : 0,
                    onTap: () => onTap(i),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({required this.item, required this.selected, required this.badge, required this.onTap});

  final _Item item;
  final bool selected;
  final int badge;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? kNavy : kMuted;
    Widget icon = Icon(selected ? item.activeIcon : item.icon, size: 24, color: selected ? kOrange : kMuted);
    if (badge > 0) {
      icon = Badge(label: Text('$badge'), backgroundColor: kSale, child: icon);
    }
    return InkWell(
      onTap: onTap,
      child: Stack(
        alignment: Alignment.topCenter,
        children: [
          AnimatedContainer(
            duration: const Duration(milliseconds: 200),
            width: selected ? 34 : 0,
            height: 3,
            decoration: const BoxDecoration(
              color: kOrange,
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(4)),
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(top: 9),
            child: Column(
              children: [
                icon,
                const SizedBox(height: 3),
                Text(
                  item.label,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                    color: color,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
