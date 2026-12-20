/// Build-time configuration. Override with:
///   flutter run --dart-define=API_BASE=https://your-domain.com
class AppConfig {
  AppConfig._();

  /// Android emulator reaches the host machine at 10.0.2.2.
  static const String apiBase = String.fromEnvironment(
    'API_BASE',
    defaultValue: 'http://10.0.2.2:4000',
  );

  static String get apiRoot => '$apiBase/api';
}
