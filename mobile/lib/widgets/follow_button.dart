import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../screens/buyer_auth_screen.dart';
import '../state/buyer.dart';
import '../theme.dart';
import 'app_states.dart';

/// "تابع المحل": the shopper's account gets the shop's news. A guest is asked to sign in first.
class FollowButton extends StatefulWidget {
  const FollowButton({super.key, required this.slug, this.primary = false, this.onDark = false});

  final String slug;

  /// Solid navy until followed: the main action of the shop page.
  final bool primary;

  /// On the shop's own dark colour: white until followed.
  final bool onDark;

  @override
  State<FollowButton> createState() => _FollowButtonState();
}

class _FollowButtonState extends State<FollowButton> {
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
      final stores = await context.read<Repository>().buyerFollows();
      if (mounted && !_touched) setState(() => _on = stores.any((s) => s.slug == widget.slug));
    } catch (_) {
      // the button stays off; tapping it tries again and shows any error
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
    final next = wasGuest || !_on;
    setState(() {
      _busy = true;
      _touched = true;
    });
    try {
      await repo.setBuyerFollow(widget.slug, next);
      if (mounted) setState(() => _on = next);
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
    final solid = widget.primary && !_on;
    final color = widget.onDark ? (_on ? Colors.white : const Color(0xFF16181D)) : (_on ? kOk : (solid ? Colors.white : kNavy));
    final fill = widget.onDark ? (_on ? const Color(0x24FFFFFF) : Colors.white) : (_on ? const Color(0xFFEAF7EF) : (solid ? kNavy : Colors.white));
    return OutlinedButton.icon(
      onPressed: _busy ? null : _toggle,
      icon: Icon(_on ? Icons.check_rounded : Icons.add_rounded, size: 19, color: color),
      label: Text(_on ? 'بتتابعه' : 'تابع المحل', style: TextStyle(color: color, fontWeight: FontWeight.w800)),
      style: OutlinedButton.styleFrom(
        backgroundColor: fill,
        minimumSize: widget.onDark ? const Size(0, 50) : null,
        side: widget.onDark ? BorderSide.none : BorderSide(color: _on ? const Color(0xFFBFE3CC) : (solid ? kNavy : kLine)),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(widget.onDark ? 16 : 12)),
      ),
    );
  }
}
