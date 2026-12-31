import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/qr_share_sheet.dart';

/// QR codes and links: the whole platform first, then a QR for every shop's page (share, print, copy the link).
class AdminQrScreen extends StatefulWidget {
  const AdminQrScreen({super.key});

  @override
  State<AdminQrScreen> createState() => _AdminQrScreenState();
}

class _AdminQrScreenState extends State<AdminQrScreen> {
  late Future<AdminStoresReport> _future = context.read<AdminRepository>().storesReport(days: 30);
  String _term = '';

  Future<void> _reload() async {
    final next = context.read<AdminRepository>().storesReport(days: 30);
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'QR وروابط'),
      body: FutureBuilder<AdminStoresReport>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
          final stores = snap.requireData.items.where((s) => _term.isEmpty || '${s.name} ${s.slug}'.toLowerCase().contains(_term.toLowerCase())).toList();
          return ListView(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 30),
            children: [
              Material(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                child: ListTile(
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
                  leading: const Icon(Icons.public, color: kOrange),
                  title: const Text('منصة Twist', style: TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                  subtitle: const Text('twistegy.com', textDirection: TextDirection.ltr),
                  trailing: const Icon(Icons.qr_code_2),
                  onTap: () => showQrShare(context, kind: 'platform', url: 'https://twistegy.com', name: 'Twist'),
                ),
              ),
              const SizedBox(height: 14),
              TextField(onChanged: (v) => setState(() => _term = v.trim()), decoration: const InputDecoration(hintText: 'ابحث عن محل', prefixIcon: Icon(Icons.search, color: kMuted))),
              const SizedBox(height: 10),
              for (final s in stores)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Material(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    child: ListTile(
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
                      leading: const Icon(Icons.storefront_outlined, color: kNavy),
                      title: Text(s.name, style: const TextStyle(fontWeight: FontWeight.w800)),
                      subtitle: Text('twistegy.com/s/${s.slug}', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 12)),
                      trailing: const Icon(Icons.qr_code_2),
                      onTap: () => showQrShare(context, kind: 'store', url: 'https://twistegy.com/s/${s.slug}', name: s.name),
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
