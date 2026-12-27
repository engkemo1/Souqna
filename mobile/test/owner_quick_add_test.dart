import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/util/owner_quick_add.dart';

const black = QuickColor('#111111', 'أسود', 'Black');
const red = QuickColor('#C0392B', 'أحمر', 'Red');
const jacket = QuickSection(slug: 'j', name: 'جاكيتات', noun: 'جاكيت', root: 'women');

QuickDraft draft() => QuickDraft()
  ..photos = [QuickPhoto(id: 5, base: 'x', colorHex: '#C0392B'), QuickPhoto(id: 6, base: 'y')]
  ..price = '350';

void main() {
  test('the name is put together from the picks', () {
    expect(quickName(jacket, details: ['قطيفة'], colors: [black]), 'جاكيت حريمي قطيفة أسود');
    expect(quickName(jacket, colors: [black, red]), 'جاكيت حريمي');
    expect(quickName(const QuickSection(slug: 'p', name: 'عطور', noun: 'عطر', root: 'beauty', kind: 'perfume')), '');
  });

  test('a section of several kinds: the picked one names the product and becomes its filter', () {
    const tops = QuickSection(slug: 't', name: 'بلوزات وقمصان', noun: 'بلوزة', root: 'women', typeKey: 'kind', types: [QuickType('shirt', 'قميص', 'قميص'), QuickType('blouse', 'بلوزة', 'بلوزة')]);
    expect(quickName(tops), '');
    expect(quickName(tops, type: 'shirt', colors: [black]), 'قميص حريمي أسود');
    expect(quickBody(draft()..type = 'shirt', tops, 'قميص')['attrs'], {'kind': 'shirt'});
    expect(quickBody(draft()..type = 'shirt', jacket, 'جاكيت')['attrs'], isEmpty);
  });

  test('sold without a count: every colour and size is there, nothing counted', () {
    final b = quickBody(draft()..colors = [black, red]..sizes = ['M', 'L'], jacket, 'جاكيت');
    expect((b['variants'] as List).length, 4);
    expect(b['track_stock'], false);
    expect(b['media_colors'], {'5': '#C0392B', '6': null});
    expect(b['audience'], 'women');
  });

  test('what is missing', () {
    expect(quickMissing(QuickDraft(), null, '').keys, ['media', 'section', 'price', 'name']);
    expect(quickMissing(draft()..was = '300', jacket, 'جاكيت').keys, ['price']);
    expect(quickMissing(draft()..count = true..sizes = ['M'], jacket, 'جاكيت').keys, ['qty']);
    expect(quickMissing(draft()..count = true..sizes = ['M']..grid = {quickKey(null, 'M'): '3'}, jacket, 'جاكيت'), isEmpty);
  });

  test('what was typed comes back after closing', () {
    final d = draft()
      ..section = 'j'
      ..colors = [red]
      ..sizes = ['M']
      ..count = true
      ..grid = {quickKey('#C0392B', 'M'): '2'};
    expect(QuickDraft.fromJson(d.toJson()).toJson(), d.toJson());
    expect(quickDigits('٣٥٠ ج'), '350');
  });
}
