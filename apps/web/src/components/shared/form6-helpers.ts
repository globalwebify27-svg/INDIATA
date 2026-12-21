export const AGE_PROOF_TYPES = [
  "Birth Certificate",
  "Aadhaar Card",
  "PAN Card",
  "Driving License",
  "Class 10/12 Certificate",
  "Indian Passport",
] as const;

export const ADDRESS_PROOF_TYPES = [
  "Water/Electricity/Gas Bill (at least 1 year old)",
  "Aadhaar Card",
  "Bank/Post Office Passbook",
  "Indian Passport",
  "Revenue Land Record (Kisan Bahi)",
  "Registered Rent/Lease Deed",
  "Registered Sale Deed",
] as const;

export const DISABILITY_CATEGORIES = [
  "Locomotor Disability",
  "Visual Impairment",
  "Hearing Impairment",
  "Speech & Language Disability",
  "Intellectual / Developmental",
  "Multiple Disabilities",
] as const;

export const RELATIVE_TYPES = [
  "Father",
  "Mother",
  "Husband",
  "Legal Guardian",
] as const;

export const FORM6_GENDERS = ["Male", "Female", "Third Gender"] as const;

export const FORM6_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const FORM6_YEARS = Array.from({ length: 45 }, (_, i) =>
  String(new Date().getFullYear() - i)
);

export function calculateAgeYears(dob: string): number {
  if (!dob) return 0;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export function normalizeMobile10(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  return digits;
}

export function isValidMobile10(raw: string): boolean {
  return /^\d{10}$/.test(normalizeMobile10(raw));
}

export function isValidEmailOptional(raw: string): boolean {
  const trimmed = (raw || "").trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function formatAadhaar12(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "").slice(0, 12);
  const parts: string[] = [];
  for (let i = 0; i < digits.length; i += 4) {
    parts.push(digits.slice(i, i + 4));
  }
  return parts.join("-");
}

export function isValidOptionalAadhaar12(raw: string, hasAadhaar: boolean): boolean {
  if (!hasAadhaar) return true;
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return true;
  return /^\d{12}$/.test(digits) && !/^(\d)\1{11}$/.test(digits);
}

export function isImageFileNameOrUrl(fileName?: string | null, url?: string | null): boolean {
  return /\.(png|jpe?g|webp)$/i.test(fileName || url || "");
}

export function resolveForm6UploadUrl(url?: string | null): string {
  if (!url) return "";
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:") ||
    url.startsWith("blob:")
  ) {
    return url;
  }
  const apiBase =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
  const origin = apiBase.replace(/\/api\/v1\/?$/, "");
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

const COMMON_NAME_MAP: Record<string, string> = {
  rahul: "राहुल",
  kumar: "कुमार",
  sharma: "शर्मा",
  priya: "प्रिया",
  manoj: "मनोज",
  patel: "पटेल",
  patil: "पाटील",
  suresh: "सुरेश",
  ramesh: "रमेश",
  anjali: "अंजली",
  gupta: "गुप्ता",
  aarav: "आरव",
  singh: "सिंग",
  mohammed: "मोहम्मद",
  farooq: "फारूक",
  shinde: "शिंदे",
  joshi: "जोशी",
  kulkarni: "कुलकर्णी",
  deshmukh: "देशमुख",
  anand: "आनंद",
  vikram: "विक्रम",
  rajesh: "राजेश",
  sneha: "स्नेहा",
  amit: "अमित",
  sunita: "सुनिता",
  rohan: "रोहन",
  ganesh: "गणेश",
};

export function quickTransliterateToDevanagari(word: string): string {
  const clean = word.trim();
  if (!clean) return "";
  const exact = COMMON_NAME_MAP[clean.toLowerCase()];
  if (exact) return exact;

  const cons: Record<string, string> = {
    kh: "ख",
    gh: "घ",
    ch: "च",
    jh: "झ",
    th: "थ",
    dh: "ध",
    ph: "फ",
    bh: "भ",
    sh: "श",
    k: "क",
    g: "ग",
    c: "क",
    j: "ज",
    t: "त",
    d: "द",
    n: "न",
    p: "प",
    f: "फ",
    b: "ब",
    m: "म",
    y: "य",
    r: "र",
    l: "ल",
    v: "व",
    w: "व",
    s: "स",
    h: "ह",
  };
  const vowels: Record<string, string> = {
    aa: "ा",
    ee: "ी",
    oo: "ू",
    ai: "ै",
    au: "ौ",
    a: "",
    i: "ि",
    u: "ु",
    e: "े",
    o: "ो",
  };

  let out = "";
  let i = 0;
  const s = clean.toLowerCase();
  while (i < s.length) {
    const twoC = s.slice(i, i + 2);
    const oneC = s[i] || "";
    if (cons[twoC]) {
      out += cons[twoC];
      i += 2;
      const twoV = s.slice(i, i + 2);
      const oneV = s[i] || "";
      if (vowels[twoV] !== undefined) {
        out += vowels[twoV];
        i += 2;
      } else if (vowels[oneV] !== undefined) {
        out += vowels[oneV];
        i += 1;
      }
    } else if (cons[oneC]) {
      out += cons[oneC];
      i += 1;
      const twoV = s.slice(i, i + 2);
      const oneV = s[i] || "";
      if (vowels[twoV] !== undefined) {
        out += vowels[twoV];
        i += 2;
      } else if (vowels[oneV] !== undefined) {
        out += vowels[oneV];
        i += 1;
      }
    } else {
      const standalone: Record<string, string> = {
        a: "अ",
        i: "इ",
        u: "उ",
        e: "ए",
        o: "ओ",
      };
      out += standalone[oneC] || oneC;
      i += 1;
    }
  }
  return out;
}
