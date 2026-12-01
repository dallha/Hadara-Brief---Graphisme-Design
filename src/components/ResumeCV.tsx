import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { 
  User, 
  Briefcase, 
  GraduationCap, 
  Sparkles, 
  Award, 
  Globe, 
  Phone, 
  Mail, 
  MapPin, 
  Video, 
  Palette, 
  Bot, 
  Printer, 
  CheckCircle2, 
  MessageSquare, 
  Download,
  Star,
  Layers,
  Megaphone,
  Monitor,
  Heart,
  Target,
  Check,
} from 'lucide-react';

import heroArtistImg from '../assets/hero-artist.jpg';

interface ResumeCVProps {
  onGoToBrief?: () => void;
  onGoToPortfolio?: () => void;
}

const EXPERTISE_META = [
  { icon: Palette, color: 'from-amber-500/20 to-amber-950/40 border-amber-500/40 text-amber-400' },
  { icon: Megaphone, color: 'from-emerald-500/20 to-emerald-950/40 border-emerald-500/40 text-emerald-400' },
  { icon: Layers, color: 'from-blue-500/20 to-blue-950/40 border-blue-500/40 text-blue-400' },
  { icon: Globe, color: 'from-purple-500/20 to-purple-950/40 border-purple-500/40 text-purple-400' },
  { icon: Video, color: 'from-rose-500/20 to-rose-950/40 border-rose-500/40 text-rose-400' },
  { icon: Monitor, color: 'from-teal-500/20 to-teal-950/40 border-teal-500/40 text-teal-400' },
];

const ADOBE_META = [
  { stars: 5, badgeBg: 'bg-amber-400/20 text-amber-300 border-amber-400/40' },
  { stars: 5, badgeBg: 'bg-amber-400/20 text-amber-300 border-amber-400/40' },
  { stars: 4, badgeBg: 'bg-emerald-400/20 text-emerald-300 border-emerald-400/40' },
  { stars: 4, badgeBg: 'bg-emerald-400/20 text-emerald-300 border-emerald-400/40' },
  { stars: 3, badgeBg: 'bg-blue-400/20 text-blue-300 border-blue-400/40' },
  { stars: 4, badgeBg: 'bg-emerald-400/20 text-emerald-300 border-emerald-400/40' },
  { stars: 2, badgeBg: 'bg-purple-400/20 text-purple-300 border-purple-400/40' },
];

const CERTIFICATIONS = [
  {
    title: 'Interactive Files in Adobe InDesign',
    org: 'Khayal Academy',
    year: '2021',
    file: 'mrniass-Interactive-Files-In-Indesign-Khayal-Academy-Certificate-Khayal-Academy.pdf'
  },
  {
    title: 'Adobe Photoshop 2021',
    org: 'Khayal Academy',
    year: '2022',
    file: 'Certificat Adobe Photoshop 2021'
  },
  {
    title: 'Graphs in Adobe Illustrator',
    org: 'Khayal Academy',
    year: '2022',
    file: 'mrniass-Graphs-in-Adobe-Illustrator-Khayal-Academy-Certificate-Khayal-Academy.pdf'
  },
  {
    title: 'Script in Adobe Illustrator',
    org: 'Khayal Academy',
    year: '2024',
    file: 'alskrybt-fy-alalystrytwr-__-Script-in-illustrator-certificate.pdf'
  },
  {
    title: 'Learn Basics of Adobe After Effects CC 2022 for Beginners',
    org: 'Udemy',
    year: '2022',
    file: 'basic adobe after effe CD.pdf'
  },
  {
    title: 'American English Language and Accent (13,5 Heures)',
    org: 'Udemy',
    year: '2022',
    file: 'UC-516f7ea7-89d3-4026-84f0-171371943e12.pdf'
  }
];

export const ResumeCV: React.FC<ResumeCVProps> = ({ onGoToBrief, onGoToPortfolio }) => {
  const { t } = useTranslation('brief');
  const [viewMode, setViewMode] = useState<'interactive' | 'ats'>('interactive');
  const [activeTab, setActiveTab] = useState<'expertise' | 'experience' | 'education' | 'qualities'>('expertise');

  const expertiseDomainsText = t('cv.expertiseDomains', { returnObjects: true }) as Array<{ category: string; items: string[] }>;
  const expertiseDomains = EXPERTISE_META.map((meta, idx) => ({
    ...meta,
    category: expertiseDomainsText[idx]?.category || '',
    items: expertiseDomainsText[idx]?.items || [],
  }));

  const adobeSkillsText = t('cv.adobeSkills', { returnObjects: true }) as Array<{ name: string; badge: string; desc: string }>;
  const adobeSkills = ADOBE_META.map((meta, idx) => ({
    ...meta,
    name: adobeSkillsText[idx]?.name || '',
    badge: adobeSkillsText[idx]?.badge || '',
    desc: adobeSkillsText[idx]?.desc || '',
  }));

  const aiSkills = t('cv.aiSkills', { returnObjects: true }) as string[];
  const experiences = t('cv.experiences', { returnObjects: true }) as Array<{
    role: string;
    company: string;
    period: string;
    location: string;
    highlights: string[];
  }>;
  const education = t('cv.education', { returnObjects: true }) as Array<{
    title: string;
    institution: string;
    year: string;
    desc: string;
  }>;
  const languages = t('cv.languages', { returnObjects: true }) as Array<{ name: string; level: string; score: string }>;
  const qualities = t('cv.qualities', { returnObjects: true }) as string[];
  const interests = t('cv.interests', { returnObjects: true }) as string[];

  const atsExpertiseItems = t('cv.ats.expertiseItems', { returnObjects: true }) as Array<{ label: string; text: string }>;
  const atsExp1Bullets = t('cv.ats.exp1Bullets', { returnObjects: true }) as string[];
  const atsExp2Bullets = t('cv.ats.exp2Bullets', { returnObjects: true }) as string[];
  const atsEduList = t('cv.ats.eduList', { returnObjects: true }) as Array<{ label: string; text: string }>;
  const atsCertList = t('cv.ats.certList', { returnObjects: true }) as Array<{ label: string; text: string }>;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-10">
      
      {/* View Switcher Toolbar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl print:hidden">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-emerald-500 p-0.5 shrink-0">
            <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
              <User className="w-5 h-5 text-amber-400" />
            </div>
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-100">
              {t('cv.toolbarTitle')}
            </h1>
            <p className="text-xs text-slate-400">
              {t('cv.toolbarSubtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewMode('interactive')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 ${
              viewMode === 'interactive'
                ? 'bg-amber-400 text-slate-950 shadow-lg'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>{t('cv.interactiveBtn')}</span>
          </button>

          <button
            onClick={() => setViewMode('ats')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 ${
              viewMode === 'ats'
                ? 'bg-emerald-500 text-slate-950 shadow-lg'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Printer className="w-4 h-4" />
            <span>{t('cv.atsBtn')}</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODE 1: INTERACTIVE MINI-SITE CV */}
      {/* ========================================================================= */}
      <AnimatePresence mode="wait">
        {viewMode === 'interactive' && (
          <motion.div
            key="interactive"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.4 }}
            className="space-y-12 print:hidden"
          >
          
          {/* Hero Header Card */}
          <section className="relative overflow-hidden p-8 sm:p-12 rounded-3xl bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 border border-emerald-800/60 shadow-2xl space-y-8">
            <div className="absolute -top-24 -right-24 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
            
            {/* Quranic Verse Banner */}
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-center space-y-1">
              <p className="text-amber-300 font-serif text-lg sm:text-xl font-bold tracking-wider dir-rtl" lang="ar">
                <span dir="rtl" lang="ar" className="inline-block">﴿وَمَا تَوْفِيقِي إِلَّا بِاللَّهِ﴾</span>
              </p>
              <p className="text-amber-200/90 text-xs italic font-serif">
                {t('cv.verseTranslation')}
              </p>
            </div>

            <div className="flex flex-col md:flex-row items-center md:items-start gap-8">
              {/* Profile Portrait Showcase */}
              <div className="relative shrink-0 group">
                <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl p-1 bg-gradient-to-b from-amber-400 to-amber-600 border border-amber-400/60 shadow-2xl overflow-hidden transition-transform duration-500 group-hover:scale-105">
                  <img src={heroArtistImg} alt={t('cv.fullName')} className="w-full h-full object-cover rounded-[20px]" />
                </div>
                <div className="absolute -bottom-2 -right-2 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-lg flex items-center space-x-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-950" />
                  <span>{t('cv.availableBadge')}</span>
                </div>
              </div>

              {/* Bio & Information */}
              <div className="space-y-4 text-center md:text-left flex-1">
                <div className="inline-flex items-center space-x-2 px-3.5 py-1 rounded-full bg-emerald-950 border border-emerald-800 text-emerald-300 text-xs font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t('cv.brandBadge')}</span>
                </div>

                <h1 className="text-2xl sm:text-4xl font-serif font-extrabold text-slate-100 tracking-tight">
                  {t('cv.fullName')}
                </h1>

                <p className="text-amber-400 font-semibold text-xs sm:text-base leading-snug">
                  {t('cv.headline')}
                </p>

                <p className="text-slate-300 text-xs sm:text-sm max-w-3xl leading-relaxed">
                  {t('cv.bioShort')}
                </p>

                {/* Contact Pills */}
                <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-2.5 text-xs text-slate-300">
                  <span className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800">
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    <span>{t('cv.location')}</span>
                  </span>

                  <a 
                    href="https://wa.me/221776232741" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-800 text-emerald-300 font-bold hover:bg-emerald-900 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    <span>+221 77 623 27 41</span>
                  </a>

                  <a 
                    href="mailto:mrniass@gmail.com" 
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-blue-950/90 border border-blue-800 text-blue-300 font-bold hover:bg-blue-900 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-blue-400" />
                    <span>mrniass@gmail.com</span>
                  </a>

                  <a 
                    href="mailto:abouniass@hotmail.com" 
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-blue-950/90 border border-blue-800 text-blue-300 font-bold hover:bg-blue-900 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-blue-400" />
                    <span>abouniass@hotmail.com</span>
                  </a>
                </div>

                {/* Buttons */}
                <div className="pt-4 flex flex-wrap items-center justify-center md:justify-start gap-3">
                  <button
                    onClick={() => setViewMode('ats')}
                    className="px-5 py-3 rounded-xl font-bold text-slate-950 text-xs bg-amber-400 hover:bg-amber-300 transition-all flex items-center space-x-2 shadow-lg"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t('cv.downloadAtsBtn')}</span>
                  </button>

                  <a
                    href={t('cv.whatsappGreetingUrl')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-3 rounded-xl font-bold text-emerald-300 text-xs bg-emerald-950 hover:bg-emerald-900 border border-emerald-700 transition-all flex items-center space-x-2 shadow-lg"
                  >
                    <MessageSquare className="w-4 h-4 text-emerald-400" />
                    <span>{t('cv.whatsappDirect')}</span>
                  </a>

                  {onGoToPortfolio && (
                    <button
                      onClick={onGoToPortfolio}
                      className="px-5 py-3 rounded-xl font-semibold text-slate-200 text-xs bg-slate-900 hover:bg-slate-800 border border-slate-700 transition-all flex items-center space-x-2"
                    >
                      <Palette className="w-4 h-4 text-amber-400" />
                      <span>{t('cv.discoverPortfolio')}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Profil & Objectif Professionnel */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
              <div className="flex items-center space-x-2 text-amber-400 font-bold text-sm">
                <User className="w-5 h-5" />
                <span>{t('cv.aboutTitle')}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {t('cv.aboutText')}
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-gradient-to-b from-emerald-950/60 to-slate-900/90 border border-emerald-700/60 space-y-3">
              <div className="flex items-center space-x-2 text-emerald-300 font-bold text-sm">
                <Target className="w-5 h-5" />
                <span>{t('cv.objectiveTitle')}</span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed italic">
                {t('cv.objectiveText')}
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
            <button
              onClick={() => setActiveTab('expertise')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 ${
                activeTab === 'expertise'
                  ? 'bg-amber-400 text-slate-950 shadow-lg'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{t('cv.tabs.expertise')}</span>
            </button>

            <button
              onClick={() => setActiveTab('experience')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 ${
                activeTab === 'experience'
                  ? 'bg-amber-400 text-slate-950 shadow-lg'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <Briefcase className="w-4 h-4" />
              <span>{t('cv.tabs.experience')}</span>
            </button>

            <button
              onClick={() => setActiveTab('education')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 ${
                activeTab === 'education'
                  ? 'bg-amber-400 text-slate-950 shadow-lg'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>{t('cv.tabs.education')}</span>
            </button>

            <button
              onClick={() => setActiveTab('qualities')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 ${
                activeTab === 'qualities'
                  ? 'bg-amber-400 text-slate-950 shadow-lg'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>{t('cv.tabs.qualities')}</span>
            </button>
          </div>

          {/* TAB CONTENT AREA */}
          <AnimatePresence mode="wait">
            {/* TAB 1: DOMAINES D'EXPERTISE & LOGICIELS */}
            {activeTab === 'expertise' && (
              <motion.div
                key="expertise"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="space-y-10"
              >
              
              {/* Domaines d'Expertise */}
              <div className="space-y-4">
                <h3 className="text-lg font-serif font-bold text-slate-100 flex items-center space-x-2">
                  <Palette className="w-5 h-5 text-amber-400" />
                  <span>{t('cv.expertiseSectionTitle')}</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {expertiseDomains.map((exp, i) => {
                    const IconComp = exp.icon;
                    return (
                      <div 
                        key={i} 
                        className={`p-5 rounded-2xl bg-gradient-to-b ${exp.color} border space-y-3 flex flex-col justify-between`}
                      >
                        <div className="space-y-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-center">
                            <IconComp className="w-5 h-5" />
                          </div>
                          <h4 className="text-sm font-bold text-slate-100">{exp.category}</h4>
                          <ul className="space-y-1.5 pt-1">
                            {exp.items.map((item, idx) => (
                              <li key={idx} className="flex items-center space-x-2 text-xs text-slate-300">
                                <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Compétences Adobe CC & IA */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                
                {/* Adobe Suite */}
                <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5">
                  <div className="flex items-center space-x-2 text-amber-400 font-bold text-sm">
                    <Palette className="w-5 h-5" />
                    <span>{t('cv.adobeTitle')}</span>
                  </div>

                  <div className="space-y-4">
                    {adobeSkills.map((sk, idx) => (
                      <div key={idx} className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5 hover:border-amber-400/40 transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-100 text-xs">{sk.name}</span>
                          <div className="flex items-center space-x-2">
                            {/* Stars rating */}
                            <div className="flex items-center space-x-0.5">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3 h-3 ${
                                    s <= sk.stars ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                                  }`}
                                />
                              ))}
                            </div>
                            {/* Level Badge */}
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${sk.badgeBg}`}>
                              {sk.badge}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">{sk.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Intelligence Artificielle */}
                <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5">
                  <div className="flex items-center space-x-2 text-emerald-400 font-bold text-sm">
                    <Bot className="w-5 h-5" />
                    <span>{t('cv.aiTitle')}</span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {t('cv.aiIntro')}
                  </p>

                  <ul className="space-y-3">
                    {aiSkills.map((item, idx) => (
                      <li key={idx} className="flex items-start space-x-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800/80 text-xs text-slate-200">
                        <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-2 p-4 rounded-xl bg-emerald-950/50 border border-emerald-800/60 text-xs text-emerald-300 space-y-1">
                    <span className="font-bold">{t('cv.aiHybridTitle')}</span>
                    <p className="text-[11px] text-slate-300">
                      {t('cv.aiHybridDesc')}
                    </p>
                  </div>
                </div>

              </div>

              </motion.div>
            )}

            {/* TAB 2: EXPÉRIENCES PROFESSIONNELLES */}
            {activeTab === 'experience' && (
              <motion.div
                key="experience"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
              <h3 className="text-lg font-serif font-bold text-slate-100 flex items-center space-x-2">
                <Briefcase className="w-5 h-5 text-amber-400" />
                <span>{t('cv.experienceSectionTitle')}</span>
              </h3>

              <div className="space-y-6 relative border-l-2 border-emerald-800/80 pl-6 ml-2">
                {experiences.map((exp, idx) => (
                  <div key={idx} className="relative space-y-3 group">
                    <div className="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full bg-amber-400 border-4 border-slate-950 group-hover:scale-125 transition-transform" />

                    <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-emerald-700/60 transition-all space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">{exp.company}</span>
                          <h4 className="text-lg font-bold text-slate-100">{exp.role}</h4>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="px-3 py-1 rounded-full bg-emerald-950 border border-emerald-800 text-emerald-300 text-xs font-bold">
                            {exp.period}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 text-[10px] font-semibold">
                            {exp.location}
                          </span>
                        </div>
                      </div>

                      <ul className="space-y-2 pt-2">
                        {exp.highlights.map((item, i) => (
                          <li key={i} className="flex items-start space-x-2 text-xs text-slate-300">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
              </motion.div>
            )}

            {/* TAB 3: FORMATIONS & CERTIFICATIONS */}
            {activeTab === 'education' && (
              <motion.div
                key="education"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 md:grid-cols-2 gap-8"
              >
              
              {/* Formations */}
              <div className="space-y-4">
                <h3 className="text-lg font-serif font-bold text-slate-100 flex items-center space-x-2">
                  <GraduationCap className="w-5 h-5 text-amber-400" />
                  <span>{t('cv.educationSectionTitle')}</span>
                </h3>

                <div className="space-y-3">
                  {education.map((edu, idx) => (
                    <div key={idx} className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-400">{edu.institution}</span>
                        <span className="text-[11px] font-mono font-bold text-slate-400 px-2 py-0.5 rounded bg-slate-950">
                          {edu.year}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-100">{edu.title}</h4>
                      <p className="text-xs text-slate-400">{edu.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Certifications Khayal & Udemy */}
              <div className="space-y-4">
                <h3 className="text-lg font-serif font-bold text-slate-100 flex items-center space-x-2">
                  <Award className="w-5 h-5 text-amber-400" />
                  <span>{t('cv.certificationsSectionTitle')}</span>
                </h3>

                <div className="space-y-3">
                  {CERTIFICATIONS.map((cert, idx) => (
                    <div key={idx} className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-emerald-400">{cert.org}</span>
                        <span className="text-[10px] font-mono bg-slate-950 px-2 py-0.5 rounded text-slate-400">{cert.year}</span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-100">{cert.title}</h4>
                      <p className="text-[10px] text-slate-400 flex items-center space-x-1">
                        <Star className="w-3 h-3 text-amber-400" />
                        <span>{t('cv.verifiedCertPrefix', { file: cert.file })}</span>
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              </motion.div>
            )}

            {/* TAB 4: LANGUES, QUALITÉS & INTÉRÊTS */}
            {activeTab === 'qualities' && (
              <motion.div
                key="qualities"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 md:grid-cols-3 gap-6"
              >
              
              {/* Langues */}
              <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
                <div className="flex items-center space-x-2 text-amber-400 font-bold text-sm">
                  <Globe className="w-5 h-5" />
                  <span>{t('cv.languagesTitle')}</span>
                </div>

                <div className="space-y-3">
                  {languages.map((lang, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-100">{lang.name}</span>
                        <span className="text-emerald-400">{lang.score}</span>
                      </div>
                      <p className="text-[11px] text-slate-400">{lang.level}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Qualités Professionnelles */}
              <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
                <div className="flex items-center space-x-2 text-emerald-400 font-bold text-sm">
                  <Award className="w-5 h-5" />
                  <span>{t('cv.qualitiesTitle')}</span>
                </div>

                <ul className="space-y-2">
                  {qualities.map((q, idx) => (
                    <li key={idx} className="flex items-center space-x-2 text-xs text-slate-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Centres d'intérêt */}
              <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
                <div className="flex items-center space-x-2 text-purple-400 font-bold text-sm">
                  <Heart className="w-5 h-5" />
                  <span>{t('cv.interestsTitle')}</span>
                </div>

                <ul className="space-y-2">
                  {interests.map((int, idx) => (
                    <li key={idx} className="flex items-center space-x-2 text-xs text-slate-300">
                      <Star className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>{int}</span>
                    </li>
                  ))}
                </ul>
              </div>

              </motion.div>
            )}
          </AnimatePresence>

        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* MODE 2: CLASSIC ATS SINGLE-PAGE PRINTABLE CV */}
      {/* ========================================================================= */}
      {viewMode === 'ats' && (
        <motion.div
          key="ats"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.4 }}
          className="space-y-6"
        >
          
          <div className="flex items-center justify-between bg-slate-900 p-4 rounded-2xl border border-slate-800 print:hidden">
            <div className="flex items-center space-x-2 text-xs text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{t('cv.ats.banner')}</span>
            </div>
            <button
              onClick={handlePrint}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center space-x-2 shadow-lg"
            >
              <Printer className="w-4 h-4" />
              <span>{t('cv.ats.printBtn')}</span>
            </button>
          </div>

          {/* Printable Sheet (Crisp White High Contrast Print) */}
          <div className="printable-cv-sheet bg-white text-slate-900 p-8 sm:p-10 rounded-2xl shadow-2xl space-y-4 font-sans text-xs max-w-4xl mx-auto print:p-0 print:shadow-none print:bg-white print:text-slate-950 print:w-full print:max-w-none">
            
            {/* Verse Citation */}
            <div className="text-center pb-2 border-b border-slate-200 avoid-break-print">
              <p className="font-serif text-sm font-bold text-slate-900">
                <span dir="rtl" lang="ar" className="inline-block">﴿وَمَا تَوْفِيقِي إِلَّا بِاللَّهِ﴾</span>
              </p>
              <p className="text-[10px] text-slate-700 italic">
                {t('cv.verseTranslation')}
              </p>
            </div>

            {/* Header */}
            <div className="border-b-2 border-slate-800 pb-3 space-y-1.5 text-center sm:text-left avoid-break-print">
              <h1 className="text-xl font-bold uppercase tracking-wider text-slate-950 font-serif">
                {t('cv.fullName')}
              </h1>
              <p className="text-xs font-bold text-slate-800">
                {t('cv.headline')}
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-[10px] text-slate-700 pt-0.5">
                <span>📍 {t('cv.location')}</span>
                <span>•</span>
                <span>📞 +221 77 623 27 41</span>
                <span>•</span>
                <span>✉️ mrniass@gmail.com | abouniass@hotmail.com</span>
              </div>
            </div>

            {/* Profil */}
            <div className="space-y-1 avoid-break-print">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950 border-b border-slate-300 pb-0.5">
                {t('cv.ats.profileHeading')}
              </h2>
              <p className="text-slate-800 text-[10px] leading-relaxed pt-0.5">
                {t('cv.ats.profileText')}
              </p>
            </div>

            {/* Domaines d'Expertise */}
            <div className="space-y-1.5 avoid-break-print">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950 border-b border-slate-300 pb-0.5">
                {t('cv.ats.expertiseHeading')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] text-slate-800">
                {atsExpertiseItems.map((item, idx) => (
                  <div key={idx}><strong>{item.label}</strong> {item.text}</div>
                ))}
              </div>
            </div>

            {/* Compétences Techniques */}
            <div className="space-y-1.5 avoid-break-print">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950 border-b border-slate-300 pb-0.5">
                {t('cv.ats.skillsHeading')}
              </h2>
              <div className="text-[10px] text-slate-800 space-y-0.5">
                <p><strong>{t('cv.ats.adobeLineLabel')}</strong> {t('cv.ats.adobeLineText')}</p>
                <p><strong>{t('cv.ats.aiLineLabel')}</strong> {t('cv.ats.aiLineText')}</p>
              </div>
            </div>

            {/* Expérience Professionnelle */}
            <div className="space-y-2 avoid-break-print">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950 border-b border-slate-300 pb-0.5">
                {t('cv.ats.experienceHeading')}
              </h2>

              <div className="space-y-0.5">
                <div className="flex justify-between items-baseline font-bold text-slate-950 text-[11px]">
                  <span>{t('cv.ats.exp1Title')}</span>
                  <span>{t('cv.ats.exp1Period')}</span>
                </div>
                <ul className="list-disc list-inside text-slate-800 text-[10px] space-y-0.5">
                  {atsExp1Bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-0.5 pt-1">
                <div className="flex justify-between items-baseline font-bold text-slate-950 text-[11px]">
                  <span>{t('cv.ats.exp2Title')}</span>
                  <span>{t('cv.ats.exp2Period')}</span>
                </div>
                <ul className="list-disc list-inside text-slate-800 text-[10px] space-y-0.5">
                  {atsExp2Bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Formations & Certifications */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 avoid-break-print">
              <div className="space-y-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950 border-b border-slate-300 pb-0.5">
                  {t('cv.ats.educationHeading')}
                </h2>
                <div className="text-[10px] text-slate-800 space-y-0.5 pt-0.5">
                  {atsEduList.map((e, idx) => (
                    <p key={idx}><strong>{e.label}</strong> {e.text}</p>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950 border-b border-slate-300 pb-0.5">
                  {t('cv.ats.certificationsHeading')}
                </h2>
                <div className="text-[10px] text-slate-800 space-y-0.5 pt-0.5">
                  {atsCertList.map((c, idx) => (
                    <p key={idx}><strong>{c.label}</strong> {c.text}</p>
                  ))}
                </div>
              </div>
            </div>

            {/* Langues & Qualités */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 avoid-break-print">
              <div className="space-y-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950 border-b border-slate-300 pb-0.5">
                  {t('cv.ats.languagesHeading')}
                </h2>
                <p className="text-[10px] text-slate-800 pt-0.5">
                  {t('cv.ats.languagesSummary')}
                </p>
              </div>

              <div className="space-y-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950 border-b border-slate-300 pb-0.5">
                  {t('cv.ats.qualitiesHeading')}
                </h2>
                <p className="text-[10px] text-slate-800 pt-0.5">
                  {t('cv.ats.qualitiesSummary')}
                </p>
              </div>
            </div>

            {/* Footer ATS */}
            <div className="border-t border-slate-300 pt-2 text-center text-[9px] text-slate-600 avoid-break-print">
              <p>{t('cv.ats.footer')}</p>
            </div>

          </div>
        </motion.div>
      )}
      </AnimatePresence>

    </div>
  );
};
