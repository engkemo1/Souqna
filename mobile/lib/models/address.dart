/// One of the shopper's saved delivery addresses (`/buyer/addresses`), shared with the website.
class BuyerAddress {
  const BuyerAddress({
    this.id,
    this.label = '',
    this.name = '',
    this.phone = '',
    this.governorate = '',
    required this.city,
    required this.address,
    this.isDefault = false,
  });

  /// Null until the server has saved it.
  final int? id;
  final String label;
  final String name;
  final String phone;

  /// Governorate code (`Cairo`).
  final String governorate;
  final String city;
  final String address;
  final bool isDefault;

  String get title => label.isNotEmpty ? label : city;

  factory BuyerAddress.fromJson(Map<String, dynamic> j) {
    String text(String key) => (j[key] ?? '').toString();
    return BuyerAddress(
      id: j['id'] is num ? (j['id'] as num).toInt() : null,
      label: text('label'),
      name: text('name'),
      phone: text('phone'),
      governorate: text('governorate'),
      city: text('city'),
      address: text('address'),
      isDefault: j['isDefault'] == true,
    );
  }

  Map<String, dynamic> toJson({bool? isDefault}) => {
        'label': label,
        'name': name,
        'phone': phone,
        'governorate': governorate,
        'city': city,
        'address': address,
        'isDefault': isDefault ?? this.isDefault,
      };
}
