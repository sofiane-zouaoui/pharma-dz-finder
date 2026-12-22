import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Lang = 'fr' | 'ar';
const KEY = 'pharmadz-lang';

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
}
const LangCtx = createContext<Ctx>({ lang: 'fr', setLang: () => {} });

function initialLang(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'fr' || v === 'ar') return v;
  } catch {
    /* stockage indisponible */
  }
  return 'fr';
}

/** Interface française (LTR) ou arabe (RTL). Les noms commerciaux, DCI et dosages ne sont jamais traduits. */
export const dirOf = (l: Lang) => (l === 'ar' ? 'rtl' : 'ltr');

export function LangProvider({ children, initial }: { children: React.ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(initial ?? initialLang);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* ignoré */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dirOf(lang);
  }, [lang]);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);
/** t(français, arabe) → texte de la langue active. */
export function useT() {
  const { lang } = useLang();
  return useCallback((fr: string, ar: string) => (lang === 'ar' ? ar : fr), [lang]);
}

export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'ar' ? 'fr' : 'ar')}
      className="rounded-xl border border-line px-3 py-1.5 text-xs text-mute hover:text-ink"
      aria-label={lang === 'ar' ? 'Passer au français' : 'التبديل إلى العربية'}
    >
      {lang === 'ar' ? 'Français' : 'العربية'}
    </button>
  );
}
