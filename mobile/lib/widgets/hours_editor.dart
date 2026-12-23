import 'package:flutter/material.dart';

import '../theme.dart';

/// Weekly opening hours + holidays, the same data the website's «مواعيد العمل والإجازات» editor saves.
/// days[0..6] = Sunday..Saturday; each { closed, shifts: [{open, close}] } with up to two shifts (a break in the middle).
/// Display only: it tells shoppers "open now / opens at…", it never blocks an order.
const _dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const _order = [6, 0, 1, 2, 3, 4, 5]; // Saturday first, the Egyptian week

Map<String, dynamic> _newShift() => {'open': '10:00', 'close': '23:00'};

Map<String, dynamic> emptySchedule() => {
      'days': [
        for (var i = 0; i < 7; i++) {'closed': false, 'shifts': [_newShift()]},
      ],
      'holidays': <Map<String, dynamic>>[],
    };

/// The schedule the editor starts from: the new weekly shape as is, or the old single open/close (+ day off) turned into seven days.
Map<String, dynamic>? scheduleFromStore(Object? hours) {
  if (hours is! Map) return null;
  final days = hours['days'];
  if (days is List && days.length == 7) {
    return {
      'days': [
        for (final d in days)
          {
            'closed': d is Map && d['closed'] == true,
            'shifts': [
              for (final x in (d is Map && d['shifts'] is List ? d['shifts'] as List : const []))
                if (x is Map) {'open': '${x['open']}', 'close': '${x['close']}'},
            ],
          },
      ],
      'holidays': [
        for (final h in (hours['holidays'] is List ? hours['holidays'] as List : const []))
          if (h is Map) {'from': '${h['from']}', 'to': '${h['to']}', 'note': '${h['note'] ?? ''}'},
      ],
    };
  }
  final open = hours['open'];
  final close = hours['close'];
  if (open == null || close == null) return null;
  final off = hours['dayOff'] is num ? (hours['dayOff'] as num).toInt() : -1;
  return {
    'days': [
      for (var i = 0; i < 7; i++)
        {
          'closed': i == off,
          'shifts': [
            if (i != off) {'open': '$open', 'close': '$close'},
          ],
        },
    ],
    'holidays': <Map<String, dynamic>>[],
  };
}

Map<String, dynamic> _copy(Map<String, dynamic> v) => {
      'days': [
        for (final d in (v['days'] as List))
          {
            'closed': d['closed'] == true,
            'shifts': [
              for (final s in (d['shifts'] as List)) {'open': s['open'], 'close': s['close']},
            ],
          },
      ],
      'holidays': [
        for (final h in (v['holidays'] as List)) {'from': h['from'], 'to': h['to'], 'note': h['note'] ?? ''},
      ],
    };

String _two(int n) => n.toString().padLeft(2, '0');
String _ymd(DateTime d) => '${d.year}-${_two(d.month)}-${_two(d.day)}';

class HoursEditor extends StatelessWidget {
  const HoursEditor({super.key, required this.value, required this.onChanged});

  /// null = no hours set (shoppers see no «open / closed» badge).
  final Map<String, dynamic>? value;
  final ValueChanged<Map<String, dynamic>?> onChanged;

  Future<void> _pickTime(BuildContext context, String current, ValueChanged<String> done) async {
    final parts = current.split(':');
    final initial = TimeOfDay(hour: int.tryParse(parts.first) ?? 10, minute: parts.length > 1 ? (int.tryParse(parts[1]) ?? 0) : 0);
    final t = await showTimePicker(context: context, initialTime: initial);
    if (t != null) done('${_two(t.hour)}:${_two(t.minute)}');
  }

  Future<void> _pickDate(BuildContext context, String current, ValueChanged<String> done) async {
    final now = DateTime.now();
    final cur = DateTime.tryParse(current) ?? now;
    final d = await showDatePicker(
      context: context,
      initialDate: cur,
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 5),
    );
    if (d != null) done(_ymd(d));
  }

  @override
  Widget build(BuildContext context) {
    final v = value;
    if (v == null) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(kRadiusSm), border: Border.all(color: kLine)),
        child: Column(
          children: [
            const Text(
              'لسه ما حددتش مواعيد المحل. العميل هيشوف «مفتوح الآن / يفتح الساعة كذا» لما تحددها.',
              textAlign: TextAlign.center,
              style: TextStyle(color: kMuted, height: 1.5),
            ),
            const SizedBox(height: 12),
            FilledButton.icon(
              onPressed: () => onChanged(emptySchedule()),
              icon: const Icon(Icons.schedule),
              label: const Text('حدّد المواعيد'),
            ),
          ],
        ),
      );
    }

    void update(void Function(Map<String, dynamic> m) edit) {
      final m = _copy(v);
      edit(m);
      onChanged(m);
    }

    final days = v['days'] as List;
    final holidays = v['holidays'] as List;
    final today = _ymd(DateTime.now());

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final i in _order)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
            decoration: BoxDecoration(
              color: days[i]['closed'] == true ? kSurface : Colors.white,
              borderRadius: BorderRadius.circular(kRadiusSm),
              border: Border.all(color: kLine),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(_dayNames[i], style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15))),
                    Text(days[i]['closed'] == true ? 'إجازة' : 'مفتوح', style: const TextStyle(color: kMuted, fontSize: 12.5, fontWeight: FontWeight.w600)),
                    Switch(
                      value: days[i]['closed'] != true,
                      onChanged: (open) => update((m) {
                        final d = (m['days'] as List)[i] as Map<String, dynamic>;
                        d['closed'] = !open;
                        if (open && (d['shifts'] as List).isEmpty) (d['shifts'] as List).add(_newShift());
                      }),
                    ),
                  ],
                ),
                if (days[i]['closed'] != true) ...[
                  for (var j = 0; j < (days[i]['shifts'] as List).length; j++)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        children: [
                          SizedBox(width: 38, child: Text(j == 0 ? 'من' : 'ومن', style: const TextStyle(color: kMuted, fontSize: 12.5))),
                          _TimeBox(
                            time: '${days[i]['shifts'][j]['open']}',
                            onTap: () => _pickTime(context, '${days[i]['shifts'][j]['open']}', (t) => update((m) => (((m['days'] as List)[i]['shifts'] as List)[j] as Map<String, dynamic>)['open'] = t)),
                          ),
                          const Padding(padding: EdgeInsets.symmetric(horizontal: 8), child: Text('لـ', style: TextStyle(color: kMuted, fontSize: 12.5))),
                          _TimeBox(
                            time: '${days[i]['shifts'][j]['close']}',
                            onTap: () => _pickTime(context, '${days[i]['shifts'][j]['close']}', (t) => update((m) => (((m['days'] as List)[i]['shifts'] as List)[j] as Map<String, dynamic>)['close'] = t)),
                          ),
                          if (j > 0) IconButton(onPressed: () => update((m) => ((m['days'] as List)[i]['shifts'] as List).removeAt(j)), icon: const Icon(Icons.delete_outline, color: kSale)),
                        ],
                      ),
                    ),
                  if ((days[i]['shifts'] as List).any((s) => '${s['close']}'.compareTo('${s['open']}') <= 0))
                    const Padding(
                      padding: EdgeInsets.only(bottom: 6),
                      child: Text('القفل بعد منتصف الليل: المحل بيفضل مفتوح لحد الساعة دي تاني يوم.', style: TextStyle(color: kMuted, fontSize: 11.5)),
                    ),
                  Wrap(
                    spacing: 4,
                    children: [
                      if ((days[i]['shifts'] as List).length < 2)
                        TextButton.icon(
                          onPressed: () => update((m) => ((m['days'] as List)[i]['shifts'] as List).add({'open': '17:00', 'close': '23:00'})),
                          icon: const Icon(Icons.add, size: 18),
                          label: const Text('فترة تانية'),
                        ),
                      TextButton.icon(
                        onPressed: () => update((m) {
                          final src = (m['days'] as List)[i] as Map<String, dynamic>;
                          m['days'] = [
                            for (var k = 0; k < 7; k++)
                              {
                                'closed': src['closed'] == true,
                                'shifts': [
                                  for (final s in (src['shifts'] as List)) {'open': s['open'], 'close': s['close']},
                                ],
                              },
                          ];
                        }),
                        icon: const Icon(Icons.copy_all_outlined, size: 18),
                        label: const Text('نفس المواعيد لكل الأيام'),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        const SizedBox(height: 10),
        const Text('الإجازات', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
        const SizedBox(height: 2),
        const Text('في الأيام دي العميل هيشوف إن المحل في إجازة وميعاد الفتح الجاي.', style: TextStyle(color: kMuted, fontSize: 12, height: 1.4)),
        const SizedBox(height: 8),
        for (var i = 0; i < holidays.length; i++)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.fromLTRB(12, 8, 4, 8),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(kRadiusSm),
              border: Border.all(color: kLine),
            ),
            child: Opacity(
              opacity: '${holidays[i]['to']}'.compareTo(today) < 0 ? 0.55 : 1,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Text('من', style: TextStyle(color: kMuted, fontSize: 12.5)),
                      const SizedBox(width: 6),
                      _TimeBox(
                        time: '${holidays[i]['from']}',
                        onTap: () => _pickDate(context, '${holidays[i]['from']}', (d) => update((m) {
                              final h = (m['holidays'] as List)[i] as Map<String, dynamic>;
                              h['from'] = d;
                              if ('${h['to']}'.compareTo(d) < 0) h['to'] = d;
                            })),
                      ),
                      const SizedBox(width: 8),
                      const Text('إلى', style: TextStyle(color: kMuted, fontSize: 12.5)),
                      const SizedBox(width: 6),
                      _TimeBox(
                        time: '${holidays[i]['to']}',
                        onTap: () => _pickDate(context, '${holidays[i]['to']}', (d) => update((m) {
                              final h = (m['holidays'] as List)[i] as Map<String, dynamic>;
                              h['to'] = d.compareTo('${h['from']}') < 0 ? h['from'] : d;
                            })),
                      ),
                      const Spacer(),
                      IconButton(onPressed: () => update((m) => (m['holidays'] as List).removeAt(i)), icon: const Icon(Icons.delete_outline, color: kSale)),
                    ],
                  ),
                  Padding(
                    padding: const EdgeInsets.only(left: 8),
                    child: _NoteField(
                      key: ValueKey('note$i-${holidays.length}'), // a removed row rebuilds the boxes from the data; typing keeps its cursor
                      initial: '${holidays[i]['note'] ?? ''}',
                      onChanged: (t) => update((m) => ((m['holidays'] as List)[i] as Map<String, dynamic>)['note'] = t),
                    ),
                  ),
                ],
              ),
            ),
          ),
        if (holidays.length < 40)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: OutlinedButton.icon(
              onPressed: () => update((m) => (m['holidays'] as List).add({'from': today, 'to': today, 'note': ''})),
              icon: const Icon(Icons.add),
              label: const Text('أضف إجازة'),
            ),
          ),
        const SizedBox(height: 6),
        TextButton(
          onPressed: () => onChanged(null),
          child: const Text('إلغاء المواعيد (ما يظهرش مفتوح/مغلق)', style: TextStyle(color: kSale)),
        ),
      ],
    );
  }
}

/// A tappable time / date chip.
class _TimeBox extends StatelessWidget {
  const _TimeBox({required this.time, required this.onTap});

  final String time;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
          decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(10), border: Border.all(color: kLine)),
          child: Text(time, textDirection: TextDirection.ltr, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
        ),
      );
}

/// The holiday reason box keeps its own controller, so typing never rebuilds the cursor away.
class _NoteField extends StatefulWidget {
  const _NoteField({super.key, required this.initial, required this.onChanged});

  final String initial;
  final ValueChanged<String> onChanged;

  @override
  State<_NoteField> createState() => _NoteFieldState();
}

class _NoteFieldState extends State<_NoteField> {
  late final _c = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => TextField(
        controller: _c,
        maxLength: 60,
        onChanged: widget.onChanged,
        decoration: const InputDecoration(hintText: 'السبب (اختياري) مثلاً: عيد', counterText: '', isDense: true),
      );
}
