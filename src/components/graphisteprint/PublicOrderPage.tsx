import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Layers,
  MapPin,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import API_BASE from '../../config';
import { getLanguageHeaders } from '../../i18n';
import { LanguageSwitcher } from '../LanguageSwitcher';
import type {
  ColorMode,
  PrintOrderItemDraft,
  PrintOrderItemPayload,
  PrintSides,
  PublicBranchConfig,
  PublicOrderCreateResponse,
  UploadedFileEntry,
} from './types';

interface PublicOrderPageProps {
  slug?: string;
}

const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  (API_BASE ? `${API_BASE}/api` : '/api');

function createLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function isCustomFormatOption(value: string, localizedCustomKey: string): boolean {
  const normalized = value.trim().toLowerCase();
  return (
    normalized === 'personnalisé' ||
    normalized === 'custom' ||
    normalized === 'مخصص' ||
    normalized === 'naka-mu-neex' ||
    normalized === localizedCustomKey.trim().toLowerCase()
  );
}

function formatFileSize(
  bytes: number,
  units: { bytes: string; kb: string; mb: string }
): string {
  if (bytes < 1024) return `${bytes} ${units.bytes}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${units.kb}`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ${units.mb}`;
}

export const PublicOrderPage: React.FC<PublicOrderPageProps> = ({ slug: propSlug }) => {
  const params = useParams<{ slug: string }>();
  const slug = propSlug || params.slug || '';

  const { t, i18n } = useTranslation('graphisteprint');
  const { t: tCommon } = useTranslation('common');
  const isRtl = i18n.language === 'ar';

  const [config, setConfig] = useState<PublicBranchConfig | null>(null);
  const [loadingBranch, setLoadingBranch] = useState<boolean>(true);
  const [branchError, setBranchError] = useState<string | null>(null);

  const [files, setFiles] = useState<UploadedFileEntry[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<PrintOrderItemDraft[]>([]);
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [globalInstructions, setGlobalInstructions] = useState<string>('');

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  const [orderResult, setOrderResult] = useState<PublicOrderCreateResponse | null>(null);
  const [copiedField, setCopiedField] = useState<'reference' | 'token' | null>(null);

  const availableOptions = useMemo(() => {
    const opts = config?.available_options ?? config?.branch?.available_options ?? {};
    const defaultDocTypes = t('shared.defaults.docTypes', { returnObjects: true }) as string[];
    const defaultFormats = t('shared.defaults.formats', { returnObjects: true }) as string[];
    const defaultPaperTypes = t('shared.defaults.paperTypes', { returnObjects: true }) as string[];
    const defaultFinishings = t('shared.defaults.finishings', { returnObjects: true }) as string[];

    return {
      docTypes:
        opts.doc_types && opts.doc_types.length > 0
          ? opts.doc_types
          : Array.isArray(defaultDocTypes)
            ? defaultDocTypes
            : [],
      formats:
        opts.formats && opts.formats.length > 0
          ? opts.formats
          : Array.isArray(defaultFormats)
            ? defaultFormats
            : [],
      colorModes: (opts.color_modes && opts.color_modes.length > 0
        ? opts.color_modes
        : ['bw', 'color']) as ColorMode[],
      sides: (opts.sides && opts.sides.length > 0
        ? opts.sides
        : ['single', 'double']) as PrintSides[],
      paperTypes:
        opts.paper_types && opts.paper_types.length > 0
          ? opts.paper_types
          : Array.isArray(defaultPaperTypes)
            ? defaultPaperTypes
            : [],
      finishings:
        opts.finishings && opts.finishings.length > 0
          ? opts.finishings
          : Array.isArray(defaultFinishings)
            ? defaultFinishings
            : [],
    };
  }, [config, t]);

  const createEmptyItem = useCallback((): PrintOrderItemDraft => {
    return {
      localId: createLocalId(),
      document_type: availableOptions.docTypes[0] ?? '',
      format_name: availableOptions.formats[0] ?? '',
      custom_format: '',
      color_mode: (availableOptions.colorModes[0] as ColorMode) || 'bw',
      sides: (availableOptions.sides[0] as PrintSides) || 'single',
      paper_type: availableOptions.paperTypes[0] ?? '',
      finishing_options: [],
      quantity: 1,
      instructions: '',
    };
  }, [availableOptions]);

  const fetchBranchConfig = useCallback(async () => {
    if (!slug) {
      setBranchError(t('publicOrder.branch.notFoundDescription'));
      setLoadingBranch(false);
      return;
    }

    setLoadingBranch(true);
    setBranchError(null);
    try {
      const response = await fetch(`${API_URL}/printshops/public/branches/${encodeURIComponent(slug)}/`, {
        headers: {
          ...getLanguageHeaders(),
        },
      });
      if (!response.ok) {
        let detail = t('publicOrder.branch.notFoundDescription');
        try {
          const errData = await response.json();
          if (typeof errData?.detail === 'string' && errData.detail.trim()) {
            detail = errData.detail;
          }
        } catch {
          // keep localized fallback
        }
        setBranchError(detail);
        setConfig(null);
        return;
      }
      const data: PublicBranchConfig = await response.json();
      setConfig(data);
    } catch {
      setBranchError(tCommon('errors.network'));
      setConfig(null);
    } finally {
      setLoadingBranch(false);
    }
  }, [slug, t, tCommon]);

  useEffect(() => {
    fetchBranchConfig();
  }, [fetchBranchConfig]);

  useEffect(() => {
    if (config && items.length === 0) {
      setItems([createEmptyItem()]);
    }
  }, [config, items.length, createEmptyItem]);

  const acceptedFormats = useMemo(
    () => (config?.accepted_formats ?? ['pdf', 'jpg', 'jpeg', 'png']).map((ext) => ext.toLowerCase().replace(/^\./, '')),
    [config]
  );

  const maxFileSizeMb = config?.max_file_size_mb ?? 25;

  const handleFilesAdded = useCallback(
    (incomingList: FileList | File[]) => {
      const incoming = Array.from(incomingList);
      if (incoming.length === 0) return;

      const errors: string[] = [];
      const maxBytes = maxFileSizeMb * 1024 * 1024;
      const acceptedLabel = acceptedFormats.map((f) => `.${f}`).join(', ');

      setFiles((prev) => {
        const next = [...prev];
        for (const file of incoming) {
          const ext = file.name.includes('.')
            ? file.name.split('.').pop()?.toLowerCase() ?? ''
            : '';

          if (!ext || !acceptedFormats.includes(ext)) {
            errors.push(
              t('publicOrder.files.errors.invalidFormat', {
                name: file.name,
                formats: acceptedLabel,
              })
            );
            continue;
          }

          if (file.size > maxBytes) {
            errors.push(
              t('publicOrder.files.errors.fileTooLarge', {
                name: file.name,
                maxSize: maxFileSizeMb,
              })
            );
            continue;
          }

          const isDuplicate = next.some(
            (entry) =>
              entry.file.name === file.name &&
              entry.file.size === file.size &&
              entry.file.lastModified === file.lastModified
          );
          if (isDuplicate) {
            errors.push(
              t('publicOrder.files.errors.duplicate', {
                name: file.name,
              })
            );
            continue;
          }

          next.push({ id: createLocalId(), file });
        }
        return next;
      });

      setFileErrors(errors);
    },
    [acceptedFormats, maxFileSizeMb, t]
  );

  const handleRemoveFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    setFileErrors([]);
  };

  const handleAddItem = () => {
    setItems((prev) => [...prev, createEmptyItem()]);
  };

  const handleRemoveItem = (localId: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.localId !== localId) : prev));
  };

  const handleUpdateItem = <K extends keyof PrintOrderItemDraft>(
    localId: string,
    field: K,
    value: PrintOrderItemDraft[K]
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, [field]: value } : item))
    );
    setFormErrors((prev) => {
      const copy = { ...prev };
      delete copy[`item_${localId}_${String(field)}`];
      return copy;
    });
  };

  const handleToggleFinishing = (localId: string, finishing: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.localId !== localId) return item;
        const exists = item.finishing_options.includes(finishing);
        return {
          ...item,
          finishing_options: exists
            ? item.finishing_options.filter((f) => f !== finishing)
            : [...item.finishing_options, finishing],
        };
      })
    );
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    const customKey = t('publicOrder.items.customFormatKey');

    if (!customerName.trim()) {
      errors.customerName = t('publicOrder.validation.customerNameRequired');
    }
    if (!customerPhone.trim()) {
      errors.customerPhone = t('publicOrder.validation.customerPhoneRequired');
    }
    if (customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      errors.customerEmail = t('publicOrder.validation.customerEmailInvalid');
    }
    if (items.length === 0) {
      errors.items = t('publicOrder.validation.atLeastOneItem');
    }

    items.forEach((item) => {
      if (!item.document_type.trim()) {
        errors[`item_${item.localId}_document_type`] = t('publicOrder.validation.itemDocTypeRequired');
      }
      if (!item.format_name.trim()) {
        errors[`item_${item.localId}_format_name`] = t('publicOrder.validation.itemFormatRequired');
      } else if (isCustomFormatOption(item.format_name, customKey) && !item.custom_format.trim()) {
        errors[`item_${item.localId}_custom_format`] = t(
          'publicOrder.validation.itemCustomFormatRequired'
        );
      }
      if (!Number.isFinite(item.quantity) || item.quantity < 1) {
        errors[`item_${item.localId}_quantity`] = t('publicOrder.validation.itemQuantityInvalid');
      }
    });

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!validateForm()) {
      setSubmitError(t('publicOrder.validation.fixErrors'));
      return;
    }

    const customKey = t('publicOrder.items.customFormatKey');
    const itemsPayload: PrintOrderItemPayload[] = items.map((item) => ({
      document_type: item.document_type.trim(),
      format_name: isCustomFormatOption(item.format_name, customKey)
        ? item.custom_format.trim()
        : item.format_name.trim(),
      color_mode: item.color_mode,
      sides: item.sides,
      paper_type: item.paper_type.trim(),
      finishing_options: item.finishing_options,
      quantity: Math.max(1, Math.floor(item.quantity)),
    }));

    const itemNotes = items
      .map((item, idx) =>
        item.instructions.trim()
          ? `${t('publicOrder.items.itemTitle', { index: idx + 1 })}: ${item.instructions.trim()}`
          : ''
      )
      .filter(Boolean);

    const combinedInstructions = [globalInstructions.trim(), ...itemNotes]
      .filter(Boolean)
      .join('\n');

    const formData = new FormData();
    files.forEach((entry) => {
      formData.append('files', entry.file);
    });
    formData.append('items', JSON.stringify(itemsPayload));
    formData.append('customer_name', customerName.trim());
    formData.append('customer_phone', customerPhone.trim());
    formData.append('customer_email', customerEmail.trim());
    formData.append('instructions', combinedInstructions);

    setIsSubmitting(true);
    setUploadProgress(0);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}/printshops/public/branches/${encodeURIComponent(slug)}/orders/`);

    const langHeaders = getLanguageHeaders();
    Object.entries(langHeaders).forEach(([key, value]) => {
      xhr.setRequestHeader(key, value);
    });

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
        setUploadProgress(percent);
      }
    };

    xhr.onload = () => {
      setIsSubmitting(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data: PublicOrderCreateResponse = JSON.parse(xhr.responseText);
          setUploadProgress(100);
          setOrderResult(data);
        } catch {
          setSubmitError(t('publicOrder.validation.uploadFailed'));
        }
        return;
      }

      let message = t('publicOrder.validation.uploadFailed');
      try {
        const errBody = JSON.parse(xhr.responseText);
        if (typeof errBody?.detail === 'string' && errBody.detail.trim()) {
          message = errBody.detail;
        }
      } catch {
        // keep translated fallback
      }
      setSubmitError(message);
    };

    xhr.onerror = () => {
      setIsSubmitting(false);
      setSubmitError(t('publicOrder.validation.networkError'));
    };

    xhr.send(formData);
  };

  const handleCopy = async (text: string, field: 'reference' | 'token') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleResetOrder = () => {
    setOrderResult(null);
    setFiles([]);
    setFileErrors([]);
    setItems([createEmptyItem()]);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setGlobalInstructions('');
    setFormErrors({});
    setSubmitError(null);
    setUploadProgress(0);
  };

  const customFormatKey = t('publicOrder.items.customFormatKey');

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#F6F4EE] text-[#18232E] flex flex-col"
    >
      {/* Top Header */}
      <header className="bg-[#172B3A] text-[#F6F4EE] border-b border-[#C8A44D]/30 sticky top-0 z-30 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-[#C8A44D]/15 border border-[#C8A44D]/50 flex items-center justify-center shrink-0">
              <Printer className="h-5 w-5 text-[#C8A44D]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold tracking-tight text-base sm:text-lg text-white truncate">
                  {config?.shop?.name || t('shared.brandName')}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#C8A44D]/20 border border-[#C8A44D]/40 px-2 py-0.5 text-[11px] font-semibold text-[#C8A44D]">
                  <Sparkles className="h-3 w-3" />
                  {t('publicOrder.noAccountBadge')}
                </span>
              </div>
              {config?.branch?.name && (
                <p className="text-xs text-[#F6F4EE]/75 truncate">{config.branch.name}</p>
              )}
            </div>
          </div>

          <LanguageSwitcher className="bg-[#335A79]/40 border-[#F6F4EE]/20 text-[#F6F4EE] shrink-0" />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {loadingBranch ? (
          <div className="bg-white rounded-2xl border border-[#335A79]/15 p-8 shadow-sm flex flex-col items-center justify-center gap-3 min-h-[260px]">
            <RefreshCw className="h-7 w-7 text-[#335A79] animate-spin" />
            <p className="text-sm font-medium text-[#335A79]">{t('publicOrder.branch.loading')}</p>
          </div>
        ) : branchError || !config ? (
          <div className="bg-white rounded-2xl border border-red-200 p-8 shadow-sm text-center max-w-lg mx-auto">
            <div className="mx-auto h-12 w-12 rounded-full bg-red-50 flex items-center justify-center mb-4">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
            <h1 className="text-xl font-bold text-[#172B3A] mb-2">
              {t('publicOrder.branch.notFoundTitle')}
            </h1>
            <p className="text-sm text-[#18232E]/75 mb-6">{branchError}</p>
            <button
              type="button"
              onClick={fetchBranchConfig}
              className="inline-flex items-center gap-2 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white px-5 py-2.5 text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              {t('publicOrder.branch.retry')}
            </button>
          </div>
        ) : orderResult ? (
          /* Confirmation Screen */
          <section className="bg-white rounded-2xl border border-[#C8A44D]/40 shadow-md p-6 sm:p-8 space-y-6">
            <div className="flex flex-col items-center text-center space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                {t('publicOrder.confirmation.badge')}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#172B3A]">
                {t('publicOrder.confirmation.title')}
              </h1>
              <p className="text-sm text-[#18232E]/75 max-w-xl">
                {t('publicOrder.confirmation.subtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#F6F4EE] border border-[#335A79]/20 p-4 flex flex-col justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#335A79]">
                  {t('publicOrder.confirmation.referenceLabel')}
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-lg sm:text-xl font-mono font-bold text-[#172B3A]">
                    {orderResult.reference}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(orderResult.reference, 'reference')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#335A79]/25 bg-white px-2.5 py-1.5 text-xs font-medium text-[#172B3A] hover:border-[#C8A44D] transition-colors cursor-pointer"
                    aria-label={t('publicOrder.confirmation.copyReference')}
                  >
                    {copiedField === 'reference' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{t('publicOrder.confirmation.copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{tCommon('actions.copy')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-[#F6F4EE] border border-[#335A79]/20 p-4 flex flex-col justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#335A79]">
                  {t('publicOrder.confirmation.tokenLabel')}
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-mono font-semibold text-[#172B3A] truncate">
                    {orderResult.tracking_token}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(orderResult.tracking_token, 'token')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#335A79]/25 bg-white px-2.5 py-1.5 text-xs font-medium text-[#172B3A] hover:border-[#C8A44D] transition-colors shrink-0 cursor-pointer"
                    aria-label={t('publicOrder.confirmation.copyToken')}
                  >
                    {copiedField === 'token' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{t('publicOrder.confirmation.copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{tCommon('actions.copy')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-[#335A79]">
              <span className="rounded-lg bg-[#172B3A]/5 px-3 py-1.5">
                {t('publicOrder.confirmation.filesSummary', { count: orderResult.files_count })}
              </span>
              <span className="rounded-lg bg-[#172B3A]/5 px-3 py-1.5">
                {t('publicOrder.confirmation.itemsSummary', { count: orderResult.items_count })}
              </span>
            </div>

            <p className="text-xs text-center text-[#18232E]/65">
              {t('publicOrder.confirmation.saveNote')}
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                to={`/suivi/${encodeURIComponent(orderResult.reference)}?token=${encodeURIComponent(
                  orderResult.tracking_token
                )}`}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white px-6 py-3 text-sm font-semibold shadow-sm transition-colors"
              >
                <CheckCircle2 className="h-4 w-4 text-[#C8A44D]" />
                {t('publicOrder.confirmation.trackButton')}
              </Link>
              <button
                type="button"
                onClick={handleResetOrder}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#335A79]/30 bg-white hover:bg-[#F6F4EE] text-[#172B3A] px-6 py-3 text-sm font-semibold transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {t('publicOrder.confirmation.newOrderButton')}
              </button>
            </div>
          </section>
        ) : (
          /* Order Form */
          <div className="space-y-6">
            {/* Branch Banner */}
            <section className="rounded-2xl bg-[#172B3A] text-white p-5 sm:p-6 shadow-sm border border-[#C8A44D]/25">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="space-y-1.5">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                    {t('publicOrder.pageTitle')}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#F6F4EE]/80 max-w-2xl">
                    {t('publicOrder.subtitle')}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#F6F4EE]/85">
                {config.branch.address && (
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-[#C8A44D] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-white block">
                        {t('publicOrder.branch.address')}
                      </span>
                      <span>{config.branch.address}</span>
                    </div>
                  </div>
                )}
                {config.branch.phone && (
                  <div className="flex items-start gap-2">
                    <Phone className="h-4 w-4 text-[#C8A44D] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-white block">
                        {t('publicOrder.branch.phone')}
                      </span>
                      <span dir="ltr">{config.branch.phone}</span>
                    </div>
                  </div>
                )}
                {config.branch.opening_hours && (
                  <div className="flex items-start gap-2">
                    <Clock className="h-4 w-4 text-[#C8A44D] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-white block">
                        {t('publicOrder.branch.openingHours')}
                      </span>
                      <span>{config.branch.opening_hours}</span>
                    </div>
                  </div>
                )}
              </div>
            </section>

            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              {/* Section 1: Files Upload */}
              <section className="bg-white rounded-2xl border border-[#335A79]/15 p-5 sm:p-6 shadow-sm space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#172B3A] flex items-center gap-2">
                    <Upload className="h-5 w-5 text-[#C8A44D]" />
                    {t('publicOrder.files.sectionTitle')}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#18232E]/70 mt-0.5">
                    {t('publicOrder.files.sectionHint')}
                  </p>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (e.dataTransfer.files) {
                      handleFilesAdded(e.dataTransfer.files);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                    isDragging
                      ? 'border-[#C8A44D] bg-[#C8A44D]/10'
                      : 'border-[#335A79]/30 bg-[#F6F4EE]/60 hover:border-[#335A79]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={acceptedFormats.map((ext) => `.${ext}`).join(',')}
                    onChange={(e) => {
                      if (e.target.files) {
                        handleFilesAdded(e.target.files);
                      }
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <Upload className="h-8 w-8 text-[#335A79] mx-auto mb-2" />
                  <p className="text-sm font-semibold text-[#172B3A]">
                    {t('publicOrder.files.dropzoneTitle')}
                  </p>
                  <p className="text-xs text-[#18232E]/65 mt-1">
                    {t('publicOrder.files.dropzoneSubtitle')}
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#172B3A] text-white px-4 py-1.5 text-xs font-semibold">
                    {t('publicOrder.files.browseButton')}
                  </span>
                  <p className="text-[11px] text-[#335A79] mt-3">
                    {t('publicOrder.files.acceptedInfo', {
                      formats: acceptedFormats.map((f) => f.toUpperCase()).join(', '),
                      maxSize: maxFileSizeMb,
                    })}
                  </p>
                </div>

                {fileErrors.length > 0 && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-1">
                    {fileErrors.map((err, idx) => (
                      <p key={idx} className="text-xs text-red-700 flex items-start gap-1.5">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{err}</span>
                      </p>
                    ))}
                  </div>
                )}

                {files.length === 0 ? (
                  <p className="text-xs text-[#18232E]/60 italic">
                    {t('publicOrder.files.emptyFiles')}
                  </p>
                ) : (
                  <ul className="divide-y divide-[#335A79]/10 rounded-xl border border-[#335A79]/15 bg-[#F6F4EE]/40">
                    {files.map(({ id, file }) => (
                      <li
                        key={id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="h-4 w-4 text-[#335A79] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#172B3A] truncate">
                              {file.name}
                            </p>
                            <p className="text-xs text-[#18232E]/60">
                              {formatFileSize(file.size, {
                                bytes: t('shared.units.bytes'),
                                kb: t('shared.units.kb'),
                                mb: t('shared.units.mb'),
                              })}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(id)}
                          className="p-1.5 rounded-lg text-[#18232E]/60 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          aria-label={t('publicOrder.files.removeFile')}
                          title={t('publicOrder.files.removeFile')}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {isSubmitting && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#172B3A]">
                      <span>{t('publicOrder.files.uploadProgress', { percent: uploadProgress })}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#335A79]/15 overflow-hidden">
                      <div
                        className="h-full bg-[#C8A44D] transition-all duration-200"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* Section 2: Print Items Builder */}
              <section className="bg-white rounded-2xl border border-[#335A79]/15 p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-[#172B3A] flex items-center gap-2">
                      <Layers className="h-5 w-5 text-[#C8A44D]" />
                      {t('publicOrder.items.sectionTitle')}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#18232E]/70 mt-0.5">
                      {t('publicOrder.items.sectionHint')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#335A79] hover:bg-[#172B3A] text-white px-4 py-2 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    {t('publicOrder.items.addItem')}
                  </button>
                </div>

                {formErrors.items && (
                  <p className="text-xs text-red-600">{formErrors.items}</p>
                )}

                <div className="space-y-4">
                  {items.map((item, idx) => {
                    const showCustomFormat = isCustomFormatOption(item.format_name, customFormatKey);
                    return (
                      <div
                        key={item.localId}
                        className="rounded-xl border border-[#335A79]/20 bg-[#F6F4EE]/45 p-4 sm:p-5 space-y-4"
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#335A79]/15">
                          <span className="text-sm font-bold text-[#172B3A]">
                            {t('publicOrder.items.itemTitle', { index: idx + 1 })}
                          </span>
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.localId)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {t('publicOrder.items.removeItem')}
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {/* Document Type */}
                          <div>
                            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                              {t('publicOrder.items.documentType')} *
                            </label>
                            <select
                              value={item.document_type}
                              onChange={(e) =>
                                handleUpdateItem(item.localId, 'document_type', e.target.value)
                              }
                              className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                            >
                              <option value="">{t('publicOrder.items.documentTypePlaceholder')}</option>
                              {availableOptions.docTypes.map((doc) => (
                                <option key={doc} value={doc}>
                                  {doc}
                                </option>
                              ))}
                            </select>
                            {formErrors[`item_${item.localId}_document_type`] && (
                              <p className="text-xs text-red-600 mt-1">
                                {formErrors[`item_${item.localId}_document_type`]}
                              </p>
                            )}
                          </div>

                          {/* Format */}
                          <div>
                            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                              {t('publicOrder.items.format')} *
                            </label>
                            <select
                              value={item.format_name}
                              onChange={(e) =>
                                handleUpdateItem(item.localId, 'format_name', e.target.value)
                              }
                              className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                            >
                              <option value="">{t('publicOrder.items.formatPlaceholder')}</option>
                              {availableOptions.formats.map((fmt) => (
                                <option key={fmt} value={fmt}>
                                  {fmt}
                                </option>
                              ))}
                            </select>
                            {formErrors[`item_${item.localId}_format_name`] && (
                              <p className="text-xs text-red-600 mt-1">
                                {formErrors[`item_${item.localId}_format_name`]}
                              </p>
                            )}
                          </div>

                          {/* Custom format input when custom is selected */}
                          {showCustomFormat && (
                            <div>
                              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                                {t('publicOrder.items.customFormat')} *
                              </label>
                              <input
                                type="text"
                                value={item.custom_format}
                                onChange={(e) =>
                                  handleUpdateItem(item.localId, 'custom_format', e.target.value)
                                }
                                placeholder={t('publicOrder.items.customFormatPlaceholder')}
                                className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                              />
                              {formErrors[`item_${item.localId}_custom_format`] && (
                                <p className="text-xs text-red-600 mt-1">
                                  {formErrors[`item_${item.localId}_custom_format`]}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Paper Type */}
                          <div>
                            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                              {t('publicOrder.items.paperType')}
                            </label>
                            <select
                              value={item.paper_type}
                              onChange={(e) =>
                                handleUpdateItem(item.localId, 'paper_type', e.target.value)
                              }
                              className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                            >
                              <option value="">{t('publicOrder.items.paperTypePlaceholder')}</option>
                              {availableOptions.paperTypes.map((paper) => (
                                <option key={paper} value={paper}>
                                  {paper}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Color Mode */}
                          <div>
                            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                              {t('publicOrder.items.colorMode')}
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              {availableOptions.colorModes.map((mode) => {
                                const active = item.color_mode === mode;
                                return (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() => handleUpdateItem(item.localId, 'color_mode', mode)}
                                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-[#172B3A] text-white border-[#172B3A]'
                                        : 'bg-white text-[#18232E] border-[#335A79]/25 hover:border-[#C8A44D]'
                                    }`}
                                  >
                                    {t(`shared.colorModes.${mode}`, { defaultValue: mode })}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Sides */}
                          <div>
                            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                              {t('publicOrder.items.sides')}
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              {availableOptions.sides.map((side) => {
                                const active = item.sides === side;
                                return (
                                  <button
                                    key={side}
                                    type="button"
                                    onClick={() => handleUpdateItem(item.localId, 'sides', side)}
                                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-[#172B3A] text-white border-[#172B3A]'
                                        : 'bg-white text-[#18232E] border-[#335A79]/25 hover:border-[#C8A44D]'
                                    }`}
                                  >
                                    {t(`shared.sides.${side}`, { defaultValue: side })}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Quantity */}
                          <div>
                            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                              {t('publicOrder.items.quantity')} *
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateItem(
                                  item.localId,
                                  'quantity',
                                  Math.max(1, parseInt(e.target.value || '1', 10) || 1)
                                )
                              }
                              className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                            />
                            {formErrors[`item_${item.localId}_quantity`] && (
                              <p className="text-xs text-red-600 mt-1">
                                {formErrors[`item_${item.localId}_quantity`]}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Finishing Options (Multi-select) */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-semibold text-[#172B3A]">
                              {t('publicOrder.items.finishings')}
                            </label>
                            <span className="text-[11px] text-[#335A79]">
                              {t('publicOrder.items.finishingsHint')}
                            </span>
                          </div>
                          {availableOptions.finishings.length === 0 ? (
                            <p className="text-xs text-[#18232E]/60">
                              {t('publicOrder.items.noOptions')}
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {availableOptions.finishings.map((finishing) => {
                                const selected = item.finishing_options.includes(finishing);
                                return (
                                  <button
                                    key={finishing}
                                    type="button"
                                    onClick={() => handleToggleFinishing(item.localId, finishing)}
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                      selected
                                        ? 'bg-[#C8A44D]/20 border-[#C8A44D] text-[#172B3A] font-semibold'
                                        : 'bg-white border-[#335A79]/20 text-[#18232E]/80 hover:border-[#335A79]'
                                    }`}
                                  >
                                    {selected && <Check className="h-3 w-3 text-[#172B3A]" />}
                                    <span>{finishing}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Item Instructions */}
                        <div>
                          <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                            {t('publicOrder.items.instructions')}
                          </label>
                          <input
                            type="text"
                            value={item.instructions}
                            onChange={(e) =>
                              handleUpdateItem(item.localId, 'instructions', e.target.value)
                            }
                            placeholder={t('publicOrder.items.instructionsPlaceholder')}
                            className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Section 3: Customer Info */}
              <section className="bg-white rounded-2xl border border-[#335A79]/15 p-5 sm:p-6 shadow-sm space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#172B3A] flex items-center gap-2">
                    <User className="h-5 w-5 text-[#C8A44D]" />
                    {t('publicOrder.customer.sectionTitle')}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#18232E]/70 mt-0.5">
                    {t('publicOrder.customer.sectionHint')}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                      {t('publicOrder.customer.name')} *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        setFormErrors((prev) => {
                          const copy = { ...prev };
                          delete copy.customerName;
                          return copy;
                        });
                      }}
                      placeholder={t('publicOrder.customer.namePlaceholder')}
                      className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2.5 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                    />
                    {formErrors.customerName && (
                      <p className="text-xs text-red-600 mt-1">{formErrors.customerName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                      {t('publicOrder.customer.phone')} *
                    </label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        setFormErrors((prev) => {
                          const copy = { ...prev };
                          delete copy.customerPhone;
                          return copy;
                        });
                      }}
                      placeholder={t('publicOrder.customer.phonePlaceholder')}
                      className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2.5 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                    />
                    {formErrors.customerPhone && (
                      <p className="text-xs text-red-600 mt-1">{formErrors.customerPhone}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                      {t('publicOrder.customer.email')}
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      value={customerEmail}
                      onChange={(e) => {
                        setCustomerEmail(e.target.value);
                        setFormErrors((prev) => {
                          const copy = { ...prev };
                          delete copy.customerEmail;
                          return copy;
                        });
                      }}
                      placeholder={t('publicOrder.customer.emailPlaceholder')}
                      className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2.5 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                    />
                    {formErrors.customerEmail && (
                      <p className="text-xs text-red-600 mt-1">{formErrors.customerEmail}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                      {t('publicOrder.customer.globalInstructions')}
                    </label>
                    <textarea
                      rows={3}
                      value={globalInstructions}
                      onChange={(e) => setGlobalInstructions(e.target.value)}
                      placeholder={t('publicOrder.customer.globalInstructionsPlaceholder')}
                      className="w-full rounded-lg border border-[#335A79]/25 bg-white px-3 py-2.5 text-sm text-[#18232E] focus:outline-none focus:border-[#C8A44D]"
                    />
                  </div>
                </div>
              </section>

              {submitError && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-2.5 text-sm text-red-700">
                  <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#172B3A] hover:bg-[#335A79] disabled:opacity-60 text-white px-7 py-3.5 text-sm font-bold shadow-md transition-colors cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin text-[#C8A44D]" />
                      <span>
                        {files.length > 0
                          ? t('publicOrder.submit.uploading', { percent: uploadProgress })
                          : t('publicOrder.submit.submitting')}
                      </span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 text-[#C8A44D]" />
                      <span>{t('publicOrder.submit.button')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="py-5 text-center text-xs text-[#335A79]/80 border-t border-[#335A79]/10">
        {t('shared.poweredBy')}
      </footer>
    </div>
  );
};

export default PublicOrderPage;
