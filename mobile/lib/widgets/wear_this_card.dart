import 'package:flutter/material.dart';

import '../theme.dart';

/// "شفت لبس عجبك؟ البسه زيه": the same photo-search banner as the website's home page.
class WearThisCard extends StatelessWidget {
  const WearThisCard({super.key, required this.onOpen});

  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 18, 16, 4),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(22),
        clipBehavior: Clip.antiAlias,
        child: Ink(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: AlignmentDirectional.topStart,
              end: AlignmentDirectional.bottomEnd,
              colors: [Color(0xFF0B1F42), Color(0xFF1B4A8A)],
            ),
          ),
          child: InkWell(
            onTap: onOpen,
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'شفت لبس عجبك؟ البسه زيه',
                    style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w900, height: 1.3),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'ارفع صورته من إنستجرام أو تيك توك، وتويلا تلاقيلك أقرب قطع ليه من المحلات اللي حواليك.',
                    style: TextStyle(color: Color(0xFFD5DEEC), fontSize: 13, height: 1.6),
                  ),
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
                    decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(14)),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.photo_camera_outlined, color: Colors.white, size: 19),
                        SizedBox(width: 8),
                        Text('ارفع صورة اللبس', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 14.5)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
