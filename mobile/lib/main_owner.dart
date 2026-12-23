import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'api/api_client.dart';
import 'app.dart';
import 'data/repository.dart';
import 'push/push_service.dart';
import 'screens/owner/change_password_screen.dart';
import 'screens/owner/owner_home.dart';
import 'screens/owner/owner_login_screen.dart';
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
  session.addListener(() {
    if (session.isOwner) push.registerOwner();
  });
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
class _OwnerRoot extends StatelessWidget {
  const _OwnerRoot();

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    if (!session.ready) {
      return const Scaffold(body: LoadingView());
    }
    if (!session.isOwner) {
      return const OwnerLoginScreen();
    }
    return session.mustChangePassword
        ? const ChangePasswordScreen(forced: true)
        : const OwnerHome();
  }
}
