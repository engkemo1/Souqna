import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/state/saved.dart';
import 'package:souqna_mobile/util/my_size.dart';

class _Memory implements KeyValueStorage {
  final values = <String, String>{};
  @override
  Future<String?> read(String key) async => values[key];
  @override
  Future<void> write(String key, String value) async => values[key] = value;
}

void main() {
  test('the last size is offered on the next piece of the same group', () async {
    final my = MySize(storage: _Memory());
    await my.remember('men', ['L', 'XXL'], 'XXL');
    expect(await my.of('men', ['XL', '2xl']), '2xl');
    expect(await my.of('women', ['XL', 'XXL']), isNull);
    expect(await my.of('men', ['M', 'L']), isNull);
    await my.remember('men', ['32', '34'], '34');
    expect(await my.of('men', ['32', '34']), '34');
    expect(await my.of('men', ['L', 'XXL']), 'XXL');
    expect(await my.of('', ['L', 'XXL']), isNull);
  });
}
