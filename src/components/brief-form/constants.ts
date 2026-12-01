import { ProjectType, StylePreference, TechnicalFormat, BudgetRange } from '../../types';
import { User, Layers, MessageSquare, Palette, CheckCircle2 } from 'lucide-react';
import { TFunction } from 'i18next';
import i18n from '../../i18n';

const PROJECT_TYPE_META: { id: ProjectType; icon: string }[] = [
  { id: 'affiche', icon: '🖼️' },
  { id: 'bache', icon: '🚩' },
  { id: 'flyer', icon: '📄' },
  { id: 'identite_visuelle', icon: '✨' },
  { id: 'site_web', icon: '🌐' },
  { id: 'reseaux_sociaux', icon: '📱' },
  { id: 'pack_starter', icon: '🚀' },
  { id: 'pack_event', icon: '👑' },
  { id: 'pack_hajj_oumrah', icon: '🕋' },
  { id: 'broderie', icon: '🧵' },
  { id: 'autre', icon: '⚙️' },
];

export function getProjectTypes(t: TFunction): { id: ProjectType; label: string; desc: string; icon: string }[] {
  return PROJECT_TYPE_META.map((item) => ({
    ...item,
    label: t(`brief:constants.projectTypes.${item.id}.label`),
    desc: t(`brief:constants.projectTypes.${item.id}.desc`),
  }));
}

export const PROJECT_TYPES: { id: ProjectType; label: string; desc: string; icon: string }[] =
  getProjectTypes(i18n.t.bind(i18n));

const STYLE_IDS: StylePreference[] = [
  'spirituel',
  'luxueux',
  'moderne',
  'traditionnel',
  'classique',
  'minimaliste',
];

export function getStyleOptions(t: TFunction): { id: StylePreference; label: string; desc: string }[] {
  return STYLE_IDS.map((id) => ({
    id,
    label: t(`brief:constants.styles.${id}.label`),
    desc: t(`brief:constants.styles.${id}.desc`),
  }));
}

export const STYLE_OPTIONS: { id: StylePreference; label: string; desc: string }[] =
  getStyleOptions(i18n.t.bind(i18n));

const FORMAT_IDS: TechnicalFormat[] = [
  'A3_A4',
  'bache_3x1',
  'flyer_A5',
  'post_RS',
  'story_vertical',
  'sur_mesure',
];

export function getFormatOptions(t: TFunction): { id: TechnicalFormat; label: string; desc: string }[] {
  return FORMAT_IDS.map((id) => ({
    id,
    label: t(`brief:constants.formats.${id}.label`),
    desc: t(`brief:constants.formats.${id}.desc`),
  }));
}

export const FORMAT_OPTIONS: { id: TechnicalFormat; label: string; desc: string }[] =
  getFormatOptions(i18n.t.bind(i18n));

const BUDGET_IDS: BudgetRange[] = [
  'sur_devis',
  '30k-50k',
  '50k-80k',
  '80k-120k',
];

export function getBudgetOptions(t: TFunction): { id: BudgetRange; label: string; desc: string }[] {
  return BUDGET_IDS.map((id) => ({
    id,
    label: t(`brief:constants.budgets.${id}.label`),
    desc: t(`brief:constants.budgets.${id}.desc`),
  }));
}

export const BUDGET_OPTIONS: { id: BudgetRange; label: string; desc: string }[] =
  getBudgetOptions(i18n.t.bind(i18n));

const STEP_META = [
  { step: 1, icon: User },
  { step: 2, icon: Layers },
  { step: 3, icon: MessageSquare },
  { step: 4, icon: Palette },
  { step: 5, icon: CheckCircle2 },
];

export function getStepDefinitions(t: TFunction) {
  return STEP_META.map((item) => ({
    ...item,
    label: t(`brief:constants.steps.${item.step}.label`),
    short: t(`brief:constants.steps.${item.step}.short`),
  }));
}

export const STEP_DEFINITIONS = getStepDefinitions(i18n.t.bind(i18n));
