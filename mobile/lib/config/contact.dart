/// Twist contact details (same as the website's footer and contact page).
class Contact {
  Contact._();

  static const phone = '01206928670';
  static const whatsapp = '201206928670'; // international format, no + or spaces
  static const email = 'storetwist007@gmail.com';
  static const address = 'بنها، القليوبية، مصر';
  static const facebook = 'https://www.facebook.com/profile.php?id=61595798750009';
  static const instagram = 'https://www.instagram.com/twiststore2026/';
  static const tiktok = 'https://www.tiktok.com/@twiststore0';

  static String whatsappLink(String text) => 'https://wa.me/$whatsapp?text=${Uri.encodeComponent(text)}';
}
