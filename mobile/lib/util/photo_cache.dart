import 'package:flutter_cache_manager/flutter_cache_manager.dart';

/// Photos already downloaded stay on the phone: about 1,500 of them for two months (the library's own default is 200, so a shopper who
/// scrolled a little downloaded the same photos again and again). A photo's address never changes, so a stored one is never asked for again.
final photoCache = CacheManager(
  Config('twistPhotos', stalePeriod: _keep, maxNrOfCacheObjects: 1500, fileService: _PhotoService()),
);

const _keep = Duration(days: 60);

class _PhotoService extends HttpFileService {
  @override
  Future<FileServiceResponse> get(String url, {Map<String, String>? headers}) async => _KeptResponse(await super.get(url, headers: headers));
}

/// The same answer, but good for [_keep] whatever the server's cache header says.
class _KeptResponse implements FileServiceResponse {
  _KeptResponse(this._response);

  final FileServiceResponse _response;

  @override
  DateTime get validTill => DateTime.now().add(_keep);

  @override
  Stream<List<int>> get content => _response.content;

  @override
  int? get contentLength => _response.contentLength;

  @override
  int get statusCode => _response.statusCode;

  @override
  String? get eTag => _response.eTag;

  @override
  String get fileExtension => _response.fileExtension;
}
