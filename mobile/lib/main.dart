import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'api/api_client.dart';
import 'app.dart';
import 'data/repository.dart';
import 'push/push_service.dart';
import 'screens/main_shell.dart';
import 'screens/onboarding_screen.dart';
import 'state/buyer.dart';
import 'state/cart.dart';
import 'state/favorites.dart';
import 'state/saved.dart';
import 'util/cart_reminder.dart';
import 'util/journey.dart';
import 'util/my_custom_requests.dart';

/// Shopper app (Twist Store). Package: com.twist.souqna
void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final api = ApiClient();
  Journey.start(api);
  final repo = Repository(api);
  final cart = CartState(storage: SharedPrefsCartStore())..restore();
  final saved = SavedState(storage: PrefsStorage());
  final favorites = FavoritesState(storage: PrefsStorage())..restore();
  final push = PushService(repo);
  final buyer = BuyerState(api, repo)..restore();

  // Link this phone to its orders whenever the list of orders changes (also after the first load).
  void syncPush() => push.registerShopper([...privateTokens.value, ...saved.tokens].take(40).toList(), signedIn: buyer.signedIn);
  saved.addListener(syncPush);
  buyer.addListener(syncPush); // signing in or out changes whose alerts this phone gets
  privateTokens.addListener(syncPush); // «تصميم خاص» and «جهاز العروسة» pages
  CartReminder(repo, cart, buyer);
  saved.restore();
  loadPrivateTokens();
  push.init();

  runApp(
    MultiProvider(
      providers: [
        Provider<Repository>.value(value: repo),
        Provider<PushService>.value(value: push),
        ChangeNotifierProvider<CartState>.value(value: cart),
        ChangeNotifierProvider<SavedState>.value(value: saved),
        ChangeNotifierProvider<BuyerState>.value(value: buyer),
        ChangeNotifierProvider<FavoritesState>.value(value: favorites),
      ],
      child: const SouqnaApp(title: 'Twist Store', home: OnboardingGate(child: MainShell())),
    ),
  );
}
