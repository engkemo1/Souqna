import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config/app_config.dart';
import '../screens/cart_screen.dart';
import '../screens/custom_design_screen.dart';
import '../screens/departments_screen.dart';
import '../screens/favorites_screen.dart';
import '../screens/invite_screen.dart';
import '../screens/product_screen.dart';
import '../screens/search_screen.dart';
import '../screens/services_screen.dart';
import '../screens/sourcing_screen.dart';
import '../screens/store_screen.dart';
import '../screens/track_lookup_screen.dart';
import '../screens/track_screen.dart';
import 'pending_coupon.dart';
import '../screens/visual_search_screen.dart';

/// Opens a website-style link (`/search?sale=1`, `/s/shop`, `/request`...) inside the app when the
/// app has that screen, otherwise in the browser. Banners from the admin panel use these links.
Future<void> openAppLink(BuildContext context, String href, {bool external = false}) async {
  if (href.isEmpty) return;
  final nav = Navigator.of(context);
  void push(Widget w) => nav.push(MaterialPageRoute(builder: (_) => w));

  final given = Uri.tryParse(href);
  // A link to our own website opens the matching screen in the app (cart with coupon, order tracking, product...).
  final own = given != null && (given.scheme == 'https' || given.scheme == 'http') && (given.host == 'twistegy.com' || given.host == 'www.twistegy.com');
  if (!own && (external || href.startsWith('http://') || href.startsWith('https://'))) {
    await launchUrl(Uri.parse(href), mode: LaunchMode.externalApplication);
    return;
  }
  final uri = own ? Uri(path: given.path, query: given.hasQuery ? given.query : null) : given;
  if (uri == null) return;
  final path = uri.path.isEmpty ? '/' : uri.path;
  final q = uri.queryParameters;
  final parts = path.split('/').where((s) => s.isNotEmpty).toList();

  if (path == '/' || path == '/stores') return;
  if (path == '/search') {
    push(SearchScreen(
      department: q['department'],
      query: q['q'] ?? '',
      sale: q['sale'] == '1',
      sort: q['sort'] ?? 'relevance',
    ));
  } else if (parts.length == 2 && parts[0] == 'c') {
    push(SearchScreen(department: parts[1]));
  } else if (path == '/categories') {
    push(const DepartmentsScreen());
  } else if (path == '/visual') {
    push(const VisualSearchScreen());
  } else if (path == '/request') {
    push(SourcingScreen(title: q['title'] ?? ''));
  } else if (path == '/custom-design') {
    push(CustomDesignScreen(kind: q['kind']));
  } else if (path == '/services') {
    push(const ServicesScreen());
  } else if (path == '/track') {
    push(const TrackLookupScreen());
  } else if (parts.length == 2 && parts[0] == 'track' && parts[1].length >= 8) {
    push(TrackScreen(token: parts[1]));
  } else if (path == '/market-cart' || path == '/cart') {
    final code = cleanCoupon(q['coupon']);
    if (code != null) {
      pendingCoupon.value = code;
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(content: Text('كود $code هيتطبّق تلقائي في صفحة الدفع')));
    }
    push(const CartScreen());
  } else if (path == '/account' || path.startsWith('/account/')) {
    return; // the account tab is already one tap away
  } else if (path == '/invite') {
    push(InviteScreen(friendCode: q['ref']));
  } else if (path == '/favorites') {
    push(const FavoritesScreen());
  } else if (parts.length >= 2 && parts[0] == 's') {
    if (parts.length >= 4 && parts[2] == 'p') {
      push(ProductScreen(storeSlug: parts[1], storeName: '', productSlug: parts[3]));
    } else {
      push(StoreScreen(slug: parts[1]));
    }
  } else {
    await launchUrl(Uri.parse('${AppConfig.apiBase}$href'), mode: LaunchMode.externalApplication);
  }
}
