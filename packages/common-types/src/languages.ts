export const platformLanguages = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "mr", name: "Marathi", nativeName: "मराठी" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
] as const;
export type AppLanguage = typeof platformLanguages[number]["code"];

export const stateDefaultLanguage: Readonly<Record<string, string>> = {
  "Andhra Pradesh": "te",
  "Arunachal Pradesh": "hi",
  "Assam": "as",
  "Bihar": "hi",
  "Chhattisgarh": "hi",
  "Goa": "mr",
  "Gujarat": "gu",
  "Haryana": "hi",
  "Himachal Pradesh": "hi",
  "Jharkhand": "hi",
  "Karnataka": "kn",
  "Kerala": "ml",
  "Madhya Pradesh": "hi",
  "Maharashtra": "mr",
  "Manipur": "hi",
  "Meghalaya": "hi",
  "Mizoram": "hi",
  "Nagaland": "hi",
  "Odisha": "or",
  "Punjab": "pa",
  "Rajasthan": "hi",
  "Sikkim": "hi",
  "Tamil Nadu": "ta",
  "Telangana": "te",
  "Tripura": "bn",
  "Uttar Pradesh": "hi",
  "Uttarakhand": "hi",
  "West Bengal": "bn",
  "Andaman and Nicobar Islands": "hi",
  "Chandigarh": "pa",
  "Dadra and Nagar Haveli and Daman and Diu": "gu",
  "Delhi (NCT)": "hi",
  "Jammu and Kashmir": "ur",
  "Ladakh": "hi",
  "Lakshadweep": "ml",
  "Puducherry": "ta",
};

export function allowedLanguagesFor(state: string | null | undefined, role?: string) {
  if (role === "SUPER_ADMIN") return [...platformLanguages];
  const name = Object.keys(stateDefaultLanguage).find(key => key.toLowerCase() === state?.trim().toLowerCase());
  const regional = name ? stateDefaultLanguage[name] : undefined;
  return platformLanguages.filter(lang => lang.code === "en" || lang.code === regional);
}
