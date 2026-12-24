import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../screens/buyer_auth_screen.dart';
import '../state/buyer.dart';
import '../theme.dart';
import 'app_states.dart';

/// "نبّهني" on the product page: the server alerts the shopper's account when the price drops,
/// or when a sold-out product is available again. Needs an account, so a guest is asked to sign in first.
class WatchTile extends StatefulWidget {
  const WatchTile({super.key, required this.productId, required this.soldOut});

  final int productId;

  /// The whole product is sold out (not just one size or colour).
  final bool soldOut;

  @override
  State<WatchTile> createState() => _WatchTileState();
}

class _WatchTileState extends State<WatchTile> {
  bool _on = false;
  bool _busy = false;
  bool _touched = false; // the shopper already tapped: a late first load must not undo it
  bool? _signedIn;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final signedIn = context.watch<BuyerState>().signedIn;
    if (signedIn == _signedIn) return;
    _signedIn = signedIn;
    if (signedIn) {
      _load();
    } else {
      _on = false;
      _touched = false;
    }
  }

  Future<void> _load() async {
    try {
      final ids = await context.read<Repository>().buyerWatches();
      if (mounted && !_touched) setState(() => _on = ids.contains(widget.productId));
    } catch (_) {
      // the tile stays off; tapping it tries again and shows any error
    }
  }

  Future<void> _toggle() async {
    final repo = context.read<Repository>();
    final messenger = ScaffoldMessenger.of(context);
    final wasGuest = !context.read<BuyerState>().signedIn;
    if (wasGuest) {
      final ok = await Navigator.of(context).push<Object?>(MaterialPageRoute<Object?>(builder: (_) => const BuyerAuthScreen()));
      if (ok != true || !mounted) return;
    }
    final next = wasGuest || !_on; // someone who just signed in to be alerted always means "turn it on"
    setState(() {
      _busy = true;
      _touched = true;
    });
    try {
      await repo.setBuyerWatch(widget.productId, next);
      if (mounted) setState(() => _on = next);
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(next ? 'تمام، هنبعتلك إشعار.' : 'وقفنا التنبيه.')));
    } catch (e) {
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final title = _on ? 'التنبيه شغّال' : (widget.soldOut ? 'نبّهني لما يرجع متاح' : 'نبّهني لما السعر ينزل');
    return ListTile(
      onTap: _busy ? null : _toggle,
      leading: Icon(
        _on ? Icons.notifications_active_rounded : Icons.notifications_none_rounded,
        color: _on ? kOk : kNavy,
      ),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15)),
      subtitle: Text(
        _on ? 'اضغط لو عايز توقفه' : 'هيوصلك إشعار على الموبايل',
        style: const TextStyle(color: kMuted, fontSize: 12.5),
      ),
    );
  }
}
