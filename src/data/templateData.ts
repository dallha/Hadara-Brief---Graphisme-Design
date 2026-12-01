import { BriefTemplate } from '../types';
import i18n from '../i18n';

const TEMPLATE_BASE: Array<Omit<BriefTemplate, 'title' | 'category' | 'description' | 'customDimensions' | 'defaultMainTitle' | 'defaultFullTextContent' | 'preferredColors' | 'avoidColors'>> = [
  {
    id: 'TPL-MAGAL-01',
    projectType: 'bache',
    technicalFormat: 'bache_3x1',
    stylePreferences: ['spirituel', 'luxueux', 'traditionnel'],
    defaultBudgetRange: '50k-80k',
    suggestedPriceFCFA: 60000,
    usageCount: 14,
  },
  {
    id: 'TPL-GAMOU-01',
    projectType: 'affiche',
    technicalFormat: 'A3_A4',
    stylePreferences: ['spirituel', 'moderne', 'luxueux'],
    defaultBudgetRange: '30k-50k',
    suggestedPriceFCFA: 45000,
    usageCount: 22,
  },
  {
    id: 'TPL-CONF-01',
    projectType: 'affiche',
    technicalFormat: 'A3_A4',
    stylePreferences: ['moderne', 'minimaliste', 'spirituel'],
    defaultBudgetRange: '30k-50k',
    suggestedPriceFCFA: 35000,
    usageCount: 18,
  },
  {
    id: 'TPL-DONS-01',
    projectType: 'pack_event',
    technicalFormat: 'sur_mesure',
    stylePreferences: ['moderne', 'minimaliste'],
    defaultBudgetRange: '50k-80k',
    suggestedPriceFCFA: 50000,
    usageCount: 9,
  },
];

export function getInitialTemplates(): BriefTemplate[] {
  return TEMPLATE_BASE.map((base) => ({
    ...base,
    title: i18n.t(`brief:data.templates.${base.id}.title`),
    category: i18n.t(`brief:data.templates.${base.id}.category`),
    description: i18n.t(`brief:data.templates.${base.id}.description`),
    customDimensions: i18n.t(`brief:data.templates.${base.id}.customDimensions`),
    defaultMainTitle: i18n.t(`brief:data.templates.${base.id}.defaultMainTitle`),
    defaultFullTextContent: i18n.t(`brief:data.templates.${base.id}.defaultFullTextContent`),
    preferredColors: i18n.t(`brief:data.templates.${base.id}.preferredColors`),
    avoidColors: i18n.t(`brief:data.templates.${base.id}.avoidColors`),
  }));
}

export const INITIAL_TEMPLATES: BriefTemplate[] = getInitialTemplates();
