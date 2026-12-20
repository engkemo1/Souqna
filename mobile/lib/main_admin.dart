import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'api/api_client.dart';
import 'app.dart';
import 'data/admin_repository.dart';
import 'push/admin_push.dart';
import 'screens/admin/admin_home.dart';
import 'screens/admin/admin_login_screen.dart';
import 'state/admin_session.dart';
import 'widgets/app_states.dart';

/// Platform-admin app (Twist Admin). Package: com.twist.souqna.admin
void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final api = ApiClient();
  final repo = AdminRepository(api);
  final push = AdminPush(repo);
  final session = AdminSession(api, repo, push);
  push.init();

  runApp(
    MultiProvider(
      providers: [
        Provider<AdminRepository>.value(value: repo),
        Provider<AdminPush>.value(value: push),
        ChangeNotifierProvider<AdminSession>.value(value: session),
      ],
      child: const SouqnaAdminApp(),
    ),
  );
  session.restore();
}

class SouqnaAdminApp extends StatelessWidget {
  const SouqnaAdminApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const SouqnaApp(title: 'Twist Admin', home: _AdminRoot());
  }
}

/// Chooses the first screen: loading, the admin area, or sign-in.
class _AdminRoot extends StatelessWidget {
  const _AdminRoot();

  @override
  Widget build(BuildContext context) {
    final session = context.watch<AdminSession>();
    if (!session.ready) return const Scaffold(body: LoadingView());
    return session.signedIn ? const AdminHome() : const AdminLoginScreen();
  }
}
