import React from 'react';
import { motion } from 'framer-motion';
import Typewriter from 'typewriter-effect';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { 
  Sparkles, 
  ArrowRight,
  Printer,
  Search, 
  CheckCircle2, 
  Image as ImageIcon, 
  Layers, 
  Send,
  Phone,
  Globe,
  Monitor,
  UserCheck,
  ArrowUpRight
} from 'lucide-react';
import { HadaraLogo } from './HadaraLogo';
import { formatCurrency } from '../i18n';

interface LandingHeroProps {
  onStartBrief: () => void;
  onViewPortfolio: () => void;
  onOpenAdmin: () => void;
  onOpenCV?: () => void;
}

const staggerContainer = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
};

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 100, damping: 20 } }
};

export const LandingHero: React.FC<LandingHeroProps> = ({
  onStartBrief,
  onViewPortfolio,
  onOpenCV,
}) => {
  const { t, i18n } = useTranslation('app');
  const typewriterStrings = t('hero.typewriter', { returnObjects: true }) as string[];
  const processSteps = t('hero.process.steps', { returnObjects: true }) as { num: string; title: string; desc: string }[];

  return (
    <div className="space-y-12 sm:space-y-20 pb-12 pt-8 sm:pt-20 max-w-7xl mx-auto px-1">

      {/* ── HERO SECTION ── */}
      <motion.section 
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="relative"
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] sm:w-[600px] h-[300px] sm:h-[600px] bg-amber-500/5 rounded-full blur-[80px] sm:blur-[100px] pointer-events-none" />
        
        <div className="relative text-center max-w-4xl mx-auto space-y-8">
          <motion.div variants={fadeUp} className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 border border-slate-800 text-amber-500 text-xs font-semibold uppercase tracking-widest shadow-sm">
            <Sparkles className="w-4 h-4" />
            <span>{t('hero.badge')}</span>
          </motion.div>

          <motion.h1 variants={fadeUp} className="text-3xl sm:text-5xl lg:text-7xl font-serif font-extrabold tracking-tight leading-[1.15] px-2 sm:px-0">
            <span className="text-slate-100">{t('hero.titlePrefix')}</span>
            <br />
            <span className="text-amber-400">
              <Typewriter
                key={i18n.language}
                options={{
                  strings: Array.isArray(typewriterStrings) ? typewriterStrings : [],
                  autoStart: true,
                  loop: true,
                  deleteSpeed: 40,
                  delay: 80,
                  wrapperClassName: "inline-block",
                  cursorClassName: "Typewriter__cursor text-amber-500 font-light"
                }}
              />
            </span>
          </motion.h1>

          <motion.p variants={fadeUp} className="text-slate-400 text-base sm:text-xl max-w-2xl mx-auto leading-relaxed font-light">
            {t('hero.subtitlePrefix')}
            <strong className="text-slate-200 font-medium ms-1">{t('hero.artistName')}</strong>.
          </motion.p>

          <motion.div variants={fadeUp} className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <button 
              onClick={onStartBrief}
              className="w-full sm:w-auto px-8 py-4 rounded-full font-sans font-bold text-slate-950 text-base shadow-[0_0_40px_rgba(251,191,36,0.3)] bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 hover:-translate-y-1 hover:shadow-[0_15px_40px_rgba(251,191,36,0.4)] active:scale-95 transition-all duration-300 flex items-center justify-center gap-3 group"
            >
              <span>{t('hero.ctaStart')}</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 rtl:group-hover:-translate-x-1 transition-transform rtl-flip" />
            </button>
            <button
              onClick={onViewPortfolio}
              className="w-full sm:w-auto px-8 py-4 rounded-full font-sans font-bold text-slate-300 text-base bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-slate-500 transition-all flex items-center justify-center gap-3 active:scale-95"
            >
              <span>{t('hero.ctaPortfolio')}</span>
            </button>
          </motion.div>

          <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/print/dakar-plateau"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-amber-500/30 text-amber-300 text-xs sm:text-sm font-semibold transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>{t('hero.ctaPrintOrder')}</span>
            </Link>
            <Link
              to="/suivi"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs sm:text-sm font-semibold transition-colors"
            >
              <Search className="w-4 h-4" />
              <span>{t('hero.ctaPrintTracking')}</span>
            </Link>
          </motion.div>
        </div>
      </motion.section>


      {/* ── DESIGNER CARD ── */}
      <motion.section 
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
      >
        <div className="relative p-6 sm:p-12 rounded-[2rem] bg-slate-900/50 border border-slate-800 backdrop-blur-md overflow-hidden">
          <div className="flex flex-col lg:flex-row items-center gap-8">
            <div className="shrink-0 relative group">
              <div className="absolute inset-0 bg-amber-500/20 blur-3xl group-hover:bg-amber-500/30 transition-all duration-500" />
              <HadaraLogo size="xl" variant="or" className="relative w-24 h-24 sm:w-32 sm:h-32 md:w-40 md:h-40" />
            </div>

            <div className="flex-1 space-y-6 text-center lg:text-start">
              <div className="space-y-2">
                <h2 className="text-3xl font-serif font-bold text-slate-100">{t('hero.designer.title')}</h2>
                <p className="text-sm font-semibold uppercase tracking-widest text-amber-500">
                  {t('hero.designer.location')}
                </p>
              </div>

              <blockquote className="text-slate-300 text-base sm:text-xl font-serif border-amber-500/40 border-s-2 ps-4 py-2 my-2 space-y-2">
                <span dir="rtl" lang="ar" className="block text-amber-400 text-2xl sm:text-3xl font-serif leading-loose font-bold tracking-wide">
                  ﴿وَمَا تَوْفِيقِي إِلَّا بِاللَّهِ﴾
                </span>
                <p className="text-slate-300 text-sm sm:text-lg italic">
                  {t('hero.designer.quote')}
                </p>
              </blockquote>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4">
                <a href="https://wa.me/221776232741" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-4 py-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors text-sm font-medium">
                  <Phone className="w-4 h-4 text-emerald-400" />
                  <span dir="ltr">+221 77 623 27 41</span>
                </a>
                <a href="https://www.behance.net/mrniasse" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#0057ff]/10 hover:bg-[#0057ff]/20 text-[#0057ff] border border-[#0057ff]/30 transition-colors text-sm font-bold">
                  <Globe className="w-4 h-4" />
                  <span>Behance</span>
                </a>
                {onOpenCV && (
                  <button onClick={onOpenCV} className="flex items-center gap-2 px-4 py-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors text-sm font-medium">
                    <UserCheck className="w-4 h-4 text-amber-400" />
                    <span>{t('hero.designer.cvPro')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.section>


      {/* ── SERVICES (BENTO GRID PREMIUM) ── */}
      <motion.section 
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="space-y-12"
        id="expertise"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-4 border-b border-slate-800">
          <div className="space-y-2">
            <span className="text-xs font-bold text-amber-500 uppercase tracking-widest block font-serif">{t('hero.services.eyebrow')}</span>
            <h2 className="text-3xl sm:text-5xl font-serif font-bold text-slate-100">{t('hero.services.title')}</h2>
          </div>
          <p className="text-slate-400 text-sm sm:text-base max-w-md">
            {t('hero.services.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Card 1: Identité Visuelle (Span 8) */}
            <motion.div 
            variants={fadeUp}
            className="md:col-span-8 p-5 sm:p-8 rounded-3xl bg-slate-900/90 backdrop-blur-md border border-slate-800 hover:border-amber-500/50 hover:-translate-y-2 hover:shadow-[0_20px_40px_-15px_rgba(245,158,11,0.2)] transition-all duration-300 flex flex-col justify-between min-h-0 sm:min-h-[340px] group shadow-xl relative overflow-hidden"
          >
            <div className="flex justify-between items-start mb-6">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500 transition-colors">
                <Sparkles className="w-7 h-7 text-amber-400 group-hover:text-slate-950 transition-colors" />
              </div>
              <span className="px-3 py-1 rounded-full bg-amber-500/10 text-amber-400 font-serif text-xs font-bold border border-amber-500/20">
                {t('hero.services.branding.badge')}
              </span>
            </div>
            <div>
              <h3 className="text-2xl font-serif font-bold text-slate-100 mb-3 group-hover:text-amber-300 transition-colors">
                {t('hero.services.branding.title')}
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed mb-6 max-w-xl font-light">
                {t('hero.services.branding.desc')}
              </p>
              <div className="flex items-center justify-between pt-4 border-t border-slate-800/80">
                <span className="text-xs text-slate-400 font-mono">
                  {t('hero.services.branding.priceFrom')}{' '}
                  <strong className="text-amber-400 font-bold">{formatCurrency(60000)}</strong>
                </span>
                <button onClick={onStartBrief} className="inline-flex items-center gap-2 text-amber-400 hover:text-amber-300 font-bold text-xs uppercase tracking-wider">
                  <span>{t('hero.services.branding.cta')}</span>
                  <ArrowRight className="w-4 h-4 rtl-flip" />
                </button>
              </div>
            </div>
          </motion.div>

          {/* Card 2: Communication Visuelle (Span 4) */}
          <motion.div whileHover={{ y: -4 }}
            className="md:col-span-4 p-5 sm:p-8 rounded-3xl bg-gradient-to-br from-[#335A79] to-[#184260] text-slate-100 flex flex-col justify-between min-h-0 sm:min-h-[340px] shadow-xl relative overflow-hidden"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-400/20 flex items-center justify-center">
                <ImageIcon className="w-6 h-6 text-amber-300" />
              </div>
              <span className="text-xs uppercase font-bold text-amber-300 tracking-widest block font-serif">{t('hero.services.visual.eyebrow')}</span>
              <h3 className="text-xl font-serif font-bold">{t('hero.services.visual.title')}</h3>
              <p className="text-xs text-amber-100/90 leading-relaxed font-light">
                {t('hero.services.visual.desc')}
              </p>
            </div>
            <div className="pt-6 border-t border-amber-300/20 flex items-center justify-between">
              <span className="text-xs font-mono text-amber-200">{formatCurrency(30000)} - {formatCurrency(50000)}</span>
              <button onClick={onStartBrief} className="p-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs hover:bg-amber-300 transition-colors">
                {t('hero.services.visual.cta')}
              </button>
            </div>
          </motion.div>

          {/* Card 3: Packages Booster (Span 4) */}
          <motion.div whileHover={{ y: -4 }}
            className="md:col-span-4 p-5 sm:p-8 rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/50 transition-all flex flex-col justify-between min-h-0 sm:min-h-[300px] group shadow-xl"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center group-hover:bg-emerald-500 transition-colors">
                <Layers className="w-6 h-6 text-emerald-400 group-hover:text-slate-950 transition-colors" />
              </div>
              <h3 className="text-xl font-serif font-bold text-slate-100 group-hover:text-amber-300 transition-colors">
                {t('hero.services.booster.title')}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed font-light">
                {t('hero.services.booster.desc')}
              </p>
            </div>
            <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs font-mono text-emerald-400">{t('hero.services.booster.priceCustom')}</span>
              <button onClick={onStartBrief} className="text-xs font-bold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1">
                <span>{t('hero.services.booster.cta')}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
              </button>
            </div>
          </motion.div>

          {/* Card 4: Sites Web IA (Span 8) */}
          <motion.div 
            whileHover={{ y: -4 }}
            className="md:col-span-8 p-8 rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/50 transition-all flex flex-col md:flex-row justify-between gap-6 group shadow-xl"
          >
            <div className="flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500 transition-colors">
                  <Monitor className="w-6 h-6 text-amber-400 group-hover:text-slate-950 transition-colors" />
                </div>
                <h3 className="text-2xl font-serif font-bold text-slate-100 group-hover:text-amber-300 transition-colors">
                  {t('hero.services.web.title')}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-light">
                  {t('hero.services.web.desc')}
                </p>
              </div>
              <button onClick={onStartBrief} className="inline-flex items-center gap-2 text-amber-400 hover:text-amber-300 font-bold text-xs uppercase tracking-wider">
                <span>{t('hero.services.web.cta')}</span>
                <ArrowRight className="w-4 h-4 rtl-flip" />
              </button>
            </div>

            <div className="md:w-2/5 rounded-2xl bg-slate-950 border border-slate-800 p-4 flex flex-col justify-center items-center text-center space-y-3 relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-tr from-amber-500/10 to-blue-500/10 pointer-events-none" />
              <Monitor className="w-10 h-10 text-amber-400 animate-pulse" />
              <span className="text-xs font-bold text-slate-200">{t('hero.services.web.previewTitle')}</span>
              <span className="text-[10px] text-slate-400">{t('hero.services.web.previewSubtitle')}</span>
            </div>
          </motion.div>
        </div>
      </motion.section>

      {/* ── PROCESS (CONNECTED TIMELINE METHODOLOGY) ── */}
      <motion.section 
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="relative p-6 sm:p-16 rounded-2xl sm:rounded-[3rem] bg-slate-900/90 border border-slate-800 overflow-hidden shadow-2xl"
        id="process"
      >
        <div className="text-center space-y-4 mb-16 relative z-10">
          <span className="text-xs font-bold text-amber-500 uppercase tracking-widest block font-serif">{t('hero.process.eyebrow')}</span>
          <h2 className="text-3xl sm:text-5xl font-serif font-bold text-slate-100">{t('hero.process.title')}</h2>
          <p className="text-slate-400 text-sm sm:text-base max-w-2xl mx-auto">
            {t('hero.process.subtitle')}
          </p>
        </div>

        {/* Connecting Line */}
        <div className="hidden lg:block absolute top-1/2 left-16 right-16 h-px bg-slate-800 -translate-y-1/2 z-0" />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 relative z-10">
          {(Array.isArray(processSteps) ? processSteps : []).map((step) => (
            <div key={step.num} className="bg-slate-950 p-6 rounded-2xl border border-slate-800/80 hover:border-amber-500/40 transition-all space-y-4 relative flex flex-col justify-between group shadow-lg">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-full bg-slate-900 border-2 border-amber-500 flex items-center justify-center text-amber-400 font-mono font-bold text-sm shadow-md group-hover:scale-110 transition-transform">
                    {step.num}
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="text-lg font-serif font-bold text-slate-100 group-hover:text-amber-300 transition-colors">
                  {step.title}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed font-light">
                  {step.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </motion.section>

      {/* ── CTA ── */}
      <motion.section 
        initial={{ opacity: 0, scale: 0.95 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        className="max-w-4xl mx-auto text-center p-6 sm:p-16 rounded-2xl sm:rounded-[3rem] bg-gradient-to-br from-amber-500/20 to-slate-900 border border-amber-500/30"
      >
        <div className="space-y-6">
          <Send className="w-12 h-12 text-amber-400 mx-auto rtl-flip" />
          <h2 className="text-3xl sm:text-5xl font-serif font-bold text-slate-100">{t('hero.ctaSection.title')}</h2>
          <p className="text-slate-300 text-base sm:text-lg">
            {t('hero.ctaSection.subtitle')}
          </p>
          <button
            onClick={onStartBrief}
            className="mt-4 px-8 py-4 rounded-full font-sans font-bold text-slate-950 text-base bg-amber-400 hover:bg-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.3)] active:scale-95 transition-all inline-flex items-center gap-3"
          >
            <span>{t('hero.ctaSection.button')}</span>
            <ArrowUpRight className="w-5 h-5 rtl-flip" />
          </button>
        </div>
      </motion.section>

    </div>
  );
};
