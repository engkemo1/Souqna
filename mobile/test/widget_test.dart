import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/models/market.dart';
import 'package:souqna_mobile/models/product.dart';
import 'package:souqna_mobile/state/favorites.dart';

Map<String, dynamic> _card(int id) => {
      'id': id,
      'slug': 'p$id',
      'name': {'ar': 'منتج $id', 'en': 'Product $id'},
      'price': 100,
      'store': {'slug': 'shop', 'name': {'ar': 'محل', 'en': 'Shop'}},
    };

void main() {
  test('a product card keeps its shop', () {
    final card = ProductCard.fromJson(_card(1));
    expect(card.storeSlug, 'shop');
    expect(card.storeName, 'محل');
  });

  test('favourites toggle on and off', () async {
    final favorites = FavoritesState();
    final card = ProductCard.fromJson(_card(1));
    await favorites.toggle(card);
    expect(favorites.isFavorite(1), isTrue);
    await favorites.toggle(card);
    expect(favorites.isFavorite(1), isFalse);
  });

  test('home shelves: offers, then departments, then new arrivals', () {
    final home = MarketHome.fromJson({
      'deals': [_card(1)],
      'newest': [_card(2)],
      'deptRails': [
        {'name': {'ar': 'رجالي'}, 'href': '/search?department=men', 'items': [_card(3)]},
      ],
    });
    expect(home.shelves.map((s) => s.title), ['عروض وتخفيضات', 'رجالي', 'وصل حديثاً']);
    expect(SearchTarget.fromHref(home.shelves[1].href).department, 'men');
  });

  test('a department shows its own photo, else the first product of a shelf inside it', () {
    final home = MarketHome.fromJson({
      'departments': [
        {'slug': 'women', 'name': {'ar': 'حريمي'}, 'image': 'https://x.test/women.webp', 'products': 9},
        {'slug': 'bags', 'name': {'ar': 'شنط'}, 'products': 5},
        {'slug': 'women_bags', 'name': {'ar': 'شنط حريمي'}, 'parent': 'bags', 'products': 5},
        {'slug': 'toys', 'name': {'ar': 'ألعاب'}, 'products': 4},
      ],
      'deptRails': [
        {'name': {'ar': 'شنط حريمي'}, 'href': '/search?department=women_bags', 'items': [{..._card(3), 'image': {'urls': {'thumb': 'https://x.test/bag.webp'}}}]},
      ],
    });
    final byslug = {for (final d in home.topDepartments) d.slug: d};
    expect(byslug['women']!.image!.url(preferred: 'thumb'), 'https://x.test/women.webp');
    expect(home.coverOf(byslug['women']!), isNull);
    expect(home.coverOf(byslug['bags']!), 'https://x.test/bag.webp');
    expect(home.coverOf(byslug['toys']!), isNull);
  });

  test('department banners are matched by slug', () {
    expect(departmentBanner('women_dresses'), 'assets/brand/dept-women.webp');
    expect(departmentBanner('kids'), 'assets/brand/dept-kids.webp');
    expect(departmentBanner('something_else'), isNull);
  });
}
