import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../models/market.dart';
import '../theme.dart';
import 'net_image.dart';

/// Ratio of the bundled department banners (1584 x 672), so they are never cropped.
const kBannerRatio = 1584 / 672;

/// A department as a picture card. Departments with a bundled banner show it whole;
/// the others get a branded card with the department name (and the server picture behind it, if any).
class DepartmentCard extends StatelessWidget {
  const DepartmentCard({super.key, required this.department, required this.onTap, this.width});

  final Department department;
  final VoidCallback onTap;
  final double? width;

  @override
  Widget build(BuildContext context) {
    final asset = department.bannerAsset;
    final picture = department.image?.url(preferred: 'md');
    return SizedBox(
      width: width,
      child: AspectRatio(
        aspectRatio: kBannerRatio,
        child: Material(
          color: kNavy,
          borderRadius: BorderRadius.circular(18),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (asset != null)
                  Image.asset(asset, fit: BoxFit.fill)
                else ...[
                  if (picture != null) Opacity(opacity: 0.45, child: NetImage(url: picture)),
                  const DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.centerRight,
                        end: Alignment.centerLeft,
                        colors: [Color(0xFF03244D), Color(0xCC03244D), Color(0x3303244D)],
                      ),
                    ),
                  ),
                ],
                // The name is always written on the card, so it is clear whichever picture is behind it.
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(12, 18, 12, 8),
                    decoration: const BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.bottomCenter,
                        end: Alignment.topCenter,
                        colors: [Color(0xE603244D), Color(0x0003244D)],
                      ),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            department.products > 0
                                ? '${department.name.pick()} · ${department.products} منتج'
                                : department.name.pick(),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w800),
                          ),
                        ),
                        Container(
                          width: 26,
                          height: 26,
                          decoration: const BoxDecoration(color: kOrange, shape: BoxShape.circle),
                          child: const Icon(LucideIcons.arrowLeft, color: Colors.white, size: 16),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
