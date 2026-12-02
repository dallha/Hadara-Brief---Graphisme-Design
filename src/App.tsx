/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { AIChatWidget } from './components/AIChatWidget';
import { SplashEntry } from './components/SplashEntry';
import PWAReloadPrompt from './components/PWAReloadPrompt';

const LandingHero = lazy(() => import('./components/LandingHero').then(m => ({ default: m.LandingHero })));
const BriefForm = lazy(() => import('./components/BriefForm').then(m => ({ default: m.BriefForm })));
const BriefConfirmation = lazy(() => import('./components/BriefConfirmation').then(m => ({ default: m.BriefConfirmation })));
const PortfolioShowcase = lazy(() => import('./components/PortfolioShowcase').then(m => ({ default: m.PortfolioShowcase })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const PrintableBrief = lazy(() => import('./components/PrintableBrief').then(m => ({ default: m.PrintableBrief })));
const ResumeCV = lazy(() => import('./components/ResumeCV').then(m => ({ default: m.ResumeCV })));
const ClientPortalView = lazy(() => import('./components/client/ClientPortalView').then(m => ({ default: m.ClientPortalView })));
const RoadmapView = lazy(() => import('./components/RoadmapView').then(m => ({ default: m.RoadmapView })));
const HadaraStore = lazy(() => import('./components/HadaraStore').then(m => ({ default: m.HadaraStore })));

// Outils lourds lazily loaded
const BgRemovalTool = lazy(() => import('./components/BgRemovalTool').then(m => ({ default: m.BgRemovalTool })));
const QRCodeTool = lazy(() => import('./components/QRCodeTool').then(m => ({ default: m.QRCodeTool })));
const OCRTool = lazy(() => import('./components/OCRTool').then(m => ({ default: m.OCRTool })));
const InvoiceTool = lazy(() => import('./components/InvoiceTool').then(m => ({ default: m.InvoiceTool })));
const ColorExtractorTool = lazy(() => import('./components/ColorExtractorTool').then(m => ({ default: m.ColorExtractorTool })));
const QuoteCalculatorTool = lazy(() => import('./components/QuoteCalculatorTool').then(m => ({ default: m.QuoteCalculatorTool })));
const TimerTool = lazy(() => import('./components/TimerTool').then(m => ({ default: m.TimerTool })));
const WatermarkTool = lazy(() => import('./components/WatermarkTool').then(m => ({ default: m.WatermarkTool })));
const ImageCompressorTool = lazy(() => import('./components/ImageCompressorTool').then(m => ({ default: m.ImageCompressorTool })));
const MockupTool = lazy(() => import('./components/MockupTool').then(m => ({ default: m.MockupTool })));
const WordCloudTool = lazy(() => import('./components/WordCloudTool').then(m => ({ default: m.WordCloudTool })));
const UpscaleTool = lazy(() => import('./components/UpscaleTool').then(m => ({ default: m.UpscaleTool })));
const ToolsHub = lazy(() => import('./components/ToolsHub').then(m => ({ default: m.ToolsHub })));
const GraphistePrintDashboard = lazy(() => import('./components/graphisteprint/GraphistePrintDashboard').then(m => ({ default: m.GraphistePrintDashboard })));
const PublicOrderPage = lazy(() => import('./components/graphisteprint/PublicOrderPage').then(m => ({ default: m.PublicOrderPage })));
const OrderTrackingPage = lazy(() => import('./components/graphisteprint/OrderTrackingPage').then(m => ({ default: m.OrderTrackingPage })));
import { BriefData, BriefStatus, SamplePortfolioItem, StoreProduct } from './types';

import { Lock, Eye, EyeOff, MapPin, Phone, Mail, Palette, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import API_BASE from './config';
import { getLanguageHeaders } from './i18n';
import { ErrorBoundary } from './components/ErrorBoundary';

const STORE_PRODUCTS_CACHE_KEY = 'hadara_store_products';

const normalizeStoreProduct = (item: any): StoreProduct | null => {
  if (!item || typeof item !== 'object' || !item.id || !item.name || !item.description) {
    return null;
  }

  return {
    id: String(item.id),
    name: String(item.name),
    brand: item.brand || undefined,
    category: item.category || 'Accessoires',
    description: String(item.description),
    image: item.image ?? item.imageUrl ?? undefined,
    status: item.status ?? item.stockStatus ?? 'on_order',
    featured: Boolean(item.featured ?? item.isHadaraSelection ?? false),
    visible: item.visible ?? item.isActive ?? true,
    price: item.price ?? item.priceFCFA ?? undefined,
    createdAt: item.createdAt ?? item.created_at ?? '',
    updatedAt: item.updatedAt ?? item.updated_at ?? undefined,
  };
};

const cacheStoreProducts = (products: StoreProduct[]) => {
  try {
    localStorage.setItem(STORE_PRODUCTS_CACHE_KEY, JSON.stringify(products));
  } catch (err) {
    console.warn('Could not cache store products:', err);
  }
};

const loadCachedStoreProducts = (): StoreProduct[] => {
  try {
    const saved = localStorage.getItem(STORE_PRODUCTS_CACHE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeStoreProduct).filter(Boolean) as StoreProduct[];
  } catch (err) {
    console.warn('Could not load cached store products:', err);
    return [];
  }
};


// Derive active tab from URL path for Navbar highlighting
function pathToTab(pathname: string): string {
  if (pathname.startsWith('/brief')) return 'brief';
  if (pathname.startsWith('/portfolio')) return 'portfolio';
  if (pathname.startsWith('/store') || pathname.startsWith('/boutique')) return 'store';
  if (pathname.startsWith('/roadmap')) return 'roadmap';
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/cv')) return 'cv';
  if (pathname.startsWith('/confirmation')) return 'confirmation';
  if (pathname.startsWith('/espace-client') || pathname.startsWith('/portail-client') || pathname.startsWith('/suivi')) return 'client';
  if (pathname.startsWith('/outils')) return 'tools';
  if (pathname.startsWith('/studio') || pathname === '/') return 'home';
  return 'home';
}

export default function App() {
  const { t, i18n } = useTranslation('app');
  const navigate = useNavigate();
  const location = useLocation();
  const activeTab = pathToTab(location.pathname);

  useEffect(() => {
    document.title = t('meta.title');
  }, [t, i18n.language]);

  const [briefs, setBriefs] = useState<BriefData[]>([]);
  const [currentBrief, setCurrentBrief] = useState<BriefData | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [printableBrief, setPrintableBrief] = useState<BriefData | null>(null);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(() => {
    try {
      return !!sessionStorage.getItem('hadara_admin_token');
    } catch {
      return false;
    }
  });
  const [isPrintStaffAuthenticated, setIsPrintStaffAuthenticated] = useState(() => {
    try {
      return !!localStorage.getItem('gp_token');
    } catch {
      return false;
    }
  });

  // Simple React state — resets to false on every page load, so splash
  // always appears when the user opens the site fresh. No sessionStorage needed.
  const [hasVisited, setHasVisited] = useState(false);

  const [adminUsernameInput, setAdminUsernameInput] = useState('');
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [adminPasswordError, setAdminPasswordError] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // Brute-force state
  const [failedAttempts, setFailedAttempts] = useState(() => {
    try {
      return parseInt(localStorage.getItem('admin_failed_attempts') || '0', 10);
    } catch {
      return 0;
    }
  });
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(() => {
    try {
      const lockout = localStorage.getItem('admin_lockout_until');
      return lockout ? parseInt(lockout, 10) : null;
    } catch {
      return null;
    }
  });
  const [lockoutRemaining, setLockoutRemaining] = useState(0);

  // Countdown timer
  useEffect(() => {
    if (lockoutUntil) {
      const interval = setInterval(() => {
        const remaining = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
        setLockoutRemaining(remaining);
        if (remaining === 0) {
          setLockoutUntil(null);
          setFailedAttempts(0);
          localStorage.removeItem('admin_lockout_until');
          localStorage.removeItem('admin_failed_attempts');
          clearInterval(interval);
        }
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [lockoutUntil]);

  // Auto-logout
  useEffect(() => {
    if (!isAdminAuthenticated) return;
    let inactivityTimer: NodeJS.Timeout;
    const resetTimer = () => {
      clearTimeout(inactivityTimer);
      inactivityTimer = setTimeout(() => {
        setIsAdminAuthenticated(false);
        sessionStorage.removeItem('hadara_admin_token');
        navigate('/');
      }, 30 * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart'];
    events.forEach(e => window.addEventListener(e, resetTimer));
    resetTimer();
    return () => {
      events.forEach(e => window.removeEventListener(e, resetTimer));
      clearTimeout(inactivityTimer);
    };
  }, [isAdminAuthenticated, navigate]);

  const goTo = (tab: string) => {
    const routes: Record<string, string> = {
      home: '/studio', brief: '/brief', portfolio: '/portfolio', store: '/boutique',
      admin: '/admin', cv: '/cv', confirmation: '/confirmation',
      client: '/espace-client', tools: '/outils', print: '/outils/graphisteprint',
    };
    navigate(routes[tab] || '/studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [portfolioItems, setPortfolioItems] = useState<SamplePortfolioItem[]>([]);
  const [storeProducts, setStoreProducts] = useState<StoreProduct[]>(() => {
    const cached = loadCachedStoreProducts();
    return cached.length > 0 ? cached : [];
  });

  const fetchBriefs = async () => {
    try {
      const token = sessionStorage.getItem('hadara_admin_token');
      const headers: Record<string, string> = { ...getLanguageHeaders() };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${API_BASE}/api/briefs/`, { headers });
      if (res.ok) {
        const data = await res.json();
        setBriefs(Array.isArray(data) ? data : (data.briefs || []));
      }
    } catch (err) {
      console.warn('Could not connect to backend API.');
    }
  };

  const fetchPortfolio = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/portfolio/`, { headers: getLanguageHeaders() });
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data) ? data : (data.results || data.portfolio || []);
        if (items.length > 0) setPortfolioItems(items);
      }
    } catch (err) {
      console.warn('Could not connect to portfolio backend API.');
    }
  };

  const fetchStoreProducts = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/store/products/`, { headers: getLanguageHeaders() });
      if (res.ok) {
        const data = await res.json();
        const items = (Array.isArray(data) ? data : (data.results || data.products || []))
          .map(normalizeStoreProduct)
          .filter(Boolean) as StoreProduct[];
        setStoreProducts(items);
        cacheStoreProducts(items);
        return;
      }
      console.warn(`Store backend API returned ${res.status}.`);
    } catch (err) {
      console.warn('Could not connect to store backend API.');
    }
    const cachedProducts = loadCachedStoreProducts();
    if (cachedProducts.length > 0) {
      setStoreProducts(cachedProducts);
    }
  };

  useEffect(() => { fetchBriefs(); fetchPortfolio(); fetchStoreProducts(); }, []);

  useEffect(() => {
    if (activeTab === 'admin' && isAdminAuthenticated) {
      fetchBriefs();
      fetchPortfolio();
      fetchStoreProducts();
    }
  }, [activeTab, isAdminAuthenticated]);

  const handleAddPortfolioItem = async (newItem: Omit<SamplePortfolioItem, 'id'>) => {
    try {
      const res = await fetch(`${API_BASE}/api/portfolio/`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionStorage.getItem('hadara_admin_token')}`,
          ...getLanguageHeaders(),
        },
        body: JSON.stringify(newItem),
      });
      if (res.ok) {
        const created = await res.json();
        setPortfolioItems(prev => [created, ...prev]);
        return;
      }
    } catch (err) {
      console.error('Error creating portfolio item:', err);
    }
    const fallback: SamplePortfolioItem = {
      ...newItem,
      id: `PRT-${Date.now()}`,
    };
    setPortfolioItems(prev => [fallback, ...prev]);
  };

  const handleUpdatePortfolioItem = async (id: string, updatedItem: Partial<SamplePortfolioItem>) => {
    try {
      const res = await fetch(`${API_BASE}/api/portfolio/${id}/`, {
        method: 'PATCH',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionStorage.getItem('hadara_admin_token')}`,
          ...getLanguageHeaders(),
        },
        body: JSON.stringify(updatedItem),
      });
      if (res.ok) {
        const updated = await res.json();
        setPortfolioItems(prev => prev.map(item => item.id === id ? updated : item));
        return;
      }
    } catch (err) {
      console.error('Error updating portfolio item:', err);
    }
    setPortfolioItems(prev => prev.map(item => item.id === id ? { ...item, ...updatedItem } as SamplePortfolioItem : item));
  };

  const handleDeletePortfolioItem = async (id: string) => {
    try {
      await fetch(`${API_BASE}/api/portfolio/${id}/`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${sessionStorage.getItem('hadara_admin_token')}`,
          ...getLanguageHeaders(),
        },
      });
      setPortfolioItems(prev => prev.filter(item => item.id !== id));
    } catch (err) {
      console.error('Error deleting portfolio item:', err);
    }
  };

  useEffect(() => {
    const handleOnline = () => { fetchStoreProducts(); };
    const handleFocus = () => { fetchStoreProducts(); };
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const handleAddStoreProduct = async (product: Omit<StoreProduct, 'id' | 'createdAt' | 'updatedAt'>) => {
    const res = await fetch(`${API_BASE}/api/store/products/`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${sessionStorage.getItem('hadara_admin_token') || ''}`,
        ...getLanguageHeaders(),
      },
      body: JSON.stringify(product),
    });
    if (!res.ok) {
      throw new Error(t('app.errors.saveProduct', { status: res.status }));
    }
    const created = normalizeStoreProduct(await res.json());
    if (!created) throw new Error(t('app.errors.invalidProduct'));
    setStoreProducts(prev => {
      const next = [created, ...prev.filter(p => p.id !== created.id)];
      cacheStoreProducts(next);
      return next;
    });
  };

  const handleUpdateStoreProduct = async (id: string, updatedProduct: Partial<StoreProduct>) => {
    const res = await fetch(`${API_BASE}/api/store/products/${id}/`, {
      method: 'PATCH',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${sessionStorage.getItem('hadara_admin_token') || ''}`,
        ...getLanguageHeaders(),
      },
      body: JSON.stringify(updatedProduct),
    });
    if (!res.ok) {
      throw new Error(t('app.errors.updateProduct', { status: res.status }));
    }
    const updated = normalizeStoreProduct(await res.json());
    if (!updated) throw new Error(t('app.errors.invalidProduct'));
    setStoreProducts(prev => {
      const next = prev.map(p => p.id === id ? updated : p);
      cacheStoreProducts(next);
      return next;
    });
  };

  const handleDeleteStoreProduct = async (id: string) => {
    const res = await fetch(`${API_BASE}/api/store/products/${id}/`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${sessionStorage.getItem('hadara_admin_token') || ''}`,
        ...getLanguageHeaders(),
      },
    });
    if (!res.ok && res.status !== 204) {
      throw new Error(t('app.errors.deleteProduct', { status: res.status }));
    }
    setStoreProducts(prev => {
      const next = prev.filter(p => p.id !== id);
      cacheStoreProducts(next);
      return next;
    });
  };

  const handleSubmitBrief = async (briefData: Omit<BriefData, 'id' | 'createdAt' | 'status'>) => {
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/briefs/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getLanguageHeaders() },
        body: JSON.stringify(briefData),
      });
      if (res.ok) {
        const result = await res.json();
        const created = result.brief || result;
        if (created?.id) {
          setCurrentBrief(created);
          setBriefs(prev => [created, ...prev]);
          navigate('/confirmation');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }
      // Fallback
      const fallback: BriefData = {
        ...briefData, id: `HAD-${String(briefs.length + 1).padStart(4, '0')}`,
        createdAt: new Date().toISOString(), status: 'nouveau',
      };
      setBriefs(prev => [fallback, ...prev]);
      setCurrentBrief(fallback);
      navigate('/confirmation');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Error submitting brief:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async (briefId: string, status: BriefStatus, notes?: string) => {
    try {
      const authToken = sessionStorage.getItem('hadara_admin_token') || '';
      const res = await fetch(`${API_BASE}/api/briefs/${briefId}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {}),
          ...getLanguageHeaders(),
        },
        body: JSON.stringify({ status, designerNotes: notes }),
      });
      const updated = res.ok ? (await res.json()) : null;
      setBriefs(prev => prev.map(b => b.id === briefId ? (updated?.brief || updated || { ...b, status, designerNotes: notes }) : b));
    } catch (err) { console.error(err); }
  };

  const handleUpdateBriefEnriched = async (updatedBrief: BriefData) => {
    setBriefs(prev => prev.map(b => b.id === updatedBrief.id ? updatedBrief : b));
    try {
      const authToken = sessionStorage.getItem('hadara_admin_token') || localStorage.getItem('hadara_client_token') || '';
      const res = await fetch(`${API_BASE}/api/briefs/${updatedBrief.id}/`, {
        method: 'PATCH',
        headers: { 
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {}),
          ...getLanguageHeaders(),
        },
        body: JSON.stringify(updatedBrief),
      });
      if (res.ok) {
        const data = await res.json();
        const serverUpdated = data.brief || data;
        if (serverUpdated && serverUpdated.id) {
          setBriefs(prev => prev.map(b => b.id === serverUpdated.id ? serverUpdated : b));
        }
      }
    } catch (err) {
      console.error('Error syncing enriched brief to backend:', err);
    }
  };

  const handleDeleteBrief = async (briefId: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/briefs/${briefId}/`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${sessionStorage.getItem('hadara_admin_token')}`,
          ...getLanguageHeaders(),
        },
      });
      setBriefs(prev => prev.filter(b => b.id !== briefId));
    } catch (err) { console.error(err); }
  };

  const handleAdminLogin = async () => {
    if (lockoutUntil && Date.now() < lockoutUntil) return;
    try {
      const res = await fetch(`${API_BASE}/api/auth/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getLanguageHeaders() },
        body: JSON.stringify({ username: adminUsernameInput, password: adminPasswordInput })
      });
      if (res.ok) {
        const data = await res.json();
        sessionStorage.setItem('hadara_admin_token', data.token);
        setIsAdminAuthenticated(true);
        setFailedAttempts(0);
        localStorage.removeItem('admin_failed_attempts');
        fetchBriefs();
      } else if (res.status === 429) {
        // Backend Rate Limit triggered
        const lTime = Date.now() + 15 * 60 * 1000;
        setLockoutUntil(lTime);
        localStorage.setItem('admin_lockout_until', lTime.toString());
      } else {
        // Fallback: check GraphistePrint staff credentials (e.g. gp_owner, gp_manager, gp_operator)
        const gpRes = await fetch(`${API_BASE}/api/printshops/auth/login/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getLanguageHeaders() },
          body: JSON.stringify({ username: adminUsernameInput, password: adminPasswordInput }),
        });
        if (gpRes.ok) {
          const gpData = await gpRes.json();
          localStorage.setItem('gp_token', gpData.token);
          setIsPrintStaffAuthenticated(true);
          setFailedAttempts(0);
          localStorage.removeItem('admin_failed_attempts');
          return;
        }
        setAdminPasswordError(true);
        const newAttempts = failedAttempts + 1;
        setFailedAttempts(newAttempts);
        localStorage.setItem('admin_failed_attempts', newAttempts.toString());
        if (newAttempts >= 5) {
          const lTime = Date.now() + 15 * 60 * 1000;
          setLockoutUntil(lTime);
          localStorage.setItem('admin_lockout_until', lTime.toString());
        }
      }
    } catch (err) {
      setAdminPasswordError(true);
    }
  };

  const handleAdminLogout = () => {
    sessionStorage.removeItem('hadara_admin_token');
    localStorage.removeItem('gp_token');
    setIsAdminAuthenticated(false);
    setIsPrintStaffAuthenticated(false);
    navigate('/studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEnterStudio = () => {
    // Update state AND navigate to /studio (not /) — no race condition possible
    // because the splash condition only checks pathname === '/', not '/studio'
    setHasVisited(true);
    navigate('/studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ── SPLASH SCREEN ─────────────────────────────────────────────
  // Show splash ONLY on the bare '/' path when user has never visited.
  // Navigating to /studio bypasses this check entirely — no race condition possible.
  const shouldShowSplash =
    (location.pathname === '/' && !hasVisited) ||
    location.pathname === '/splash';

  if (shouldShowSplash) {
    return (
      <div className="min-h-screen bg-[#0d131f] text-[#F5F5DC] font-sans">
        <SplashEntry onEnter={handleEnterStudio} />
        <AIChatWidget />
      </div>
    );
  }

  // ── ADMIN LOCK SCREEN ─────────────────────────────────────────
  const AdminLockScreen = (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 w-full max-w-md shadow-2xl relative overflow-hidden">
        
        {/* Glow effect */}
        <div className="absolute top-0 end-0 w-64 h-64 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col items-center gap-4 mb-8 relative">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-[#816C07] to-amber-600 p-[2px] shadow-lg shadow-amber-500/20">
            <div className="w-full h-full rounded-[22px] bg-slate-900 flex items-center justify-center">
              <Lock className="w-8 h-8 text-amber-400" />
            </div>
          </div>
          <div className="text-center space-y-1">
            <h2 className="text-3xl font-serif font-bold text-slate-100">{t('app.adminLock.brand')}</h2>
            <p className="text-amber-500/90 font-mono text-sm tracking-widest uppercase font-bold">{t('app.adminLock.subtitle')}</p>
            <p className="text-slate-400 text-xs mt-2 max-w-[250px] mx-auto">{t('app.adminLock.description')}</p>
          </div>
        </div>

        {lockoutUntil ? (
          <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 mx-auto flex items-center justify-center mb-2">
              <Lock className="w-6 h-6" />
            </div>
            <p className="text-red-400 font-bold">{t('app.adminLock.securityTitle')}</p>
            <p className="text-slate-300 text-sm">{t('app.adminLock.tooManyAttempts')}</p>
            <p className="text-3xl font-mono font-bold text-red-300" dir="ltr">
              {Math.floor(lockoutRemaining / 60).toString().padStart(2, '0')}:{(lockoutRemaining % 60).toString().padStart(2, '0')}
            </p>
          </div>
        ) : (
          <div className="space-y-4 relative">
            <div className="relative">
              <User className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
              <input
                type="text"
                value={adminUsernameInput}
                onChange={e => { setAdminUsernameInput(e.target.value); setAdminPasswordError(false); }}
                onKeyDown={e => { if (e.key === 'Enter') handleAdminLogin(); }}
                placeholder={t('app.adminLock.usernamePlaceholder')}
                autoFocus
                className="w-full bg-slate-950/50 border border-slate-700 rounded-2xl px-5 py-4 ps-12 text-slate-100 focus:outline-none focus:border-amber-400 transition-colors placeholder:text-slate-600"
              />
            </div>
            <div className="relative">
              <Lock className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
              <input
                type={showAdminPassword ? 'text' : 'password'}
                value={adminPasswordInput}
                onChange={e => { setAdminPasswordInput(e.target.value); setAdminPasswordError(false); }}
                onKeyDown={e => { if (e.key === 'Enter') handleAdminLogin(); }}
                placeholder={t('app.adminLock.passwordPlaceholder')}
                className={`w-full bg-slate-950/50 border ${adminPasswordError ? 'border-red-500' : 'border-slate-700'} rounded-2xl px-5 py-4 ps-12 text-slate-100 pe-12 focus:outline-none focus:border-amber-400 transition-colors placeholder:text-slate-600`}
              />
              <button 
                onClick={() => setShowAdminPassword(p => !p)} 
                className="absolute end-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                title={showAdminPassword ? t('app.adminLock.hidePassword') : t('app.adminLock.showPassword')}
              >
                {showAdminPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
            
            {adminPasswordError && (
              <p className="text-red-400 text-sm px-1 animate-pulse">{t('app.adminLock.incorrectPassword', { attempts: failedAttempts })}</p>
            )}
            
            <button 
              onClick={handleAdminLogin} 
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:brightness-110 text-slate-950 font-extrabold shadow-xl shadow-amber-500/20 active:scale-[0.98] transition-all"
            >
              {t('app.adminLock.unlockButton')}
            </button>
            <button
              onClick={() => goTo('home')}
              className="w-full py-3 rounded-2xl bg-slate-800/50 hover:bg-slate-800 text-slate-300 font-medium transition-colors border border-transparent hover:border-slate-700 text-sm"
            >
              {t('app.adminLock.backToSite')}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-amber-400 selection:text-slate-950 flex flex-col justify-between">

      <Navbar
        activeTab={activeTab as any}
        setActiveTab={goTo}
        briefsCount={(briefs || []).length}
        newBriefsCount={(briefs || []).filter(b => b.status === 'nouveau').length}
      />

      <main className="flex-1 w-full min-w-0 overflow-x-clip pt-4 pb-[calc(8rem+env(safe-area-inset-bottom,0px))] px-2 sm:px-6 lg:px-8 md:pt-8 md:pb-24 relative print:p-0">
        <ErrorBoundary fallbackLabel="Hadara Studio Application">
          <Suspense fallback={
            <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] gap-4">
              <div className="w-12 h-12 border-4 border-slate-800 border-t-amber-500 rounded-full animate-spin"></div>
              <p className="text-slate-500 text-sm font-medium animate-pulse">{t('app.loadingInterface')}</p>
            </div>
          }>
            <Routes>
            {/* /studio = main studio page (navigated to from splash) */}
            <Route path="/studio" element={
              <LandingHero onStartBrief={() => goTo('brief')} onViewPortfolio={() => goTo('portfolio')} onOpenAdmin={() => goTo('admin')} onOpenCV={() => goTo('cv')} />
            } />
            {/* '/' also shows studio when hasVisited (prevents back-button showing splash) */}
            <Route path="/" element={
              <LandingHero onStartBrief={() => goTo('brief')} onViewPortfolio={() => goTo('portfolio')} onOpenAdmin={() => goTo('admin')} onOpenCV={() => goTo('cv')} />
            } />
            <Route path="/brief" element={
              <BriefForm onSubmitBrief={handleSubmitBrief} isSubmitting={isSubmitting} onCancel={() => goTo('home')} />
            } />
            <Route path="/portfolio" element={
              <PortfolioShowcase items={portfolioItems} onSelectCategoryForBrief={() => goTo('brief')} />
            } />
            <Route path="/boutique" element={
              <HadaraStore products={storeProducts} />
            } />
            <Route path="/store" element={
              <HadaraStore products={storeProducts} />
            } />
            <Route path="/outils/detourage" element={
              <BgRemovalTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/qr-code" element={
              <QRCodeTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/ocr" element={
              <OCRTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/facture" element={
              <InvoiceTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/devis" element={
              <QuoteCalculatorTool onGoToBrief={() => goTo('brief')} onGoToInvoice={() => goTo('outils/facture')} />
            } />
            <Route path="/outils/couleurs" element={
              <ColorExtractorTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/mockup" element={
              <MockupTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/filigrane" element={
              <WatermarkTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/compresseur" element={
              <ImageCompressorTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/minuterie" element={
              <TimerTool onGoToInvoice={() => goTo('outils/facture')} />
            } />
            <Route path="/outils/nuage-mots" element={
              <WordCloudTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/upscale" element={
              <UpscaleTool onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/outils/graphisteprint" element={
              (isAdminAuthenticated || isPrintStaffAuthenticated) ? (
                <GraphistePrintDashboard
                  onRequireAuth={() => {
                    localStorage.removeItem('gp_token');
                    setIsPrintStaffAuthenticated(false);
                  }}
                />
              ) : (
                AdminLockScreen
              )
            } />
            <Route path="/print/:slug" element={
              <PublicOrderPage />
            } />
            <Route path="/suivi" element={
              <OrderTrackingPage />
            } />
            <Route path="/suivi/:reference" element={
              <OrderTrackingPage />
            } />
            <Route path="/outils" element={
              <ToolsHub onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/roadmap" element={
              <RoadmapView onGoToBrief={() => goTo('brief')} />
            } />
            <Route path="/cv" element={
              <ResumeCV onGoToBrief={() => goTo('brief')} onGoToPortfolio={() => goTo('portfolio')} />
            } />
            <Route path="/confirmation" element={
              currentBrief
                ? <BriefConfirmation brief={currentBrief} onNewBrief={() => goTo('brief')} onViewAllBriefs={() => goTo('admin')} onPrintBrief={b => setPrintableBrief(b)} />
                : <LandingHero onStartBrief={() => goTo('brief')} onViewPortfolio={() => goTo('portfolio')} onOpenAdmin={() => goTo('admin')} onOpenCV={() => goTo('cv')} />
            } />
            <Route path="/admin" element={
              isAdminAuthenticated
                ? <ErrorBoundary fallbackLabel="AdminDashboard">
                    <AdminDashboard 
                      briefs={briefs} 
                      onUpdateStatus={handleUpdateStatus} 
                      onLogout={handleAdminLogout} 
                    />
                  </ErrorBoundary>
                : AdminLockScreen
            } />
            <Route path="/espace-client" element={
              <ClientPortalView 
                briefs={briefs} 
                onUpdateBriefEnriched={async (updated) => {
                  setBriefs(prev => prev.map(b => b.id === updated.id ? updated : b));
                }} 
                onClosePortal={() => goTo('home')} 
              />
            } />
            <Route path="/portail-client" element={
              <ClientPortalView 
                briefs={briefs} 
                onUpdateBriefEnriched={async (updated) => {
                  setBriefs(prev => prev.map(b => b.id === updated.id ? updated : b));
                }} 
                onClosePortal={() => goTo('home')} 
              />
            } />
            <Route path="/suivi" element={
              <ClientPortalView 
                briefs={briefs} 
                onUpdateBriefEnriched={async (updated) => {
                  setBriefs(prev => prev.map(b => b.id === updated.id ? updated : b));
                }} 
                onClosePortal={() => goTo('home')} 
              />
            } />
            <Route path="*" element={
              <LandingHero onStartBrief={() => goTo('brief')} onViewPortfolio={() => goTo('portfolio')} onOpenAdmin={() => goTo('admin')} onOpenCV={() => goTo('cv')} />
            } />
          </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>

      {printableBrief && (
        <Suspense fallback={<div />}>
          <PrintableBrief brief={printableBrief} onClose={() => setPrintableBrief(null)} />
        </Suspense>
      )}

      <footer className="border-t border-slate-800 bg-slate-950/80 backdrop-blur-md pt-8 pb-36 md:pb-16 text-center text-xs text-slate-400 space-y-4 print:hidden">
        <div className="flex flex-col items-center justify-center space-y-2 mb-4">
          <p className="font-serif font-bold text-amber-400 text-sm sm:text-base tracking-wide">
            {t('app.footer.title')}
          </p>
          <p className="text-slate-500 font-medium">
            {t('app.footer.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-xs font-medium">
          <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-slate-500" /> {t('app.footer.location')}</span>
          <span className="hidden sm:inline text-slate-700">•</span>
          <a href="https://wa.me/221776232741" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 transition-colors">
            <Phone className="w-3.5 h-3.5" /> <span dir="ltr">+221 77 623 27 41</span>
          </a>
          <span className="hidden sm:inline text-slate-700">•</span>
          <a href="tel:+221763756363" className="flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 transition-colors">
            <Phone className="w-3.5 h-3.5" /> <span dir="ltr">+221 76 375 63 63</span>
          </a>
          <span className="hidden sm:inline text-slate-700">•</span>
          <a href="mailto:mrniass@gmail.com" className="flex items-center gap-1.5 text-amber-300 hover:text-amber-200 transition-colors">
            <Mail className="w-3.5 h-3.5" /> mrniass@gmail.com
          </a>
        </div>

        <div className="flex items-center justify-center pt-4">
          <a href="https://www.behance.net/mrniasse" target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white font-bold transition-all inline-flex items-center gap-2">
            <Palette className="w-4 h-4 text-amber-400" />
            <span>behance.net/mrniasse</span>
          </a>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 text-slate-500">
          <p>{t('app.footer.copyright', { year: new Date().getFullYear() })}</p>
          <button onClick={() => goTo('admin')} className="p-2 rounded-full hover:bg-slate-800 transition-colors group" title={t('app.footer.reservedArea')}>
            <Lock className="w-3.5 h-3.5 text-slate-600 group-hover:text-amber-400 transition-colors" />
          </button>
        </div>
      </footer>

      <div className="print:hidden">
        <AIChatWidget />
        <PWAReloadPrompt />
      </div>
    </div>
  );
}
