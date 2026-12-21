class Form6Constants {
  static const List<String> relativeTypes = [
    'Father',
    'Mother',
    'Husband',
    'Legal Guardian',
  ];

  static const List<String> genders = [
    'Male',
    'Female',
    'Third Gender',
  ];

  static const List<String> ageProofTypes = [
    'Birth Certificate',
    'Aadhaar Card',
    'PAN Card',
    'Driving License',
    'Class 10/12 Certificate',
    'Indian Passport',
  ];

  static const List<String> addressProofTypes = [
    'Water/Electricity/Gas Bill (at least 1 year old)',
    'Aadhaar Card',
    'Bank/Post Office Passbook',
    'Indian Passport',
    'Revenue Land Record (Kisan Bahi)',
    'Registered Rent/Lease Deed',
    'Registered Sale Deed',
  ];

  static const List<String> disabilityCategories = [
    'Locomotor Disability',
    'Visual Impairment',
    'Hearing Impairment',
    'Speech & Language Disability',
    'Intellectual / Developmental',
    'Multiple Disabilities',
  ];

  static const List<String> months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  static List<String> get years {
    final nowYear = DateTime.now().year;
    return List<String>.generate(45, (i) => '${nowYear - i}');
  }
}

class Form6Validators {
  static int calculateAgeFromDob(String dobIso) {
    if (dobIso.trim().isEmpty) return 0;
    final birth = DateTime.tryParse(dobIso.trim());
    if (birth == null) return 0;
    final now = DateTime.now();
    var age = now.year - birth.year;
    if (now.month < birth.month ||
        (now.month == birth.month && now.day < birth.day)) {
      age--;
    }
    return age < 0 ? 0 : age;
  }

  static String normalizeMobile10(String raw) {
    final digits = raw.replaceAll(RegExp(r'\D'), '');
    if (digits.length == 12 && digits.startsWith('91')) {
      return digits.substring(2);
    }
    return digits;
  }

  static bool isValidMobile10(String raw) {
    return RegExp(r'^\d{10}$').hasMatch(normalizeMobile10(raw));
  }

  static bool isValidEmailOptional(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return true;
    return RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(trimmed);
  }

  static bool isValidPin6(String raw) {
    return RegExp(r'^\d{6}$').hasMatch(raw.trim());
  }

  static String formatAadhaar12(String raw) {
    final digits = raw.replaceAll(RegExp(r'\D'), '');
    final clipped = digits.length > 12 ? digits.substring(0, 12) : digits;
    final buf = StringBuffer();
    for (var i = 0; i < clipped.length; i++) {
      if (i > 0 && i % 4 == 0) buf.write('-');
      buf.write(clipped[i]);
    }
    return buf.toString();
  }

  static bool isValidOptionalAadhaar12(String raw, bool hasAadhaar) {
    if (!hasAadhaar) return true;
    final digits = raw.replaceAll(RegExp(r'\D'), '');
    if (digits.isEmpty) return true;
    if (!RegExp(r'^\d{12}$').hasMatch(digits)) return false;
    return !RegExp(r'^(\d)\1{11}$').hasMatch(digits);
  }

  static const Map<String, String> _commonNames = {
    'rahul': 'राहुल',
    'kumar': 'कुमार',
    'sharma': 'शर्मा',
    'priya': 'प्रिया',
    'manoj': 'मनोज',
    'patel': 'पटेल',
    'patil': 'पाटील',
    'suresh': 'सुरेश',
    'ramesh': 'रमेश',
    'anjali': 'अंजली',
    'gupta': 'गुप्ता',
    'aarav': 'आरव',
    'singh': 'सिंग',
    'mohammed': 'मोहम्मद',
    'farooq': 'फारूक',
    'shinde': 'शिंदे',
    'joshi': 'जोशी',
    'kulkarni': 'कुलकर्णी',
    'deshmukh': 'देशमुख',
    'anand': 'आनंद',
    'vikram': 'विक्रम',
    'rajesh': 'राजेश',
    'sneha': 'स्नेहा',
    'amit': 'अमित',
    'sunita': 'सुनिता',
    'rohan': 'रोहन',
    'ganesh': 'गणेश',
  };

  static String quickTransliterateToDevanagari(String word) {
    final clean = word.trim();
    if (clean.isEmpty) return '';
    final exact = _commonNames[clean.toLowerCase()];
    if (exact != null) return exact;

    const cons = {
      'kh': 'ख',
      'gh': 'घ',
      'ch': 'च',
      'jh': 'झ',
      'th': 'थ',
      'dh': 'ध',
      'ph': 'फ',
      'bh': 'भ',
      'sh': 'श',
      'k': 'क',
      'g': 'ग',
      'c': 'क',
      'j': 'ज',
      't': 'त',
      'd': 'द',
      'n': 'न',
      'p': 'प',
      'f': 'फ',
      'b': 'ब',
      'm': 'म',
      'y': 'य',
      'r': 'र',
      'l': 'ल',
      'v': 'व',
      'w': 'व',
      's': 'स',
      'h': 'ह',
    };
    const vowels = {
      'aa': 'ा',
      'ee': 'ी',
      'oo': 'ू',
      'ai': 'ै',
      'au': 'ौ',
      'a': '',
      'i': 'ि',
      'u': 'ु',
      'e': 'े',
      'o': 'ो',
    };
    const standalone = {
      'a': 'अ',
      'i': 'इ',
      'u': 'उ',
      'e': 'ए',
      'o': 'ओ',
    };

    final out = StringBuffer();
    final s = clean.toLowerCase();
    var i = 0;
    while (i < s.length) {
      final twoC = i + 2 <= s.length ? s.substring(i, i + 2) : '';
      final oneC = s[i];
      if (cons.containsKey(twoC)) {
        out.write(cons[twoC]);
        i += 2;
        final twoV = i + 2 <= s.length ? s.substring(i, i + 2) : '';
        final oneV = i < s.length ? s[i] : '';
        if (vowels.containsKey(twoV)) {
          out.write(vowels[twoV]);
          i += 2;
        } else if (vowels.containsKey(oneV)) {
          out.write(vowels[oneV]);
          i += 1;
        }
      } else if (cons.containsKey(oneC)) {
        out.write(cons[oneC]);
        i += 1;
        final twoV = i + 2 <= s.length ? s.substring(i, i + 2) : '';
        final oneV = i < s.length ? s[i] : '';
        if (vowels.containsKey(twoV)) {
          out.write(vowels[twoV]);
          i += 2;
        } else if (vowels.containsKey(oneV)) {
          out.write(vowels[oneV]);
          i += 1;
        }
      } else {
        out.write(standalone[oneC] ?? oneC);
        i += 1;
      }
    }
    return out.toString();
  }
}
