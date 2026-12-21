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
      extendBody: true,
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

/// A floating navy pill: icons rest quietly, the open tab grows into an orange capsule with its name.
class _BottomBar extends StatelessWidget {
  const _BottomBar({required this.index, required this.onTap, required this.favorites});

  final int index;
  final ValueChanged<int> onTap;
  final int favorites;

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
            boxShadow: const [BoxShadow(color: Color(0x5503244D), blurRadius: 26, offset: Offset(0, 12))],
          ),
          child: Row(
            children: [
              for (var i = 0; i < _items.length; i++)
                Expanded(
                  flex: i == index ? 4 : 2,
                  child: _Tab(item: _items[i], selected: i == index, badge: i == 3 ? favorites : 0, onTap: () => onTap(i)),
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
    Widget icon = Icon(item.icon, size: 22, color: selected ? Colors.white : const Color(0xFF9FB0C8));
    if (badge > 0) {
      icon = Badge(label: Text('$badge'), backgroundColor: kOrange, textColor: Colors.white, child: icon);
    }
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
            boxShadow: selected ? const [BoxShadow(color: Color(0x66F8620A), blurRadius: 14, offset: Offset(0, 5))] : null,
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
                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: Colors.white),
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
