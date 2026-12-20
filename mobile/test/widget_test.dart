import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/theme.dart';

void main() {
  test('buildTheme returns a usable theme', () {
    final theme = buildTheme();
    expect(theme.colorScheme, isNotNull);
  });
}
