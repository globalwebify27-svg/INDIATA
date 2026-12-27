import { stateDefaultLanguage } from "@rajtantra/common-types";
export interface IndianLanguageOption {
  code: string;
  label: string;
  scriptName: string;
  namePlaceholder: string;
  partyPlaceholder: string;
}

export const INDIAN_NATIVE_LANGUAGES: IndianLanguageOption[] = [
  {
    code: "mr",
    label: "Marathi (मराठी)",
    scriptName: "देवनागरी",
    namePlaceholder: "उदा. रामेश्वर आनंद पाटील",
    partyPlaceholder: "उदा. भारतीय जनता पक्ष",
  },
  {
    code: "hi",
    label: "Hindi (हिन्दी)",
    scriptName: "देवनागरी",
    namePlaceholder: "उदा. रामेश्वर आनंद शर्मा",
    partyPlaceholder: "उदा. भारतीय जनता पार्टी",
  },
  {
    code: "gu",
    label: "Gujarati (ગુજરાતી)",
    scriptName: "ગુજરાતી",
    namePlaceholder: "દા.ત. રામેશ્વર આનંદ પટેલ",
    partyPlaceholder: "દા.ત. ભારતીય જનતા પાર્ટી",
  },
  {
    code: "kn",
    label: "Kannada (ಕನ್ನಡ)",
    scriptName: "ಕನ್ನಡ",
    namePlaceholder: "ಉದಾ. ರಾಮೇಶ್ವರ ಆನಂದ ಗೌಡ",
    partyPlaceholder: "ಉದಾ. ಭಾರತೀಯ ಜನತಾ ಪಕ್ಷ",
  },
  {
    code: "ta",
    label: "Tamil (தமிழ்)",
    scriptName: "தமிழ்",
    namePlaceholder: "எ.கா. ராமேஸ்வர் ஆனந்த்",
    partyPlaceholder: "எ.கா. பாரதிய ஜனதா கட்சி",
  },
  {
    code: "te",
    label: "Telugu (తెలుగు)",
    scriptName: "తెలుగు",
    namePlaceholder: "ఉదా. రామేశ్వర్ ఆనంద్",
    partyPlaceholder: "ఉదా. భారతీయ జనతా పార్టీ",
  },
  {
    code: "ml",
    label: "Malayalam (മലയാളം)",
    scriptName: "മലയാളം",
    namePlaceholder: "ഉദാ. രാമേശ്വർ ആനന്ദ്",
    partyPlaceholder: "ഉദാ. ഭാരതീയ ജനതാ പാർട്ടി",
  },
  {
    code: "bn",
    label: "Bengali (বাংলা)",
    scriptName: "বাংলা",
    namePlaceholder: "উদাঃ রামেশ্বর আনন্দ সেন",
    partyPlaceholder: "উদাঃ ভারতীয় জনতা পার্টি",
  },
  {
    code: "pa",
    label: "Punjabi (ਪੰਜਾਬੀ)",
    scriptName: "ਗੁਰਮੁਖੀ",
    namePlaceholder: "ਉਦਾ. ਰਾਮੇਸ਼ਵਰ ਆਨੰਦ ਸਿੰਘ",
    partyPlaceholder: "ਉਦਾ. ਭਾਰਤੀ ਜਨਤਾ ਪਾਰਟੀ",
  },
  {
    code: "or",
    label: "Odia (ଓଡ଼ିଆ)",
    scriptName: "ଓଡ଼ିଆ",
    namePlaceholder: "ଉଦା. ରାମେଶ୍ୱର ଆନନ୍ଦ",
    partyPlaceholder: "ଉଦା. ଭାରତୀୟ ଜନତା ପାର୍ଟି",
  },
  {
    code: "as",
    label: "Assamese (অসমীয়া)",
    scriptName: "অসমীয়া",
    namePlaceholder: "উদাঃ ৰামেশ্বৰ আনন্দ",
    partyPlaceholder: "উদাঃ ভাৰতীয় জনতা পাৰ্টি",
  },
  {
    code: "ur",
    label: "Urdu (اردو)",
    scriptName: "نستعلیق",
    namePlaceholder: "مثال: رامیشور آنند",
    partyPlaceholder: "مثال: انڈین نیشنل کانگریس",
  },
];

export interface IndiaStateInfo {
  name: string;
  type: "State" | "UT";
  defaultLanguage: string;
  districts: string[];
}

export const INDIA_STATES_AND_UTS: IndiaStateInfo[] = [
  { name: "Andhra Pradesh", type: "State", defaultLanguage: stateDefaultLanguage["Andhra Pradesh"]!, districts: ["Visakhapatnam", "Vijayawada (NTR)", "Guntur", "Tirupati", "Kurnool", "Kakinada", "Nellore"] },
  { name: "Arunachal Pradesh", type: "State", defaultLanguage: stateDefaultLanguage["Arunachal Pradesh"]!, districts: ["Itanagar (Papum Pare)", "Tawang", "East Siang", "Lower Subansiri"] },
  { name: "Assam", type: "State", defaultLanguage: stateDefaultLanguage["Assam"]!, districts: ["Kamrup Metropolitan (Guwahati)", "Dibrugarh", "Jorhat", "Silchar (Cachar)", "Nagaon", "Sonitpur"] },
  { name: "Bihar", type: "State", defaultLanguage: stateDefaultLanguage["Bihar"]!, districts: ["Patna", "Gaya", "Muzaffarpur", "Bhagalpur", "Darbhanga", "Purnia", "Begusarai"] },
  { name: "Chhattisgarh", type: "State", defaultLanguage: stateDefaultLanguage["Chhattisgarh"]!, districts: ["Raipur", "Bilaspur", "Durg", "Korba", "Bastar (Jagdalpur)", "Rajnandgaon"] },
  { name: "Goa", type: "State", defaultLanguage: stateDefaultLanguage["Goa"]!, districts: ["North Goa (Panaji)", "South Goa (Margao)"] },
  { name: "Gujarat", type: "State", defaultLanguage: stateDefaultLanguage["Gujarat"]!, districts: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar", "Bhavnagar", "Jamnagar"] },
  { name: "Haryana", type: "State", defaultLanguage: stateDefaultLanguage["Haryana"]!, districts: ["Gurugram", "Faridabad", "Panipat", "Ambala", "Hisar", "Karnal", "Rohtak"] },
  { name: "Himachal Pradesh", type: "State", defaultLanguage: stateDefaultLanguage["Himachal Pradesh"]!, districts: ["Shimla", "Kangra", "Mandi", "Solan", "Kullu", "Hamirpur"] },
  { name: "Jharkhand", type: "State", defaultLanguage: stateDefaultLanguage["Jharkhand"]!, districts: ["Ranchi", "East Singhbhum (Jamshedpur)", "Dhanbad", "Bokaro", "Hazaribagh", "Deoghar"] },
  { name: "Karnataka", type: "State", defaultLanguage: stateDefaultLanguage["Karnataka"]!, districts: ["Bengaluru Urban", "Mysuru", "Dakshina Kannada (Mangaluru)", "Belagavi", "Dharwad (Hubballi)", "Kalaburagi"] },
  { name: "Kerala", type: "State", defaultLanguage: stateDefaultLanguage["Kerala"]!, districts: ["Thiruvananthapuram", "Ernakulam (Kochi)", "Kozhikode", "Thrissur", "Kollam", "Kannur"] },
  { name: "Madhya Pradesh", type: "State", defaultLanguage: stateDefaultLanguage["Madhya Pradesh"]!, districts: ["Bhopal", "Indore", "Jabalpur", "Gwalior", "Ujjain", "Sagar", "Rewa"] },
  {
    name: "Maharashtra",
    type: "State",
    defaultLanguage: stateDefaultLanguage["Maharashtra"]!,
    districts: [
      "Pune",
      "Mumbai City",
      "Mumbai Suburban",
      "Thane",
      "Nagpur",
      "Nashik",
      "Chhatrapati Sambhajinagar",
      "Kolhapur",
      "Satara",
      "Sangli",
      "Solapur",
      "Jalna",
      "Amravati",
      "Nanded",
      "Ahmednagar",
    ],
  },
  { name: "Manipur", type: "State", defaultLanguage: stateDefaultLanguage["Manipur"]!, districts: ["Imphal West", "Imphal East", "Thoubal", "Bishnupur", "Churachandpur"] },
  { name: "Meghalaya", type: "State", defaultLanguage: stateDefaultLanguage["Meghalaya"]!, districts: ["East Khasi Hills (Shillong)", "West Garo Hills (Tura)", "Ri-Bhoi"] },
  { name: "Mizoram", type: "State", defaultLanguage: stateDefaultLanguage["Mizoram"]!, districts: ["Aizawl", "Lunglei", "Champhai"] },
  { name: "Nagaland", type: "State", defaultLanguage: stateDefaultLanguage["Nagaland"]!, districts: ["Kohima", "Dimapur", "Mokokchung"] },
  { name: "Odisha", type: "State", defaultLanguage: stateDefaultLanguage["Odisha"]!, districts: ["Khordha (Bhubaneswar)", "Cuttack", "Puri", "Sambalpur", "Ganjam (Berhampur)", "Sundargarh (Rourkela)"] },
  { name: "Punjab", type: "State", defaultLanguage: stateDefaultLanguage["Punjab"]!, districts: ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "SAS Nagar (Mohali)", "Bathinda"] },
  { name: "Rajasthan", type: "State", defaultLanguage: stateDefaultLanguage["Rajasthan"]!, districts: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner", "Alwar"] },
  { name: "Sikkim", type: "State", defaultLanguage: stateDefaultLanguage["Sikkim"]!, districts: ["Gangtok", "Namchi", "Gyalshing"] },
  { name: "Tamil Nadu", type: "State", defaultLanguage: stateDefaultLanguage["Tamil Nadu"]!, districts: ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Tirunelveli", "Vellore"] },
  { name: "Telangana", type: "State", defaultLanguage: stateDefaultLanguage["Telangana"]!, districts: ["Hyderabad", "Rangareddy", "Warangal", "Nizamabad", "Khammam", "Karimnagar"] },
  { name: "Tripura", type: "State", defaultLanguage: stateDefaultLanguage["Tripura"]!, districts: ["West Tripura (Agartala)", "Gomati", "North Tripura"] },
  { name: "Uttar Pradesh", type: "State", defaultLanguage: stateDefaultLanguage["Uttar Pradesh"]!, districts: ["Lucknow", "Varanasi", "Kanpur Nagar", "Prayagraj", "Agra", "Ghaziabad", "Gautam Buddha Nagar (Noida)", "Gorakhpur", "Meerut"] },
  { name: "Uttarakhand", type: "State", defaultLanguage: stateDefaultLanguage["Uttarakhand"]!, districts: ["Dehradun", "Haridwar", "Nainital", "Udham Singh Nagar", "Pauri Garhwal"] },
  { name: "West Bengal", type: "State", defaultLanguage: stateDefaultLanguage["West Bengal"]!, districts: ["Kolkata", "Howrah", "North 24 Parganas", "South 24 Parganas", "Darjeeling (Siliguri)", "Paschim Bardhaman"] },
  { name: "Andaman and Nicobar Islands", type: "UT", defaultLanguage: stateDefaultLanguage["Andaman and Nicobar Islands"]!, districts: ["South Andaman (Port Blair)", "North and Middle Andaman", "Nicobar"] },
  { name: "Chandigarh", type: "UT", defaultLanguage: stateDefaultLanguage["Chandigarh"]!, districts: ["Chandigarh"] },
  { name: "Dadra and Nagar Haveli and Daman and Diu", type: "UT", defaultLanguage: stateDefaultLanguage["Dadra and Nagar Haveli and Daman and Diu"]!, districts: ["Daman", "Diu", "Dadra and Nagar Haveli (Silvassa)"] },
  { name: "Delhi (NCT)", type: "UT", defaultLanguage: stateDefaultLanguage["Delhi (NCT)"]!, districts: ["New Delhi", "Central Delhi", "South Delhi", "North Delhi", "East Delhi", "West Delhi"] },
  { name: "Jammu and Kashmir", type: "UT", defaultLanguage: stateDefaultLanguage["Jammu and Kashmir"]!, districts: ["Srinagar", "Jammu", "Anantnag", "Baramulla", "Udhampur"] },
  { name: "Ladakh", type: "UT", defaultLanguage: stateDefaultLanguage["Ladakh"]!, districts: ["Leh", "Kargil"] },
  { name: "Lakshadweep", type: "UT", defaultLanguage: stateDefaultLanguage["Lakshadweep"]!, districts: ["Lakshadweep (Kavaratti)"] },
  { name: "Puducherry", type: "UT", defaultLanguage: stateDefaultLanguage["Puducherry"]!, districts: ["Puducherry", "Karaikal", "Mahe", "Yanam"] },
];

export interface ParliamentaryOption {
  pcCode: string;
  label: string;
  state: string;
  district: string;
  totalVoters: number;
  assemblies: { code: string; name: string; voters: number; booths: number }[];
}

export const PARLIAMENTARY_CONSTITUENCIES_BY_STATE: Record<string, ParliamentaryOption[]> = {
  Maharashtra: [
    {
      pcCode: "PC-34",
      label: "PC-34 Pune",
      state: "Maharashtra",
      district: "Pune",
      totalVoters: 1842500,
      assemblies: [
        { code: "AC-208", name: "AC-208 Vadgaon Sheri", voters: 162100, booths: 284 },
        { code: "AC-209", name: "AC-209 Shivajinagar", voters: 142560, booths: 242 },
        { code: "AC-210", name: "AC-210 Kothrud", voters: 158200, booths: 282 },
        { code: "AC-212", name: "AC-212 Parvati", voters: 134800, booths: 254 },
        { code: "AC-214", name: "AC-214 Pune Cantonment", voters: 128400, booths: 228 },
        { code: "AC-215", name: "AC-215 Kasba Peth", voters: 118600, booths: 212 },
      ],
    },
    {
      pcCode: "PC-35",
      label: "PC-35 Baramati",
      state: "Maharashtra",
      district: "Pune",
      totalVoters: 2180000,
      assemblies: [
        { code: "AC-199", name: "AC-199 Daund", voters: 312000, booths: 318 },
        { code: "AC-200", name: "AC-200 Indapur", voters: 325000, booths: 332 },
        { code: "AC-201", name: "AC-201 Baramati", voters: 365000, booths: 386 },
        { code: "AC-202", name: "AC-202 Purandar", voters: 412000, booths: 404 },
        { code: "AC-203", name: "AC-203 Bhor", voters: 398000, booths: 420 },
        { code: "AC-211", name: "AC-211 Khadakwasla", voters: 368000, booths: 364 },
      ],
    },
    {
      pcCode: "PC-31",
      label: "PC-31 Mumbai South",
      state: "Maharashtra",
      district: "Mumbai City",
      totalVoters: 1540000,
      assemblies: [
        { code: "AC-182", name: "AC-182 Worli", voters: 265000, booths: 252 },
        { code: "AC-183", name: "AC-183 Shivadi", voters: 274000, booths: 264 },
        { code: "AC-184", name: "AC-184 Byculla", voters: 252000, booths: 248 },
        { code: "AC-185", name: "AC-185 Malabar Hill", voters: 268000, booths: 256 },
        { code: "AC-186", name: "AC-186 Mumbadevi", voters: 242000, booths: 238 },
        { code: "AC-187", name: "AC-187 Colaba", voters: 239000, booths: 242 },
      ],
    },
  ],
  Gujarat: [
    {
      pcCode: "PC-06",
      label: "PC-06 Gandhinagar",
      state: "Gujarat",
      district: "Gandhinagar",
      totalVoters: 1945000,
      assemblies: [
        { code: "AC-36", name: "AC-36 Gandhinagar North", voters: 268000, booths: 258 },
        { code: "AC-38", name: "AC-38 Kalol", voters: 252000, booths: 244 },
        { code: "AC-41", name: "AC-41 Ghatlodia", voters: 412000, booths: 390 },
        { code: "AC-42", name: "AC-42 Vejalpur", voters: 382000, booths: 360 },
      ],
    },
  ],
  "Uttar Pradesh": [
    {
      pcCode: "PC-35",
      label: "PC-35 Lucknow",
      state: "Uttar Pradesh",
      district: "Lucknow",
      totalVoters: 2120000,
      assemblies: [
        { code: "AC-171", name: "AC-171 Lucknow West", voters: 425000, booths: 392 },
        { code: "AC-172", name: "AC-172 Lucknow North", voters: 448000, booths: 406 },
        { code: "AC-173", name: "AC-173 Lucknow East", voters: 452000, booths: 418 },
        { code: "AC-174", name: "AC-174 Lucknow Central", voters: 375000, booths: 344 },
      ],
    },
  ],
  Karnataka: [
    {
      pcCode: "PC-26",
      label: "PC-26 Bengaluru South",
      state: "Karnataka",
      district: "Bengaluru Urban",
      totalVoters: 2290000,
      assemblies: [
        { code: "AC-166", name: "AC-166 Govindraj Nagar", voters: 298000, booths: 274 },
        { code: "AC-171", name: "AC-171 Padmanabhanagar", voters: 282000, booths: 262 },
        { code: "AC-172", name: "AC-172 B.T.M. Layout", voters: 274000, booths: 254 },
        { code: "AC-173", name: "AC-173 Jayanagar", voters: 218000, booths: 210 },
      ],
    },
  ],
};

export const ELECTION_SCHEMA_MATRIX = [
  {
    category: "Lok Sabha",
    hierarchy: "State → District → Parliamentary PC → Assembly Segments (AC) → Polling Booths",
  },
  {
    category: "Vidhan Sabha",
    hierarchy: "State → District → Assembly Constituency (AC) → Polling Booths",
  },
  {
    category: "Municipal Corporation",
    hierarchy: "State → City/District → Ward / Prabhag → Polling Booths",
  },
  {
    category: "Zilla Parishad",
    hierarchy: "State → District → ZP Electoral Circle → Gats → Polling Booths",
  },
  {
    category: "Panchayat Samiti",
    hierarchy: "State → District → Taluka / Block → Electoral Circle → Wards",
  },
  {
    category: "Gram Panchayat",
    hierarchy: "State → District → Taluka → Gram Panchayat → Village Wards",
  },
  {
    category: "Legislative Council (MLC)",
    hierarchy: "State → Constituency Category → Constituency Segment",
  },
];

export function getLanguageOptionByCode(code?: string): IndianLanguageOption {
  return (
    INDIAN_NATIVE_LANGUAGES.find((l) => l.code === code) ?? INDIAN_NATIVE_LANGUAGES[0]!
  );
}

export function getStateInfo(stateName: string): IndiaStateInfo | undefined {
  return INDIA_STATES_AND_UTS.find(
    (s) => s.name.toLowerCase() === stateName.trim().toLowerCase(),
  );
}
