import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../data/admin_repository.dart';
import '../../data/repository.dart';
import '../../state/session.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';
import '../owner/owner_home.dart';

/// Opens a shop's own panel (the same one its owner sees) from the admin app, with no sign-in.
Future<void> openStorePanel(BuildContext context, String slug) async {
  final messenger = ScaffoldMessenger.of(context);
  final nav = Navigator.of(context);
  try {
    final token = await context.read<AdminRepository>().loginAsStore(slug);
    if (token.isEmpty) throw ApiException(500, 'no_token', 'مفيش جلسة للمحل ده.');
    await nav.push(MaterialPageRoute<void>(builder: (_) => AdminOpenStorePanel(token: token)));
  } catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
  }
}

class AdminOpenStorePanel extends StatefulWidget {
  const AdminOpenStorePanel({super.key, required this.token});

  final String token;

  @override
  State<AdminOpenStorePanel> createState() => _AdminOpenStorePanelState();
}

class _AdminOpenStorePanelState extends State<AdminOpenStorePanel> {
  late final ApiClient _api = ApiClient();
  late final Repository _repo = Repository(_api);
  late final SessionState _session = SessionState(_api, _repo, persist: false);
  final _navKey = GlobalKey<NavigatorState>();
  Object? _error;

  @override
  void initState() {
    super.initState();
    _session.addListener(_onSession);
    _session.openWithToken(widget.token).catchError((Object e) {
      if (mounted) setState(() => _error = e);
    });
  }

  void _onSession() {
    // "Log out" inside the shop's panel just returns to the admin app.
    if (_session.ready && !_session.isOwner && mounted && _error == null) Navigator.of(context).maybePop();
  }

  @override
  void dispose() {
    _session.removeListener(_onSession);
    _session.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Scaffold(appBar: AppBar(), body: ErrorView(message: errorText(_error), onRetry: () => Navigator.of(context).maybePop()));
    }
    return MultiProvider(
      providers: [
        Provider<Repository>.value(value: _repo),
        ChangeNotifierProvider<SessionState>.value(value: _session),
      ],
      child: Consumer<SessionState>(
        builder: (context, s, _) {
          if (!s.isOwner) return const Scaffold(body: LoadingView());
          return PopScope(
            canPop: false,
            onPopInvokedWithResult: (didPop, _) {
              if (didPop) return;
              final inner = _navKey.currentState;
              if (inner != null && inner.canPop()) {
                inner.pop();
              } else {
                Navigator.of(context).pop();
              }
            },
            child: Scaffold(
              body: Column(
                children: [
                  Material(
                    color: kOrange,
                    child: SafeArea(
                      bottom: false,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        child: Row(
                          children: [
                            const Icon(Icons.admin_panel_settings_outlined, color: Colors.white, size: 18),
                            const SizedBox(width: 8),
                            Expanded(child: Text('بتشوف لوحة ${s.store?.name.pick() ?? 'المحل'} كأدمن', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13))),
                            TextButton(onPressed: () => Navigator.of(context).pop(), style: TextButton.styleFrom(foregroundColor: Colors.white), child: const Text('رجوع للأدمن')),
                          ],
                        ),
                      ),
                    ),
                  ),
                  Expanded(
                    child: Navigator(
                      key: _navKey,
                      onGenerateRoute: (_) => MaterialPageRoute<void>(builder: (_) => const OwnerHome(embedded: true)),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
