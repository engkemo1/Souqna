/// Build-time configuration. The apps talk to the live server by default, so any phone works.
/// To test against a server on your own computer, override it:
///   Android emulator: flutter run --dart-define=API_BASE=http://10.0.2.2:4000
///   Real phone on the same Wi-Fi: flutter run --dart-define=API_BASE=http://192.168.1.25:4000
class AppConfig {
  AppConfig._();

  static const String apiBase = String.fromEnvironment(
    'API_BASE',
    defaultValue: 'https://twistegy.com',
  );

  /// The number after `+` in pubspec.yaml (a test keeps the two equal). Used to offer an update.
  static const int build = 4;

  static String get apiRoot => '$apiBase/api';
}
