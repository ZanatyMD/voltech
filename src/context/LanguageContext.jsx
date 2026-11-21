import { createContext, useContext, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import en from '../translations/en';
import ar from '../translations/ar';

const LanguageContext = createContext();

const translations = { en, ar };

export function LanguageProvider({ children }) {
  const [storedLang, setStoredLang] = useState(() => {
    return localStorage.getItem('voltech-lang') || 'ar';
  });

  const effectiveLang = storedLang;
  const t = translations[effectiveLang] || en;
  const isArabic = effectiveLang === 'ar';

  const toggleLanguage = () => {
    setStoredLang(prev => {
      const next = prev === 'en' ? 'ar' : 'en';
      localStorage.setItem('voltech-lang', next);
      return next;
    });
  };

  useEffect(() => {
    document.documentElement.setAttribute('dir', isArabic ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', effectiveLang);
  }, [effectiveLang, isArabic]);

  return (
    <LanguageContext.Provider value={{ lang: effectiveLang, language: effectiveLang, t, toggleLanguage, isArabic }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
