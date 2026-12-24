import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme.dart';
import 'brand.dart';
import 'cart_button.dart';
import 'fav_button.dart';
import 'notif_button.dart';

/// The shopper app's top bar: white, the screen title on the start side and the Twist logo on the far side.
AppBar brandAppBar({required Widget title, List<Widget> actions = const [], PreferredSizeWidget? bottom, bool back = true}) {
  return AppBar(
    automaticallyImplyLeading: back,
    title: title,
    bottom: bottom,
    actions: [
      ...actions,
      const Padding(padding: EdgeInsetsDirectional.only(start: 4, end: 14), child: BrandLogo(height: 26)),
    ],
  );
}

/// The top bar of the bottom-bar tabs: no title, just the logo, with the favourites heart and the basket.
AppBar tabAppBar({List<Widget> extra = const []}) {
  return AppBar(
    automaticallyImplyLeading: false,
    titleSpacing: 16,
    title: const Align(alignment: AlignmentDirectional.centerStart, child: BrandLogo(height: 34)),
    actions: [...extra, const FavButton(), const NotifButton(), const CartButton(), const SizedBox(width: 6)],
  );
}

/// The deep-blue header used by the shop and admin apps: soft gradient, rounded bottom, the Twist mark on the far side.
AppBar navyAppBar({required String title, String? subtitle, List<Widget> actions = const []}) {
  return AppBar(
    backgroundColor: Colors.transparent,
    foregroundColor: Colors.white,
    surfaceTintColor: Colors.transparent,
    elevation: 0,
    scrolledUnderElevation: 0,
    toolbarHeight: 70,
    centerTitle: false,
    titleSpacing: 6,
    iconTheme: const IconThemeData(color: Colors.white),
    actionsIconTheme: const IconThemeData(color: Colors.white),
    systemOverlayStyle: SystemUiOverlayStyle.light,
    flexibleSpace: Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(colors: [Color(0xFF03244D), Color(0xFF0B3C78)], begin: Alignment.topRight, end: Alignment.bottomLeft),
        borderRadius: BorderRadius.vertical(bottom: Radius.circular(24)),
        boxShadow: [BoxShadow(color: Color(0x3303244D), blurRadius: 14, offset: Offset(0, 5))],
      ),
    ),
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(bottom: Radius.circular(24))),
    actions: [
      ...actions,
      const Padding(
        padding: EdgeInsetsDirectional.only(start: 4, end: 14),
        child: DecoratedBox(
          decoration: BoxDecoration(boxShadow: [BoxShadow(color: Color(0x40000000), blurRadius: 8, offset: Offset(0, 2))], borderRadius: BorderRadius.all(Radius.circular(10))),
          child: BrandMark(size: 36),
        ),
      ),
    ],
    title: Padding(
      padding: const EdgeInsetsDirectional.only(start: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          if (subtitle != null && subtitle.isNotEmpty) Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFFB9C6DA), fontSize: 11.5, fontWeight: FontWeight.w600)),
          Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w800, height: 1.2)),
        ],
      ),
    ),
  );
}

class ChromeNavItem {
  const ChromeNavItem(this.label, this.icon, this.activeIcon, {this.badge = 0});

  final String label;
  final IconData icon;
  final IconData activeIcon;
  final int badge;
}

/// A floating rounded bottom bar: the open tab becomes an orange capsule with its name.
class FloatingNavBar extends StatelessWidget {
  const FloatingNavBar({super.key, required this.items, required this.index, required this.onTap});

  final List<ChromeNavItem> items;
  final int index;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 0, 14, 10),
        child: Container(
          height: 66,
          padding: const EdgeInsets.symmetric(horizontal: 8),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(26),
            boxShadow: const [BoxShadow(color: Color(0x2603244D), blurRadius: 24, offset: Offset(0, 8))],
            border: Border.all(color: kLine),
          ),
          child: Row(
            children: [
              for (var i = 0; i < items.length; i++)
                Expanded(
                  flex: i == index ? 3 : 2,
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () => onTap(i),
                    child: Center(child: _Pill(item: items[i], selected: i == index)),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.item, required this.selected});

  final ChromeNavItem item;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    Widget icon = Icon(selected ? item.activeIcon : item.icon, size: 25, color: selected ? kOrange : const Color(0xFF7B8798));
    if (item.badge > 0) icon = Badge(label: Text('${item.badge}'), backgroundColor: kSale, child: icon);
    return AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      curve: Curves.easeOutCubic,
      height: 44,
      padding: EdgeInsets.symmetric(horizontal: selected ? 14 : 8),
      decoration: BoxDecoration(color: selected ? const Color(0xFFFFF0E4) : Colors.transparent, borderRadius: BorderRadius.circular(22)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          icon,
          if (selected) ...[
            const SizedBox(width: 6),
            Flexible(
              child: Text(item.label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: Color(0xFFB03A00))),
            ),
          ],
        ],
      ),
    );
  }
}

/// A number card with a tinted icon, like the website's dashboard tiles.
class KpiCard extends StatelessWidget {
  const KpiCard({super.key, required this.label, required this.value, required this.icon, this.tint = const Color(0xFFE8F0FE), this.ink = const Color(0xFF1A56C4), this.delta});

  final String label;
  final String value;
  final IconData icon;
  final Color tint;
  final Color ink;
  final num? delta;

  @override
  Widget build(BuildContext context) {
    final d = delta;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine), boxShadow: const [BoxShadow(color: Color(0x0A03244D), blurRadius: 14, offset: Offset(0, 5))]),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(width: 38, height: 38, decoration: BoxDecoration(color: tint, borderRadius: BorderRadius.circular(13)), child: Icon(icon, size: 20, color: ink)),
              const Spacer(),
              if (d != null)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                  decoration: BoxDecoration(color: d >= 0 ? const Color(0xFFE2F6EC) : const Color(0xFFFDE8E8), borderRadius: BorderRadius.circular(20)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Icon(d >= 0 ? Icons.trending_up_rounded : Icons.trending_down_rounded, size: 13, color: d >= 0 ? kOk : kSale),
                    const SizedBox(width: 3),
                    Text('${d.abs().toStringAsFixed(d == d.roundToDouble() ? 0 : 1)}%', style: TextStyle(color: d >= 0 ? kOk : kSale, fontWeight: FontWeight.w800, fontSize: 11.5)),
                  ]),
                ),
            ],
          ),
          const SizedBox(height: 10),
          Text(value, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: kNavy)),
          Text(label, style: const TextStyle(color: kMuted, fontSize: 12.5)),
        ],
      ),
    );
  }
}

/// A section title with an orange tick, shared by the dashboards.
class DashHeading extends StatelessWidget {
  const DashHeading(this.text, {super.key, this.trailing});

  final String text;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 6, bottom: 10),
      child: Row(
        children: [
          Container(width: 4, height: 18, decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(4))),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 16.5, fontWeight: FontWeight.w800, color: kNavy))),
          if (trailing != null) trailing!,
        ],
      ),
    );
  }
}
