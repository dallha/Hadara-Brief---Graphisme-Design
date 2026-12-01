import React from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Wand2,
  QrCode,
  FileText,
  Receipt,
  Palette,
  Smartphone,
  Stamp,
  FileImage,
  Timer,
  Calculator,
  Cloud,
  Maximize2,
  Printer,
  Sparkles,
  ArrowRight
} from 'lucide-react';

interface ToolsHubProps {
  onGoToBrief: () => void;
}

export const ToolsHub: React.FC<ToolsHubProps> = ({ onGoToBrief }) => {
  const { t } = useTranslation('tools');
  const tools = [
    {
      name: t('hub.tools.graphisteprint.name'),
      path: '/outils/graphisteprint',
      icon: Printer,
      color: 'from-[#335A79]/30 to-[#172B3A]/20 border-[#C8A44D]/40 text-[#C8A44D]',
      description: t('hub.tools.graphisteprint.description'),
      badge: t('hub.badges.new'),
    },
    {
      name: t('hub.tools.upscale.name'),
      path: '/outils/upscale',
      icon: Maximize2,
      color: 'from-amber-500/20 to-amber-600/10 border-amber-500/30 text-amber-400',
      description: t('hub.tools.upscale.description'),
      badge: t('hub.badges.new'),
    },
    {
      name: t('hub.tools.wordcloud.name'),
      path: '/outils/nuage-mots',
      icon: Cloud,
      color: 'from-amber-500/20 to-amber-600/10 border-amber-500/30 text-amber-400',
      description: t('hub.tools.wordcloud.description'),
      badge: t('hub.badges.new'),
    },
    {
      name: t('hub.tools.quote.name'),
      path: '/outils/devis',
      icon: Calculator,
      color: 'from-amber-500/20 to-amber-600/10 border-amber-500/30 text-amber-400',
      description: t('hub.tools.quote.description'),
      badge: t('hub.badges.popular'),
    },
    {
      name: t('hub.tools.invoice.name'),
      path: '/outils/facture',
      icon: Receipt,
      color: 'from-emerald-500/20 to-emerald-600/10 border-emerald-500/30 text-emerald-400',
      description: t('hub.tools.invoice.description'),
    },
    {
      name: t('hub.tools.colors.name'),
      path: '/outils/couleurs',
      icon: Palette,
      color: 'from-purple-500/20 to-purple-600/10 border-purple-500/30 text-purple-400',
      description: t('hub.tools.colors.description'),
      badge: t('hub.badges.new'),
    },
    {
      name: t('hub.tools.mockup.name'),
      path: '/outils/mockup',
      icon: Smartphone,
      color: 'from-blue-500/20 to-blue-600/10 border-blue-500/30 text-blue-400',
      description: t('hub.tools.mockup.description'),
      badge: t('hub.badges.new'),
    },
    {
      name: t('hub.tools.bgRemoval.name'),
      path: '/outils/detourage',
      icon: Wand2,
      color: 'from-amber-500/20 to-amber-600/10 border-amber-500/30 text-amber-400',
      description: t('hub.tools.bgRemoval.description'),
    },
    {
      name: t('hub.tools.compressor.name'),
      path: '/outils/compresseur',
      icon: FileImage,
      color: 'from-teal-500/20 to-teal-600/10 border-teal-500/30 text-teal-400',
      description: t('hub.tools.compressor.description'),
      badge: t('hub.badges.new'),
    },
    {
      name: t('hub.tools.watermark.name'),
      path: '/outils/filigrane',
      icon: Stamp,
      color: 'from-rose-500/20 to-rose-600/10 border-rose-500/30 text-rose-400',
      description: t('hub.tools.watermark.description'),
      badge: t('hub.badges.new'),
    },
    {
      name: t('hub.tools.qrCode.name'),
      path: '/outils/qr-code',
      icon: QrCode,
      color: 'from-indigo-500/20 to-indigo-600/10 border-indigo-500/30 text-indigo-400',
      description: t('hub.tools.qrCode.description'),
    },
    {
      name: t('hub.tools.ocr.name'),
      path: '/outils/ocr',
      icon: FileText,
      color: 'from-cyan-500/20 to-cyan-600/10 border-cyan-500/30 text-cyan-400',
      description: t('hub.tools.ocr.description'),
    },
    {
      name: t('hub.tools.timer.name'),
      path: '/outils/minuterie',
      icon: Timer,
      color: 'from-orange-500/20 to-orange-600/10 border-orange-500/30 text-orange-400',
      description: t('hub.tools.timer.description'),
      badge: t('hub.badges.new'),
    },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-10 pb-24 px-3 sm:px-4">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-4 pt-6 sm:pt-16">
        <div className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-semibold">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>{t('hub.badge')}</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-serif font-extrabold text-slate-100">
          {t('hub.titlePrefix')} <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-amber-600">{t('hub.titleHighlight')}</span>
        </h1>
        <p className="text-slate-400 text-sm sm:text-base max-w-2xl mx-auto">
          {t('hub.subtitle')}
        </p>
      </motion.div>

      {/* Grid of 12 tools */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {tools.map((tool, idx) => {
          const IconComp = tool.icon;
          return (
            <motion.div
              key={tool.path}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
            >
              <Link
                to={tool.path}
                className="group block p-5 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-amber-500/40 hover:bg-slate-900 transition-all space-y-3 relative overflow-hidden h-full flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${tool.color} border flex items-center justify-center`}>
                      <IconComp className="w-5 h-5" />
                    </div>
                    {tool.badge && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/20">
                        {tool.badge}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-100 group-hover:text-amber-400 transition-colors flex items-center gap-1.5">
                    <span>{tool.name}</span>
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{tool.description}</p>
                </div>

                <div className="pt-2 flex items-center gap-1 text-xs font-bold text-amber-400 group-hover:translate-x-1 transition-transform">
                  <span>{t('hub.useTool')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      {/* Bottom CTA */}
      <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="max-w-3xl mx-auto text-center p-6 sm:p-12 rounded-[2rem] bg-gradient-to-br from-[#335A79] to-[#184260] border border-blue-400/20 shadow-2xl">
        <h3 className="text-xl sm:text-2xl font-serif font-bold text-white mb-3">{t('hub.ctaTitle')}</h3>
        <p className="text-blue-100/80 mb-6 text-sm">{t('hub.ctaSubtitle')}</p>
        <button onClick={onGoToBrief} className="w-full sm:w-auto px-8 py-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-2xl flex items-center justify-center gap-3 mx-auto transition-all active:scale-95 text-sm">
          <Sparkles className="w-5 h-5" />
          <span>{t('common.startBrief')}</span>
        </button>
      </motion.div>
    </div>
  );
};
