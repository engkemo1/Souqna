import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/api/api_client.dart';
import 'package:souqna_mobile/models/visual.dart';
import 'package:souqna_mobile/screens/visual_search_screen.dart';
import 'package:souqna_mobile/widgets/photo_crop.dart';

Map<String, dynamic> _card(int id) => {
      'id': id,
      'slug': 'p$id',
      'name': {'ar': 'هودي $id', 'en': ''},
      'price': 500,
      'store': {
        'slug': 's',
        'name': {'ar': 'محل', 'en': ''},
      },
    };

void main() {
  test('the frame stays inside the photo and never collapses', () {
    final moved = moveCrop(kCropStart, CropPart.move, 5, -5);
    expect(moved.right, closeTo(1, 1e-9));
    expect(moved.top, closeTo(0, 1e-9));
    expect(moved.width, closeTo(kCropStart.width, 1e-9));
    final small = moveCrop(kCropStart, CropPart.topLeft, 5, 5);
    expect(small.width, closeTo(kCropMin, 1e-9));
    expect(small.height, closeTo(kCropMin, 1e-9));
    expect(moveCrop(kCropStart, CropPart.bottomRight, 5, 5).bottomRight, const Offset(1, 1));
  });

  test('the frame is sent the way the server reads it', () {
    expect(cropParam(const Rect.fromLTRB(0.1, 0.25, 0.9, 1)), '0.1000,0.2500,0.9000,1.0000');
  });

  test('pieces with matches come first, the close ones are listed once', () {
    final r = VisualResult.fromJson({
      'groups': [
        {'type': 'tops', 'label': 'تيشيرتات', 'items': [_card(1)], 'similar': [_card(2)]},
        {'type': 'shoes', 'label': 'أحذية', 'items': <Object>[], 'similar': [_card(2), _card(3)]},
      ],
    });
    expect(r.matched.map((g) => g.type), ['tops']);
    expect(r.similarFor(r.matched.first).map((p) => p.id), [2]);
    expect(r.similarFor(null).map((p) => p.id), [2, 3]);
  });

  test('errors tell the shopper what to do', () {
    expect(visualErrorText(ApiException(422, 'photo_unreadable', 'x')), contains('سكرين شوت'));
    expect(piecesText(2), 'قطعتين');
    expect(piecesText(5), '5 قطع');
  });
}
