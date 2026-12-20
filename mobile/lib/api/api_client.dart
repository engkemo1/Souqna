import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';

/// Typed error from the server. The API always returns
/// `{ error: { code, message, fields } }` (see errors.js) — never stack traces.
class ApiException implements Exception {
  ApiException(this.statusCode, this.code, this.message, {this.fields});

  final int statusCode;
  final String code;
  final String message;
  final Map<String, dynamic>? fields;

  @override
  String toString() => 'ApiException($statusCode, $code): $message';
}

class ApiClient {
  ApiClient({http.Client? client, String? baseUrl})
      : _http = client ?? http.Client(),
        _root = baseUrl ?? AppConfig.apiRoot;

  final http.Client _http;
  final String _root;

  /// Set after login; sent as `Authorization: Bearer` for owner endpoints.
  String? token;

  Map<String, String> get _headers => {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  Future<dynamic> get(String path, {Map<String, String>? query}) async {
    final uri = Uri.parse('$_root$path').replace(queryParameters: query);
    final res = await _http.get(uri, headers: _headers);
    return _decode(res);
  }

  Future<dynamic> post(String path, [Object? body]) async {
    final res = await _http.post(
      Uri.parse('$_root$path'),
      headers: _headers,
      body: jsonEncode(body ?? {}),
    );
    return _decode(res);
  }

  Future<dynamic> patch(String path, [Object? body]) async {
    final res = await _http.patch(
      Uri.parse('$_root$path'),
      headers: _headers,
      body: jsonEncode(body ?? {}),
    );
    return _decode(res);
  }

  dynamic _decode(http.Response res) {
    final text = utf8.decode(res.bodyBytes);
    final data = text.isEmpty ? null : jsonDecode(text);
    if (res.statusCode >= 200 && res.statusCode < 300) return data;

    final err = data is Map<String, dynamic> ? data['error'] : null;
    if (err is Map<String, dynamic>) {
      throw ApiException(
        res.statusCode,
        (err['code'] ?? 'error').toString(),
        (err['message'] ?? 'Request failed').toString(),
        fields: err['fields'] as Map<String, dynamic>?,
      );
    }
    throw ApiException(res.statusCode, 'http_${res.statusCode}', 'Request failed');
  }

  void close() => _http.close();
}
