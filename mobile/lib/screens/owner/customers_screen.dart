import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../data/repository.dart';
import '../../models/owner_catalog.dart';
import '../../state/session.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../util/app_links.dart';
import 'customer_screen.dart';

/// The shop's customers, with a call button and what each one spent.
class OwnerCustomersScreen extends StatefulWidget {
  const OwnerCustomersScreen({super.key, this.segment = 'all'});

  /// The group it opens on: all, vip, repeat, new, quiet, noted.
  final String segment;

  @override
  State<OwnerCustomersScreen> createState() => _OwnerCustomersScreenState();
}

class _OwnerCustomersScreenState extends State<OwnerCustomersScreen> {
  final _search = TextEditingController();
  String _sort = 'recent';
  late String _segment = widget.segment;
  late Future<OwnerCustomersPage> _future = context.read<Repository>().ownerCustomers(segment: _segment);

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _load() => setState(() {
    _future = context.read<Repository>().ownerCustomers(term: _search.text.trim(), sort: _sort, segment: _segment);
  });

  static const _segments = {'all': 'الكل', 'vip': 'الأهم عندك', 'repeat': 'بيرجعوا', 'new': 'جداد', 'quiet': 'بقالهم فترة', 'noted': 'عليهم ملاحظة'};

  Future<void> _export() async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final f = await context.read<Repository>().ownerExport('/owner/customers/export', {if (_segment != 'all') 'segment': _segment});
      await Share.shareXFiles([XFile.fromData(Uint8List.fromList(utf8.encode(f.csv)), mimeType: 'text/csv', name: f.name)], text: '${f.rows} عميل');
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  static const _sorts = {'recent': 'الأحدث', 'spent': 'الأكتر إنفاقًا', 'orders': 'الأكتر طلبات'};

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'العملاء', actions: [
        if (context.watch<SessionState>().staffPerm != 'orders') IconButton(tooltip: 'ملف إكسل', onPressed: _export, icon: const Icon(Icons.ios_share_rounded)),
      ]),
      body: Column(
        children: [
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
            child: TextField(
              controller: _search,
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _load(),
              decoration: const InputDecoration(hintText: 'ابحث بالاسم أو الموبايل أو المدينة', prefixIcon: Icon(Icons.search, color: kMuted)),
            ),
          ),
          Expanded(
            child: FutureBuilder<OwnerCustomersPage>(
              future: _future,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const LoadingView();
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _load);
                final page = snap.requireData;
                if (page.items.isEmpty && _segment == 'all') {
                  return const EmptyState(icon: Icons.people_outline, title: 'مفيش عملاء لسه', body: 'العملاء بيظهروا هنا أول ما يطلبوا من محلك.');
                }
                return ListView(
                  padding: const EdgeInsets.all(12),
                  children: [
                    Row(children: [
                      Expanded(child: _mini('العملاء', '${page.total}', Icons.groups_rounded, const Color(0xFFE6EFFE), const Color(0xFF1A56C4))),
                      const SizedBox(width: 8),
                      Expanded(child: _mini('بيرجعوا', '${page.repeat}', Icons.repeat_rounded, const Color(0xFFF0E8FF), const Color(0xFF7A3FE0))),
                      const SizedBox(width: 8),
                      Expanded(child: _mini('متوسط الإنفاق', formatEgp(page.avg), Icons.account_balance_wallet_rounded, const Color(0xFFFFEDE0), const Color(0xFFD9570A))),
                    ]),
                    const SizedBox(height: 10),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(children: [
                        for (final e in _segments.entries)
                          if (e.key != 'noted' || (page.segments['noted'] ?? 0) > 0 || _segment == 'noted')
                            Padding(
                              padding: const EdgeInsetsDirectional.only(end: 8),
                              child: ChoiceChip(
                                label: Text('${e.value} (${e.key == 'all' ? page.total : page.segments[e.key] ?? 0})'),
                                selected: _segment == e.key,
                                onSelected: (_) {
                                  _segment = e.key;
                                  _load();
                                },
                              ),
                            ),
                      ]),
                    ),
                    if (_segment == 'quiet')
                      const Padding(
                        padding: EdgeInsets.only(top: 8),
                        child: Text('ماطلبوش من أكتر من 45 يوم. افتح العميل وابعتله «وحشتنا» على واتساب.', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
                      ),
                    if (page.items.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('مفيش عملاء في المجموعة دي', style: TextStyle(color: kMuted)))),
                    const SizedBox(height: 10),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(children: [
                        for (final e in _sorts.entries)
                          Padding(
                            padding: const EdgeInsets.only(left: 8),
                            child: ChoiceChip(
                              label: Text(e.value),
                              selected: _sort == e.key,
                              onSelected: (_) {
                                _sort = e.key;
                                _load();
                              },
                            ),
                          ),
                      ]),
                    ),
                    const SizedBox(height: 10),
                    for (final c in page.items)
                      InkWell(
                        borderRadius: BorderRadius.circular(18),
                        onTap: () async {
                          final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => OwnerCustomerScreen(id: c.id, name: c.name)));
                          if (changed == true && mounted) _load();
                        },
                        child: Container(
                          margin: const EdgeInsets.only(bottom: 10),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine), boxShadow: const [BoxShadow(color: Color(0x0A03244D), blurRadius: 12, offset: Offset(0, 4))]),
                          child: Row(
                            children: [
                              Container(
                                width: 46,
                                height: 46,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF03244D), Color(0xFF1A4F9C)], begin: Alignment.topRight, end: Alignment.bottomLeft), borderRadius: BorderRadius.circular(15)),
                                child: Text(c.name.isEmpty ? '؟' : c.name.characters.first, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 18)),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(children: [
                                      Flexible(child: Text(c.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                                      if (c.spent >= 6000 || c.orders >= 4) ...[
                                        const SizedBox(width: 6),
                                        Container(padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2), decoration: BoxDecoration(color: const Color(0xFFFFF3D6), borderRadius: BorderRadius.circular(12)), child: const Row(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.workspace_premium_rounded, size: 12, color: Color(0xFFB27300)), SizedBox(width: 2), Text('VIP', style: TextStyle(color: Color(0xFFB27300), fontSize: 10.5, fontWeight: FontWeight.w900))])),
                                      ] else if (c.orders > 1) ...[
                                        const SizedBox(width: 6),
                                        Container(padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2), decoration: BoxDecoration(color: const Color(0xFFE2F6EC), borderRadius: BorderRadius.circular(12)), child: const Text('بيرجع', style: TextStyle(color: kOk, fontSize: 10.5, fontWeight: FontWeight.w800))),
                                      ],
                                    ]),
                                    const SizedBox(height: 2),
                                    Text(
                                      [c.phone, if ((c.city ?? '').isNotEmpty) c.city!].join(' · '),
                                      textDirection: TextDirection.ltr,
                                      textAlign: TextAlign.start,
                                      style: const TextStyle(color: kMuted, fontSize: 12.5),
                                    ),
                                    const SizedBox(height: 3),
                                    Row(children: [
                                      const Icon(Icons.receipt_long_rounded, size: 14, color: kMuted),
                                      const SizedBox(width: 3),
                                      Text('${c.orders} طلب', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
                                      const SizedBox(width: 10),
                                      const Icon(Icons.payments_rounded, size: 14, color: kMuted),
                                      const SizedBox(width: 3),
                                      Text(formatEgp(c.spent), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: kOk)),
                                    ]),
                                    if (c.note.isNotEmpty)
                                      Padding(
                                        padding: const EdgeInsets.only(top: 3),
                                        child: Row(children: [
                                          const Icon(Icons.lock_outline_rounded, size: 13, color: kMuted),
                                          const SizedBox(width: 4),
                                          Expanded(child: Text(c.note, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12))),
                                        ]),
                                      ),
                                  ],
                                ),
                              ),
                              _circle(Icons.phone_rounded, const Color(0xFFE6EFFE), const Color(0xFF1A56C4), 'اتصل', () => openAppLink(context, 'tel:${c.phone}', external: true)),
                              const SizedBox(width: 6),
                              _circle(Icons.chat_rounded, const Color(0xFFE2F6EC), kOk, 'واتساب', () => openAppLink(context, 'https://wa.me/${c.phone.replaceAll(RegExp(r'[^0-9]'), '').replaceFirst(RegExp(r'^0'), '20')}', external: true)),
                            ],
                          ),
                        ),
                      ),
                  ],
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _mini(String label, String value, IconData icon, Color bg, Color ink) => Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(width: 30, height: 30, decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(10)), child: Icon(icon, size: 16, color: ink)),
          const SizedBox(height: 8),
          FittedBox(fit: BoxFit.scaleDown, alignment: AlignmentDirectional.centerStart, child: Text(value, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 16))),
          Text(label, style: const TextStyle(color: kMuted, fontSize: 11.5)),
        ]),
      );

  Widget _circle(IconData icon, Color bg, Color ink, String tip, VoidCallback onTap) => Tooltip(
        message: tip,
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Container(width: 38, height: 38, decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(13)), child: Icon(icon, size: 19, color: ink)),
        ),
      );
}
