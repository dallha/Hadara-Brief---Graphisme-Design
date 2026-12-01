import { SamplePortfolioItem } from '../types';
import i18n from '../i18n';

const PORTFOLIO_BASE: Array<Omit<SamplePortfolioItem, 'title' | 'category' | 'description' | 'badge' | 'priceEstimate' | 'imageTheme' | 'features'>> = [
  { id: 'p1', colorBg: 'from-emerald-950 via-slate-900 to-amber-950', accentHex: '#d97706' },
  { id: 'p2', colorBg: 'from-slate-900 to-emerald-950', accentHex: '#34d399' },
  { id: 'p3', colorBg: 'from-blue-950 to-slate-900', accentHex: '#60a5fa' },
  { id: 'p4', colorBg: 'from-amber-950 to-stone-900', accentHex: '#f59e0b' },
  { id: 'p5', colorBg: 'from-purple-950 to-slate-900', accentHex: '#c084fc' },
  { id: 'p6', colorBg: 'from-teal-950 to-emerald-900', accentHex: '#2dd4bf' },
  { id: 'p7', colorBg: 'from-indigo-950 to-slate-900', accentHex: '#818cf8' },
];

export function getPortfolioItems(): SamplePortfolioItem[] {
  return PORTFOLIO_BASE.map((base) => ({
    ...base,
    title: i18n.t(`brief:data.portfolio.${base.id}.title`),
    category: i18n.t(`brief:data.portfolio.${base.id}.category`),
    description: i18n.t(`brief:data.portfolio.${base.id}.description`),
    badge: i18n.t(`brief:data.portfolio.${base.id}.badge`),
    priceEstimate: i18n.t(`brief:data.portfolio.${base.id}.priceEstimate`),
    imageTheme: i18n.t(`brief:data.portfolio.${base.id}.imageTheme`),
    features: i18n.t(`brief:data.portfolio.${base.id}.features`, { returnObjects: true }) as string[],
  }));
}

export const PORTFOLIO_ITEMS: SamplePortfolioItem[] = getPortfolioItems();

const PROCESS_META = [
  { number: '01', iconName: 'MessageSquare' },
  { number: '02', iconName: 'Calculator' },
  { number: '03', iconName: 'Palette' },
  { number: '04', iconName: 'CheckCircle2' },
];

export function getProcessSteps() {
  return PROCESS_META.map((meta, idx) => ({
    ...meta,
    title: i18n.t(`brief:data.portfolio.processSteps.${idx}.title`),
    subtitle: i18n.t(`brief:data.portfolio.processSteps.${idx}.subtitle`),
    description: i18n.t(`brief:data.portfolio.processSteps.${idx}.description`),
  }));
}

export const PROCESS_STEPS = getProcessSteps();
