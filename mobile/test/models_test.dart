import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:souqna_mobile/api/api_client.dart';
import 'package:souqna_mobile/data/repository.dart';
import 'package:souqna_mobile/models/bilingual.dart';
import 'package:souqna_mobile/models/media.dart';
import 'package:souqna_mobile/models/order.dart';
import 'package:souqna_mobile/models/owner.dart';
import 'package:souqna_mobile/models/product.dart';
import 'package:souqna_mobile/util/format.dart';

void main() {
  group('formatting', () {
    test('groups thousands and keeps decimals only when needed', () {
      expect(formatEgp(1250), '1,250 ج.م');
      expect(formatEgp(99.5), '99.50 ج.م');
      expect(formatEgp(0), '0 ج.م');
      expect(formatEgp(1234567), '1,234,567 ج.م');
    });

    test('signed deltas', () {
      expect(formatDelta(12.4), '+12%');
      expect(formatDelta(-3), '-3%');
      expect(formatDelta(0), '0%');
    });

    test('dates: empty for unknown input', () {
      expect(formatDateTime(null), '');
      expect(formatDateTime('not a date'), '');
    });
  });

  group('Bilingual', () {
    test('prefers Arabic and falls back to English', () {
      expect(const Bilingual(ar: 'قميص', en: 'Shirt').pick(), 'قميص');
      expect(const Bilingual(ar: '', en: 'Shirt').pick(), 'Shirt');
      expect(const Bilingual(ar: '', en: 'Shirt').pick(arabic: false), 'Shirt');
    });
  });

  group('ProductCard', () {
    test('parses a server card and keeps only usable colours', () {
      final card = ProductCard.fromJson({
        'id': 7,
        'slug': 'shirt-1',
        'name': {'ar': 'قميص', 'en': 'Shirt'},
        'price': 450,
        'compareAt': 600,
        'discount': 25,
        'stock': 'low',
        'image': {
          'urls': {'sm': '/media/a/sm.webp', 'md': '/media/a/md.webp'},
        },
        'colors': [
          {'hex': '#1B1B1B'},
          {'hex': ''},
        ],
      });
      expect(card.id, 7);
      expect(card.name.pick(), 'قميص');
      expect(card.discount, 25);
      expect(card.isOutOfStock, isFalse);
      expect(card.colors.length, 1);
      expect(card.image!.url(preferred: 'sm'), endsWith('/media/a/sm.webp'));
    });

    test('builds rendition URLs from serializeMedia base + sizes', () {
      final image = MediaImage.fromJson({
        'id': 3,
        'base': '/media/12/abc123',
        'sizes': [
          {'name': 'sm', 'width': 400},
          {'name': 'lg', 'width': 1400},
        ],
        'formats': ['webp', 'jpg'],
      })!;
      expect(image.url(preferred: 'lg'), endsWith('/media/12/abc123/lg.webp'));
      // A size the photo does not have falls back to the next available one.
      expect(image.url(preferred: 'xl'), endsWith('/media/12/abc123/lg.webp'));
      expect(image.urls['original'], '/media/12/abc123/original.jpg');
    });

    test('tryFromJson returns null without an id', () {
      expect(ProductCard.tryFromJson({'slug': 'x'}), isNull);
    });
  });

  group('Quote', () {
    test('flags lines with stock problems and finds lines by product and variant', () {
      final quote = Quote.fromJson({
        'lines': [
          {
            'productId': 1,
            'variantId': 10,
            'name': {'ar': 'تيشيرت', 'en': 'Tee'},
            'price': 200,
            'qty': 2,
            'available': 1,
            'error': 'insufficient_stock',
          },
          {
            'productId': 2,
            'variantId': null,
            'name': {'ar': 'بنطلون', 'en': 'Pants'},
            'price': 300,
            'qty': 1,
            'available': 5,
          },
        ],
        'subtotal': 700,
        'discount': 0,
        'shipping': 50,
        'total': 750,
      });
      expect(quote.hasErrors, isTrue);
      expect(quote.total, 750);
      expect(quote.lineFor(1, 10)?.error, 'insufficient_stock');
      expect(quote.lineFor(2, null)?.error, isNull);
      expect(quote.lineFor(3, null), isNull);
    });
  });

  group('owner models', () {
    test('OwnerOrdersPage keeps at least one page and reads counts', () {
      final page = OwnerOrdersPage.fromJson({
        'items': [],
        'total': 0,
        'page': 1,
        'pages': 0,
        'counts': {'all': 0, 'pending': 0},
      });
      expect(page.pages, 1);
      expect(page.counts['all'], 0);
    });

    test('OwnerOrderDetail reads the raw created_at of events', () {
      final detail = OwnerOrderDetail.fromJson({
        'id': 5,
        'number': 'AB-10001',
        'status': 'pending',
        'next': ['confirmed', 'cancelled'],
        'customer': {'name': 'Ahmed', 'phone': '01012345678'},
        'total': 300,
        'items': [],
        'events': [
          {'status': 'pending', 'note': null, 'created_at': '2026-12-20T10:00:00.000Z'},
        ],
      });
      expect(detail.next, ['confirmed', 'cancelled']);
      expect(detail.events.single.createdAt, '2026-12-20T10:00:00.000Z');
      expect(detail.customerName, 'Ahmed');
    });

    test('OwnerSession without a store is still valid for a user', () {
      final session = OwnerSession.fromJson({
        'token': 't',
        'user': {'id': 1, 'name': 'A', 'email': 'a@b.c', 'role': 'owner', 'mustChangePassword': true},
        'store': null,
      });
      expect(session.store, isNull);
      expect(session.user!.mustChangePassword, isTrue);
    });
  });

  group('API client', () {
    test('turns the server error envelope into an ApiException', () async {
      final mock = MockClient((_) async => http.Response(
            jsonEncode({
              'error': {'code': 'cart_changed', 'message': 'Some items changed.', 'fields': {}},
            }),
            409,
            headers: {'content-type': 'application/json'},
          ));
      final repo = Repository(ApiClient(client: mock, baseUrl: 'http://test/api'));
      await expectLater(
        repo.placeOrder('shop', {'items': []}),
        throwsA(
          isA<ApiException>()
              .having((e) => e.statusCode, 'status', 409)
              .having((e) => e.code, 'code', 'cart_changed'),
        ),
      );
    });

    test('loads marketplace stores and skips malformed entries', () async {
      final mock = MockClient((request) async {
        expect(request.url.path, '/api/marketplace');
        return http.Response(
          jsonEncode({
            'stores': [
              {'id': 1, 'slug': 'ahmed-fashion', 'name': {'ar': 'احمد', 'en': 'Ahmed'}},
              {'slug': 'broken'},
            ],
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      });
      final repo = Repository(ApiClient(client: mock, baseUrl: 'http://test/api'));
      final stores = await repo.marketplaceStores();
      expect(stores.map((s) => s.slug), ['ahmed-fashion']);
    });

    test('network failures become a readable ApiException', () async {
      final mock = MockClient((_) async => throw http.ClientException('no route'));
      final client = ApiClient(client: mock, baseUrl: 'http://test/api');
      await expectLater(
        client.get('/marketplace'),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'network')),
      );
    });
  });
}
