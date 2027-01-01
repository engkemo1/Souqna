import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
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

  /// Shopper account token (the website's `x-buyer-token`). Optional: guests never set it.
  String? buyerToken;

  /// Extra headers on every request (the admin app sends x-admin-key and x-admin-session here).
  final Map<String, String> extraHeaders = {};

  /// Called when a request sent with a token gets 401 (expired or revoked session).
  void Function()? onUnauthorized;

  Map<String, String> _headers({bool withBody = false}) => {
        'Accept': 'application/json',
        if (withBody) 'Content-Type': 'application/json; charset=utf-8',
        if (token != null) 'Authorization': 'Bearer $token',
        if (buyerToken != null) 'x-buyer-token': buyerToken!,
        ...extraHeaders,
      };

  Uri _uri(String path, [Map<String, String>? query]) {
    final base = Uri.parse('$_root$path');
    return (query == null || query.isEmpty) ? base : base.replace(queryParameters: query);
  }

  Future<dynamic> get(String path, {Map<String, String>? query, Map<String, String>? headers}) =>
      _send(() => _http.get(_uri(path, query), headers: {..._headers(), ...?headers}));

  Future<dynamic> post(String path, [Object? body]) => _send(
        () => _http.post(
          _uri(path),
          headers: _headers(withBody: true),
          body: jsonEncode(body ?? <String, dynamic>{}),
        ),
      );

  /// Multipart form without a file (the server expects this for requests that may carry a photo).
  Future<dynamic> postForm(String path, Map<String, String> fields) async {
    final request = http.MultipartRequest('POST', _uri(path))
      ..headers.addAll(_headers())
      ..fields.addAll(fields);
    try {
      final streamed = await _http.send(request).timeout(_timeout);
      return _decode(await http.Response.fromStream(streamed));
    } on SocketException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    } on TimeoutException {
      throw ApiException(0, 'timeout', 'السيرفر بطيء حالياً. حاول تاني.');
    } on http.ClientException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    }
  }

  /// Sends one file as multipart/form-data (used by search-by-photo).
  Future<dynamic> postFile(
    String path, {
    required String field,
    required List<int> bytes,
    required String filename,
    Map<String, String> fields = const {},
    Duration timeout = const Duration(seconds: 40),
  }) async {
    final request = http.MultipartRequest('POST', _uri(path))
      ..headers.addAll(_headers())
      ..fields.addAll(fields)
      ..files.add(http.MultipartFile.fromBytes(field, bytes, filename: filename));
    try {
      final streamed = await _http.send(request).timeout(timeout);
      final response = await http.Response.fromStream(streamed);
      return _decode(response);
    } on SocketException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    } on TimeoutException {
      throw ApiException(0, 'timeout', 'البحث بالصورة بطيء حالياً. حاول تاني.');
    } on http.ClientException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    }
  }

  /// Sends several files in one multipart request (product photos).
  Future<dynamic> postFiles(
    String path, {
    required String field,
    required List<MapEntry<String, List<int>>> files,
    Map<String, String> fields = const {},
    Duration timeout = const Duration(seconds: 120),
  }) async {
    final request = http.MultipartRequest('POST', _uri(path))..headers.addAll(_headers())
      ..fields.addAll(fields);
    for (final f in files) {
      request.files.add(http.MultipartFile.fromBytes(field, f.value, filename: f.key));
    }
    try {
      final streamed = await _http.send(request).timeout(timeout);
      final response = await http.Response.fromStream(streamed);
      return _decode(response);
    } on SocketException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    } on TimeoutException {
      throw ApiException(0, 'timeout', 'رفع الصور أخد وقت طويل. حاول تاني بصور أقل.');
    } on http.ClientException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    }
  }

  Future<dynamic> patch(String path, [Object? body]) => _send(
        () => _http.patch(
          _uri(path),
          headers: _headers(withBody: true),
          body: jsonEncode(body ?? <String, dynamic>{}),
        ),
      );

  Future<dynamic> put(String path, [Object? body, Map<String, String>? headers]) => _send(
        () => _http.put(
          _uri(path),
          headers: {..._headers(withBody: true), ...?headers},
          body: jsonEncode(body ?? <String, dynamic>{}),
        ),
      );

  /// Downloads a raw body (a CSV export). Errors are mapped like any other request.
  Future<Uint8List> getBytes(String path, {Map<String, String>? query}) async {
    http.Response response;
    try {
      response = await _http.get(_uri(path, query), headers: {..._headers(), 'Accept': '*/*'}).timeout(const Duration(seconds: 60));
    } on SocketException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    } on TimeoutException {
      throw ApiException(0, 'timeout', 'السيرفر بطيء حالياً. حاول تاني.');
    } on http.ClientException {
      throw ApiException(0, 'network', 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.');
    }
    if (response.statusCode >= 200 && response.statusCode < 300) return response.bodyBytes;
    await _decode(response); // throws the mapped ApiException
    throw ApiException(response.statusCode, 'http_${response.statusCode}', 'حصلت مشكلة. حاول تاني.');
  }

  /// DELETE that carries a JSON body (the server asks to type the store name to confirm).
  Future<dynamic> deleteWithBody(String path, Object body) => _send(
        () => _http.delete(_uri(path), headers: _headers(withBody: true), body: jsonEncode(body)),
      );

  Future<dynamic> delete(String path) => _send(() => _http.delete(_uri(path), headers: _headers()));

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

  /// Big answers (the home page is ~400 KB) are read on another thread, so the screen never stutters while they arrive.
  static const _bigAnswer = 40000;

  static dynamic _parse(Uint8List bytes) => bytes.isEmpty ? null : jsonDecode(utf8.decode(bytes));

  Future<dynamic> _decode(http.Response response) async {
    final bytes = response.bodyBytes;
    dynamic data;
    try {
      data = bytes.length > _bigAnswer ? await compute(_parse, bytes) : _parse(bytes);
    } catch (_) {
      throw ApiException(response.statusCode, 'bad_response', 'رد غير متوقع من السيرفر.');
    }
    if (response.statusCode >= 200 && response.statusCode < 300) return data;

    // A request that left before the password changed answers 401 with the OLD token: that is not a reason to sign out.
    final sent = response.request?.headers['Authorization'];
    final stale = sent != null && sent != 'Bearer $token';
    if (response.statusCode == 401 && !stale && (token != null || extraHeaders.isNotEmpty)) onUnauthorized?.call();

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
