import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BriefData } from '../../types';
import API_BASE from '../../config';
import { formatCurrency, formatDate } from '../../i18n';
import { 
  CheckCircle2, 
  Clock, 
  Download, 
  MessageSquare, 
  FileText, 
  Phone, 
  Sparkles, 
  AlertCircle, 
  Check, 
  Layers, 
  User,
  X,
  CreditCard,
  Send,
  ZoomIn
} from 'lucide-react';

interface ClientPortalViewProps {
  briefs: BriefData[];
  onUpdateBriefEnriched: (updatedBrief: BriefData) => Promise<void>;
  onClosePortal?: () => void;
}

const WORKFLOW_KEYS = [
  'nouveau',
  'devis_envoye',
  'acompte_recu',
  'en_creation',
  'validation',
  'termine',
] as const;

function isImageUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  const clean = url.toLowerCase().split('?')[0];
  return clean.endsWith('.png') || clean.endsWith('.jpg') || clean.endsWith('.jpeg') || clean.endsWith('.webp') || clean.endsWith('.gif') || clean.endsWith('.svg');
}

export const ClientPortalView: React.FC<ClientPortalViewProps> = ({
  briefs,
  onUpdateBriefEnriched,
  onClosePortal,
}) => {
  const { t } = useTranslation(['brief', 'common']);

  const workflowSteps = WORKFLOW_KEYS.map((key) => ({
    key,
    label: t(`brief:clientPortal.workflow.${key}.label`),
    desc: t(`brief:clientPortal.workflow.${key}.desc`),
  }));

  const [clientPhoneInput, setClientPhoneInput] = useState('');
  const [authenticatedPhone, setAuthenticatedPhone] = useState<string | null>(() => {
    return localStorage.getItem('hadara_client_phone') || null;
  });
  const [clientToken, setClientToken] = useState<string | null>(() => {
    return localStorage.getItem('hadara_client_token') || null;
  });
  const [clientBriefs, setClientBriefs] = useState<BriefData[]>([]);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [selectedBriefId, setSelectedBriefId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [isSubmittingRevision, setIsSubmittingRevision] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  const activeBrief = clientBriefs.find(b => b.id === selectedBriefId) || clientBriefs[0];

  // Fetch client briefs from backend using token (server-side filtering)
  const fetchClientBriefs = async (token: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/briefs/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const items: BriefData[] = Array.isArray(data) ? data : (data.results || []);
        setClientBriefs(items);
        if (items.length > 0) setSelectedBriefId(items[0].id);
      }
    } catch {
      console.warn('Impossible de charger les projets depuis le serveur.');
    }
  };

  // Auto-load briefs if token is already stored
  useEffect(() => {
    if (clientToken) {
      fetchClientBriefs(clientToken);
    }
  }, [clientToken]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const phone = clientPhoneInput.trim();
    if (!phone) return;
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/client/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsapp: phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || t('brief:clientPortal.login.notFoundError'));
        setIsLoggingIn(false);
        return;
      }
      const token = data.token as string;
      localStorage.setItem('hadara_client_phone', phone);
      localStorage.setItem('hadara_client_token', token);
      setAuthenticatedPhone(phone);
      setClientToken(token);
      await fetchClientBriefs(token);
    } catch {
      setLoginError(t('brief:clientPortal.login.networkError'));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('hadara_client_phone');
    localStorage.removeItem('hadara_client_token');
    setAuthenticatedPhone(null);
    setClientToken(null);
    setClientBriefs([]);
    setSelectedBriefId(null);
  };

  const handleApproveVersion = async (versionId: string) => {
    if (!activeBrief) return;
    const updatedVersions = (activeBrief.deliverableVersions || []).map(v => 
      v.id === versionId ? { ...v, status: 'approved' as const } : v
    );

    const updatedBrief: BriefData = {
      ...activeBrief,
      status: 'termine',
      deliverableVersions: updatedVersions,
      activityLog: [
        {
          id: `log-${Date.now()}`,
          timestamp: formatDate(new Date()),
          user: activeBrief.clientName,
          userRole: 'client',
          action: t('brief:clientPortal.logs.versionApproved')
        },
        ...(activeBrief.activityLog || [])
      ]
    };

    setClientBriefs(prev => prev.map(b => b.id === updatedBrief.id ? updatedBrief : b));
    await onUpdateBriefEnriched(updatedBrief);
    if (clientToken) await fetchClientBriefs(clientToken);
    alert(t('brief:clientPortal.alerts.versionApproved'));
  };

  const handleRequestRevision = async (versionId: string) => {
    if (!activeBrief || !revisionNote.trim()) return;
    setIsSubmittingRevision(true);
    try {
      const updatedVersions = (activeBrief.deliverableVersions || []).map(v => 
        v.id === versionId ? { ...v, status: 'rejected' as const, notes: revisionNote } : v
      );

      const nowStr = formatDate(new Date());
      const updatedBrief: BriefData = {
        ...activeBrief,
        status: 'en_creation',
        deliverableVersions: updatedVersions,
        comments: [
          ...(activeBrief.comments || []),
          {
            id: `comm-${Date.now()}`,
            author: activeBrief.clientName,
            authorRole: 'client',
            text: t('brief:clientPortal.logs.revisionComment', { note: revisionNote }),
            createdAt: nowStr
          }
        ],
        activityLog: [
          {
            id: `log-${Date.now()}`,
            timestamp: nowStr,
            user: activeBrief.clientName,
            userRole: 'client',
            action: t('brief:clientPortal.logs.revisionLog', { note: revisionNote })
          },
          ...(activeBrief.activityLog || [])
        ]
      };

      setClientBriefs(prev => prev.map(b => b.id === updatedBrief.id ? updatedBrief : b));
      await onUpdateBriefEnriched(updatedBrief);
      if (clientToken) await fetchClientBriefs(clientToken);
      setRevisionNote('');
      alert(t('brief:clientPortal.alerts.revisionSent'));
    } finally {
      setIsSubmittingRevision(false);
    }
  };

  const handleAcceptQuote = async () => {
    if (!activeBrief) return;
    const updatedBrief: BriefData = {
      ...activeBrief,
      status: 'acompte_recu',
      activityLog: [
        {
          id: `log-${Date.now()}`,
          timestamp: formatDate(new Date()),
          user: activeBrief.clientName,
          userRole: 'client',
          action: t('brief:clientPortal.logs.quoteAccepted')
        },
        ...(activeBrief.activityLog || [])
      ]
    };
    setClientBriefs(prev => prev.map(b => b.id === updatedBrief.id ? updatedBrief : b));
    await onUpdateBriefEnriched(updatedBrief);
    if (clientToken) await fetchClientBriefs(clientToken);
    alert(t('brief:clientPortal.alerts.quoteAccepted'));
  };

  const getStepIndex = (status: string) => {
    const idx = workflowSteps.findIndex(s => s.key === status);
    return idx >= 0 ? idx : 0;
  };

  if (!authenticatedPhone) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 selection:bg-amber-400 selection:text-slate-950">
        <div className="bg-slate-900/90 backdrop-blur-2xl border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-6 text-center relative overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-amber-400/5 rounded-full blur-3xl pointer-events-none" />
          
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400/20 to-amber-500/10 border border-amber-400/30 flex items-center justify-center mx-auto text-amber-400 shadow-xl">
            <User className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <span className="px-3 py-1 rounded-full bg-amber-400/10 text-amber-400 text-[10px] font-bold uppercase tracking-widest border border-amber-400/30">
              {t('brief:clientPortal.login.badge')}
            </span>
            <h2 className="text-2xl font-serif font-bold text-slate-100 pt-2">{t('brief:clientPortal.login.title')}</h2>
            <p className="text-xs text-slate-400">{t('brief:clientPortal.login.subtitle')}</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 pt-2">
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-500 absolute left-4 top-4" />
              <input
                type="text"
                placeholder={t('brief:clientPortal.login.phonePlaceholder')}
                value={clientPhoneInput}
                onChange={(e) => setClientPhoneInput(e.target.value)}
                className="w-full bg-slate-950/50 border border-slate-800 text-slate-200 rounded-xl pl-11 pr-4 py-3 text-sm focus:outline-none focus:border-amber-400/50 focus:ring-1 focus:ring-amber-400/50 transition-all placeholder:text-slate-600"
                required
                disabled={isLoggingIn}
              />
            </div>
            {loginError && (
              <p className="text-red-400 text-xs text-left px-1">{loginError}</p>
            )}
            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full bg-amber-400 hover:bg-amber-500 text-slate-950 font-bold text-sm py-3 px-4 rounded-xl transition-all shadow-[0_0_20px_rgba(251,191,36,0.2)] hover:shadow-[0_0_30px_rgba(251,191,36,0.4)] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoggingIn ? t('brief:clientPortal.login.loggingIn') : t('brief:clientPortal.login.submit')}
            </button>
          </form>

          {onClosePortal && (
            <button onClick={onClosePortal} className="text-xs text-slate-500 hover:text-slate-300 transition-colors pt-2 block mx-auto">
              {t('brief:clientPortal.login.backToSite')}
            </button>
          )}

          <div className="pt-4 border-t border-slate-800 space-y-2">
            <p className="text-[11px] text-slate-400">{t('brief:clientPortal.login.printShortcutTitle')}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/suivi"
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold transition-colors"
              >
                {t('brief:clientPortal.login.printTrackingLink')}
              </Link>
              <Link
                to="/print/dakar-plateau"
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                {t('brief:clientPortal.login.printOrderLink')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const currentStepIdx = activeBrief ? getStepIndex(activeBrief.status) : 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-8 max-w-7xl mx-auto space-y-8 font-sans">
      
      {/* Top Bar Header */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-2xl">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-bold uppercase tracking-wider border border-emerald-500/30">
              {t('brief:clientPortal.header.badge')}
            </span>
            <span className="text-xs font-mono text-slate-400">{t('brief:clientPortal.header.region')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-slate-100">
            {t('brief:clientPortal.header.title')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href={`https://wa.me/221776232741?text=${encodeURIComponent(t('brief:clientPortal.header.whatsappGreeting', { id: activeBrief?.id || '' }))}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-emerald-950 border border-emerald-800 text-emerald-300 hover:bg-emerald-900 transition-all text-xs font-bold flex items-center space-x-2"
          >
            <MessageSquare className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">{t('brief:clientPortal.header.whatsappStudio')}</span>
          </a>

          <button
            onClick={handleLogout}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
          >
            {t('brief:clientPortal.header.logout', { phone: authenticatedPhone })}
          </button>
        </div>
      </div>

      {clientBriefs.length === 0 ? (
        <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4 shadow-xl">
          <AlertCircle className="w-12 h-12 text-amber-400 mx-auto" />
          <h3 className="text-xl font-serif font-bold">{t('brief:clientPortal.empty.title')}</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {t('brief:clientPortal.empty.description', { phone: authenticatedPhone })}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          
          {/* Left Column: Orders List */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-serif font-bold uppercase tracking-wider text-slate-400">
                {t('brief:clientPortal.ordersList.title', { count: clientBriefs.length })}
              </h3>
            </div>

            <div className="space-y-3">
              {clientBriefs.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setSelectedBriefId(b.id)}
                  className={`w-full p-4 rounded-2xl border text-left transition-all ${
                    activeBrief?.id === b.id
                      ? 'bg-slate-900 border-amber-400 shadow-xl scale-[1.02]'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                    <span className="font-bold text-amber-400">{b.id}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                      b.status === 'termine' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-400/10 text-amber-300 border border-amber-400/30'
                    }`}>
                      {b.status === 'termine' ? t('brief:clientPortal.ordersList.deliveredBadge') : t(`brief:clientPortal.workflow.${b.status}.label`, { defaultValue: b.status })}
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-100 text-sm line-clamp-1">"{b.mainTitle}"</h4>
                  <p className="text-[11px] text-slate-400 mt-1 capitalize font-mono">
                    {t(`brief:constants.projectTypes.${b.projectType}.label`, { defaultValue: b.projectType })} • {formatDate(b.createdAt) || b.createdAt}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Right Column: Active Order Main View */}
          {activeBrief && (
            <div className="lg:col-span-2 space-y-6">
              
              {/* Order Card Summary */}
              <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6 shadow-2xl relative overflow-hidden">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                  <div className="space-y-1">
                    <span className="px-3 py-1 rounded-lg bg-amber-400/10 text-amber-400 font-mono text-xs font-bold border border-amber-400/30">
                      {t('brief:clientPortal.orderDetail.idLabel', { id: activeBrief.id })}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-100 mt-1">
                      "{activeBrief.mainTitle}"
                    </h2>
                  </div>

                  <div className="text-left sm:text-right shrink-0 flex flex-col sm:items-end gap-2">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">{t('brief:clientPortal.orderDetail.officialQuoteLabel')}</p>
                      <p className="text-xl font-black font-mono text-emerald-400">
                        {activeBrief.quotedPriceFCFA ? formatCurrency(activeBrief.quotedPriceFCFA) : t('brief:clientPortal.orderDetail.quotePending')}
                      </p>
                    </div>
                    {activeBrief.id && (
                      <a
                        href={`/api/briefs/${activeBrief.id}/download_pdf/`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/30 text-xs font-bold transition-colors w-fit"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{t('brief:clientPortal.orderDetail.downloadQuotePdf')}</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Workflow Timeline Tracker */}
                <div className="p-4 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
                  <h3 className="text-sm font-serif font-bold text-slate-200 uppercase tracking-wider">{t('brief:clientPortal.orderDetail.progressTitle')}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
                    {workflowSteps.map((step, idx) => {
                      const isPast = idx < currentStepIdx;
                      const isCurrent = idx === currentStepIdx;
                      return (
                        <div
                          key={step.key}
                          className={`p-3 rounded-2xl border text-center space-y-1 transition-all ${
                            isCurrent
                              ? 'bg-amber-400/15 border-amber-400 shadow-lg text-amber-300'
                              : isPast
                              ? 'bg-emerald-950/40 border-emerald-800/80 text-emerald-400'
                              : 'bg-slate-950/50 border-slate-800 text-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-center">
                            {isPast || isCurrent ? (
                              <CheckCircle2 className={`w-4 h-4 ${isCurrent ? 'text-amber-400 animate-pulse' : 'text-emerald-400'}`} />
                            ) : (
                              <Clock className="w-4 h-4 text-slate-600" />
                            )}
                          </div>
                          <p className="text-[10px] font-bold uppercase tracking-tight line-clamp-1">{step.label}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Quote Decision Banner when status is devis_envoye */}
                {activeBrief.status === 'devis_envoye' && (
                  <div className="p-6 rounded-3xl bg-gradient-to-r from-amber-500/20 via-slate-900 to-slate-950 border-2 border-amber-400/60 shadow-2xl space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <span className="px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-bold uppercase tracking-wider border border-amber-400/30">
                          {t('brief:clientPortal.orderDetail.quoteBanner.badge')}
                        </span>
                        <h3 className="text-lg font-serif font-bold text-slate-100">
                          {t('brief:clientPortal.orderDetail.quoteBanner.title', {
                            projectType: t(`brief:constants.projectTypes.${activeBrief.projectType}.label`, { defaultValue: activeBrief.projectType }),
                          })}
                        </h3>
                      </div>
                      <div className="text-right font-mono">
                        <span className="text-2xl font-black text-amber-300">
                          {formatCurrency(activeBrief.quotedPriceFCFA || 50000)}
                        </span>
                        <span className="text-[10px] text-slate-400 block font-sans">
                          {t('brief:clientPortal.orderDetail.quoteBanner.depositLabel', {
                            amount: formatCurrency(activeBrief.quotedPriceFCFA ? Math.round(activeBrief.quotedPriceFCFA * 0.5) : 25000),
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        onClick={handleAcceptQuote}
                        className="px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-400/20 flex items-center space-x-2 transition-all"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t('brief:clientPortal.orderDetail.quoteBanner.acceptBtn')}</span>
                      </button>
                      <button
                        onClick={() => {
                          const note = prompt(t('brief:clientPortal.orderDetail.quoteBanner.adjustPrompt'));
                          if (note) setRevisionNote(note);
                        }}
                        className="px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center space-x-2"
                      >
                        <span>{t('brief:clientPortal.orderDetail.quoteBanner.adjustBtn')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Specifications Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{t('brief:clientPortal.orderDetail.specs.type')}</span>
                    <span className="font-bold text-slate-200 capitalize">{activeBrief.projectType}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{t('brief:clientPortal.orderDetail.specs.format')}</span>
                    <span className="font-bold text-slate-200">{activeBrief.technicalFormat}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{t('brief:clientPortal.orderDetail.specs.delivery')}</span>
                    <span className="font-bold text-amber-400 font-mono">
                      {(activeBrief.desiredDeliveryDate && (formatDate(activeBrief.desiredDeliveryDate, { year: 'numeric', month: 'short', day: 'numeric' }) || activeBrief.desiredDeliveryDate)) || t('brief:clientPortal.orderDetail.specs.toBeAgreed')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{t('brief:clientPortal.orderDetail.specs.usage')}</span>
                    <span className="font-bold text-slate-200 capitalize">{activeBrief.usageType}</span>
                  </div>
                </div>
              </div>

              {/* Deliverable Versions & Image Preview Section */}
              {(() => {
                const versions = activeBrief.deliverableVersions || [];

                return (
                  <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5 shadow-2xl">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-serif font-bold text-slate-100 flex items-center gap-2">
                        <Layers className="w-5 h-5 text-amber-400" /> {t('brief:clientPortal.deliverables.title')}
                      </h3>
                      <span className="text-xs text-slate-400 font-mono">
                        {t('brief:clientPortal.deliverables.count', { count: versions.length })}
                      </span>
                    </div>

                    <div className="space-y-4">
                      {versions.length === 0 ? (
                        <div className="p-8 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-2">
                          <Sparkles className="w-8 h-8 text-amber-400/60 mx-auto" />
                          <p className="text-xs text-slate-400 font-medium">
                            {t('brief:clientPortal.deliverables.empty')}
                          </p>
                        </div>
                      ) : (
                        versions.map((ver) => {
                          const isImg = isImageUrl(ver.fileUrl);
                          return (
                            <div key={ver.id} className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4 shadow-md">
                              <div className="flex items-center justify-between">
                                <div className="space-y-0.5">
                                  <span className="font-bold text-amber-400 text-sm block">{t('brief:clientPortal.deliverables.versionTitle', { num: ver.versionNumber })}</span>
                                  <span className="text-xs font-semibold text-slate-200 block">{ver.title}</span>
                                  <span className="text-[10px] text-slate-500 font-mono">{t('brief:clientPortal.deliverables.publishedOn', { date: formatDate(ver.createdAt) || ver.createdAt })}</span>
                                </div>

                                <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase ${
                                  ver.status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                    : 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                                }`}>
                                  {ver.status === 'approved' ? t('brief:clientPortal.deliverables.statusApproved') : t('brief:clientPortal.deliverables.statusPending')}
                                </span>
                              </div>

                              {/* Image Thumbnail Preview & Lightbox Button */}
                              {isImg && (
                                <div className="relative rounded-2xl overflow-hidden border border-slate-800 group bg-slate-900 max-h-72 flex items-center justify-center">
                                  <img
                                    src={ver.previewUrl || ver.fileUrl}
                                    alt={ver.title}
                                    className="w-full h-full object-contain max-h-72 transition-transform duration-300 group-hover:scale-105"
                                  />
                                  <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                                    <button
                                      onClick={() => setPreviewImage({ url: ver.previewUrl || ver.fileUrl, title: ver.title })}
                                      className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs flex items-center space-x-1.5 shadow-lg"
                                    >
                                      <ZoomIn className="w-4 h-4" />
                                      <span>{t('brief:clientPortal.deliverables.zoomPreview')}</span>
                                    </button>
                                    {ver.status === 'approved' && (
                                      <a
                                        href={ver.originalFileUrl || ver.fileUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        download
                                        className="px-4 py-2 rounded-xl bg-emerald-600 text-slate-950 font-extrabold text-xs flex items-center space-x-1.5 shadow-lg"
                                      >
                                        <Download className="w-4 h-4" />
                                        <span>{t('brief:clientPortal.deliverables.downloadHd')}</span>
                                      </a>
                                    )}
                                  </div>
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-3 pt-1">
                                {isImg && (
                                  <button
                                    onClick={() => setPreviewImage({ url: ver.fileUrl, title: ver.title })}
                                    className="px-4 py-2.5 rounded-xl bg-amber-400/10 border border-amber-400/30 text-amber-300 hover:bg-amber-400/20 text-xs font-bold flex items-center space-x-1.5"
                                  >
                                    <ZoomIn className="w-4 h-4" />
                                    <span>{t('brief:clientPortal.deliverables.zoomBtn')}</span>
                                  </button>
                                )}

                                {ver.status !== 'approved' ? (
                                  <button
                                    onClick={() => handleApproveVersion(ver.id)}
                                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-lg transition-all"
                                  >
                                    {t('brief:clientPortal.deliverables.approveBtn')}
                                  </button>
                                ) : (
                                  <div className="px-4 py-2 rounded-xl bg-emerald-950 border border-emerald-800 text-emerald-400 text-xs font-bold flex items-center gap-2">
                                    <Check className="w-4 h-4" /> {t('brief:clientPortal.deliverables.unlockedBadge')}
                                  </div>
                                )}
                              </div>

                              {ver.status !== 'approved' && (
                                <div className="pt-3 border-t border-slate-800 space-y-2">
                                  <label className="text-[11px] font-bold text-slate-400">{t('brief:clientPortal.deliverables.revisionLabel')}</label>
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      placeholder={t('brief:clientPortal.deliverables.revisionPlaceholder')}
                                      value={revisionNote}
                                      onChange={(e) => setRevisionNote(e.target.value)}
                                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                                    />
                                    <button
                                      onClick={() => handleRequestRevision(ver.id)}
                                      disabled={isSubmittingRevision}
                                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-xs shrink-0 flex items-center space-x-1"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      <span>{t('brief:clientPortal.deliverables.sendRevision')}</span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Financial Summary & Payment Instructions */}
              {activeBrief.quotedPriceFCFA && (
                <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-2xl">
                  <h3 className="text-base font-serif font-bold text-slate-100 flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-emerald-400" /> {t('brief:clientPortal.payment.title')}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">{t('brief:clientPortal.payment.totalAmount')}</span>
                      <span className="text-lg font-black font-mono text-slate-100">{formatCurrency(activeBrief.quotedPriceFCFA)}</span>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-amber-400 uppercase font-bold block">{t('brief:clientPortal.payment.deposit50')}</span>
                      <span className="text-lg font-black font-mono text-amber-300">{formatCurrency(Math.round(activeBrief.quotedPriceFCFA * 0.5))}</span>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-emerald-400 uppercase font-bold block">{t('brief:clientPortal.payment.remainingBalance')}</span>
                      <span className="text-lg font-black font-mono text-emerald-300">{formatCurrency(Math.round(activeBrief.quotedPriceFCFA * 0.5))}</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-950/80 border border-emerald-900/40 text-xs space-y-2">
                    <p className="font-bold text-emerald-400">{t('brief:clientPortal.payment.methodsTitle')}</p>
                    <div className="flex flex-col gap-2 text-slate-300">
                      <span>{t('brief:clientPortal.payment.waveOm')} <strong className="font-mono text-emerald-300">+221 77 623 27 41</strong></span>
                      <span>{t('brief:clientPortal.payment.waveOnly')} <strong className="font-mono text-emerald-300">+221 76 375 63 63</strong></span>
                    </div>
                  </div>
                </div>
              )}

              {/* CSAT Rating & Feedback Prompt for Completed Projects */}
              {activeBrief.status === 'termine' && (
                <div className="p-6 rounded-3xl bg-gradient-to-r from-amber-500/10 via-emerald-950/20 to-slate-900 border border-amber-500/30 space-y-4 shadow-2xl">
                  <div className="flex items-center space-x-2">
                    <span className="text-xl">⭐</span>
                    <h3 className="text-base font-serif font-bold text-amber-300">{t('brief:clientPortal.csat.title')}</h3>
                  </div>

                  <p className="text-xs text-slate-300">
                    {t('brief:clientPortal.csat.subtitle')}
                  </p>

                  <div className="space-y-3 pt-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        {t('brief:clientPortal.csat.ratingLabel')}
                      </label>
                      <div className="flex items-center space-x-1 overflow-x-auto pb-1">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => (
                          <button
                            key={score}
                            onClick={() => alert(t('brief:clientPortal.csat.ratingAlert', { score }))}
                            className="w-8 h-8 rounded-xl bg-slate-950 hover:bg-amber-400 hover:text-slate-950 border border-slate-800 text-xs font-bold font-mono text-slate-200 transition-colors shrink-0"
                          >
                            {score}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <input
                        type="text"
                        placeholder={t('brief:clientPortal.csat.likedPlaceholder')}
                        className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder={t('brief:clientPortal.csat.improvePlaceholder')}
                        className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <button
                      onClick={() => alert(t('brief:clientPortal.csat.submitAlert'))}
                      className="px-5 py-2.5 rounded-xl font-bold text-slate-950 text-xs bg-amber-400 hover:bg-amber-300 shadow-md transition-all"
                    >
                      {t('brief:clientPortal.csat.submitBtn')}
                    </button>
                  </div>
                </div>
              )}

            </div>
          )}

        </div>
      )}

      {/* High Resolution Image Lightbox Modal */}
      {previewImage && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-4">
          <div className="w-full max-w-5xl flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-100 truncate">{previewImage.title}</h3>
            <button
              onClick={() => setPreviewImage(null)}
              className="p-2 rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="relative max-w-4xl max-h-[80vh] overflow-auto rounded-2xl border border-slate-800 flex items-center justify-center">
            <img src={previewImage.url} alt={previewImage.title} className="max-w-full max-h-[80vh] object-contain rounded-xl" />
          </div>

          <div className="mt-4 flex items-center gap-4">
            <a
              href={previewImage.url}
              target="_blank"
              rel="noreferrer"
              download
              className="px-6 py-3 rounded-2xl bg-amber-400 text-slate-950 font-black text-xs shadow-xl flex items-center space-x-2"
            >
              <Download className="w-4 h-4" />
              <span>{t('brief:clientPortal.deliverables.downloadHdImage')}</span>
            </a>
          </div>
        </div>
      )}

    </div>
  );
};
