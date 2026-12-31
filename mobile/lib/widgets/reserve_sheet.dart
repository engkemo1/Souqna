import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../data/repository.dart';
import '../models/product.dart';
import '../models/store.dart';
import '../screens/buyer_otp_screen.dart';
import '../screens/track_screen.dart';
import '../state/buyer.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../util/format.dart';
import 'app_states.dart';

final _egyptPhone = RegExp(r'^01[0125][0-9]{8}$');

String _digits(String s) => s.replaceAllMapped(RegExp('[٠-٩]'), (m) => '${m[0]!.codeUnitAt(0) - 0x660}').replaceAll(RegExp(r'[^0-9]'), '');

/// «احجزها وجرّبها في المحل»: the shop confirms the piece is there, keeps it for a while, and the shopper pays there. Nothing to pay now.
Future<void> showReserveSheet(BuildContext context, {required Store store, required ProductDetail product, required int? variantId, required int qty, required String choice}) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (_) => _ReserveSheet(store: store, product: product, variantId: variantId, qty: qty, choice: choice),
    );

class _ReserveSheet extends StatefulWidget {
  const _ReserveSheet({required this.store, required this.product, required this.variantId, required this.qty, required this.choice});

  final Store store;
  final ProductDetail product;
  final int? variantId;
  final int qty;
  final String choice;

  @override
  State<_ReserveSheet> createState() => _ReserveSheetState();
}

class _ReserveSheetState extends State<_ReserveSheet> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  String _branch = ''; // '' = the main address
  bool _busy = false;
  bool _verify = false; // the number has to be confirmed with a WhatsApp code first
  String? _error;

  @override
  void initState() {
    super.initState();
    final saved = context.read<SavedState>().customer;
    final buyer = context.read<BuyerState>();
    _name.text = buyer.signedIn ? buyer.name : (saved?.name ?? '');
    _phone.text = buyer.signedIn && buyer.phone.isNotEmpty ? buyer.phone : (saved?.phone ?? '');
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final phone = _digits(_phone.text.trim());
    if (_name.text.trim().length < 2 || !_egyptPhone.hasMatch(phone)) {
      setState(() => _error = _name.text.trim().length < 2 ? 'اكتب اسمك.' : 'اكتب رقم موبايل مصري صحيح (11 رقم بيبدأ بـ 01).');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final saved = context.read<SavedState>();
    final navigator = Navigator.of(context);
    try {
      final r = await context.read<Repository>().reserve(widget.store.slug, name: _name.text.trim(), phone: phone, productId: widget.product.card.id, variantId: widget.variantId, qty: widget.qty, branch: _branch);
      await saved.remember(token: r.token, number: r.number, storeName: widget.store.name.pick());
      navigator.pop();
      navigator.push(MaterialPageRoute<void>(builder: (_) => TrackScreen(token: r.token)));
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _verify = e is ApiException && e.code == 'verify_phone';
        _error = switch (e) {
          ApiException(code: 'too_many_reservations') => 'عندك حجوزات مستنياك في المحل ده بالفعل.',
          ApiException(code: 'reserve_off') => 'المحل ده مش بيستقبل حجوزات دلوقتي.',
          ApiException(code: 'reserve_blocked') => 'الحجز موقوف على الرقم ده لفترة، لأنه اتحجز قبل كده ومحدش عدّى. تقدر تطلب توصيل عادي.',
          ApiException(code: 'verify_phone') => 'عشان نحمي المحلات من الحجوزات الوهمية، أكّد رقمك مرة واحدة بكود على واتساب.',
          ApiException(code: 'cart_changed') => 'القطعة دي خلصت أو المقاس مش متاح. اختار مقاس تاني.',
          _ => errorText(e),
        };
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = widget.store;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('احجزها وجرّبها في المحل', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 6),
            Text('المحل بيأكد إن القطعة موجودة، وبعدها يشيلها لك ${store.reserveHours} ساعة. مفيش دفع دلوقتي.', style: const TextStyle(color: kMuted, height: 1.5)),
            const SizedBox(height: 14),
            Text(widget.product.card.name.pick(), style: const TextStyle(fontWeight: FontWeight.w700)),
            Text([if (widget.choice.isNotEmpty) widget.choice, if (widget.qty > 1) '${widget.qty} قطع', formatEgp(widget.product.card.price * widget.qty)].join(' · '), style: const TextStyle(color: kMuted)),
            const SizedBox(height: 14),
            TextField(controller: _name, enabled: !_busy, autofillHints: const [AutofillHints.name], decoration: const InputDecoration(labelText: 'الاسم')),
            const SizedBox(height: 10),
            TextField(controller: _phone, enabled: !_busy, keyboardType: TextInputType.phone, autofillHints: const [AutofillHints.telephoneNumber], decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01xxxxxxxxx', helperText: 'المحل هيكلمك عليه لو حاجة اتغيّرت.')),
            if (store.branches.isNotEmpty) ...[
              const SizedBox(height: 14),
              const Text('هتعدّي على أنهي فرع؟', style: TextStyle(fontWeight: FontWeight.w700)),
              for (final b in [(name: '', address: store.address.pick()), ...store.branches])
                InkWell(
                  onTap: _busy ? null : () => setState(() => _branch = b.name),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Row(
                      children: [
                        Icon(_branch == b.name ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, color: _branch == b.name ? kOrange : kMuted, size: 21),
                        const SizedBox(width: 8),
                        Expanded(child: Text([b.name.isEmpty ? 'الفرع الرئيسي' : b.name, if (b.address.isNotEmpty) b.address].join('\n'), style: const TextStyle(height: 1.4))),
                      ],
                    ),
                  ),
                ),
            ],
            if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600, height: 1.5))),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: _verify
                  ? FilledButton(
                      onPressed: () async {
                        await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const BuyerOtpScreen()));
                        if (!context.mounted) return;
                        final buyer = context.read<BuyerState>();
                        setState(() {
                          _verify = false;
                          _error = null;
                          if (buyer.signedIn && buyer.phone.isNotEmpty) _phone.text = buyer.phone;
                        });
                      },
                      child: const Text('أكّد رقمي بكود واتساب'),
                    )
                  : FilledButton.icon(onPressed: _busy ? null : _send, icon: const Icon(LucideIcons.store, size: 18), label: Text(_busy ? 'بيتبعت…' : 'ابعت طلب الحجز')),
            ),
          ],
        ),
      ),
    );
  }
}
