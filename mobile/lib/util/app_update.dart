import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config/app_config.dart';
import '../data/repository.dart';
import '../theme.dart';

/// «في تحديث جديد»: asked at most once a day for each new version; a version that no longer works cannot be skipped.
/// The numbers come from the admin panel (0 = nothing published yet, so nothing is shown).
Future<void> askToUpdate(BuildContext context) async {
  try {
    final r = await context.read<Repository>().appRelease();
    final must = AppConfig.build < r.min;
    if (!must && AppConfig.build >= r.latest) return;
    if (!must) {
      final prefs = await SharedPreferences.getInstance();
      final key = 'update_${r.latest}';
      final today = DateTime.now().toIso8601String().substring(0, 10);
      if (prefs.getString(key) == today) return;
      await prefs.setString(key, today);
    }
    if (!context.mounted) return;
    await showDialog<void>(
      context: context,
      barrierDismissible: !must,
      builder: (ctx) => PopScope(
        canPop: !must,
        child: AlertDialog(
          title: const Text('في تحديث جديد', style: TextStyle(color: kNavy, fontWeight: FontWeight.w800)),
          content: Text(must ? 'النسخة دي قديمة ومش هتشتغل كويس. حدّث الأبلكيشن عشان تكمّل.' : 'حدّث الأبلكيشن عشان تاخد آخر التحسينات.', style: const TextStyle(height: 1.6)),
          actions: [
            if (!must) TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('بعدين')),
            FilledButton(onPressed: () => launchUrl(Uri.parse(r.url), mode: LaunchMode.externalApplication), child: const Text('حدّث دلوقتي')),
          ],
        ),
      ),
    );
  } catch (_) {
    // never in the way of opening the app
  }
}
