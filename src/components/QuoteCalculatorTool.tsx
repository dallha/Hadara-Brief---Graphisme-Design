import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Check, Sparkles, ArrowRight, Info } from 'lucide-react';
import { ToolsNav } from './ToolsNav';
import { formatCurrency } from '../i18n';

interface QuoteCalculatorToolProps {
  onGoToBrief: () => void;
  onGoToInvoice?: () => void;
}

const SERVICES = [
  { id: 'logo', basePrice: 25000, icon: '🎨' },
  { id: 'affiche', basePrice: 8000, icon: '📄' },
  { id: 'bache', basePrice: 15000, icon: '🖼️' },
  { id: 'carte', basePrice: 6000, icon: '💳' },
  { id: 'social', basePrice: 20000, icon: '📱' },
  { id: 'video', basePrice: 35000, icon: '🎬' },
  { id: 'site', basePrice: 80000, icon: '💻' },
  { id: 'charte', basePrice: 60000, icon: '📘' },
];

export const QuoteCalculatorTool: React.FC<QuoteCalculatorToolProps> = ({ onGoToBrief, onGoToInvoice }) => {
  const { t } = useTranslation('tools');
  const [selectedServices, setSelectedServices] = useState<string[]>(['logo']);
  const [revisions, setRevisions] = useState<number>(1); // 1 = standard, 1.15 = 3 revisions, 1.3 = unlimited
  const [urgency, setUrgency] = useState<number>(1); // 1 = normal, 1.3 = express 48h, 1.6 = urgent 24h
  const [includeSources, setIncludeSources] = useState<boolean>(false);

  const toggleService = (id: string) => {
    setSelectedServices(prev =>
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    );
  };

  const rawSubtotal = selectedServices.reduce((sum, id) => {
    const s = SERVICES.find(srv => srv.id === id);
    return sum + (s ? s.basePrice : 0);
  }, 0);

  const sourceMultiplier = includeSources ? 1.2 : 1.0;
  const total = Math.round(rawSubtotal * revisions * urgency * sourceMultiplier);

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-24 px-3 sm:px-4">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-4 pt-6 sm:pt-16">
        <ToolsNav />
        <div className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-semibold">
          <Sparkles className="w-4 h-4" />
          <span>{t('common.freeToolsBadge')}</span>
        </div>
        <h1 className="text-2xl sm:text-5xl font-serif font-extrabold text-slate-100">
          {t('quoteCalculator.titlePrefix')} <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-amber-600">{t('quoteCalculator.titleHighlight')}</span>
        </h1>
        <p className="text-slate-400 text-sm max-w-2xl mx-auto">
          {t('quoteCalculator.subtitle')}
        </p>
      </motion.div>

      {/* Step 1: Select Services */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider">{t('quoteCalculator.step1')}</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {SERVICES.map(srv => {
            const isSelected = selectedServices.includes(srv.id);
            return (
              <button
                key={srv.id}
                onClick={() => toggleService(srv.id)}
                className={`p-4 rounded-2xl border text-left transition-all space-y-2 relative overflow-hidden ${
                  isSelected
                    ? 'bg-amber-500/10 border-amber-400 text-slate-100 shadow-lg shadow-amber-500/10'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="text-2xl mb-1">{srv.icon}</div>
                <div className="font-bold text-xs leading-snug">{t(`quoteCalculator.services.${srv.id}`)}</div>
                <div className="text-amber-400 font-mono text-xs font-semibold">
                  {t('quoteCalculator.fromPrice', { price: formatCurrency(srv.basePrice) })}
                </div>
                {isSelected && (
                  <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Options */}
      {selectedServices.length > 0 && (
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
          <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider">{t('quoteCalculator.step2')}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-400 font-bold uppercase">{t('quoteCalculator.revisionsLabel')}</label>
              <select
                value={revisions}
                onChange={e => setRevisions(parseFloat(e.target.value))}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              >
                <option value={1.0}>{t('quoteCalculator.revisions.one')}</option>
                <option value={1.15}>{t('quoteCalculator.revisions.three')}</option>
                <option value={1.3}>{t('quoteCalculator.revisions.unlimited')}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-400 font-bold uppercase">{t('quoteCalculator.deliveryLabel')}</label>
              <select
                value={urgency}
                onChange={e => setUrgency(parseFloat(e.target.value))}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              >
                <option value={1.0}>{t('quoteCalculator.delivery.normal')}</option>
                <option value={1.3}>{t('quoteCalculator.delivery.express')}</option>
                <option value={1.6}>{t('quoteCalculator.delivery.urgent')}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-400 font-bold uppercase">{t('quoteCalculator.sourcesLabel')}</label>
              <button
                type="button"
                onClick={() => setIncludeSources(!includeSources)}
                className={`w-full py-2.5 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-between ${
                  includeSources ? 'bg-amber-400/20 border-amber-400 text-amber-300' : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                <span>{t('quoteCalculator.sourcesBtn')}</span>
                {includeSources && <Check className="w-4 h-4 text-amber-400" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Result & Total */}
      <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-amber-500/30 text-center space-y-4 shadow-2xl relative overflow-hidden">
        <div className="text-xs text-slate-400 uppercase font-bold tracking-widest">{t('quoteCalculator.estimateTitle')}</div>
        <div className="text-3xl sm:text-5xl font-black font-mono text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-amber-300">
          {formatCurrency(total)}
        </div>
        <p className="text-xs text-slate-400 max-w-md mx-auto flex items-center justify-center gap-1">
          <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{t('quoteCalculator.disclaimer')}</span>
        </p>

        <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={onGoToBrief}
            className="w-full sm:w-auto px-8 py-4 bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 font-bold rounded-2xl flex items-center justify-center gap-2 hover:brightness-110 transition-all shadow-xl shadow-amber-400/20 active:scale-95 text-sm"
          >
            <span>{t('quoteCalculator.launchBriefBtn')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          {onGoToInvoice && (
            <button
              onClick={onGoToInvoice}
              className="w-full sm:w-auto px-6 py-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-2xl text-xs transition-all"
            >
              {t('quoteCalculator.generateDepositBtn')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
