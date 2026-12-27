"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { allowedLanguagesFor, type AppLanguage } from "@rajtantra/common-types";
import { useAuth } from "./auth-context";
import { I18N_DICTIONARY } from "@/karyakarta/data/karyakarta-i18n-dictionary";
import { lookupUiText, type UiNamespace } from "@/i18n/catalog";

interface LanguageContext {
  language: AppLanguage;
  allowedLanguages: ReturnType<typeof allowedLanguagesFor>;
  setLanguage: (lang: AppLanguage) => void;
  t: (key: string, fallback?: string) => string;
}
const Context = createContext<LanguageContext | null>(null);

export function AppLanguageProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const key = user ? JSON.stringify(["rajtantra.language", user.organizationId, user.role, user.id]) : "";
  const allowedLanguages = useMemo(() => allowedLanguagesFor(user?.state, user?.role), [user?.state, user?.role]);
  const [preference, setPreference] = useState({ key: "", code: "en" as AppLanguage });
  const language = preference.key === key && allowedLanguages.some(item => item.code === preference.code) ? preference.code : "en";
  useEffect(() => {
    if (!key) return;
    const saved = localStorage.getItem(key);
    const code = allowedLanguages.find(item => item.code === saved)?.code ?? "en";
    if (saved && saved !== code) localStorage.setItem(key, code);
    setPreference({ key, code });
  }, [key, allowedLanguages]);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const setLanguage = useCallback((code: AppLanguage) => {
    if (!key || !allowedLanguages.some(item => item.code === code)) return;
    localStorage.setItem(key, code);
    setPreference({ key, code });
  }, [key, allowedLanguages]);
  const t = useCallback((id: string, fallback?: string) => lookupUiText(language, id) ?? I18N_DICTIONARY[language][id] ?? I18N_DICTIONARY.en[id] ?? fallback ?? id, [language]);
  return <Context.Provider value={{ language, allowedLanguages, setLanguage, t }}>{children}</Context.Provider>;
}

export function useAppLanguage() {
  const context = useContext(Context);
  if (!context) throw new Error("AppLanguageProvider is required.");
  return context;
}

export function useUiText(namespace: UiNamespace) {
  const { language } = useAppLanguage();
  return useCallback((source: string) => lookupUiText(language, `${namespace}.${source}`) ?? source, [language, namespace]);
}

export function LanguageSwitcher() {
  const { language, setLanguage, allowedLanguages } = useAppLanguage();
  return <select aria-label="Language" className="min-w-0 rounded-lg border border-current/20 bg-transparent px-1 py-1 text-xs" value={language} onChange={e => setLanguage(e.target.value as AppLanguage)}>
    {allowedLanguages.map(item => <option key={item.code} value={item.code} lang={item.code}>{item.nativeName}</option>)}
  </select>;
}
