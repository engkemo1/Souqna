import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';

/// Typed error. The server always answers errors as `{ error: { code, message, fields } }`.
/// Network problems are mapped to `code: network` / `timeout` so screens can show a clear message.
class ApiException implements Exception {
  ApiException(this.statusCode, this.code, this.message, {this.fields});

  final int statusCode;
  final String code;
  final String message;
  final Map<String, dynamic>? fields;

  bool get isUnauthorized => statusCode == 401;

  @override
  String toString() => 'ApiException($statusCode, $code): $message';
}

class ApiClient {
  ApiClient({http.Client? client, String? baseUrl})
      : _http = client ?? http.Client(),
        _root = baseUrl ?? AppConfig.apiRoot;

  final http.Client _http;
  final String _root;
  static const _timeout = Duration(seconds: 20);

  /// Owner JWT. Set after login/restore; shoppers never need it.
  String? token;

  /// Extra headers on every request (the admin app sends x-admin-key and x-admin-session here).
  final Map<String, String> extraHeaders = {};

  /// Called when a request sent with a token gets 401 (expired or revoked session).
  void Function()? onUnauthorized;

  Map<String, String> _headers({bool withBody = false}) => {
        'Accept': 'application/json',
        if (withBody) 'Content-Type': 'application/json; charset=utf-8',
        if (token != null) 'Authorization': 'Bearer $token',
        ...extraHeaders,
      };

  Uri _uri(String path, [Map<String, String>? query]) {
    final base = Uri.parse('$_root$path');
    return (query == null || query.isEmpty) ? base : base.replace(queryParameters: query);
  }

  Future<dynamic> get(String path, {Map<String, String>? query}) =>
      _send(() => _http.get(_uri(path, query), headers: _headers()));

  Future<dynamic> post(String path, [Object? body]) => _send(
        () => _http.post(
          _uri(path),
          headers: _headers(withBody: true),
          body: jsonEncode(body ?? <String, dynamic>{}),
        ),
      );

  Future<dynamic> patch(String path, [Object? body]) => _send(
        () => _http.patch(
          _uri(path),
          headers: _headers(withBody: true),
          body: jsonEncode(body ?? <String, dynamic>{}),
        ),
      );

  Future<dynamic> _send(Future<http.Response> Function() call) async {
    http.Response response;
    try {
      response = await call().timeout(_timeout);
    } on SocketException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    } on TimeoutException {
      throw ApiException(0, 'timeout', 'السيرفر بطيء حالياً. حاول تاني.');
    } on http.ClientException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    }
    return _decode(response);
  }

  dynamic _decode(http.Response response) {
    final text = utf8.decode(response.bodyBytes);
    dynamic data;
    if (text.isNotEmpty) {
      try {
        data = jsonDecode(text);
      } on FormatException {
        throw ApiException(response.statusCode, 'bad_response', 'رد غير متوقع من السيرفر.');
      }
    }
    if (response.statusCode >= 200 && response.statusCode < 300) return data;

    if (response.statusCode == 401 && (token != null || extraHeaders.isNotEmpty)) onUnauthorized?.call();

    final err = data is Map<String, dynamic> ? data['error'] : null;
    if (err is Map<String, dynamic>) {
      throw ApiException(
        response.statusCode,
        (err['code'] ?? 'error').toString(),
        (err['message'] ?? 'حصلت مشكلة. حاول تاني.').toString(),
        fields: err['fields'] is Map<String, dynamic> ? err['fields'] as Map<String, dynamic> : null,
      );
    }
    throw ApiException(response.statusCode, 'http_${response.statusCode}', 'حصلت مشكلة. حاول تاني.');
  }

  void close() => _http.close();
}
