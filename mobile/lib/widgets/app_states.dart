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
  'store_pending': 'طلب محلك لسه بيتراجع. هتقدر تضيف وتعدّل أول ما نوافق عليه.',
  'store_rejected': 'طلب محلك محتاج تعديل. عدّله وابعته تاني عشان نفعّله.',
  'account_disabled': 'الحساب ده متوقف. كلّم Twist.',
  'invalid_credentials': 'الإيميل أو الباسورد غلط.',
  'rate_limited': 'محاولات كتير. استنى شوية وحاول تاني.',
  'too_many_attempts': 'محاولات كتير. استنى 10 دقايق وحاول تاني.',
  'server_error': 'حصلت مشكلة عندنا في السيرفر. حاول تاني بعد شوية.',
  'demo_readonly': 'ده محل تجريبي للعرض بس.',
  'cart_changed': 'فيه منتجات في السلة اتغيّرت. راجع السلة.',
  'price_changed': 'الأسعار أو العروض اتغيّرت. راجع الإجمالي.',
  'coupon_used_up': 'الكود اتستخدم بالكامل.',
  'cannot_cancel': 'الطلب ده مبقاش ينفع يتلغى من هنا. كلّم المحل.',
  'limit_reached': 'وصلت لأقصى عدد مسموح.',
  'review_exists': 'انت قيّمت المنتج ده قبل كده.',
  'review_not_delivered': 'تقدر تقيّم بعد ما الطلب يتسلّم.',
  'cannot_edit': 'الطلب ده مبقاش ينفع يتعدّل. كلّم المحل.',
};

/// Turns any error into a message the shopper can read.
String errorText(Object? error) {
  if (error is ApiException) {
    final known = _codeMessages[error.code];
    if (known != null) return known;
    // the server's own sentence, when it is written for the reader; its English ones are for developers
    if (error.code == 'validation_failed' && !RegExp('[\u0600-\u06ff]').hasMatch(error.message)) return 'راجع البيانات اللي كتبتها.';
    return error.message;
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
            Image.asset(
              message.contains('صيانة')
                  ? 'assets/brand/st-maintenance.webp'
                  : message.contains('الإنترنت') || message.contains('الاتصال')
                      ? 'assets/brand/st-offline.webp'
                      : 'assets/brand/st-error.webp',
              width: 190,
              fit: BoxFit.contain,
            ),
            const SizedBox(height: 8),
            Text(message, textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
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

String? _pic(IconData i) {
  if (i == Icons.receipt_long_outlined) return 'st-owner-orders';
  if (i == Icons.inventory_2_outlined) return 'st-addfirst';
  if (i == Icons.notifications_none_rounded) return 'st-notifications';
  if (i == Icons.search_off_rounded || i == Icons.search_off) return 'st-search';
  if (i == Icons.card_giftcard_rounded) return 'st-coupon';
  if (i == Icons.grid_view_outlined) return 'st-addfirst';
  if (i == Icons.inbox_outlined) return 'st-orders';
  return null;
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
            if (_pic(icon) != null)
              Image.asset('assets/brand/${_pic(icon)}.webp', width: 190, fit: BoxFit.contain)
            else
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
