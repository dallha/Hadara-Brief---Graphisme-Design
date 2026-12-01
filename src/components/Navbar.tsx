import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { FolderKanban, Home, PlusCircle, UserCheck, Sun, Moon, Laptop, Check, Sparkles, User, ShoppingBag, Wand2, Printer } from 'lucide-react';
import { HadaraLogo } from './HadaraLogo';
import { LanguageSwitcher } from './LanguageSwitcher';
import { cn } from '../utils/cn';

interface NavbarProps {
  activeTab: 'splash' | 'home' | 'brief' | 'portfolio' | 'store' | 'admin' | 'confirmation' | 'cv' | 'client';
  setActiveTab: (tab: 'splash' | 'home' | 'brief' | 'portfolio' | 'store' | 'admin' | 'confirmation' | 'cv' | 'client') => void;
  briefsCount: number;
  newBriefsCount: number;
}

type ThemeMode = 'dark' | 'light' | 'system';

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab }) => {
  const { t } = useTranslation('app');
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('hadara_theme') as ThemeMode;
    return saved || 'dark';
  });
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);

  const THEME_OPTIONS: { id: ThemeMode; label: string; desc: string; icon: React.ReactNode }[] = [
    { id: 'system', label: t('nav.theme.system'), desc: t('nav.theme.systemDesc'), icon: <Laptop className="w-4 h-4" /> },
    { id: 'dark', label: t('nav.theme.dark'), desc: t('nav.theme.darkDesc'), icon: <Moon className="w-4 h-4" /> },
    { id: 'light', label: t('nav.theme.light'), desc: t('nav.theme.lightDesc'), icon: <Sun className="w-4 h-4" /> },
  ];

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const applyTheme = (mode: ThemeMode) => {
      let resolved: 'dark' | 'light' = 'dark';
      if (mode === 'system') {
        resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      } else {
        resolved = mode;
      }
      document.documentElement.setAttribute('data-theme', resolved);
      localStorage.setItem('hadara_theme', mode);
    };

    applyTheme(themeMode);

    if (themeMode === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => applyTheme('system');
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [themeMode]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const currentTheme = THEME_OPTIONS.find(t => t.id === themeMode)!;

  const handleTabChange = (tab: any) => {
    setActiveTab(tab);
  };
  const navItems = [
    { id: 'home', label: t('nav.home'), icon: Home },
    { id: 'portfolio', label: t('nav.portfolio'), icon: FolderKanban },
    { id: 'store', label: t('nav.store'), icon: ShoppingBag },
    { id: 'tools', label: t('nav.tools'), icon: Wand2 },
    { id: 'cv', label: t('nav.cv'), icon: UserCheck },
    { id: 'client', label: t('nav.client'), icon: User },
  ];

  return (
    <>
      {/* MOBILE TOP-END LANGUAGE SWITCHER */}
      <div className="md:hidden fixed top-3 end-3 z-[90] print:hidden">
        <LanguageSwitcher
          compact
          className="bg-slate-900/85 backdrop-blur-md border-slate-700/60 text-slate-200 shadow-lg rounded-full px-2.5 py-1.5"
        />
      </div>

      {/* DESKTOP & IPAD FLOATING NAVBAR */}
      <header className="hidden md:flex fixed bottom-4 lg:bottom-6 inset-x-0 z-50 justify-center px-3 lg:px-4 pointer-events-none print:hidden">
        <motion.div 
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 20 }}
          className={cn(
            "pointer-events-auto flex items-center justify-between gap-2 lg:gap-4 xl:gap-6 max-w-[calc(100vw-1.5rem)] px-3 lg:px-4 py-2.5 lg:py-3 rounded-full transition-all duration-500",
            scrolled 
              ? "bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 shadow-2xl shadow-black/20"
              : "bg-slate-950/80 backdrop-blur-lg border border-slate-800/80 shadow-2xl"
          )}
        >
          {/* Logo */}
          <div
            onClick={() => handleTabChange('home')}
            className="flex items-center gap-2 lg:gap-3 cursor-pointer group shrink-0"
          >
            <HadaraLogo size="sm" className="w-9 h-9 lg:w-10 lg:h-10" />
            <div className={cn("hidden xl:flex flex-col transition-opacity duration-300", scrolled ? "opacity-0 w-0 overflow-hidden" : "opacity-100")}>
              <span className="font-serif text-lg font-bold text-slate-100 tracking-wide group-hover:text-amber-400 transition-colors">
                Hadara
              </span>
            </div>
          </div>

          {/* Links */}
          <nav className={cn(
            "flex items-center gap-0.5 lg:gap-1 px-1.5 lg:px-2 py-1 lg:py-1.5 rounded-full transition-all duration-300 overflow-x-auto scrollbar-hide min-w-0",
            !scrolled && "bg-slate-900/60 backdrop-blur-md border border-slate-700/50"
          )}>
            {navItems.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => handleTabChange(id)}
                className="relative px-2.5 lg:px-3.5 py-1.5 lg:py-2 rounded-full text-xs lg:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                {activeTab === id && (
                  <motion.div
                    layoutId="desktop-active-tab"
                    className="absolute inset-0 bg-slate-800 rounded-full border border-slate-700"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                  />
                )}
                <span className={cn(
                  "relative z-10 transition-colors duration-200 font-sans",
                  activeTab === id ? "text-amber-400 font-semibold" : "text-slate-300 hover:text-slate-100"
                )}>
                  {id === 'client' ? t('nav.clientFull') : label}
                </span>
              </button>
            ))}
            <button
              onClick={() => handleTabChange('print')}
              className="relative px-2.5 lg:px-3.5 py-1.5 lg:py-2 rounded-full text-xs lg:text-sm font-medium transition-colors flex items-center gap-1.5 text-amber-300 hover:text-amber-200 whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="font-sans">{t('nav.print')}</span>
            </button>
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-2 lg:gap-3 shrink-0">
            <LanguageSwitcher
              compact
              className="bg-slate-900/60 backdrop-blur-md border-slate-700/50 text-slate-200 hover:border-amber-400/50 rounded-full px-3 py-2"
            />

            {/* Theme Toggle */}
            <div className="relative" ref={themeMenuRef}>
              <button
                onClick={() => setThemeMenuOpen(prev => !prev)}
                className={cn(
                  "p-2.5 rounded-full transition-all flex items-center justify-center",
                  scrolled ? "bg-slate-800/50 hover:bg-slate-800 text-slate-300" : "bg-slate-900/60 backdrop-blur-md border border-slate-700/50 text-slate-300 hover:text-white"
                )}
              >
                {currentTheme.icon}
              </button>

              <AnimatePresence>
                {themeMenuOpen && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute end-0 bottom-full mb-3 w-48 z-50 rounded-2xl bg-slate-900 border border-slate-700/50 shadow-xl overflow-hidden p-1.5"
                  >
                    {THEME_OPTIONS.map(option => (
                      <button
                        key={option.id}
                        onClick={() => { setThemeMode(option.id); setThemeMenuOpen(false); }}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-start transition-all",
                          themeMode === option.id ? "bg-amber-400/10 text-amber-400" : "hover:bg-slate-800 text-slate-300"
                        )}
                      >
                        {option.icon}
                        <span className="text-sm font-medium flex-1">{option.label}</span>
                        {themeMode === option.id && <Check className="w-4 h-4" />}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Brief Button */}
            <button
              onClick={() => handleTabChange('brief')}
              className={cn(
                "px-3 lg:px-5 py-2 lg:py-2.5 rounded-full font-sans font-bold text-xs lg:text-sm transition-all flex items-center gap-1.5 lg:gap-2 shadow-lg hover:scale-105 active:scale-95 whitespace-nowrap",
                activeTab === 'brief'
                  ? "bg-slate-800 text-amber-400 border border-slate-700"
                  : "bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-amber-400/20"
              )}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{t('nav.newBrief')}</span>
            </button>
          </div>
        </motion.div>
      </header>

      {/* MOBILE BOTTOM NAVBAR */}
      <nav className="mobile-bottom-nav md:hidden fixed bottom-0 left-0 right-0 z-[100] w-full pointer-events-auto">
        <div className="mobile-bottom-nav__inner">
          {/* Left items: Accueil & Prestations */}
          <button
            onClick={() => handleTabChange('home')}
            className={cn(
              "mobile-bottom-nav__item",
              activeTab === 'home' ? "text-amber-400 font-bold" : "text-slate-400 hover:text-slate-200"
            )}
          >
            <Home className={cn("w-5 h-5 mb-0.5 shrink-0 transition-transform", activeTab === 'home' && "scale-110")} />
            <span>{t('nav.home')}</span>
          </button>

          <button
            onClick={() => handleTabChange('portfolio')}
            className={cn(
              "mobile-bottom-nav__item",
              activeTab === 'portfolio' ? "text-amber-400 font-bold" : "text-slate-400 hover:text-slate-200"
            )}
          >
            <FolderKanban className={cn("w-5 h-5 mb-0.5 shrink-0 transition-transform", activeTab === 'portfolio' && "scale-110")} />
            <span>{t('nav.portfolio')}</span>
          </button>

          {/* Center Primary Action: Brief (Elevated Floating Button) */}
          <div className="mobile-bottom-nav__brief">
            <button
              onClick={() => handleTabChange('brief')}
              className={cn(
                "flex items-center justify-center w-14 h-14 rounded-full shadow-2xl transition-all duration-300 border-[4px] border-slate-950 active:scale-95",
                activeTab === 'brief'
                  ? "bg-slate-800 text-amber-400 scale-105 border-amber-400/50"
                  : "bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 hover:scale-105 shadow-amber-400/40"
              )}
              aria-label={t('nav.newBrief')}
            >
              <PlusCircle className="w-7 h-7" />
            </button>
            <span>{t('nav.newShort')}</span>
          </div>

          {/* Right items: Outils, Boutique & Suivi Client */}
          <button
            onClick={() => handleTabChange('tools')}
            className={cn(
              "mobile-bottom-nav__item",
              activeTab === 'tools' ? "text-amber-400 font-bold" : "text-slate-400 hover:text-slate-200"
            )}
          >
            <Wand2 className={cn("w-5 h-5 mb-0.5 shrink-0 transition-transform", activeTab === 'tools' && "scale-110")} />
            <span>{t('nav.tools')}</span>
          </button>

          <button
            onClick={() => handleTabChange('store')}
            className={cn(
              "mobile-bottom-nav__item",
              activeTab === 'store' ? "text-amber-400 font-bold" : "text-slate-400 hover:text-slate-200"
            )}
          >
            <ShoppingBag className={cn("w-5 h-5 mb-0.5 shrink-0 transition-transform", activeTab === 'store' && "scale-110")} />
            <span>{t('nav.store')}</span>
          </button>

          <button
            onClick={() => handleTabChange('client')}
            className={cn(
              "mobile-bottom-nav__item",
              activeTab === 'client' ? "text-amber-400 font-bold" : "text-slate-400 hover:text-slate-200"
            )}
          >
            <User className={cn("w-5 h-5 mb-0.5 shrink-0 transition-transform", activeTab === 'client' && "scale-110")} />
            <span>{t('nav.client')}</span>
          </button>
        </div>
      </nav>
    </>
  );
};
