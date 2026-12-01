import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  KeyRound,
  Layers,
  MapPin,
  Package,
  Phone,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  User,
  X,
  XCircle,
} from 'lucide-react';
import API_BASE from '../../config';
import { formatCurrency, formatDate, getLanguageHeaders } from '../../i18n';
import { LanguageSwitcher } from '../LanguageSwitcher';

export type PrintOrderStatus =
  | 'new'
  | 'to_verify'
  | 'awaiting_quote'
  | 'quote_sent'
  | 'awaiting_validation'
  | 'awaiting_payment'
  | 'validated'
  | 'in_production'
  | 'quality_check'
  | 'completed'
  | 'ready_for_pickup'
  | 'delivered'
  | 'cancelled';

export type PrintQuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected';

export interface PublicBranchInfo {
  name: string;
  slug: string;
  phone: string;
  address?: string;
}

export interface PublicShopInfo {
  name: string;
  phone?: string;
  currency: string;
}

export interface PublicOrderItem {
  id: number | string;
  document_type: string;
  format_name: string;
  color_mode: string;
  sides: string;
  paper_type: string;
  finishing_options?: string[];
  quantity: number;
  unit_price?: string | number;
  line_total?: string | number;
}

export interface PublicOrderFile {
  id: number | string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  sha256?: string;
  uploaded_at: string;
}

export interface PublicStatusHistoryEntry {
  id: number | string;
  from_status?: string;
  from_status_display?: string;
  to_status: string;
  to_status_display?: string;
  note?: string;
  changed_by_username?: string | null;
  created_at: string;
}

export interface PublicQuoteItem {
  id: number | string;
  designation: string;
  quantity: number;
  unit_price: string | number;
  line_total: string | number;
}

export interface PublicPrintQuote {
  id: number | string;
  reference: string;
  status: PrintQuoteStatus;
  status_display?: string;
  valid_until: string | null;
  discount_amount: string | number;
  extra_fees: string | number;
  total_amount: string | number;
  notes?: string;
  items: PublicQuoteItem[];
  created_at: string;
  updated_at: string;
}

export interface PublicOrderTrackingData {
  reference: string;
  status: PrintOrderStatus;
  status_display: string;
  customer_name: string;
  instructions?: string;
  total_amount: string | number;
  currency: string;
  branch: PublicBranchInfo;
  shop?: PublicShopInfo;
  items: PublicOrderItem[];
  files: PublicOrderFile[];
  status_history: PublicStatusHistoryEntry[];
  latest_quote: PublicPrintQuote | null;
  created_at: string;
  updated_at: string;
}

const ORDER_STATUS_STYLES: Record<string, string> = {
  new: 'bg-[#335A79]/15 text-[#172B3A] border-[#335A79]/30',
  to_verify: 'bg-amber-50 text-amber-900 border-amber-200',
  awaiting_quote: 'bg-amber-50 text-amber-900 border-amber-200',
  quote_sent: 'bg-[#C8A44D]/20 text-[#172B3A] border-[#C8A44D]/50',
  awaiting_validation: 'bg-[#C8A44D]/20 text-[#172B3A] border-[#C8A44D]/50',
  awaiting_payment: 'bg-orange-50 text-orange-900 border-orange-200',
  validated: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  in_production: 'bg-[#335A79] text-white border-[#335A79]',
  quality_check: 'bg-indigo-50 text-indigo-900 border-indigo-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  ready_for_pickup: 'bg-emerald-600 text-white border-emerald-700',
  delivered: 'bg-[#172B3A] text-white border-[#172B3A]',
  cancelled: 'bg-red-50 text-red-800 border-red-200',
};

const QUOTE_STATUS_STYLES: Record<PrintQuoteStatus, string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  sent: 'bg-[#C8A44D]/20 text-[#172B3A] border-[#C8A44D]/50',
  accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-red-50 text-red-800 border-red-200',
};

function toNumber(val: string | number | undefined | null): number {
  if (val === undefined || val === null || val === '') return 0;
  const parsed = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(parsed) ? parsed : 0;
}

export const OrderTrackingPage: React.FC = () => {
  const { reference: paramReference } = useParams<{ reference?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const { t, i18n } = useTranslation('graphisteprint');
  const { t: tCommon } = useTranslation('common');

  const urlToken = searchParams.get('token') || '';
  const activeReference = (paramReference || '').trim();
  const activeToken = urlToken.trim();

  const [formReference, setFormReference] = useState(activeReference);
  const [formToken, setFormToken] = useState(activeToken);

  const [order, setOrder] = useState<PublicOrderTrackingData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [quoteActionLoading, setQuoteActionLoading] = useState<'accept' | 'reject' | null>(null);
  const [quoteFeedback, setQuoteFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const isRtl = i18n.language === 'ar';

  useEffect(() => {
    setFormReference(activeReference);
  }, [activeReference]);

  useEffect(() => {
    setFormToken(activeToken);
  }, [activeToken]);

  const fetchOrder = useCallback(async () => {
    if (!activeReference || !activeToken) {
      setOrder(null);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const url = `${API_BASE}/api/printshops/public/orders/${encodeURIComponent(
        activeReference
      )}/?token=${encodeURIComponent(activeToken)}`;

      const res = await fetch(url, {
        method: 'GET',
        headers: {
          ...getLanguageHeaders(),
        },
      });

      if (!res.ok) {
        let detailMessage = '';
        try {
          const payload = await res.json();
          if (payload && typeof payload.detail === 'string') {
            detailMessage = payload.detail;
          }
        } catch {
          // ignore JSON parse error
        }

        if (res.status === 404) {
          setError(detailMessage || t('tracking.errors.notFound'));
        } else {
          setError(detailMessage || tCommon('errors.generic'));
        }
        setOrder(null);
        return;
      }

      const data: PublicOrderTrackingData = await res.json();
      setOrder(data);
    } catch {
      setError(tCommon('errors.network'));
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [activeReference, activeToken, t, tCommon]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRef = formReference.trim();
    const cleanToken = formToken.trim();
    if (!cleanRef || !cleanToken) return;

    setQuoteFeedback(null);
    if (activeReference === cleanRef) {
      setSearchParams({ token: cleanToken });
    } else {
      navigate(`/suivi/${encodeURIComponent(cleanRef)}?token=${encodeURIComponent(cleanToken)}`);
    }
  };

  const handleQuoteResponse = async (action: 'accept' | 'reject') => {
    if (!order || !activeReference || !activeToken || quoteActionLoading) return;

    setQuoteActionLoading(action);
    setQuoteFeedback(null);

    try {
      const url = `${API_BASE}/api/printshops/public/orders/${encodeURIComponent(
        activeReference
      )}/quote-response/`;

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getLanguageHeaders(),
        },
        body: JSON.stringify({
          token: activeToken,
          action,
        }),
      });

      if (!res.ok) {
        let detailMessage = '';
        try {
          const payload = await res.json();
          if (payload && typeof payload.detail === 'string') {
            detailMessage = payload.detail;
          }
        } catch {
          // ignore JSON parse error
        }
        setQuoteFeedback({
          type: 'error',
          message: detailMessage || t('tracking.quote.responseError'),
        });
        return;
      }

      setQuoteFeedback({
        type: 'success',
        message:
          action === 'accept'
            ? t('tracking.quote.acceptedSuccess')
            : t('tracking.quote.rejectedSuccess'),
      });

      await fetchOrder();
    } catch {
      setQuoteFeedback({
        type: 'error',
        message: tCommon('errors.network'),
      });
    } finally {
      setQuoteActionLoading(null);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (!Number.isFinite(bytes) || bytes < 0) return t('tracking.files.sizeBytes', { size: 0 });
    if (bytes < 1024) return t('tracking.files.sizeBytes', { size: bytes });
    if (bytes < 1024 * 1024) {
      return t('tracking.files.sizeKb', { size: (bytes / 1024).toFixed(1) });
    }
    return t('tracking.files.sizeMb', { size: (bytes / (1024 * 1024)).toFixed(2) });
  };

  const getOrderStatusLabel = (statusKey: string, fallback?: string): string =>
    t(`shared.statuses.${statusKey}`, { defaultValue: fallback || statusKey });

  const getQuoteStatusLabel = (statusKey: PrintQuoteStatus, fallback?: string): string =>
    t(`shared.quoteStatuses.${statusKey}`, { defaultValue: fallback || statusKey });

  const showLookupForm = !activeReference || !activeToken;
  const currency = order?.currency || order?.shop?.currency || 'XOF';
  const latestQuote = order?.latest_quote || null;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#F6F4EE] text-[#18232E] flex flex-col"
    >
      {/* Header */}
      <header className="bg-[#172B3A] text-white border-b border-[#335A79]/40 sticky top-0 z-20 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#C8A44D]/15 border border-[#C8A44D]/40 flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5 text-[#C8A44D]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#C8A44D] truncate">
                {order?.shop?.name || t('shared.brandName')}
              </p>
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                {t('tracking.header.title')}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!showLookupForm && (
              <button
                type="button"
                onClick={fetchOrder}
                disabled={loading}
                aria-label={tCommon('actions.refresh')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{tCommon('actions.refresh')}</span>
              </button>
            )}
            <LanguageSwitcher className="border-white/20 bg-white/5 text-white hover:bg-white/10" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {/* Missing reference or token lookup form */}
        {showLookupForm && (
          <section className="max-w-lg mx-auto bg-white rounded-2xl border border-[#335A79]/20 shadow-sm p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-[#172B3A] text-[#C8A44D] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#172B3A]">
                  {t('tracking.lookup.title')}
                </h2>
                <p className="text-sm text-[#335A79]">
                  {t('tracking.lookup.subtitle')}
                </p>
              </div>
            </div>

            <form onSubmit={handleLookupSubmit} className="space-y-4 mt-6">
              <div>
                <label
                  htmlFor="tracking-reference"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#172B3A] mb-1.5"
                >
                  {t('tracking.lookup.referenceLabel')}
                </label>
                <input
                  id="tracking-reference"
                  type="text"
                  required
                  value={formReference}
                  onChange={(e) => setFormReference(e.target.value)}
                  placeholder={t('tracking.lookup.referencePlaceholder')}
                  className="w-full rounded-xl border border-[#335A79]/30 bg-[#F6F4EE]/50 px-3.5 py-2.5 text-sm text-[#18232E] placeholder:text-[#335A79]/60 focus:border-[#335A79] focus:outline-none focus:ring-2 focus:ring-[#335A79]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="tracking-token"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#172B3A] mb-1.5"
                >
                  {t('tracking.lookup.tokenLabel')}
                </label>
                <input
                  id="tracking-token"
                  type="text"
                  required
                  value={formToken}
                  onChange={(e) => setFormToken(e.target.value)}
                  placeholder={t('tracking.lookup.tokenPlaceholder')}
                  className="w-full rounded-xl border border-[#335A79]/30 bg-[#F6F4EE]/50 px-3.5 py-2.5 text-sm text-[#18232E] placeholder:text-[#335A79]/60 focus:border-[#335A79] focus:outline-none focus:ring-2 focus:ring-[#335A79]/20"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white font-semibold text-sm px-4 py-3 transition cursor-pointer"
              >
                <Search className="w-4 h-4 text-[#C8A44D]" />
                {t('tracking.lookup.submit')}
              </button>
            </form>
          </section>
        )}

        {/* Loading state */}
        {!showLookupForm && loading && !order && (
          <div className="bg-white rounded-2xl border border-[#335A79]/20 p-10 text-center space-y-3">
            <RefreshCw className="w-8 h-8 text-[#335A79] animate-spin mx-auto" />
            <p className="text-sm font-medium text-[#335A79]">{tCommon('actions.loading')}</p>
          </div>
        )}

        {/* Error state */}
        {!showLookupForm && !loading && error && (
          <div className="max-w-lg mx-auto bg-white rounded-2xl border border-red-200 p-6 sm:p-8 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#172B3A]">
                {t('tracking.errors.title')}
              </h2>
              <p className="text-sm text-red-700">{error}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={fetchOrder}
                className="inline-flex items-center gap-2 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white text-sm font-semibold px-4 py-2.5 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {tCommon('actions.refresh')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/suivi')}
                className="inline-flex items-center gap-2 rounded-xl border border-[#335A79]/30 text-[#172B3A] hover:bg-[#F6F4EE] text-sm font-semibold px-4 py-2.5 transition cursor-pointer"
              >
                <Search className="w-4 h-4" />
                {t('tracking.lookup.changeOrder')}
              </button>
            </div>
          </div>
        )}

        {/* Order Details */}
        {order && (
          <>
            {/* Order Summary Banner */}
            <section className="bg-white rounded-2xl border border-[#335A79]/20 shadow-sm overflow-hidden">
              <div className="bg-[#172B3A] text-white px-5 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#C8A44D]">
                    {t('tracking.order.referenceLabel')}
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                      {order.reference}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                        ORDER_STATUS_STYLES[order.status] ||
                        'bg-[#335A79]/15 text-[#172B3A] border-[#335A79]/30'
                      }`}
                    >
                      {getOrderStatusLabel(order.status, order.status_display)}
                    </span>
                  </div>
                </div>

                {toNumber(order.total_amount) > 0 && (
                  <div className="sm:text-end bg-white/10 rounded-xl px-4 py-2.5 border border-white/15">
                    <p className="text-[11px] uppercase tracking-wider text-[#C8A44D] font-semibold">
                      {t('tracking.order.totalAmount')}
                    </p>
                    <p className="text-lg sm:text-xl font-extrabold text-white">
                      {formatCurrency(toNumber(order.total_amount), currency)}
                    </p>
                  </div>
                )}
              </div>

              <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#F6F4EE]/40">
                {/* Branch Info */}
                <div className="flex items-start gap-3 bg-white rounded-xl p-4 border border-[#335A79]/15">
                  <Building2 className="w-5 h-5 text-[#335A79] shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#335A79]">
                      {t('tracking.order.branchLabel')}
                    </p>
                    <p className="text-sm font-bold text-[#172B3A] truncate">
                      {order.branch.name}
                    </p>
                    {order.branch.phone && (
                      <a
                        href={`tel:${order.branch.phone}`}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#335A79] hover:text-[#172B3A]"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#C8A44D]" />
                        <span dir="ltr">{order.branch.phone}</span>
                      </a>
                    )}
                    {order.branch.address && (
                      <p className="flex items-start gap-1.5 text-xs text-[#18232E]/75">
                        <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#335A79]" />
                        <span>{order.branch.address}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Customer Info */}
                <div className="flex items-start gap-3 bg-white rounded-xl p-4 border border-[#335A79]/15">
                  <User className="w-5 h-5 text-[#335A79] shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#335A79]">
                      {t('tracking.order.customerLabel')}
                    </p>
                    <p className="text-sm font-bold text-[#172B3A] truncate">
                      {order.customer_name}
                    </p>
                    {order.instructions && (
                      <p className="text-xs text-[#18232E]/75 line-clamp-2">
                        {order.instructions}
                      </p>
                    )}
                  </div>
                </div>

                {/* Dates */}
                <div className="flex items-start gap-3 bg-white rounded-xl p-4 border border-[#335A79]/15">
                  <Calendar className="w-5 h-5 text-[#335A79] shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#335A79]">
                      {t('tracking.order.createdAtLabel')}
                    </p>
                    <p className="text-sm font-semibold text-[#172B3A]">
                      {formatDate(order.created_at)}
                    </p>
                    <p className="text-xs text-[#18232E]/70">
                      {t('tracking.order.updatedAtLabel')}: {formatDate(order.updated_at)}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Active Quote Card */}
            {latestQuote && (
              <section className="bg-white rounded-2xl border-2 border-[#C8A44D]/60 shadow-sm overflow-hidden">
                <div className="px-5 sm:px-6 py-4 bg-[#C8A44D]/12 border-b border-[#C8A44D]/30 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#172B3A] text-[#C8A44D] flex items-center justify-center shrink-0">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#172B3A]">
                        {t('tracking.quote.title')} — {latestQuote.reference}
                      </h3>
                      {latestQuote.valid_until && (
                        <p className="text-xs text-[#335A79] font-medium">
                          {t('tracking.quote.validUntil')}:{' '}
                          {formatDate(latestQuote.valid_until, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                      QUOTE_STATUS_STYLES[latestQuote.status] || QUOTE_STATUS_STYLES.draft
                    }`}
                  >
                    {getQuoteStatusLabel(latestQuote.status, latestQuote.status_display)}
                  </span>
                </div>

                <div className="p-5 sm:p-6 space-y-5">
                  {quoteFeedback && (
                    <div
                      role="alert"
                      className={`rounded-xl px-4 py-3 text-sm font-medium flex items-center gap-2.5 border ${
                        quoteFeedback.type === 'success'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-red-50 text-red-800 border-red-200'
                      }`}
                    >
                      {quoteFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{quoteFeedback.message}</span>
                    </div>
                  )}

                  {/* Quote Items Table */}
                  <div className="overflow-x-auto rounded-xl border border-[#335A79]/15">
                    <table className="w-full text-sm text-start">
                      <thead className="bg-[#F6F4EE] text-[#172B3A] text-xs uppercase tracking-wider">
                        <tr>
                          <th className="px-4 py-3 font-bold text-start">
                            {t('tracking.quote.columns.designation')}
                          </th>
                          <th className="px-4 py-3 font-bold text-end">
                            {t('tracking.quote.columns.quantity')}
                          </th>
                          <th className="px-4 py-3 font-bold text-end">
                            {t('tracking.quote.columns.unitPrice')}
                          </th>
                          <th className="px-4 py-3 font-bold text-end">
                            {t('tracking.quote.columns.lineTotal')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#335A79]/10">
                        {latestQuote.items.map((line) => (
                          <tr key={line.id} className="hover:bg-[#F6F4EE]/40">
                            <td className="px-4 py-3 font-medium text-[#18232E]">
                              {line.designation}
                            </td>
                            <td className="px-4 py-3 text-end tabular-nums text-[#335A79]">
                              {line.quantity}
                            </td>
                            <td className="px-4 py-3 text-end tabular-nums text-[#18232E]">
                              {formatCurrency(toNumber(line.unit_price), currency)}
                            </td>
                            <td className="px-4 py-3 text-end tabular-nums font-semibold text-[#172B3A]">
                              {formatCurrency(toNumber(line.line_total), currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Quote Totals */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
                    {latestQuote.notes ? (
                      <div className="bg-[#F6F4EE] rounded-xl p-3.5 text-xs text-[#18232E] max-w-md border border-[#335A79]/15">
                        <p className="font-bold text-[#172B3A] mb-1">
                          {t('tracking.quote.notesLabel')}
                        </p>
                        <p>{latestQuote.notes}</p>
                      </div>
                    ) : (
                      <div />
                    )}

                    <div className="w-full sm:w-72 space-y-2 bg-[#F6F4EE]/60 rounded-xl p-4 border border-[#335A79]/15">
                      {toNumber(latestQuote.discount_amount) > 0 && (
                        <div className="flex items-center justify-between text-xs text-emerald-700 font-medium">
                          <span>{t('tracking.quote.discount')}</span>
                          <span className="tabular-nums">
                            -{formatCurrency(toNumber(latestQuote.discount_amount), currency)}
                          </span>
                        </div>
                      )}
                      {toNumber(latestQuote.extra_fees) > 0 && (
                        <div className="flex items-center justify-between text-xs text-[#335A79] font-medium">
                          <span>{t('tracking.quote.extraFees')}</span>
                          <span className="tabular-nums">
                            +{formatCurrency(toNumber(latestQuote.extra_fees), currency)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-2 border-t border-[#335A79]/20 text-base font-extrabold text-[#172B3A]">
                        <span>{t('tracking.quote.total')}</span>
                        <span className="tabular-nums">
                          {formatCurrency(toNumber(latestQuote.total_amount), currency)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Accept / Reject Actions when quote status is 'sent' */}
                  {latestQuote.status === 'sent' && (
                    <div className="pt-4 border-t border-[#335A79]/15 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
                      <button
                        type="button"
                        disabled={quoteActionLoading !== null}
                        onClick={() => handleQuoteResponse('reject')}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-300 bg-white hover:bg-red-50 text-red-700 font-semibold text-sm px-5 py-2.5 transition disabled:opacity-50 cursor-pointer"
                      >
                        {quoteActionLoading === 'reject' ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <X className="w-4 h-4" />
                        )}
                        {t('tracking.quote.rejectButton')}
                      </button>

                      <button
                        type="button"
                        disabled={quoteActionLoading !== null}
                        onClick={() => handleQuoteResponse('accept')}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white font-semibold text-sm px-6 py-2.5 shadow-sm transition disabled:opacity-50 cursor-pointer"
                      >
                        {quoteActionLoading === 'accept' ? (
                          <RefreshCw className="w-4 h-4 animate-spin text-[#C8A44D]" />
                        ) : (
                          <Check className="w-4 h-4 text-[#C8A44D]" />
                        )}
                        {t('tracking.quote.acceptButton')}
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Two-column grid: Timeline + Items & Files */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Status Timeline */}
              <section className="lg:col-span-5 bg-white rounded-2xl border border-[#335A79]/20 shadow-sm p-5 sm:p-6">
                <div className="flex items-center gap-2.5 mb-5">
                  <Clock className="w-5 h-5 text-[#C8A44D]" />
                  <h3 className="text-base font-bold text-[#172B3A]">
                    {t('tracking.timeline.title')}
                  </h3>
                </div>

                {order.status_history.length === 0 ? (
                  <p className="text-sm text-[#335A79]">{t('tracking.timeline.empty')}</p>
                ) : (
                  <ol className="relative border-s-2 border-[#335A79]/25 ms-2.5 space-y-5">
                    {order.status_history.map((entry, idx) => {
                      const isLatest = idx === order.status_history.length - 1;
                      return (
                        <li key={entry.id} className="ms-5 relative">
                          <span
                            className={`absolute -start-[27px] top-1 w-3.5 h-3.5 rounded-full border-2 ${
                              isLatest
                                ? 'bg-[#C8A44D] border-[#172B3A]'
                                : 'bg-white border-[#335A79]'
                            }`}
                          />
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#172B3A]">
                                {getOrderStatusLabel(entry.to_status, entry.to_status_display)}
                              </span>
                            </div>
                            <p className="text-xs text-[#335A79]">
                              {formatDate(entry.created_at)}
                            </p>
                            {entry.note && (
                              <p className="text-xs text-[#18232E]/80 bg-[#F6F4EE] rounded-lg px-2.5 py-1.5 border border-[#335A79]/10">
                                {entry.note}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              {/* Print Items & Uploaded Files */}
              <div className="lg:col-span-7 space-y-6">
                {/* Print Items Summary */}
                <section className="bg-white rounded-2xl border border-[#335A79]/20 shadow-sm p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2.5">
                      <Package className="w-5 h-5 text-[#335A79]" />
                      <h3 className="text-base font-bold text-[#172B3A]">
                        {t('tracking.items.title')}
                      </h3>
                    </div>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F6F4EE] text-[#172B3A] border border-[#335A79]/20">
                      {order.items.length}
                    </span>
                  </div>

                  {order.items.length === 0 ? (
                    <p className="text-sm text-[#335A79]">{t('tracking.items.empty')}</p>
                  ) : (
                    <div className="space-y-3">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[#335A79]/15 bg-[#F6F4EE]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#172B3A]">
                                {item.document_type}
                              </span>
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-white border border-[#335A79]/20 text-[#335A79]">
                                {item.format_name}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#18232E]/80">
                              <span className="inline-flex items-center gap-1">
                                <Layers className="w-3.5 h-3.5 text-[#335A79]" />
                                {item.paper_type}
                              </span>
                              <span>•</span>
                              <span>{item.color_mode}</span>
                              <span>•</span>
                              <span>{item.sides}</span>
                            </div>

                            {item.finishing_options && item.finishing_options.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <Sparkles className="w-3.5 h-3.5 text-[#C8A44D]" />
                                {item.finishing_options.map((opt, idx) => (
                                  <span
                                    key={`${item.id}-fin-${idx}`}
                                    className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#C8A44D]/15 text-[#172B3A] border border-[#C8A44D]/40"
                                  >
                                    {opt}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="sm:text-end shrink-0">
                            <p className="text-xs font-semibold text-[#335A79]">
                              {t('tracking.items.quantityLabel', { count: item.quantity })}
                            </p>
                            {toNumber(item.line_total) > 0 && (
                              <p className="text-sm font-bold text-[#172B3A] tabular-nums">
                                {formatCurrency(toNumber(item.line_total), currency)}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Uploaded Files List */}
                <section className="bg-white rounded-2xl border border-[#335A79]/20 shadow-sm p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2.5">
                      <FileText className="w-5 h-5 text-[#335A79]" />
                      <h3 className="text-base font-bold text-[#172B3A]">
                        {t('tracking.files.title')}
                      </h3>
                    </div>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F6F4EE] text-[#172B3A] border border-[#335A79]/20">
                      {order.files.length}
                    </span>
                  </div>

                  {order.files.length === 0 ? (
                    <p className="text-sm text-[#335A79]">{t('tracking.files.empty')}</p>
                  ) : (
                    <ul className="divide-y divide-[#335A79]/10">
                      {order.files.map((file) => (
                        <li
                          key={file.id}
                          className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[#F6F4EE] border border-[#335A79]/15 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4 text-[#335A79]" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#172B3A] truncate">
                                {file.original_name}
                              </p>
                              <p className="text-xs text-[#335A79] truncate">
                                {file.mime_type} • {formatFileSize(file.size_bytes)}
                              </p>
                            </div>
                          </div>
                          {file.uploaded_at && (
                            <span className="text-xs text-[#18232E]/60 shrink-0 hidden sm:inline">
                              {formatDate(file.uploaded_at, {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default OrderTrackingPage;
