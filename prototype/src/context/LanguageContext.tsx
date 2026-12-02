import React, { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { en, TranslationDictionary } from '../locales/en';
import { vi } from '../locales/vi';

export type SupportedLanguage = 'en' | 'vi';

interface LanguageContextType {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  toggleLanguage: () => void;
  t: (path: string, params?: Record<string, string | number>) => string;
  formatCurrency: (amount: number | null | undefined) => string;
  formatDate: (dateStr: string | Date | null | undefined, format?: 'short' | 'medium' | 'full') => string;
  formatNumber: (val: number | null | undefined, decimals?: number) => string;
}

const dictionaries: Record<SupportedLanguage, TranslationDictionary> = {
  en,
  vi,
};

const LanguageContext = createContext<LanguageContextType | null>(null);

const STORAGE_KEY = 'operly_lang';

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'vi') return saved;
    } catch {
      // LocalStorage access fallback
    }
    return 'en';
  });

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'vi' : 'en');
  }, [language, setLanguage]);

  // Deep dot-notation translation resolver with fallback to English
  const t = useCallback(
    (path: string, params?: Record<string, string | number>): string => {
      const keys = path.split('.');

      const resolve = (dict: unknown): unknown => {
        let current = dict;
        for (const k of keys) {
          if (current && typeof current === 'object' && k in current) {
            current = (current as Record<string, unknown>)[k];
          } else {
            return undefined;
          }
        }
        return current;
      };

      let result = resolve(dictionaries[language]);
      if (result === undefined && language !== 'en') {
        result = resolve(dictionaries.en);
      }

      if (typeof result !== 'string') {
        return path; // Fallback to key path if missing
      }

      let text = result;
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        });
      }

      return text;
    },
    [language]
  );

  // Locale-aware currency formatting (VND)
  const formatCurrency = useCallback(
    (amount: number | null | undefined): string => {
      if (amount === null || amount === undefined || isNaN(amount)) return '0 ₫';
      return new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
      }).format(amount);
    },
    [language]
  );

  // Locale-aware date formatting
  const formatDate = useCallback(
    (dateStr: string | Date | null | undefined, format: 'short' | 'medium' | 'full' = 'medium'): string => {
      if (!dateStr) return '—';
      const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
      if (isNaN(d.getTime())) return String(dateStr);

      const locale = language === 'vi' ? 'vi-VN' : 'en-GB';

      if (format === 'short') {
        return d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
      } else if (format === 'full') {
        return d.toLocaleDateString(locale, {
          weekday: 'short',
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        });
      }
      return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
    },
    [language]
  );

  // Locale-aware number formatting
  const formatNumber = useCallback(
    (val: number | null | undefined, decimals = 0): string => {
      if (val === null || val === undefined || isNaN(val)) return '0';
      return new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(val);
    },
    [language]
  );

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      t,
      formatCurrency,
      formatDate,
      formatNumber,
    }),
    [language, setLanguage, toggleLanguage, t, formatCurrency, formatDate, formatNumber]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLanguage = (): LanguageContextType => {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
};
