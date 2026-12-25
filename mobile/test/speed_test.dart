import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:souqna_mobile/api/api_client.dart';
import 'package:souqna_mobile/data/repository.dart';
import 'package:souqna_mobile/models/media.dart';

void main() {
  test('a photo is downloaded in the smallest size that is still sharp', () {
    final photo = MediaImage.fromJson({
      'base': 'https://media.test/1/a',
      'sizes': [
        for (final s in ['thumb', 'sm', 'md', 'lg']) {'name': s},
      ],
    })!;
    expect(photo.best(120), endsWith('/thumb.webp'));
    expect(photo.best(412), endsWith('/sm.webp')); // a home shelf card on most phones
    expect(photo.best(560), endsWith('/md.webp'));
    expect(photo.best(1080), endsWith('/lg.webp'));
    expect(photo.best(4000), endsWith('/lg.webp'));
    final onlySmall = MediaImage.fromJson({
      'base': 'https://media.test/1/b',
      'sizes': [
        {'name': 'sm'},
      ],
    })!;
    expect(onlySmall.best(1080), endsWith('/sm.webp'));
  });

  test('the same page of data is asked for once, until it is refreshed; failures are not remembered', () async {
    var calls = 0;
    var broken = true;
    final repo = Repository(ApiClient(
      baseUrl: 'https://shop.test/api',
      client: MockClient((_) async {
        calls++;
        return broken ? http.Response('{}', 500) : http.Response('{"store":{"id":1,"slug":"a","name":{"ar":"A"}},"categories":[]}', 200);
      }),
    ));
    await expectLater(repo.storeHome('a'), throwsA(isA<ApiException>()));
    broken = false;
    final both = await Future.wait([repo.storeHome('a'), repo.storeHome('a')]);
    expect(both.map((s) => s.store.slug), ['a', 'a']);
    await repo.storeHome('a');
    expect(calls, 2);
    repo.forget();
    await repo.storeHome('a');
    expect(calls, 3);
  });

  test('a big answer read on another thread is the same answer', () async {
    final body = '{"store":{"id":1,"slug":"big","name":{"ar":"محل"}},"categories":[],"pad":"${'x' * 60000}"}';
    final repo = Repository(ApiClient(baseUrl: 'https://shop.test/api', client: MockClient((_) async => http.Response(body, 200, headers: {'content-type': 'application/json; charset=utf-8'}))));
    expect((await repo.storeHome('big')).store.name.pick(), 'محل');
  });
}
