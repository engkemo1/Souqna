import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/config/app_config.dart';

void main() {
  test('the build number in the app is the one in pubspec.yaml', () {
    final version = RegExp(r'^version:\s*\S+\+(\d+)', multiLine: true).firstMatch(File('pubspec.yaml').readAsStringSync());
    expect(AppConfig.build, int.parse(version!.group(1)!), reason: 'غيّر الرقم في lib/config/app_config.dart كمان');
  });
}
