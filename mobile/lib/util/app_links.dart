import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config/app_config.dart';
import '../screens/about_screen.dart';
import '../screens/bride_box_screen.dart';
import '../screens/bride_form_screen.dart';
import '../screens/cart_screen.dart';
import '../screens/custom_design_screen.dart';
import '../screens/departments_screen.dart';
import '../screens/favorites_screen.dart';
import '../screens/friend_vote_screen.dart';
import '../screens/invite_screen.dart';
import '../screens/my_orders_screen.dart';
import '../screens/near_screen.dart';
import '../screens/occasion_screen.dart';
import '../screens/product_screen.dart';
import '../screens/search_screen.dart';
import '../screens/shared_list_screen.dart';
import '../screens/sourcing_screen.dart';
import '../screens/store_screen.dart';
import '../screens/stores_screen.dart';
import '../screens/track_lookup_screen.dart';
import '../screens/track_screen.dart';
import '../screens/visual_search_screen.dart';
import 'link_target.dart';
import 'pending_coupon.dart';

/// The bottom-bar page a link asked for (0 home, 1 sections, 2 services, 3 account). The shell listens, switches and sets it back to null.
final shellPage = ValueNotifier<int?>(null);

/// Opens any link of the app, a banner, a story or an alert: our own pages on their screen, the pages the app has no screen
/// for inside the app, and everything else (WhatsApp, phone, other sites) outside. A link that cannot open says so.
Future<void> openAppLink(BuildContext context, String href, {bool external = false}) async {
  final link = LinkTarget.parse(href, site: AppConfig.apiBase);
  final nav = Navigator.of(context);
  void push(Widget w) => nav.push(MaterialPageRoute<void>(builder: (_) => w));
  void tab(int page) {
    nav.popUntil((r) => r.isFirst);
    shellPage.value = page;
  }

  final q = link.query;
  switch (link.kind) {
    case LinkKind.none:
      return;
    case LinkKind.home:
      tab(0);
    case LinkKind.account:
      tab(3);
    case LinkKind.orders:
      push(const MyOrdersScreen());
    case LinkKind.stores:
      push(const StoresScreen());
    case LinkKind.store:
      push(StoreScreen(slug: link.a));
    case LinkKind.product:
      push(ProductScreen(storeSlug: link.a, storeName: '', productSlug: link.b));
    case LinkKind.search:
      push(SearchScreen(department: link.a.isEmpty ? null : link.a, kind: link.b, query: q['q'] ?? '', sale: q['sale'] == '1', sort: q['sort'] ?? 'relevance'));
    case LinkKind.departments:
      push(const DepartmentsScreen());
    case LinkKind.visual:
      push(const VisualSearchScreen());
    case LinkKind.request:
      push(SourcingScreen(title: q['title'] ?? ''));
    case LinkKind.customDesign:
      push(CustomDesignScreen(kind: q['kind']));
    case LinkKind.bride:
      push(const BrideFormScreen());
    case LinkKind.bridePage:
      push(BrideBoxScreen(token: link.a));
    case LinkKind.services:
      tab(2);
    case LinkKind.trackLookup:
      push(const TrackLookupScreen());
    case LinkKind.track:
      push(TrackScreen(token: link.a));
    case LinkKind.cart:
      final code = cleanCoupon(q['coupon']);
      if (code != null) {
        pendingCoupon.value = code;
        ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(content: Text('كود $code هيتطبّق تلقائي في صفحة الدفع')));
      }
      push(const CartScreen());
    case LinkKind.invite:
      push(InviteScreen(friendCode: q['ref']));
    case LinkKind.favorites:
      push(const FavoritesScreen());
    case LinkKind.vote:
      push(FriendVoteScreen(token: link.a));
    case LinkKind.sharedList:
      push(SharedListScreen(token: link.a));
    case LinkKind.occasion:
      push(OccasionScreen(which: link.a));
    case LinkKind.near:
      push(const NearScreen());
    case LinkKind.about:
      push(const AboutScreen());
    case LinkKind.sitePage:
      await _launch(context, link.uri!, LaunchMode.inAppBrowserView);
    case LinkKind.outside:
      await _launch(context, link.uri!, LaunchMode.externalApplication);
  }
}

/// Opens [uri]; when the phone has no app for it, says so and copies the number, email or address instead of doing nothing.
Future<void> _launch(BuildContext context, Uri uri, LaunchMode mode) async {
  final messenger = ScaffoldMessenger.maybeOf(context);
  Future<bool> attempt(LaunchMode m) async {
    try {
      return await launchUrl(uri, mode: m);
    } catch (_) {
      return false;
    }
  }

  if (await attempt(mode)) return;
  if (mode != LaunchMode.externalApplication && await attempt(LaunchMode.externalApplication)) return;
  final direct = uri.scheme == 'tel' || uri.scheme == 'mailto';
  await Clipboard.setData(ClipboardData(text: direct ? uri.path : uri.toString()));
  final what = switch (uri.scheme) { 'tel' => 'الرقم', 'mailto' => 'الإيميل', _ => 'الرابط' };
  messenger
    ?..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text('مش قادر أفتحه على الموبايل ده. نسختلك $what.')));
}
