import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/util/link_target.dart';

void main() {
  LinkTarget at(String href) => LinkTarget.parse(href);

  test('our own pages open on their screens, with or without the site address', () {
    for (final site in ['', 'https://twistegy.com', 'https://www.twistegy.com']) {
      expect(at('$site/about').kind, LinkKind.about);
      expect(at('$site/stores').kind, LinkKind.stores);
      expect(at('$site/account').kind, LinkKind.account);
      expect(at('$site/account?tab=orders').kind, LinkKind.orders);
      expect(at('$site/market-cart?coupon=ABC').query['coupon'], 'ABC');
      expect(at('$site/search?department=men').a, 'men');
      expect(at('$site/c/women').a, 'women');
      expect(at('$site/s/nerval').kind, LinkKind.store);
      expect(at('$site/track').kind, LinkKind.trackLookup);
      expect(at('$site/track/abcdefgh12').kind, LinkKind.track);
    }
    expect(at('/').kind, LinkKind.home);
    expect(at('https://twistegy.com').kind, LinkKind.home);
  });

  test('a product link keeps its Arabic slug, encoded or not', () {
    final plain = at('/s/berry/p/سوت');
    final encoded = at('https://twistegy.com/s/berry/p/%D8%B3%D9%88%D8%AA');
    expect(plain.kind, LinkKind.product);
    expect(plain.b, 'سوت');
    expect(encoded.b, 'سوت');
  });

  test('pages without a screen keep one correct address', () {
    // was https://twistegy.comhttps://twistegy.com/legal/privacy
    for (final href in ['/legal/privacy', 'https://twistegy.com/legal/privacy']) {
      expect(at(href).kind, LinkKind.sitePage);
      expect('${at(href).uri}', 'https://twistegy.com/legal/privacy');
    }
    expect('${at('/join?from=app').uri}', 'https://twistegy.com/join?from=app');
  });

  test('the bride page opens on its own screen', () {
    expect(at('/jihaz').kind, LinkKind.bride);
    expect(at('/bride/AbCdEf123456').kind, LinkKind.bridePage);
    expect(at('https://twistegy.com/bride/AbCdEf123456').a, 'AbCdEf123456');
  });

  test('everything else goes outside, and a broken address does nothing', () {
    expect(at('tel:01206928670').kind, LinkKind.outside);
    expect(at('mailto:a@b.com').kind, LinkKind.outside);
    expect('${at('wa.me/201206928670').uri}', 'https://wa.me/201206928670');
    expect('${at('www.example.com').uri}', 'https://www.example.com');
    for (final bad in ['', '  ', '#', 'https://[oops']) {
      expect(at(bad).kind, LinkKind.none);
    }
  });
}
