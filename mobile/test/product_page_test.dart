import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/models/product.dart';
import 'package:souqna_mobile/util/color_name.dart';
import 'package:souqna_mobile/util/delivery_days.dart';
import 'package:souqna_mobile/util/size_label.dart';

ProductDetail _product({required bool trackStock}) => ProductDetail.fromJson({
      'id': 1,
      'slug': 'suit',
      'name': {'ar': 'سوت'},
      'price': 100,
      'trackStock': trackStock,
      'colors': [
        {'hex': '#6E2433', 'name_ar': 'نبيتي', 'name_en': 'Burgundy'},
        {'hex': '#1F2B4D'},
      ],
      'variants': [
        {'id': 1, 'color': '#6E2433', 'size': 'M', 'stock': 0},
        {'id': 2, 'color': '#6E2433', 'size': 'L', 'stock': 2},
        {'id': 3, 'color': '#1F2B4D', 'size': 'M', 'stock': 1},
      ],
    });

void main() {
  test('every colour has a name: the shop one, or the closest known colour', () {
    final p = _product(trackStock: true);
    expect(p.card.colors.map((c) => c.name), ['نبيتي', 'كحلي']);
    expect(colorNameOf('#111111'), 'أسود');
    expect(colorNameOf('أحمر'), '');
    expect(colorNameOf('#00FF00'), '');
  });

  test('sold out and never listed combinations cannot be bought', () {
    final p = _product(trackStock: true);
    expect(p.canBuy(), isTrue);
    expect(p.canBuy(color: '#6E2433', size: 'M'), isFalse);
    expect(p.canBuy(color: '#6E2433', size: 'L'), isTrue);
    expect(p.canBuy(color: '#1F2B4D', size: 'L'), isFalse);
    final untracked = _product(trackStock: false);
    expect(untracked.canBuy(color: '#6E2433', size: 'M'), isTrue);
    expect(untracked.canBuy(color: '#1F2B4D', size: 'L'), isFalse);
  });

  test('details are written in words, without the shop-only ones', () {
    final rows = productSpecs(
      {'fit': 'relaxed', 'occasion': ['daily', 'work'], 'cost': 5, 'material': 'leather', 'lined': true},
      [
        {'key': 'material', 'ar': 'الخامة', 'options': <Object>[]},
        {'key': 'fit', 'ar': 'القصّة', 'options': [{'v': 'relaxed', 'ar': 'واسع'}]},
        {'key': 'occasion', 'ar': 'المناسبة', 'options': [{'v': 'daily', 'ar': 'يومي'}, {'v': 'work', 'ar': 'شغل'}]},
        {'key': 'cost', 'ar': 'التكلفة', 'merchant_only': true},
        {'key': 'lined', 'ar': 'مبطّن'},
      ],
      skip: {'material'},
    );
    expect(rows.map((r) => '${r.label}: ${r.value}'), ['القصّة: واسع', 'المناسبة: يومي · شغل', 'مبطّن: أيوه']);
  });

  test('delivery is said in days people know', () {
    final today = DateTime(2026, 12, 30);
    final near = storeArrivalLines(deliveryDays: 1, nearBanha: true, today: today);
    expect(near.map((l) => l.place), ['داخل بنها', 'خارج بنها']);
    expect(near.first.text, 'يوصلك بكرة');
    expect(near.last.text, 'يوصلك من بكرة لـ السبت 2 يناير');
    expect(storeArrivalLines(deliveryDays: 2, nearBanha: false, today: today).single.text, 'يوصلك من بعد بكرة لـ السبت 2 يناير');
    expect(exchangeLabel(0), '');
    expect(exchangeLabel(3), 'استبدال خلال 3 أيام');
    expect(exchangeLabel(14), 'استبدال خلال 14 يوم');
  });

  test('free size reads as people say it', () {
    expect(sizeLabel('Free size'), 'فري سايز');
    expect(sizeLabel('one size'), 'فري سايز');
    expect(sizeLabel('M-l'), 'M-L');
    expect(sizeLabel('Xl-xxl'), 'XL-XXL');
    expect(sizeLabel('2xl'), '2XL');
    expect(sizeLabel('42'), '42');
    expect(shopsText(2), 'محلين');
    expect(shopsText(5), '5 محلات');
  });
}
