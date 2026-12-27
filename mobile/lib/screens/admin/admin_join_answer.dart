import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_item_photo.dart';

String _t(Object? v) => v == null ? '' : v.toString();

const joinReasons = ['محتاجين عنوان المحل بالتفصيل', 'محتاجين لينك انستجرام أو فيسبوك المحل', 'اسم المحل مش واضح', 'محتاجين نعرف بتبيع إيه بالظبط', 'المحل برّه منطقتنا حاليًا'];

/// Answers a shop's join request, the same way from the requests screen and from the home card. True when it was answered.
Future<bool> answerJoin(BuildContext context, Map<String, dynamic> a, {required bool approve}) async {
  final repo = context.read<AdminRepository>();
  final messenger = ScaffoldMessenger.of(context);
  String? reason;
  if (approve) {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('توافق على المحل؟'),
        content: Text('«${_t(a['name'])}» هيقدر يضيف منتجاته، ومحله هيظهر للزباين.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('إلغاء')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => Navigator.pop(c, true), child: const Text('وافق وفعّل')),
        ],
      ),
    );
    if (ok != true) return false;
  } else {
    reason = await showModalBottomSheet<String>(context: context, isScrollControlled: true, showDragHandle: true, backgroundColor: Colors.white, builder: (_) => const _ReasonSheet());
    if (reason == null) return false;
  }
  try {
    final m = approve ? await repo.approveApplication(a['id'] as int) : await repo.rejectApplication(a['id'] as int, reason!);
    if (context.mounted) await _tellOwner(context, approve: approve, phone: _t(m['phone']).isEmpty ? _t(a['phone']) : _t(m['phone']), text: _t(m['text']));
    return true;
  } catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    return false;
  }
}

/// A new shop often has no alerts yet, so the ready WhatsApp text is one tap away. Nothing is sent by itself.
Future<void> _tellOwner(BuildContext context, {required bool approve, required String phone, required String text}) => showDialog<void>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(approve ? 'المحل اتفعّل' : 'الرد اتسجّل'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('صاحب المحل بيوصله إشعار لو مفعّل الإشعارات. ابعتله واتساب كمان عشان تتأكد إنه عرف.', style: TextStyle(color: kMuted, height: 1.5)),
              if (text.isNotEmpty) Container(margin: const EdgeInsets.only(top: 12), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(kRadiusSm)), child: Text(text, style: const TextStyle(fontSize: 13, height: 1.6))),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c), child: const Text('مش دلوقتي')),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
            onPressed: () {
              Navigator.pop(c);
              if (context.mounted) openAppLink(context, '${whatsappLink(phone)}?text=${Uri.encodeComponent(text)}', external: true);
            },
            child: const Text('ابعتله واتساب'),
          ),
        ],
      ),
    );

class _ReasonSheet extends StatefulWidget {
  const _ReasonSheet();

  @override
  State<_ReasonSheet> createState() => _ReasonSheetState();
}

class _ReasonSheetState extends State<_ReasonSheet> {
  final _text = TextEditingController();

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('إيه اللي محتاج يتعدّل؟', style: TextStyle(color: kNavy, fontSize: 18, fontWeight: FontWeight.w900)),
              const SizedBox(height: 4),
              const Text('صاحب المحل هيشوف الكلام ده ويقدر يعدّل ويبعت تاني.', style: TextStyle(color: kMuted)),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final r in joinReasons) ChoiceChip(label: Text(r), selected: _text.text == r, selectedColor: kOrange.withValues(alpha: 0.18), onSelected: (_) => setState(() => _text.text = r)),
                ],
              ),
              const SizedBox(height: 14),
              TextField(controller: _text, minLines: 2, maxLines: 4, maxLength: 300, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'أو اكتبه بكلامك')),
              const SizedBox(height: 8),
              FilledButton(onPressed: _text.text.trim().length < 3 ? null : () => Navigator.pop(context, _text.text.trim()), child: const Text('ابعت الرد')),
            ],
          ),
        ),
      );
}
