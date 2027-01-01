/// Where a website-style link leads. Pure (no widgets), so every kind of link is covered by a test.
enum LinkKind {
  none,
  home,
  account,
  orders,
  stores,
  store,
  product,
  search,
  departments,
  visual,
  request,
  customDesign,
  bride,
  bridePage,
  services,
  trackLookup,
  track,
  cart,
  invite,
  favorites,
  vote,
  sharedList,
  near,
  occasion,
  about,

  /// One of our own pages the app has no screen for: shown inside the app.
  sitePage,

  /// Someone else's site, WhatsApp, a phone number or an email.
  outside,
}

class LinkTarget {
  const LinkTarget(this.kind, {this.uri, this.a = '', this.b = '', this.query = const {}});

  final LinkKind kind;

  /// The full address, for [LinkKind.sitePage] and [LinkKind.outside].
  final Uri? uri;

  /// Path pieces: the shop / section slug or the order token, then the product slug.
  final String a;
  final String b;
  final Map<String, String> query;

  /// Understands `/search?sale=1`, `https://twistegy.com/about`, `tel:...`, `https://wa.me/...`, `www.example.com`.
  static LinkTarget parse(String href, {String site = 'https://twistegy.com'}) {
    try {
      return _parse(href, site);
    } catch (_) {
      return const LinkTarget(LinkKind.none); // a mistyped address in a banner must not break the page
    }
  }

  static LinkTarget _parse(String href, String site) {
    var text = href.trim();
    if (text.isEmpty || text == '#') return const LinkTarget(LinkKind.none);
    if (RegExp(r'^[\w-]+(\.[\w-]+)+(/|$)').hasMatch(text)) text = 'https://$text'; // `wa.me/20...` typed without https
    final given = Uri.parse(text);
    final own = given.host == 'twistegy.com' || given.host == 'www.twistegy.com';
    if (given.hasScheme && !own) return LinkTarget(LinkKind.outside, uri: given);

    final path = given.path;
    final parts = given.pathSegments.where((s) => s.isNotEmpty).toList();
    final q = given.queryParameters;
    LinkTarget to(LinkKind kind, {String a = '', String b = ''}) => LinkTarget(kind, a: a, b: b, query: q);
    final page = Uri.parse(site).replace(path: path.startsWith('/') ? path : '/$path', query: given.hasQuery ? given.query : null);
    final sitePage = LinkTarget(LinkKind.sitePage, uri: page, query: q);

    if (parts.isEmpty) return to(LinkKind.home);
    final second = parts.length > 1 ? parts[1] : '';
    switch (parts.first) {
      case 's':
        if (second.isEmpty) return to(LinkKind.stores);
        if (parts.length >= 4 && parts[2] == 'p') return to(LinkKind.product, a: second, b: parts[3]);
        return to(LinkKind.store, a: second);
      case 'c':
        return second.isEmpty ? to(LinkKind.departments) : to(LinkKind.search, a: second, b: parts.length > 2 ? parts[2] : ''); // /c/<section>/<kind>
      case 'track':
        return second.length >= 8 ? to(LinkKind.track, a: second) : to(LinkKind.trackLookup);
      case 'bride':
        return second.length >= 8 ? to(LinkKind.bridePage, a: second) : to(LinkKind.bride);
      case 'vote':
        return second.length >= 8 ? to(LinkKind.vote, a: second) : to(LinkKind.favorites);
      case 'list':
        return second.length >= 8 ? to(LinkKind.sharedList, a: second) : to(LinkKind.favorites);
      case 'account':
        return to(q['tab'] == 'orders' ? LinkKind.orders : LinkKind.account);
    }
    if (parts.length > 1) return sitePage;
    return switch (parts.first) {
      'search' => to(LinkKind.search, a: q['department'] ?? ''),
      'stores' => to(LinkKind.stores),
      'categories' => to(LinkKind.departments),
      'visual' => to(LinkKind.visual),
      'request' => to(LinkKind.request),
      'custom-design' => to(LinkKind.customDesign),
      'jihaz' => to(LinkKind.bride),
      'services' => to(LinkKind.services),
      'market-cart' || 'cart' || 'market-checkout' => to(LinkKind.cart),
      'invite' => to(LinkKind.invite),
      'favorites' => to(LinkKind.favorites),
      'near' => to(LinkKind.near),
      'ramadan' || 'eid' => to(LinkKind.occasion, a: parts.first),
      'about' => to(LinkKind.about),
      _ => sitePage,
    };
  }
}
