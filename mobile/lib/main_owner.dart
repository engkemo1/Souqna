import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'api/api_client.dart';
import 'app.dart';
import 'data/repository.dart';
import 'push/push_service.dart';
import 'screens/owner/change_password_screen.dart';
import 'screens/owner/owner_home.dart';
import 'screens/owner/owner_login_screen.dart';
import 'screens/owner/owner_waiting_screen.dart';
import 'state/session.dart';
import 'widgets/app_states.dart';

/// Store-owner app (Twist Store for shops). Package: com.twist.souqna.owner
void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final api = ApiClient();
  final repo = Repository(api);
  final session = SessionState(api, repo);
  final push = PushService(repo);

  // Once the owner is signed in, this phone gets the new-order alerts for their store.
  // Once per sign-in: the session also reports every quiet refresh.
  int? alertsFor;
  session.addListener(() {
    final id = session.isOwner ? session.user?.id : null;
    final fresh = id != null && id != alertsFor;
    alertsFor = id;
    if (fresh) {
      push.registerOwner().then((ok) {
        if (!ok) alertsFor = null; // tried again at the next refresh
      });
    }
  });
  session.beforeLogout = push.unregisterOwner;
  push.init();

  runApp(
    MultiProvider(
      providers: [
        Provider<Repository>.value(value: repo),
        Provider<PushService>.value(value: push),
        ChangeNotifierProvider<SessionState>.value(value: session),
      ],
      child: const SouqnaOwnerApp(),
    ),
  );
  session.restore();
}

class SouqnaOwnerApp extends StatelessWidget {
  const SouqnaOwnerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const SouqnaApp(title: 'Twist Store للمحلات', home: _OwnerRoot());
  }
}

/// Chooses the first screen: loading, forced password change, the owner area, or sign-in.
class _OwnerRoot extends StatefulWidget {
  const _OwnerRoot();

  @override
  State<_OwnerRoot> createState() => _OwnerRootState();
}

class _OwnerRootState extends State<_OwnerRoot> with WidgetsBindingObserver {
  late final SessionState _session = context.read<SessionState>();
  bool _wasIn = false;
  bool _wasWaiting = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _session.addListener(_onSession);
  }

  @override
  void dispose() {
    _session.removeListener(_onSession);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _session.ready) _session.onResume();
  }

  /// Signed out while an order or a product was open: close those screens, otherwise they stay on top of the sign-in.
  void _onSession() {
    final isIn = _session.isOwner;
    if (_wasIn && !isIn && mounted) Navigator.of(context).popUntil((r) => r.isFirst);
    _wasIn = isIn;
    // Approved while the app was open: the shop area opens by itself, say why.
    if (isIn && _wasWaiting && !_session.waiting && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(duration: Duration(seconds: 8), content: Text('مبروك 🎉 محلك اتفعّل. ابدأ بإضافة أول منتج.')));
    }
    _wasWaiting = isIn && _session.waiting;
  }

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    if (!session.ready) {
      return const Scaffold(body: LoadingView());
    }
    if (session.offline && !session.isOwner) {
      return Scaffold(body: ErrorView(message: 'مفيش اتصال بالإنترنت. حسابك لسه مسجّل، اتأكد من الشبكة وجرّب تاني.', onRetry: session.retry));
    }
    if (!session.isOwner) {
      return const OwnerLoginScreen();
    }
    if (session.mustChangePassword) return const ChangePasswordScreen(forced: true);
    // Not approved yet: the request only. Nothing can be added until the team says yes.
    return session.waiting ? const OwnerWaitingScreen() : const OwnerHome();
  }
}
