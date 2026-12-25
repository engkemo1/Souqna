import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/models/search.dart';
import 'package:souqna_mobile/util/size_label.dart';

void main() {
  test('filters become the query the server understands', () {
    const none = SearchFilters();
    expect(none.count, 0);
    expect(none.toQuery(), isEmpty);
    final f = none.copyWith(min: '200', max: '500', sizes: {'M', 'L'}, colors: {'#1B1B1B'}, attrs: {'fit': {'slim'}, 'pattern': <String>{}});
    expect(f.count, 5); // price counts once
    expect(f.toQuery(), {'min': '200', 'max': '500', 'sizes': 'M,L', 'colors': '#1B1B1B', 'a_fit': 'slim'});
    expect(f.copyWith(sizes: {}).toQuery().containsKey('sizes'), isFalse);
  });

  test('a search answer is read with its filters, spelling help and shop', () {
    final p = SearchPage.fromJson({
      'items': <Object>[],
      'total': 0,
      'pages': 0,
      'didYouMean': 'فستان',
      'matchedStore': {'slug': 'nerval', 'name': {'ar': 'نيرفال'}},
      'facets': {
        'sizes': [{'size': 'M', 'grp': 'letters', 'n': 3}, {'size': '', 'grp': 'letters'}],
        'colors': [{'hex': '#1B1B1B', 'name': 'أسود', 'n': 2}],
        'departments': [{'slug': 'women', 'n': 7}],
        'audiences': [{'key': 'women', 'n': 7}, {'key': 'unknown', 'n': 1}],
        'attrs': [{'key': 'fit', 'name': {'ar': 'القصّة'}, 'options': [{'v': 'slim', 'ar': 'ضيق', 'n': 2}]}],
      },
    });
    expect(p.pages, 1);
    expect(p.didYouMean, 'فستان');
    expect(p.store?.name, 'نيرفال');
    expect(p.facets.sizes.single.size, 'M');
    expect(p.facets.departments['women'], 7);
    expect(p.facets.audiences.single.label, 'حريمي');
    expect(p.facets.attrs.single.options.single.label, 'ضيق');
    expect(SearchPage.fromJson(const {}).facets.sizes, isEmpty);
  });

  test('children sizes are shown in words, other sizes untouched', () {
    expect(sizeLabel('3Y'), '3 سنين');
    expect(sizeLabel('1Y'), 'سنة');
    expect(sizeLabel('2y'), 'سنتين');
    expect(sizeLabel('12Y'), '12 سنة');
    expect(sizeLabel('2-5Y'), '2–5 سنين');
    expect(sizeLabel('6-12M'), '6–12 شهر');
    expect(sizeLabel('XL'), 'XL');
    expect(sizeLabel('42'), '42');
  });
}
