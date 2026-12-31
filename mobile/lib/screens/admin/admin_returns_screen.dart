import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/bilingual.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/color_name.dart';
import '../../util/size_label.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _maps(Object? v) => v is List ? v.whereType<Map<String, dynamic>>().toList() : const [];

const _statuses = <String, String>{'all': 'الكل', 'new': 'مستني ردك', 'approved': 'اتوافق عليه', 'done': 'خلص', 'rejected': 'مرفوض', 'cancelled': 'العميل لغاه'};
const _reasons = <String, String>{'defect': 'فيها عيب', 'wrong': 'غير اللي طلبه', 'size': 'المقاس مش مظبوط', 'changed': 'غيّر رأيه'};

String _choice(Iterable<String> parts) => parts.where((p) => p.isNotEmpty).map((p) => p.startsWith('#') ? colorNameOf(p) : sizeLabel(p)).join(' · ');

/// «الاستبدال والاسترجاع»: a customer asks from the order page, the team approves or refuses with a word to them, then closes it.
class AdminReturnsScreen extends StatefulWidget {
  const AdminReturnsScreen({super.key});

  @override
  State<AdminReturnsScreen> createState() => _AdminReturnsScreenState();
}

class _AdminReturnsScreenState extends State<AdminReturnsScreen> {
  late Future<Map<String, dynamic>> _future = _load();
  String _status = 'all';

  Future<Map<String, dynamic>> _load() => context.read<AdminRepository>().returns(_status);

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {
      // the page shows it
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الاستبدال والاسترجاع', subtitle: 'طلبات العملاء بعد الاستلام'),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          final data = snap.data;
          final counts = data?['counts'];
          return Column(
            children: [
              SizedBox(
                height: 52,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
                  children: [
                    for (final e in _statuses.entries)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 4),
                        child: ChoiceChip(
                          label: Text(counts is Map && counts[e.key] != null ? '${e.value} (${counts[e.key]})' : e.value),
                          selected: _status == e.key,
                          onSelected: (_) {
                            _status = e.key;
                            _refresh();
                          },
                        ),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: snap.connectionState != ConnectionState.done
                    ? const LoadingView()
                    : snap.hasError || data == null
                        ? ErrorView(message: errorText(snap.error), onRetry: _refresh)
                        : _list(data),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _list(Map<String, dynamic> data) {
    final items = _maps(data['items']);
    final reward = data['reviewReward'];
    return RefreshIndicator(
      onRefresh: _refresh,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 28),
        children: [
          if (items.isEmpty) const Padding(padding: EdgeInsets.symmetric(vertical: 48), child: EmptyView(message: 'مفيش طلبات هنا.')),
          for (final r in items) _ReturnTile(key: ValueKey('${r['id']}-${r['status']}'), request: r, onDone: _refresh),
          if (reward is Map<String, dynamic>) _RewardTile(value: reward, onDone: _refresh),
        ],
      ),
    );
  }
}

BoxDecoration _box() => BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine));

class _ReturnTile extends StatefulWidget {
  const _ReturnTile({super.key, required this.request, required this.onDone});

  final Map<String, dynamic> request;
  final Future<void> Function() onDone;

  @override
  State<_ReturnTile> createState() => _ReturnTileState();
}

class _ReturnTileState extends State<_ReturnTile> {
  late final _answer = TextEditingController(text: _t(widget.request['answer']));
  late String _shipBy = _t(widget.request['shipBy']);
  bool _busy = false;

  @override
  void dispose() {
    _answer.dispose();
    super.dispose();
  }

  Future<void> _act(String status) async {
    final r = widget.request;
    final messenger = ScaffoldMessenger.of(context);
    if (status == 'rejected' && _answer.text.trim().isEmpty) {
      messenger.showSnackBar(const SnackBar(content: Text('اكتب للعميل السبب الأول')));
      return;
    }
    setState(() => _busy = true);
    try {
      await context.read<AdminRepository>().answerReturn(r, status: status, shipBy: _shipBy, answer: _answer.text.trim());
      messenger.showSnackBar(SnackBar(content: Text(status == 'approved' ? 'وافقت، والعميل اتبلّغ' : (status == 'done' ? 'اتقفل الطلب' : 'اترفض، والعميل اتبلّغ'))));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
    if (mounted) setState(() => _busy = false);
    await widget.onDone();
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.request;
    final status = _t(r['status']);
    final exchange = r['kind'] == 'exchange';
    final open = status == 'new' || status == 'approved';
    final phone = _t(r['phone']);
    final photos = r['photos'] is List ? (r['photos'] as List).whereType<num>().toList() : const <num>[];
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: _box(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('${exchange ? 'استبدال' : 'استرجاع'} · ${_t(r['number'])}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15.5)),
          Text('${_t(r['store'])} · ${_statuses[status] ?? status}', style: const TextStyle(color: kMuted, fontSize: 13)),
          const SizedBox(height: 8),
          for (final i in _maps(r['items']))
            Text(
              [
                '${Bilingual.fromJson(i['name']).pick()} × ${_t(i['qty'])}',
                _choice([_t(i['size']), _t(i['color'])]),
                if (exchange) '← ${_t(i['want']).isEmpty ? 'يتحدد بالتليفون' : _choice(_t(i['want']).split(' · '))}',
              ].where((s) => s.isNotEmpty).join('  '),
              style: const TextStyle(fontWeight: FontWeight.w600, height: 1.6),
            ),
          Text('السبب: ${_reasons[_t(r['reason'])] ?? ''}${_t(r['note']).isEmpty ? '' : '. «${_t(r['note'])}»'}', style: const TextStyle(height: 1.6)),
          if (photos.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Wrap(spacing: 8, runSpacing: 8, children: [for (final f in photos) _Photo(id: r['id'] as num, file: f)]),
            ),
          const SizedBox(height: 6),
          Text('${_t(r['customer'])} · ${_t(r['place'])}', style: const TextStyle(color: kMuted, fontSize: 13)),
          Wrap(
            spacing: 8,
            children: [
              TextButton(onPressed: () => openAppLink(context, 'tel:$phone', external: true), child: Text(phone)),
              TextButton(onPressed: () => openAppLink(context, 'https://wa.me/2$phone', external: true), child: const Text('واتساب')),
            ],
          ),
          if (open) ...[
            Wrap(
              spacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                const Text('مين يدفع الشحن؟'),
                for (final s in const [('shop', 'إحنا / المحل'), ('customer', 'العميل')])
                  ChoiceChip(label: Text(s.$2), selected: _shipBy == s.$1, onSelected: _busy ? null : (_) => setState(() => _shipBy = s.$1)),
              ],
            ),
            const SizedBox(height: 8),
            TextField(controller: _answer, enabled: !_busy, minLines: 2, maxLines: 4, maxLength: 500, decoration: const InputDecoration(labelText: 'ردك للعميل', hintText: 'مثلاً: المندوب هيعدّي عليك بكرة ومعاه المقاس الجديد')),
            Row(
              children: [
                Expanded(
                  child: FilledButton(
                    onPressed: _busy ? null : () => _act(status == 'new' ? 'approved' : 'done'),
                    child: Text(status == 'new' ? 'وافق' : (exchange ? 'اتبدّلت، اقفله' : 'رجعت، اقفله')),
                  ),
                ),
                const SizedBox(width: 8),
                OutlinedButton(onPressed: _busy ? null : () => _act('rejected'), child: const Text('ارفض')),
              ],
            ),
            if (status == 'approved')
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  '${exchange ? 'القفل بيبدّل المقاسين في المخزون.' : 'القفل بيسجّل المرتجع على الطلب وفلوسه.'}${r['reason'] == 'defect' ? ' القطعة اللي فيها عيب مش بترجع للبيع.' : ''}',
                  style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.5),
                ),
              ),
          ] else if (_t(r['answer']).isNotEmpty)
            Text('ردك: ${_t(r['answer'])}', style: const TextStyle(height: 1.5)),
        ],
      ),
    );
  }
}

/// The customer's photo needs the admin session, so it is downloaded, not linked.
class _Photo extends StatefulWidget {
  const _Photo({required this.id, required this.file});

  final num id;
  final num file;

  @override
  State<_Photo> createState() => _PhotoState();
}

class _PhotoState extends State<_Photo> {
  late final _bytes = context.read<AdminRepository>().returnPhoto(widget.id, widget.file);

  @override
  Widget build(BuildContext context) => FutureBuilder(
        future: _bytes,
        builder: (context, snap) {
          final data = snap.data;
          if (data == null) return Container(width: 84, height: 84, color: kPlaceholder);
          final image = Image.memory(data, width: 84, height: 84, fit: BoxFit.cover);
          return GestureDetector(
            onTap: () => showDialog<void>(context: context, builder: (_) => Dialog(child: InteractiveViewer(child: Image.memory(data)))),
            child: ClipRRect(borderRadius: BorderRadius.circular(12), child: image),
          );
        },
      );
}

/// The small thank-you coupon for a review with a photo.
class _RewardTile extends StatefulWidget {
  const _RewardTile({required this.value, required this.onDone});

  final Map<String, dynamic> value;
  final Future<void> Function() onDone;

  @override
  State<_RewardTile> createState() => _RewardTileState();
}

class _RewardTileState extends State<_RewardTile> {
  late bool _on = widget.value['on'] == true;
  late final _value = TextEditingController(text: _t(widget.value['value']));
  late final _min = TextEditingController(text: _t(widget.value['min']));
  bool _busy = false;

  @override
  void dispose() {
    _value.dispose();
    _min.dispose();
    super.dispose();
  }

  Future<void> _save(bool on) async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await context.read<AdminRepository>().adminCall('PUT', '/returns/review-reward', body: {'on': on, 'value': _value.text.trim(), 'min': _min.text.trim()});
      if (mounted) setState(() => _on = on);
      messenger.showSnackBar(const SnackBar(content: Text('اتحفظ')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(top: 6),
      padding: const EdgeInsets.all(14),
      decoration: _box(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _on,
            onChanged: _busy ? null : _save,
            title: const Text('خصم شكر للي يقيّم بصورة', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
            subtitle: const Text('مهما كان عدد النجوم. كوبون واحد في الشهر لكل رقم، وعلى حساب تويست.'),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: TextField(controller: _value, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'الخصم ج.م'))),
              const SizedBox(width: 8),
              Expanded(child: TextField(controller: _min, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'لطلب من ج.م'))),
              const SizedBox(width: 8),
              OutlinedButton(onPressed: _busy ? null : () => _save(_on), child: const Text('احفظ')),
            ],
          ),
        ],
      ),
    );
  }
}
