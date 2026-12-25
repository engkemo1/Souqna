import 'package:flutter/material.dart';

import '../models/product.dart';
import '../theme.dart';

const _star = Color(0xFFF5A623);

/// Average, how the stars are spread, and what buyers wrote (three first, the rest on request).
class ProductReviews extends StatefulWidget {
  const ProductReviews({super.key, required this.summary});

  final ReviewSummary summary;

  @override
  State<ProductReviews> createState() => _ProductReviewsState();
}

class _ProductReviewsState extends State<ProductReviews> {
  bool _all = false;

  @override
  Widget build(BuildContext context) {
    final r = widget.summary;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Column(
              children: [
                Text(r.avg.toStringAsFixed(1), style: const TextStyle(fontSize: 38, height: 1.2, fontWeight: FontWeight.w700, color: kNavy)),
                Row(
                  children: [
                    for (var i = 1; i <= 5; i++) Icon(i <= r.avg.round() ? Icons.star_rounded : Icons.star_outline_rounded, color: _star, size: 16),
                  ],
                ),
                const SizedBox(height: 2),
                Text('${r.count} تقييم', style: const TextStyle(color: kMuted, fontSize: 12)),
              ],
            ),
            const SizedBox(width: 20),
            Expanded(
              child: Column(
                children: [
                  for (var star = 5; star >= 1; star--)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2.5),
                      child: Row(
                        children: [
                          SizedBox(width: 12, child: Text('$star', style: const TextStyle(fontSize: 12, color: kMuted))),
                          const SizedBox(width: 6),
                          Expanded(
                            child: LinearProgressIndicator(
                              minHeight: 6,
                              borderRadius: BorderRadius.circular(4),
                              value: r.count == 0 ? 0 : r.dist[star - 1] / r.count,
                              backgroundColor: kSurface,
                              color: _star,
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        for (final review in _all ? r.items : r.items.take(3)) _ReviewTile(review: review),
        if (!_all && r.items.length > 3)
          Center(child: TextButton(onPressed: () => setState(() => _all = true), child: Text('عرض باقي التقييمات (${r.items.length - 3})'))),
      ],
    );
  }
}

class _ReviewTile extends StatelessWidget {
  const _ReviewTile({required this.review});

  final Review review;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              for (var i = 1; i <= 5; i++)
                Icon(i <= review.rating ? Icons.star_rounded : Icons.star_outline_rounded, color: _star, size: 15),
              const SizedBox(width: 8),
              Expanded(child: Text(review.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))),
              if (review.verified)
                const Text('اشترى المنتج', style: TextStyle(color: kOk, fontSize: 11.5, fontWeight: FontWeight.w700)),
            ],
          ),
          if (review.comment.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(review.comment, style: const TextStyle(height: 1.6)),
          ],
          if (review.reply != null) ...[
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10)),
              child: Text('رد المحل: ${review.reply}', style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
            ),
          ],
        ],
      ),
    );
  }
}
