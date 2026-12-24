import 'media.dart';
import 'product.dart';

num _num(Object? v) => v is num ? v : 0;

String _text(Object? v) => (v ?? '').toString();

/// The invite-a-friend tool's public settings (`/growth/config`), decided in the admin panel.
class ReferralConfig {
  const ReferralConfig({this.on = false, this.inviteeValue = 0, this.inviteeMin = 0, this.inviterValue = 0});

  final bool on;

  /// What the friend gets off the first order (0 = the reward is for the inviter only).
  final num inviteeValue;
  final num inviteeMin;
  final num inviterValue;

  factory ReferralConfig.fromJson(Object? raw) {
    if (raw is! Map || raw['on'] != true) return const ReferralConfig();
    return ReferralConfig(
      on: true,
      inviteeValue: _num(raw['inviteeValue']),
      inviteeMin: _num(raw['inviteeMin']),
      inviterValue: _num(raw['inviterValue']),
    );
  }
}

/// What the inviter earned so far.
class ReferralStatus {
  const ReferralStatus({
    this.opened = 0,
    this.joined = 0,
    this.rewarded = 0,
    this.inviterValue = 0,
    this.inviterMin = 0,
    this.milestoneCount = 0,
    this.milestoneValue = 0,
    this.rewards = const [],
  });

  final int opened;
  final int joined;
  final int rewarded;
  final num inviterValue;
  final num inviterMin;
  final int milestoneCount;
  final num milestoneValue;

  /// Reward coupon codes.
  final List<String> rewards;

  factory ReferralStatus.fromJson(Map<String, dynamic> j) => ReferralStatus(
        opened: _num(j['opened']).toInt(),
        joined: _num(j['joined']).toInt(),
        rewarded: _num(j['rewarded']).toInt(),
        inviterValue: _num(j['inviterValue']),
        inviterMin: _num(j['inviterMin']),
        milestoneCount: _num(j['milestoneCount']).toInt(),
        milestoneValue: _num(j['milestoneValue']),
        rewards: j['rewards'] is List ? (j['rewards'] as List).whereType<String>().toList() : const [],
      );
}

/// One unused personal coupon («رصيد تويست»).
class Credit {
  const Credit({required this.code, this.kind = '', this.type = '', this.value = 0, this.minSubtotal = 0, this.endsAt = ''});

  final String code;
  final String kind;
  final String type;
  final num value;
  final num minSubtotal;

  /// `YYYY-MM-DD`, or empty when it does not expire.
  final String endsAt;

  static const _kinds = <String, String>{
    'cashback': 'رصيد تويست',
    'referral_inviter': 'مكافأة دعوة',
    'referral_milestone': 'مكافأة دعوات',
    'dormant': 'وحشتنا',
    'hour_deal': 'عرض الساعة',
    'referral_invitee': 'هدية صاحبك',
  };

  String get kindLabel => _kinds[kind] ?? 'كوبون';

  static Credit? tryFromJson(Map<String, dynamic> j) {
    final code = _text(j['code']);
    if (code.isEmpty) return null;
    return Credit(
      code: code,
      kind: _text(j['kind']),
      type: _text(j['type']),
      value: _num(j['value']),
      minSubtotal: _num(j['min_subtotal']),
      endsAt: _text(j['ends_at']),
    );
  }
}

/// One of today's complete outfits (`/look-of-day`): a title, a photo and the pieces to buy.
class DayLook {
  const DayLook({required this.title, required this.description, required this.pieces, this.cover});

  final String title;
  final String description;

  /// The chosen piece of each part of the outfit, with the part's name («بنطلون»).
  final List<({String label, ProductCard product})> pieces;
  final String? cover;

  num get total => pieces.fold<num>(0, (sum, p) => sum + p.product.price);

  static DayLook? tryFromJson(Map<String, dynamic> j) {
    final pieces = <({String label, ProductCard product})>[];
    final looks = j['looks'];
    if (looks is List) {
      for (final l in looks) {
        if (l is! Map || l['items'] is! List) continue;
        final items = l['items'] as List;
        final pick = _num(l['pick']).toInt();
        if (pick < 0 || pick >= items.length || items[pick] is! Map) continue;
        final card = ProductCard.tryFromJson(Map<String, dynamic>.from(items[pick] as Map));
        if (card != null) pieces.add((label: _text(l['label']), product: card));
      }
    }
    if (pieces.isEmpty) return null;
    final images = j['images'];
    var cover = _text(j['coverImage']);
    if (cover.isEmpty && images is List && images.isNotEmpty) cover = _text(images.first);
    final title = _text(j['title']);
    final description = _text(j['description']);
    return DayLook(
      title: title.isNotEmpty ? title : _text(j['occasion']),
      description: description.isNotEmpty ? description : _text(j['say']),
      pieces: pieces,
      cover: cover.isEmpty ? null : resolveMediaUrl(cover),
    );
  }
}
