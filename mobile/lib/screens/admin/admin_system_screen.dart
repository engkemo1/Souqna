import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

String _bytes(num b) {
  if (b >= 1 << 30) return '${(b / (1 << 30)).toStringAsFixed(1)} GB';
  if (b >= 1 << 20) return '${(b / (1 << 20)).toStringAsFixed(1)} MB';
  if (b >= 1 << 10) return '${(b / (1 << 10)).toStringAsFixed(0)} KB';
  return '${b.toInt()} B';
}

String _uptime(num sec) {
  final d = sec ~/ 86400;
  final h = (sec % 86400) ~/ 3600;
  final m = (sec % 3600) ~/ 60;
  return d > 0 ? '$d يوم و$h س' : (h > 0 ? '$h س و$m د' : '$m د');
}

/// Server health: security and backup checks, disk and memory use, and one-tap backups.
class AdminSystemScreen extends StatefulWidget {
  const AdminSystemScreen({super.key});

  @override
  State<AdminSystemScreen> createState() => _AdminSystemScreenState();
}

class _AdminSystemScreenState extends State<AdminSystemScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();
  String? _busy;

  Future<List<Map<String, dynamic>>> _load() {
    final r = context.read<AdminRepository>();
    return Future.wait<Map<String, dynamic>>([r.systemStatus(), r.systemResources().catchError((_) => <String, dynamic>{})]);
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _backup(String kind) async {
    final offsite = kind == 'offsite';
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(offsite ? 'نسخة خارج السيرفر؟' : 'نسخة احتياطية دلوقتي؟'),
        content: Text(offsite ? 'هترفع نسخة من قاعدة البيانات على التخزين الخارجي الخاص. ممكن تاخد دقيقة.' : 'هتتاخد نسخة من قاعدة البيانات والصور على السيرفر. ممكن تاخد دقيقة.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('ابدأ')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = kind);
    try {
      final repo = context.read<AdminRepository>();
      if (offsite) {
        await repo.runOffsiteBackup();
      } else {
        await repo.runBackup();
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('النسخة اتاخدت ✅')));
      await _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _download(num sizeBytes) async {
    if (sizeBytes > 150 * (1 << 20)) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('الملف كبير على الموبايل (أكتر من 150 MB). نزّله من الموقع.')));
      return;
    }
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('تنزيل قاعدة البيانات؟'),
        content: Text('الملف (${sizeBytes > 0 ? _bytes(sizeBytes) : 'حجمه مش معروف'}) فيه بيانات كل العملاء والطلبات. ابعته لنفسك بس، وماتسيبهوش على جهاز مش بتاعك.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('نزّل')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = 'download');
    try {
      final bytes = await context.read<AdminRepository>().downloadDatabase();
      final day = DateTime.now().toIso8601String().substring(0, 10);
      await Share.shareXFiles(
        [XFile.fromData(Uint8List.fromList(bytes), mimeType: 'application/octet-stream', name: 'twist-$day.db')],
        fileNameOverrides: ['twist-$day.db'],
      );
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Widget _card(String title, List<Widget> children) => Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: kNavy)),
          const SizedBox(height: 8),
          ...children,
        ]),
      );

  Widget _row(String label, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(children: [
          Expanded(child: Text(label)),
          Text(value, style: const TextStyle(fontWeight: FontWeight.w800)),
        ]),
      );

  Widget _bar(String label, num used, num total) {
    final f = total <= 0 ? 0.0 : (used / total).clamp(0, 1).toDouble();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Expanded(child: Text(label)), Text('${_bytes(used)} من ${_bytes(total)}', style: const TextStyle(color: kMuted, fontSize: 12.5))]),
        const SizedBox(height: 4),
        ClipRRect(borderRadius: BorderRadius.circular(8), child: LinearProgressIndicator(value: f, minHeight: 9, backgroundColor: const Color(0xFFEFF1F5), color: f > .9 ? kSale : (f > .75 ? const Color(0xFFB45309) : kOk))),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'السيرفر والنسخ'),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final st = snap.requireData[0];
          final rs = snap.requireData[1];
          final checks = _l(st['checks']);
          final bad = checks.where((c) => c['ok'] != true && c['optional'] != true).toList();
          final backup = _m(st['backup']);
          final offsite = _m(_m(st['offsite'])['last']);
          final offsiteOn = _m(st['offsite'])['enabled'] == true;
          final disk = _m(rs['disk']);
          final db = _m(rs['database']);
          final mem = _m(rs['memory']);
          final r2 = _m(rs['r2']);
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 40),
              children: [
                Container(
                  margin: const EdgeInsets.only(bottom: 14),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: bad.isEmpty ? const Color(0xFFECFDF5) : const Color(0xFFFEF2F2), borderRadius: BorderRadius.circular(16)),
                  child: Row(children: [
                    Icon(bad.isEmpty ? Icons.verified_outlined : Icons.warning_amber_rounded, color: bad.isEmpty ? kOk : kSale, size: 30),
                    const SizedBox(width: 12),
                    Expanded(child: Text(bad.isEmpty ? 'كل الفحوصات سليمة' : '${bad.length} حاجة محتاجة تتظبط', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: bad.isEmpty ? kOk : kSale))),
                  ]),
                ),
                _card('الفحوصات', [
                  for (final c in checks)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 5),
                      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Icon(c['ok'] == true ? Icons.check_circle : (c['optional'] == true ? Icons.info_outline : Icons.cancel), size: 19, color: c['ok'] == true ? kOk : (c['optional'] == true ? kMuted : kSale)),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(_t(c['label']), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                            if (c['ok'] != true && _t(c['fix']).isNotEmpty) Text(_t(c['fix']), style: const TextStyle(color: kMuted, fontSize: 12, height: 1.5)),
                          ]),
                        ),
                      ]),
                    ),
                ]),
                _card('النسخ الاحتياطي', [
                  _row('آخر نسخة على السيرفر', _t(backup['at']).isEmpty ? 'لسه ما اتاخدتش' : formatDateTime(_t(backup['at']))),
                  _row('نسخة خارج السيرفر', !offsiteOn ? 'مش متفعلة' : (_t(offsite['at']).isEmpty ? 'لسه ما اتاخدتش' : formatDateTime(_t(offsite['at'])))),
                  const SizedBox(height: 8),
                  Row(children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _busy != null || st['backupDir'] != true ? null : () => _backup('local'),
                        icon: _busy == 'local' ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.save_alt_rounded, size: 18),
                        label: const Text('خد نسخة دلوقتي'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _busy != null || !offsiteOn ? null : () => _backup('offsite'),
                        icon: _busy == 'offsite' ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.cloud_upload_outlined, size: 18),
                        label: const Text('نسخة خارجية'),
                      ),
                    ),
                  ]),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    onPressed: _busy != null ? null : () => _download(_n(db['bytes'])),
                    icon: _busy == 'download' ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.download_rounded, size: 18),
                    label: const Text('نزّل نسخة من قاعدة البيانات'),
                  ),
                  if (st['backupDir'] != true) const Padding(padding: EdgeInsets.only(top: 6), child: Text('النسخ على السيرفر مش متظبط (BACKUP_DIR).', style: TextStyle(color: kMuted, fontSize: 12))),
                ]),
                if (rs.isNotEmpty)
                  _card('المساحة والذاكرة', [
                    if (_n(disk['totalBytes']) > 0) _bar('مساحة القرص', _n(disk['usedBytes']), _n(disk['totalBytes'])),
                    if (db['bytes'] != null) _row('حجم قاعدة البيانات', _bytes(_n(db['bytes']))),
                    if (mem['rssBytes'] != null) _row('الذاكرة المستخدمة', _bytes(_n(mem['rssBytes']))),
                    if (r2['configured'] == true && r2['standardBytes'] != null) ...[
                      _row('صور على Cloudflare R2', _bytes(_n(r2['standardBytes']))),
                      _row('عدد الملفات', '${_n(r2['standardObjects'])}'),
                    ],
                  ]),
                if (_l(st['jobs']).isNotEmpty)
                  _card('المهام المجدولة', [
                    for (final j in _l(st['jobs']))
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 5),
                        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Icon(_t(j['last_status']) == 'error' ? Icons.error_outline : Icons.check_circle_outline, size: 18, color: _t(j['last_status']) == 'error' ? kSale : kOk),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(_t(j['name']), textDirection: TextDirection.ltr, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                              Text(_t(j['last_run_at']).isEmpty ? 'لسه ما اشتغلتش' : 'آخر تشغيل: ${formatDateTime(_t(j['last_run_at']))}', style: const TextStyle(color: kMuted, fontSize: 12)),
                              if (_t(j['last_error']).isNotEmpty) Text(_t(j['last_error']), style: const TextStyle(color: kSale, fontSize: 12)),
                            ]),
                          ),
                        ]),
                      ),
                  ]),
                _card('السيرفر', [
                  _row('شغّال من', _uptime(_n(st['uptimeSec']))),
                  _row('البيئة', _t(st['env'])),
                  _row('Node', _t(st['node'])),
                  _row('واتساب', st['whatsappConfigured'] == true ? 'متوصل' : 'مش متوصل'),
                ]),
              ],
            ),
          );
        },
      ),
    );
  }
}
