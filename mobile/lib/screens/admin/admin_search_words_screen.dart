import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _t(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];

/// What shoppers search for and find nothing, and the words we taught the search («كوتشي» = «حذاء رياضي»).
class AdminSearchWordsScreen extends StatefulWidget {
  const AdminSearchWordsScreen({super.key});

  @override
  State<AdminSearchWordsScreen> createState() => _AdminSearchWordsScreenState();
}

class _AdminSearchWordsScreenState extends State<AdminSearchWordsScreen> {
  int _days = 30;
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() async {
    final r = await context.read<AdminRepository>().adminCall('GET', '/search-fix', query: {'days': '$_days'});
    return r is Map ? Map<String, dynamic>.from(r) : <String, dynamic>{};
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {
      // Shown by the builder.
    }
  }

  Future<void> _teach([String word = '']) async {
    final repo = context.read<AdminRepository>();
    final messenger = ScaffoldMessenger.of(context);
    final term = TextEditingController(text: word);
    final means = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('علّم البحث كلمة'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: term, maxLength: 40, decoration: const InputDecoration(labelText: 'اللي العميل بيكتبه', counterText: '')),
          const SizedBox(height: 10),
          TextField(controller: means, maxLength: 120, autofocus: word.isNotEmpty, decoration: const InputDecoration(labelText: 'يقصد بيه إيه', hintText: 'مثال: حذاء رياضي، كوتشي', helperText: 'ممكن أكتر من كلمة بينهم فاصلة', counterText: '')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(96, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('احفظ')),
        ],
      ),
    );
    final a = term.text.trim();
    final b = means.text.trim();
    if (ok != true || !mounted) return;
    if (a.length < 2 || b.length < 2) {
      messenger.showSnackBar(const SnackBar(content: Text('اكتب الكلمة ومعناها.')));
      return;
    }
    try {
      final r = await repo.adminCall('POST', '/search-synonyms', body: {'term': a, 'means': b});
      final found = r is Map ? _n(r['matches']).toInt() : 0;
      messenger.showSnackBar(SnackBar(content: Text(found > 0 ? 'اتعلّمت. المعنى ده موجود في $found منتج.' : 'اتحفظت، بس مفيش منتجات بالمعنى ده لسه.')));
      if (mounted) await _refresh();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _forget(Map<String, dynamic> s) async {
    final repo = context.read<AdminRepository>();
    final messenger = ScaffoldMessenger.of(context);
    try {
      await repo.adminCall('DELETE', '/search-synonyms/${_n(s['id']).toInt()}');
      messenger.showSnackBar(SnackBar(content: Text('اتمسحت «${_t(s['term'])}»')));
      if (mounted) await _refresh();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Widget _box(List<Widget> rows) => Container(
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Material(
          color: Colors.transparent,
          child: Column(children: [
            for (var i = 0; i < rows.length; i++) ...[if (i > 0) const Divider(height: 1), rows[i]],
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'كلمات البحث', subtitle: 'اللي الناس بتدوّر عليه ومش لاقياه'),
      floatingActionButton: FloatingActionButton.extended(onPressed: () => _teach(), icon: const Icon(Icons.add), label: const Text('كلمة جديدة')),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<Map<String, dynamic>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return scrollableState(context, const LoadingView());
            if (snap.hasError) return scrollableState(context, ErrorView(message: errorText(snap.error), onRetry: _refresh));
            final gaps = _l(snap.requireData['gaps']);
            final words = _l(snap.requireData['synonyms']);
            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 10, 14, 100),
              children: [
                Wrap(spacing: 8, children: [
                  for (final d in const [7, 30, 90])
                    ChoiceChip(
                      label: Text('$d يوم'),
                      selected: _days == d,
                      onSelected: (_) {
                        _days = d;
                        _refresh();
                      },
                    ),
                ]),
                const DashHeading('بحثوا ومالقوش'),
                if (gaps.isEmpty)
                  const Padding(padding: EdgeInsets.all(20), child: Text('كل اللي اتبحث عنه في الفترة دي لقى نتايج 👌', textAlign: TextAlign.center, style: TextStyle(color: kOk, fontWeight: FontWeight.w700)))
                else
                  _box([
                    for (final g in gaps)
                      ListTile(
                        dense: true,
                        title: Text(_t(g['term']), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                        subtitle: Text('${_n(g['misses']).toInt()} مرة من غير نتيجة', style: const TextStyle(color: kMuted, fontSize: 12)),
                        trailing: g['taught'] == true
                            ? const Text('اتعلّمت ✓', style: TextStyle(color: kOk, fontWeight: FontWeight.w700, fontSize: 12.5))
                            : TextButton(onPressed: () => _teach(_t(g['term'])), child: const Text('علّمها')),
                      ),
                  ]),
                const SizedBox(height: 10),
                DashHeading('كلمات علّمناها (${words.length})'),
                if (words.isEmpty)
                  const Text('لسه مفيش. دوس «علّمها» جنب أي كلمة فوق.', style: TextStyle(color: kMuted))
                else
                  _box([
                    for (final w in words)
                      ListTile(
                        dense: true,
                        title: Text('${_t(w['term'])} = ${_t(w['means'])}', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5)),
                        trailing: IconButton(tooltip: 'امسح', onPressed: () => _forget(w), icon: const Icon(Icons.delete_outline, size: 20, color: kSale)),
                      ),
                  ]),
              ],
            );
          },
        ),
      ),
    );
  }
}
