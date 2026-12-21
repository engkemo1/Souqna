import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../config/contact.dart';
import '../../data/repository.dart';
import '../../models/owner_catalog.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';

/// One customer: contact buttons, totals and their last orders.
class OwnerCustomerScreen extends StatefulWidget {
  const OwnerCustomerScreen({super.key, required this.id, required this.name});

  final int id;
  final String name;

  @override
  State<OwnerCustomerScreen> createState() => _OwnerCustomerScreenState();
}

class _OwnerCustomerScreenState extends State<OwnerCustomerScreen> {
  late Future<OwnerCustomerDetail> _future = context.read<Repository>().ownerCustomer(widget.id);

  String _wa(String phone) {
    final d = phone.replaceAll(RegExp(r'\D'), '');
    if (d.startsWith('20')) return d;
    if (d.startsWith('0')) return '2$d';
    return d.isEmpty ? Contact.whatsapp : d;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: widget.name),
      body: FutureBuilder<OwnerCustomerDetail>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) {
            return ErrorView(
              message: errorText(snap.error),
              onRetry: () => setState(() => _future = context.read<Repository>().ownerCustomer(widget.id)),
            );
          }
          final d = snap.requireData;
          final c = d.customer;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(20)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(c.name, style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w800)),
                    Text(c.phone, textDirection: TextDirection.ltr, style: const TextStyle(color: Color(0xFFC2CAD6))),
                    if (d.address.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text(d.address, style: const TextStyle(color: Color(0xFFC2CAD6), height: 1.5))),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Expanded(child: _Stat('${c.orders}', 'طلب')),
                        Expanded(child: _Stat(formatEgp(c.spent), 'إجمالي ما صرفه')),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: () => openAppLink(context, 'tel:${c.phone}', external: true),
                      icon: const Icon(Icons.phone_outlined),
                      label: const Text('اتصل'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => openAppLink(context, 'https://wa.me/${_wa(c.phone)}', external: true),
                      icon: const Icon(Icons.chat_outlined, color: Color(0xFF1FA855)),
                      label: const Text('واتساب'),
                    ),
                  ),
                ],
              ),
              const Padding(
                padding: EdgeInsets.fromLTRB(4, 20, 4, 8),
                child: Text('آخر الطلبات', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 16)),
              ),
              for (final o in d.orders)
                Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('طلب ${o.number}', style: const TextStyle(fontWeight: FontWeight.w800)),
                            Text('${o.items} قطعة · ${formatDateTime(o.createdAt)}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                          ],
                        ),
                      ),
                      Text(formatEgp(o.total), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                    ],
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.value, this.label);

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) => Column(
        children: [
          Text(value, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
          Text(label, style: const TextStyle(color: Color(0xFFC2CAD6), fontSize: 12)),
        ],
      );
}
