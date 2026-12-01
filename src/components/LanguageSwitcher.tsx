import React from 'react';
import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { SUPPORTED_LANGS, SupportedLang } from '../i18n';

interface LanguageSwitcherProps {
  className?: string;
  compact?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  className = '',
  compact = false,
}) => {
  const { i18n, t } = useTranslation('common');
  const current = (i18n.language || 'fr') as SupportedLang;

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-lg border border-current/15 px-2 py-1 text-xs font-medium ${className}`}
      role="group"
      aria-label={t('language.switcherLabel')}
    >
      <Globe className="h-3.5 w-3.5 opacity-75 shrink-0" />
      <select
        value={current}
        onChange={(e) => i18n.changeLanguage(e.target.value)}
        aria-label={t('language.switcherLabel')}
        className="bg-transparent outline-none cursor-pointer text-xs font-semibold"
      >
        {SUPPORTED_LANGS.map((lang) => (
          <option key={lang} value={lang} className="text-slate-900 bg-white">
            {compact ? t(`language.short.${lang}`) : t(`language.names.${lang}`)}
          </option>
        ))}
      </select>
    </div>
  );
};
