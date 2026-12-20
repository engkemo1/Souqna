import 'package:flutter/material.dart';

import '../api/api_client.dart';
import '../theme.dart';

/// Arabic messages for the server codes a shopper or owner can actually hit.
const _codeMessages = <String, String>{
  'network': 'تعذّر الاتصال بالسيرفر. اتأكد من الإنترنت.',
  'timeout': 'السيرفر بطيء حالياً. حاول تاني.',
  'session_expired': 'انتهت الجلسة. سجّل دخول تاني.',
  'no_store': 'مفيش محل مربوط بالحساب ده.',
  'password_change_required': 'غيّر الباسورد المؤقت الأول.',
  'account_disabled': 'الحساب ده متوقف. كلّم Twist.',
  'invalid_credentials': 'الإيميل أو الباسورد غلط.',
  'rate_limited': 'محاولات كتير. استنى شوية وحاول تاني.',
  'cart_changed': 'فيه منتجات في السلة اتغيّرت. راجع السلة.',
  'price_changed': 'الأسعار أو العروض اتغيّرت. راجع الإجمالي.',
  'coupon_used_up': 'الكود اتستخدم بالكامل.',
  'cannot_cancel': 'الطلب ده مبقاش ينفع يتلغى من هنا. كلّم المحل.',
  'cannot_edit': 'الطلب ده مبقاش ينفع يتعدّل. كلّم المحل.',
};

/// Turns any error into a message the shopper can read.
String errorText(Object? error) {
  if (error is ApiException) {
    return _codeMessages[error.code] ?? error.message;
  }
  return 'حصلت مشكلة. حاول تاني.';
}

class LoadingView extends StatelessWidget {
  const LoadingView({super.key});

  @override
  Widget build(BuildContext context) => const Center(child: CircularProgressIndicator());
}

class ErrorView extends StatelessWidget {
  const ErrorView({super.key, required this.message, this.onRetry});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.cloud_off_outlined, size: 48, color: kMuted),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center),
            if (onRetry != null) ...[
              const SizedBox(height: 16),
              OutlinedButton(onPressed: onRetry, child: const Text('إعادة المحاولة')),
            ],
          ],
        ),
      ),
    );
  }
}

class EmptyView extends StatelessWidget {
  const EmptyView({super.key, required this.message, this.icon = Icons.inbox_outlined});

  final String message;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 56, color: kMuted),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center, style: const TextStyle(color: kMuted)),
          ],
        ),
      ),
    );
  }
}

/// Wraps a centred state (loading / error) in a scrollable, so pull-to-refresh still works.
Widget scrollableState(BuildContext context, Widget child) {
  return ListView(
    physics: const AlwaysScrollableScrollPhysics(),
    children: [SizedBox(height: MediaQuery.sizeOf(context).height * 0.6, child: child)],
  );
}
