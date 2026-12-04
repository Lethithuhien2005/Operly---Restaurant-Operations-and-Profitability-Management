import React, { createContext, useContext, useState, useMemo, useCallback, useEffect } from 'react';
import { en, TranslationDictionary } from '../locales/en';
import { vi } from '../locales/vi';
import {
  SupportedLanguage,
  TranslationDomain,
  UnknownFallbackOptions,
  translateEnumValue,
  translateRoleValue,
  translateStatusValue,
  translatePaymentMethodValue,
  translateCategoryValue,
  translateDishNameValue,
  translateDishDescriptionValue,
  translateInventoryItemValue,
  translateUnitValue,
  translateStationValue,
  translateModifierValue,
  translatePermissionValue,
  translateAuditActionValue,
  translateAreaOrFloorValue,
  translateBackendTextValue,
  translateApiErrorValue,
  getUnmappedValues,
  getUnmappedRecords,
  KNOWN_UNMAPPED_DATA_GAPS,
} from '../locales/domainMappings';

export type { SupportedLanguage, TranslationDomain, UnknownFallbackOptions };
export { getUnmappedValues, getUnmappedRecords, KNOWN_UNMAPPED_DATA_GAPS };

const RESTAURANT_TIMEZONE = 'Asia/Ho_Chi_Minh';
const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function toValidNumber(val: unknown): number | null {
  if (val === null || val === undefined || typeof val === 'boolean') return null;
  if (typeof val === 'string' && val.trim() === '') return null;
  const num = typeof val === 'number' ? val : Number(String(val).trim());
  return Number.isFinite(num) ? num : null;
}

function parseDateInput(dateStr: string | Date): { date: Date; isDateOnly: boolean } | null {
  if (dateStr instanceof Date) {
    return isNaN(dateStr.getTime()) ? null : { date: dateStr, isDateOnly: false };
  }
  const trimmed = String(dateStr).trim();
  if (!trimmed) return null;

  const dateOnlyMatch = trimmed.match(DATE_ONLY_PATTERN);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const utcDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    if (
      utcDate.getUTCFullYear() !== year ||
      utcDate.getUTCMonth() !== month - 1 ||
      utcDate.getUTCDate() !== day
    ) {
      return null;
    }
    return { date: utcDate, isDateOnly: true };
  }

  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? null : { date: parsed, isDateOnly: false };
}

export interface LanguageContextType {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  toggleLanguage: () => void;
  t: (path: string, params?: Record<string, string | number>) => string;
  // Locale-aware formatting
  formatCurrency: (amount: number | string | null | undefined) => string;
  formatNumber: (val: number | string | null | undefined, decimals?: number) => string;
  formatPercent: (val: number | string | null | undefined, decimals?: number) => string;
  formatDate: (
    dateStr: string | Date | null | undefined,
    format?: 'short' | 'medium' | 'full'
  ) => string;
  formatTime: (dateStr: string | Date | null | undefined, includeSeconds?: boolean) => string;
  formatDateTime: (dateStr: string | Date | null | undefined, includeSeconds?: boolean) => string;
  // Dynamic domain & backend translation helpers
  translateEnum: (
    domain: TranslationDomain,
    value: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateRole: (role: string | null | undefined, options?: UnknownFallbackOptions) => string;
  translateStatus: (
    status: string | null | undefined,
    domain?: TranslationDomain,
    options?: UnknownFallbackOptions
  ) => string;
  translatePaymentMethod: (
    method: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateCategory: (
    category: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateDishName: (
    dishName: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateDishDescription: (
    description: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateInventoryItem: (
    itemName: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateUnit: (unit: string | null | undefined, options?: UnknownFallbackOptions) => string;
  translateStation: (
    station: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateModifier: (
    modifier: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translatePermission: (
    code: string | null | undefined,
    field?: 'name' | 'description',
    fallbackText?: string,
    options?: UnknownFallbackOptions
  ) => string;
  translateAuditAction: (
    action: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateAreaOrFloor: (
    value: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateBackendText: (
    text: string | null | undefined,
    options?: UnknownFallbackOptions
  ) => string;
  translateApiError: (
    errorOrMessage: unknown,
    options?: UnknownFallbackOptions
  ) => string;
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

  // Deep dot-notation translation resolver with literal parameter interpolation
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
        return path;
      }

      let text = result;
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          text = text.split(`{${k}}`).join(String(v));
        });
      }

      return text;
    },
    [language]
  );

  // Synchronize document <html lang> and localized page title on mount & language switch
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      const localizedTitle = t('meta.pageTitle');
      if (localizedTitle && localizedTitle !== 'meta.pageTitle') {
        document.title = localizedTitle;
      }
    }
  }, [language, t]);

  // Locale-aware currency formatting (VND) — consistent for null/undefined/empty & across EN/VI
  const formatCurrency = useCallback(
    (amount: number | string | null | undefined): string => {
      const numeric = toValidNumber(amount);
      if (numeric === null) return '—';
      const locale = language === 'vi' ? 'vi-VN' : 'en-US';
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
      }).format(numeric);
    },
    [language]
  );

  // Locale-aware number formatting
  const formatNumber = useCallback(
    (val: number | string | null | undefined, decimals = 0): string => {
      const numeric = toValidNumber(val);
      if (numeric === null) return '—';
      return new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(numeric);
    },
    [language]
  );

  // Locale-aware percentage formatting (expects 0-100 scale, e.g., 65.4 -> 65.4% / 65,4%)
  const formatPercent = useCallback(
    (val: number | string | null | undefined, decimals = 1): string => {
      const numeric = toValidNumber(val);
      if (numeric === null) return '—';
      const locale = language === 'vi' ? 'vi-VN' : 'en-US';
      return new Intl.NumberFormat(locale, {
        style: 'percent',
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(numeric / 100);
    },
    [language]
  );

  // Timezone-safe locale-aware date formatting (prevents YYYY-MM-DD day shift)
  const formatDate = useCallback(
    (
      dateStr: string | Date | null | undefined,
      format: 'short' | 'medium' | 'full' = 'medium'
    ): string => {
      if (!dateStr) return '—';
      const parsed = parseDateInput(dateStr);
      if (!parsed) return '—';

      const locale = language === 'vi' ? 'vi-VN' : 'en-GB';
      const timeZone = parsed.isDateOnly ? 'UTC' : RESTAURANT_TIMEZONE;

      if (format === 'short') {
        return parsed.date.toLocaleDateString(locale, {
          day: '2-digit',
          month: '2-digit',
          timeZone,
        });
      } else if (format === 'full') {
        return parsed.date.toLocaleDateString(locale, {
          weekday: 'short',
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          timeZone,
        });
      }
      return parsed.date.toLocaleDateString(locale, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        timeZone,
      });
    },
    [language]
  );

  // Locale-aware time formatting
  const formatTime = useCallback(
    (dateStr: string | Date | null | undefined, includeSeconds = false): string => {
      if (!dateStr) return '—';
      const parsed = parseDateInput(dateStr);
      if (!parsed) return '—';

      const locale = language === 'vi' ? 'vi-VN' : 'en-GB';
      return parsed.date.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: RESTAURANT_TIMEZONE,
        ...(includeSeconds ? { second: '2-digit' } : {}),
      });
    },
    [language]
  );

  // Locale-aware date + time formatting
  const formatDateTime = useCallback(
    (dateStr: string | Date | null | undefined, includeSeconds = false): string => {
      if (!dateStr) return '—';
      const parsed = parseDateInput(dateStr);
      if (!parsed) return '—';

      const locale = language === 'vi' ? 'vi-VN' : 'en-GB';
      const timeZone = parsed.isDateOnly ? 'UTC' : RESTAURANT_TIMEZONE;
      return parsed.date.toLocaleString(locale, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZone,
        ...(includeSeconds ? { second: '2-digit' } : {}),
      });
    },
    [language]
  );

  // Dynamic domain & backend translation helpers bound to active language
  const translateEnum = useCallback(
    (domain: TranslationDomain, value: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateEnumValue(domain, value, language, options),
    [language]
  );

  const translateRole = useCallback(
    (role: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateRoleValue(role, language, options),
    [language]
  );

  const translateStatus = useCallback(
    (
      status: string | null | undefined,
      domain?: TranslationDomain,
      options?: UnknownFallbackOptions
    ) => translateStatusValue(status, language, domain, options),
    [language]
  );

  const translatePaymentMethod = useCallback(
    (method: string | null | undefined, options?: UnknownFallbackOptions) =>
      translatePaymentMethodValue(method, language, options),
    [language]
  );

  const translateCategory = useCallback(
    (category: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateCategoryValue(category, language, options),
    [language]
  );

  const translateDishName = useCallback(
    (dishName: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateDishNameValue(dishName, language, options),
    [language]
  );

  const translateDishDescription = useCallback(
    (description: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateDishDescriptionValue(description, language, options),
    [language]
  );

  const translateInventoryItem = useCallback(
    (itemName: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateInventoryItemValue(itemName, language, options),
    [language]
  );

  const translateUnit = useCallback(
    (unit: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateUnitValue(unit, language, options),
    [language]
  );

  const translateStation = useCallback(
    (station: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateStationValue(station, language, options),
    [language]
  );

  const translateModifier = useCallback(
    (modifier: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateModifierValue(modifier, language, options),
    [language]
  );

  const translatePermission = useCallback(
    (
      code: string | null | undefined,
      field: 'name' | 'description' = 'name',
      fallbackText?: string,
      options?: UnknownFallbackOptions
    ) => translatePermissionValue(code, language, field, fallbackText, options),
    [language]
  );

  const translateAuditAction = useCallback(
    (action: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateAuditActionValue(action, language, options),
    [language]
  );

  const translateAreaOrFloor = useCallback(
    (value: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateAreaOrFloorValue(value, language, options),
    [language]
  );

  const translateBackendText = useCallback(
    (text: string | null | undefined, options?: UnknownFallbackOptions) =>
      translateBackendTextValue(text, language, options),
    [language]
  );

  const translateApiError = useCallback(
    (errorOrMessage: unknown, options?: UnknownFallbackOptions) =>
      translateApiErrorValue(errorOrMessage, language, options),
    [language]
  );

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      t,
      formatCurrency,
      formatNumber,
      formatPercent,
      formatDate,
      formatTime,
      formatDateTime,
      translateEnum,
      translateRole,
      translateStatus,
      translatePaymentMethod,
      translateCategory,
      translateDishName,
      translateDishDescription,
      translateInventoryItem,
      translateUnit,
      translateStation,
      translateModifier,
      translatePermission,
      translateAuditAction,
      translateAreaOrFloor,
      translateBackendText,
      translateApiError,
    }),
    [
      language,
      setLanguage,
      toggleLanguage,
      t,
      formatCurrency,
      formatNumber,
      formatPercent,
      formatDate,
      formatTime,
      formatDateTime,
      translateEnum,
      translateRole,
      translateStatus,
      translatePaymentMethod,
      translateCategory,
      translateDishName,
      translateDishDescription,
      translateInventoryItem,
      translateUnit,
      translateStation,
      translateModifier,
      translatePermission,
      translateAuditAction,
      translateAreaOrFloor,
      translateBackendText,
      translateApiError,
    ]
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
