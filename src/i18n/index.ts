import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import commonFr from '../locales/fr/common.json';
import commonAr from '../locales/ar/common.json';
import commonWo from '../locales/wo/common.json';

import graphisteprintFr from '../locales/fr/graphisteprint.json';
import graphisteprintAr from '../locales/ar/graphisteprint.json';
import graphisteprintWo from '../locales/wo/graphisteprint.json';

import appFr from '../locales/fr/app.json';
import appAr from '../locales/ar/app.json';
import appWo from '../locales/wo/app.json';

import toolsFr from '../locales/fr/tools.json';
import toolsAr from '../locales/ar/tools.json';
import toolsWo from '../locales/wo/tools.json';

import billingFr from '../locales/fr/billing.json';
import billingAr from '../locales/ar/billing.json';
import billingWo from '../locales/wo/billing.json';

import briefFr from '../locales/fr/brief.json';
import briefAr from '../locales/ar/brief.json';
import briefWo from '../locales/wo/brief.json';

export const SUPPORTED_LANGS = ['fr', 'ar', 'wo'] as const;
export type SupportedLang = (typeof SUPPORTED_LANGS)[number];

const STORAGE_KEY = 'hadara_lang';

export function getInitialLanguage(): SupportedLang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && (SUPPORTED_LANGS as readonly string[]).includes(saved)) {
      return saved as SupportedLang;
    }
  } catch {
    // ignore storage access errors
  }
  return 'fr';
}

export function applyDocumentDirection(lang: string): void {
  const isRtl = lang === 'ar';
  document.documentElement.lang = lang;
  document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
}

const initialLang = getInitialLanguage();
applyDocumentDirection(initialLang);

i18n.use(initReactI18next).init({
  lng: initialLang,
  fallbackLng: 'fr',
  supportedLngs: [...SUPPORTED_LANGS],
  defaultNS: 'common',
  ns: ['common', 'app', 'brief', 'tools', 'billing', 'graphisteprint'],
  resources: {
    fr: {
      common: commonFr,
      app: appFr,
      brief: briefFr,
      tools: toolsFr,
      billing: billingFr,
      graphisteprint: graphisteprintFr,
    },
    ar: {
      common: commonAr,
      app: appAr,
      brief: briefAr,
      tools: toolsAr,
      billing: billingAr,
      graphisteprint: graphisteprintAr,
    },
    wo: {
      common: commonWo,
      app: appWo,
      brief: briefWo,
      tools: toolsWo,
      billing: billingWo,
      graphisteprint: graphisteprintWo,
    },
  },
  interpolation: {
    escapeValue: false,
  },
});

i18n.on('languageChanged', (lang: string) => {
  applyDocumentDirection(lang);
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage access errors
  }
});

export function getIntlLocale(lang: string = i18n.language): string {
  if (lang === 'ar') return 'ar-SN';
  if (lang === 'wo') return 'wo-SN';
  return 'fr-SN';
}

export function formatCurrency(amount: number, currency: string = 'XOF'): string {
  try {
    return new Intl.NumberFormat(getIntlLocale(), {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString()} ${currency}`;
  }
}

export function formatDate(dateInput: string | Date, options?: Intl.DateTimeFormatOptions): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(getIntlLocale(), options ?? {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getLanguageHeaders(): Record<string, string> {
  return {
    'Accept-Language': i18n.language || 'fr',
  };
}

export default i18n;
