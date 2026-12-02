import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  Layers,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import API_BASE from '../../config';
import { formatCurrency, formatDate, getLanguageHeaders } from '../../i18n';
import { LanguageSwitcher } from '../LanguageSwitcher';

const GP_TOKEN_KEY = 'gp_token';

type UserRole = 'owner' | 'manager' | 'operator';
type DashboardTab = 'orders' | 'quotes' | 'branches' | 'team';

const ORDER_STATUSES = [
  'new',
  'to_verify',
  'awaiting_quote',
  'quote_sent',
  'awaiting_validation',
  'awaiting_payment',
  'validated',
  'in_production',
  'quality_check',
  'completed',
  'ready_for_pickup',
  'delivered',
  'cancelled',
] as const;

interface PrintShopUser {
  id: string | number;
  username: string;
  email?: string;
  role: UserRole;
  branch?: string | number | null;
  branch_name?: string | null;
  shop_name?: string;
  currency?: string;
  is_active?: boolean;
}

interface PrintShopBranch {
  id: string | number;
  name: string;
  slug: string;
  address?: string;
  phone?: string;
  opening_hours?: string;
  is_active?: boolean;
}

interface OrderItem {
  id: string | number;
  document_type: string;
  format_name: string;
  color_mode: string;
  sides: string;
  paper_type: string;
  finishing_options?: string[];
  quantity: number;
  instructions?: string;
}

interface OrderFile {
  id: string | number;
  original_name: string;
  mime_type?: string;
  size_bytes?: number;
}

interface QuoteLine {
  id?: string | number;
  designation: string;
  quantity: number;
  unit_price: number;
  line_total?: number;
}

interface PrintQuote {
  id: string | number;
  status: 'draft' | 'sent' | 'accepted' | 'rejected';
  items: QuoteLine[];
  discount_amount?: number | string;
  extra_fees?: number | string;
  total_amount?: number | string;
  valid_until?: string | null;
  notes?: string;
  invoice_id?: string | number | null;
  invoice_number?: string | null;
  created_at?: string;
}

interface PrintOrder {
  id: string | number;
  reference: string;
  status: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  global_instructions?: string;
  total_amount?: number | string | null;
  currency?: string;
  branch?: string | number | { id: string | number; name: string; slug?: string };
  branch_name?: string;
  items?: OrderItem[];
  files?: OrderFile[];
  quotes?: PrintQuote[];
  created_at: string;
  updated_at?: string;
}

function buildAuthHeaders(token: string, json = false, shopId?: string): Record<string, string> {
  const authPrefix = token.split('.').length === 3 ? 'Bearer' : 'Token';
  return {
    ...getLanguageHeaders(),
    Authorization: `${authPrefix} ${token}`,
    ...(shopId ? { 'X-PrintShop-Id': shopId } : {}),
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  };
}

function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === 'object' && 'results' in payload) {
    const results = (payload as { results?: unknown }).results;
    if (Array.isArray(results)) return results as T[];
  }
  return [];
}

function getOrderBranchId(order: PrintOrder): string {
  if (!order.branch) return '';
  if (typeof order.branch === 'object') return String(order.branch.id);
  return String(order.branch);
}

function getOrderBranchName(order: PrintOrder, branches: PrintShopBranch[]): string {
  if (order.branch_name) return order.branch_name;
  if (order.branch && typeof order.branch === 'object' && order.branch.name) {
    return order.branch.name;
  }
  const branchId = getOrderBranchId(order);
  const found = branches.find((b) => String(b.id) === branchId);
  return found?.name || '—';
}

function statusBadgeClass(status: string): string {
  if (status === 'cancelled') return 'bg-rose-500/15 text-rose-700 border-rose-500/30';
  if (['completed', 'ready_for_pickup', 'delivered', 'validated'].includes(status)) {
    return 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30';
  }
  if (['in_production', 'quality_check'].includes(status)) {
    return 'bg-[#335A79]/15 text-[#172B3A] border-[#335A79]/30';
  }
  return 'bg-[#C8A44D]/20 text-[#18232E] border-[#C8A44D]/50';
}

export const GraphistePrintDashboard: React.FC<{ onRequireAuth?: () => void }> = ({ onRequireAuth }) => {
  const { t, i18n } = useTranslation('graphisteprint');
  const isRtl = i18n.language === 'ar';

  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(GP_TOKEN_KEY) || sessionStorage.getItem('hadara_admin_token');
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<PrintShopUser | null>(null);
  const [shops, setShops] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [checkingSession, setCheckingSession] = useState<boolean>(Boolean(token));

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<DashboardTab>('orders');
  const [orders, setOrders] = useState<PrintOrder[]>([]);
  const [branches, setBranches] = useState<PrintShopBranch[]>([]);
  const [team, setTeam] = useState<PrintShopUser[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Orders filters & detail
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<PrintOrder | null>(null);
  const [nextStatus, setNextStatus] = useState('');
  const [transitionNote, setTransitionNote] = useState('');
  const [transitioning, setTransitioning] = useState(false);
  const [downloadingFileId, setDownloadingFileId] = useState<string | number | null>(null);
  const [orderFeedback, setOrderFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Quotes state
  const [quoteOrderId, setQuoteOrderId] = useState<string>('');
  const [quoteLines, setQuoteLines] = useState<QuoteLine[]>([
    { designation: '', quantity: 1, unit_price: 0 },
  ]);
  const [quoteDiscount, setQuoteDiscount] = useState<number>(0);
  const [quoteExtraFees, setQuoteExtraFees] = useState<number>(0);
  const [quoteValidUntil, setQuoteValidUntil] = useState<string>('');
  const [quoteNotes, setQuoteNotes] = useState<string>('');
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [convertingQuoteId, setConvertingQuoteId] = useState<string | number | null>(null);
  const [quoteFeedback, setQuoteFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Branches state
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchHours, setBranchHours] = useState('');
  const [creatingBranch, setCreatingBranch] = useState(false);
  const [editingBranchId, setEditingBranchId] = useState<string | number | null>(null);
  const [editBranchName, setEditBranchName] = useState('');
  const [editBranchSlug, setEditBranchSlug] = useState('');
  const [editBranchAddress, setEditBranchAddress] = useState('');
  const [editBranchPhone, setEditBranchPhone] = useState('');
  const [editBranchHours, setEditBranchHours] = useState('');
  const [savingBranchEdit, setSavingBranchEdit] = useState(false);
  const [deletingBranchId, setDeletingBranchId] = useState<string | number | null>(null);
  const [branchFeedback, setBranchFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Team state
  const [memberUsername, setMemberUsername] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [memberRole, setMemberRole] = useState<UserRole>('operator');
  const [memberBranch, setMemberBranch] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [teamFeedback, setTeamFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const currency = user?.currency || 'XOF';
  const canManageQuotes = user?.role === 'owner' || user?.role === 'manager';
  const isOwner = user?.role === 'owner';

  const fetchDashboardData = useCallback(
    async (authToken: string, role: UserRole, shopIdOverride?: string) => {
      setLoadingData(true);
      try {
        const headers = buildAuthHeaders(authToken, false, shopIdOverride || selectedShopId || undefined);
        const requests: Promise<Response>[] = [
          fetch(`${API_BASE}/api/printshops/orders/`, { headers }),
          fetch(`${API_BASE}/api/printshops/branches/`, { headers }),
        ];
        if (role === 'owner') {
          requests.push(fetch(`${API_BASE}/api/printshops/team/`, { headers }));
        }
        const [ordersRes, branchesRes, teamRes] = await Promise.all(requests);
        if (ordersRes.ok) {
          const ordersData = await ordersRes.json();
          setOrders(unwrapList<PrintOrder>(ordersData));
        }
        if (branchesRes.ok) {
          const branchesData = await branchesRes.json();
          setBranches(unwrapList<PrintShopBranch>(branchesData));
        }
        if (teamRes && teamRes.ok) {
          const teamData = await teamRes.json();
          setTeam(unwrapList<PrintShopUser>(teamData));
        }
      } catch {
        // Keep existing state on transient error
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  // Verify existing session on mount
  useEffect(() => {
    if (!token) {
      setCheckingSession(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/printshops/auth/me/`, {
          headers: buildAuthHeaders(token, false, selectedShopId || undefined),
        });
        if (!res.ok) throw new Error('unauthorized');
        const me = await res.json();
        const role: UserRole = me?.membership?.role ?? me?.role ?? 'operator';
        const shopId = me?.shop?.id ?? me?.membership?.shop_id ?? me?.shop_id;
        const normalizedUser: PrintShopUser = {
          id: me?.user?.id ?? me?.id ?? '',
          username: me?.user?.username ?? me?.username ?? '',
          email: me?.user?.email ?? me?.email,
          role,
          shop_id: shopId,
          shop_name: me?.shop?.name ?? me?.membership?.shop_name ?? me?.shop_name,
          currency: me?.shop?.currency ?? me?.currency ?? 'XOF',
          branch_id: me?.membership?.branch_id ?? null,
          branch_name: me?.membership?.branch_name ?? null,
        };
        if (!cancelled) {
          setUser(normalizedUser);
          if (Array.isArray(me?.shops)) {
            setShops(me.shops);
          }
          if (shopId && !selectedShopId) {
            setSelectedShopId(String(shopId));
          }
          await fetchDashboardData(token, role, shopId ? String(shopId) : undefined);
        }
      } catch {
        if (!cancelled) {
          try {
            localStorage.removeItem(GP_TOKEN_KEY);
          } catch {
            // ignore
          }
          setToken(null);
          setUser(null);
          onRequireAuth?.();
        }
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, fetchDashboardData, onRequireAuth]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/auth/login/`, {
        method: 'POST',
        headers: {
          ...getLanguageHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      if (!res.ok) {
        setAuthError(t('dashboard.auth.invalidCredentials'));
        return;
      }
      const data = await res.json();
      const receivedToken: string | undefined = data.token || data.key || data.access;
      if (!receivedToken) {
        setAuthError(t('dashboard.auth.invalidCredentials'));
        return;
      }
      try {
        localStorage.setItem(GP_TOKEN_KEY, receivedToken);
      } catch {
        // ignore
      }
      setToken(receivedToken);
      if (data.user) {
        setUser(data.user);
        await fetchDashboardData(receivedToken, data.user.role);
      }
    } catch {
      setAuthError(t('dashboard.auth.networkError'));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await fetch(`${API_BASE}/api/printshops/auth/logout/`, {
          method: 'POST',
          headers: buildAuthHeaders(token),
        });
      } catch {
        // ignore
      }
    }
    try {
      localStorage.removeItem(GP_TOKEN_KEY);
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
    setOrders([]);
    setBranches([]);
    setTeam([]);
    setSelectedOrder(null);
    onRequireAuth?.();
  };

  const viteEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  const showDemoMode = Boolean(viteEnv?.DEV) || viteEnv?.VITE_GP_SHOW_DEMO === 'true';

  const fillDemoAccount = (demoUsername: string) => {
    setUsername(demoUsername);
    const envDemoPass = typeof viteEnv?.VITE_GP_DEMO_PASSWORD === 'string' ? viteEnv.VITE_GP_DEMO_PASSWORD : '';
    if (envDemoPass) {
      setPassword(envDemoPass);
    }
    setAuthError(null);
  };

  const openOrderDetail = async (order: PrintOrder) => {
    setSelectedOrder(order);
    setNextStatus(order.status);
    setTransitionNote('');
    setOrderFeedback(null);
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/api/printshops/orders/${order.id}/`, {
        headers: buildAuthHeaders(token),
      });
      if (res.ok) {
        const detailed: PrintOrder = await res.json();
        setSelectedOrder(detailed);
        setNextStatus(detailed.status);
      }
    } catch {
      // keep list item
    }
  };

  const handleDownloadFile = async (fileId: string | number) => {
    if (!token) return;
    setDownloadingFileId(fileId);
    setOrderFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/files/${fileId}/download-url/`, {
        headers: buildAuthHeaders(token),
      });
      if (!res.ok) throw new Error('download-error');
      const data = await res.json();
      const url = data.url || data.download_url;
      if (!url) throw new Error('missing-url');
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      setOrderFeedback({ type: 'error', text: t('dashboard.orders.fileError') });
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleTransitionOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedOrder || !nextStatus) return;
    setTransitioning(true);
    setOrderFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/orders/${selectedOrder.id}/transition/`, {
        method: 'POST',
        headers: buildAuthHeaders(token, true),
        body: JSON.stringify({
          to_status: nextStatus,
          note: transitionNote.trim(),
        }),
      });
      if (!res.ok) throw new Error('transition-failed');
      const updated: PrintOrder = await res.json();
      setSelectedOrder((prev) => (prev ? { ...prev, ...updated, status: updated.status || nextStatus } : updated));
      setOrders((prev) =>
        prev.map((o) =>
          String(o.id) === String(selectedOrder.id)
            ? { ...o, ...updated, status: updated.status || nextStatus }
            : o
        )
      );
      setTransitionNote('');
      setOrderFeedback({ type: 'success', text: t('dashboard.orders.transitionSuccess') });
    } catch {
      setOrderFeedback({ type: 'error', text: t('dashboard.orders.transitionError') });
    } finally {
      setTransitioning(false);
    }
  };

  const handleOpenWhatsApp = async (orderId: string | number) => {
    if (!token) return;
    setOrderFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/orders/${orderId}/whatsapp-link/`, {
        headers: buildAuthHeaders(token),
      });
      if (!res.ok) throw new Error('wa-error');
      const data = await res.json();
      const url = data.url || data.whatsapp_url;
      if (!url) throw new Error('missing-wa-url');
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      setOrderFeedback({ type: 'error', text: t('dashboard.orders.whatsappError') });
    }
  };

  const jumpToQuoteForOrder = (order: PrintOrder) => {
    setQuoteOrderId(String(order.id));
    setActiveTab('quotes');
    setSelectedOrder(null);
  };

  const quoteSubtotal = useMemo(
    () =>
      quoteLines.reduce(
        (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unit_price) || 0),
        0
      ),
    [quoteLines]
  );

  const quoteTotal = useMemo(
    () => Math.max(0, quoteSubtotal - (Number(quoteDiscount) || 0) + (Number(quoteExtraFees) || 0)),
    [quoteSubtotal, quoteDiscount, quoteExtraFees]
  );

  const selectedQuoteOrder = useMemo(
    () => orders.find((o) => String(o.id) === quoteOrderId) || null,
    [orders, quoteOrderId]
  );

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !quoteOrderId) return;
    setSubmittingQuote(true);
    setQuoteFeedback(null);
    try {
      const cleanItems = quoteLines
        .filter((l) => l.designation.trim() && l.quantity > 0)
        .map((l) => ({
          designation: l.designation.trim(),
          quantity: Number(l.quantity),
          unit_price: Number(l.unit_price),
        }));
      const res = await fetch(`${API_BASE}/api/printshops/orders/${quoteOrderId}/quotes/`, {
        method: 'POST',
        headers: buildAuthHeaders(token, true),
        body: JSON.stringify({
          items: cleanItems,
          discount_amount: Number(quoteDiscount) || 0,
          extra_fees: Number(quoteExtraFees) || 0,
          valid_until: quoteValidUntil || null,
          notes: quoteNotes.trim(),
        }),
      });
      if (!res.ok) throw new Error('quote-failed');
      setQuoteLines([{ designation: '', quantity: 1, unit_price: 0 }]);
      setQuoteDiscount(0);
      setQuoteExtraFees(0);
      setQuoteValidUntil('');
      setQuoteNotes('');
      setQuoteFeedback({ type: 'success', text: t('dashboard.quotes.quoteCreated') });
      if (user) await fetchDashboardData(token, user.role);
    } catch {
      setQuoteFeedback({ type: 'error', text: t('dashboard.quotes.quoteError') });
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleConvertToInvoice = async (quoteId: string | number) => {
    if (!token) return;
    setConvertingQuoteId(quoteId);
    setQuoteFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/quotes/${quoteId}/convert-to-invoice/`, {
        method: 'POST',
        headers: buildAuthHeaders(token, true),
      });
      if (!res.ok) throw new Error('convert-failed');
      setQuoteFeedback({ type: 'success', text: t('dashboard.quotes.convertedSuccess') });
      if (user) await fetchDashboardData(token, user.role);
    } catch {
      setQuoteFeedback({ type: 'error', text: t('dashboard.quotes.convertError') });
    } finally {
      setConvertingQuoteId(null);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !branchName.trim()) return;
    setCreatingBranch(true);
    setBranchFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/branches/`, {
        method: 'POST',
        headers: buildAuthHeaders(token, true),
        body: JSON.stringify({
          name: branchName.trim(),
          address: branchAddress.trim(),
          phone: branchPhone.trim(),
          opening_hours: branchHours.trim(),
        }),
      });
      if (!res.ok) throw new Error('branch-failed');
      setBranchName('');
      setBranchAddress('');
      setBranchPhone('');
      setBranchHours('');
      setBranchFeedback({ type: 'success', text: t('dashboard.branches.createdSuccess') });
      if (user) await fetchDashboardData(token, user.role);
    } catch {
      setBranchFeedback({ type: 'error', text: t('dashboard.branches.createError') });
    } finally {
      setCreatingBranch(false);
    }
  };

  const handleCopyBranchLink = async (slug: string) => {
    const url = `${window.location.origin}/print/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      // ignore
    }
  };

  const startEditBranch = (branch: PrintShopBranch) => {
    setEditingBranchId(branch.id);
    setEditBranchName(branch.name);
    setEditBranchSlug(branch.slug);
    setEditBranchAddress(branch.address || '');
    setEditBranchPhone(branch.phone || '');
    setEditBranchHours(branch.opening_hours || '');
    setBranchFeedback(null);
  };

  const handleUpdateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingBranchId || !editBranchName.trim()) return;
    setSavingBranchEdit(true);
    setBranchFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/branches/${editingBranchId}/`, {
        method: 'PATCH',
        headers: buildAuthHeaders(token, true, selectedShopId || undefined),
        body: JSON.stringify({
          name: editBranchName.trim(),
          slug: editBranchSlug.trim(),
          address: editBranchAddress.trim(),
          phone: editBranchPhone.trim(),
          opening_hours: editBranchHours.trim(),
        }),
      });
      if (!res.ok) throw new Error('branch-update-failed');
      setEditingBranchId(null);
      setBranchFeedback({ type: 'success', text: t('dashboard.branches.updatedSuccess') });
      if (user) await fetchDashboardData(token, user.role);
    } catch {
      setBranchFeedback({ type: 'error', text: t('dashboard.branches.updateError') });
    } finally {
      setSavingBranchEdit(false);
    }
  };

  const handleDeleteBranch = async (branch: PrintShopBranch) => {
    if (!token) return;
    if (!window.confirm(t('dashboard.branches.confirmDelete', { name: branch.name }))) {
      return;
    }
    setDeletingBranchId(branch.id);
    setBranchFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/branches/${branch.id}/`, {
        method: 'DELETE',
        headers: buildAuthHeaders(token, false, selectedShopId || undefined),
      });
      if (!res.ok) throw new Error('branch-delete-failed');
      const data = await res.json().catch(() => ({}));
      if (editingBranchId === branch.id) setEditingBranchId(null);
      setBranchFeedback({
        type: 'success',
        text: data?.archived
          ? t('dashboard.branches.archivedSuccess')
          : t('dashboard.branches.deletedSuccess'),
      });
      if (user) await fetchDashboardData(token, user.role);
    } catch {
      setBranchFeedback({ type: 'error', text: t('dashboard.branches.deleteError') });
    } finally {
      setDeletingBranchId(null);
    }
  };

  const escapeHtml = (val: string) =>
    val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const generateBranchPosterPdf = async (branch: PrintShopBranch, mode: 'print' | 'download') => {
    const container = document.querySelector(`[data-qr-branch="${branch.id}"]`);
    const svgEl = container?.querySelector('svg');
    if (!svgEl) return;

    const svgClone = svgEl.cloneNode(true) as SVGElement;
    svgClone.setAttribute('width', '340');
    svgClone.setAttribute('height', '340');
    const svgMarkup = new XMLSerializer().serializeToString(svgClone);
    const orderUrl = `${window.location.origin}/print/${branch.slug}`;

    const wrapper = document.createElement('div');
    wrapper.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
    wrapper.style.position = 'fixed';
    wrapper.style.left = '-99999px';
    wrapper.style.top = '0';
    wrapper.style.width = '794px';
    wrapper.style.height = '1123px';
    wrapper.style.background = '#FFFFFF';
    wrapper.style.padding = '56px';
    wrapper.style.boxSizing = 'border-box';
    wrapper.style.fontFamily = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    wrapper.style.color = '#18232E';
    wrapper.innerHTML = `
      <div style="width:100%;height:100%;border:4px solid #172B3A;border-radius:28px;padding:48px 40px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;background:#FFFFFF;">
        <div style="display:flex;flex-direction:column;align-items:center;gap:14px;">
          <div style="padding:10px 24px;border-radius:999px;background:#172B3A;color:#C8A44D;font-weight:800;font-size:15px;letter-spacing:0.08em;text-transform:uppercase;">
            ${escapeHtml(t('shared.brandName'))}
          </div>
          <h1 style="margin:8px 0 0;font-size:36px;font-weight:800;color:#172B3A;line-height:1.2;">
            ${escapeHtml(branch.name)}
          </h1>
          <div style="font-size:16px;color:#335A79;line-height:1.6;">
            ${branch.address ? `<div>${escapeHtml(branch.address)}</div>` : ''}
            ${branch.phone ? `<div dir="ltr" style="margin-top:4px;font-weight:600;">${escapeHtml(branch.phone)}</div>` : ''}
          </div>
        </div>

        <div style="padding:28px;border-radius:28px;border:3px solid #C8A44D;background:#F6F4EE;display:inline-flex;align-items:center;justify-content:center;">
          <div style="background:#FFFFFF;padding:18px;border-radius:18px;display:inline-flex;">
            ${svgMarkup}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;width:100%;">
          <div style="font-size:24px;font-weight:800;color:#172B3A;">
            ${escapeHtml(t('dashboard.branches.qrTitle'))}
          </div>
          <div style="font-size:17px;color:#475569;max-width:520px;line-height:1.4;">
            ${escapeHtml(t('dashboard.branches.qrSubtitle'))}
          </div>
          <div dir="ltr" style="margin-top:8px;padding:12px 20px;border-radius:12px;background:#F6F4EE;border:1px solid rgba(23,43,58,0.15);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px;color:#172B3A;word-break:break-all;">
            ${escapeHtml(orderUrl)}
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(wrapper);
    try {
      const canvas = await html2canvas(wrapper, {
        scale: 2,
        backgroundColor: '#FFFFFF',
        useCORS: true,
        logging: false,
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
      if (mode === 'download') {
        pdf.save(`affiche-qr-${branch.slug}.pdf`);
      } else {
        pdf.autoPrint();
        const blobUrl = pdf.output('bloburl');
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      }
    } finally {
      if (document.body.contains(wrapper)) {
        document.body.removeChild(wrapper);
      }
    }
  };

  const handlePrintBranchPoster = (branch: PrintShopBranch) => {
    void generateBranchPosterPdf(branch, 'print');
  };

  const handleDownloadBranchPosterPdf = (branch: PrintShopBranch) => {
    void generateBranchPosterPdf(branch, 'download');
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !memberUsername.trim() || !memberPassword) return;
    setAddingMember(true);
    setTeamFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/team/`, {
        method: 'POST',
        headers: buildAuthHeaders(token, true),
        body: JSON.stringify({
          username: memberUsername.trim(),
          email: memberEmail.trim(),
          password: memberPassword,
          role: memberRole,
          branch: memberBranch || null,
        }),
      });
      if (!res.ok) throw new Error('team-failed');
      setMemberUsername('');
      setMemberEmail('');
      setMemberPassword('');
      setMemberRole('operator');
      setMemberBranch('');
      setTeamFeedback({ type: 'success', text: t('dashboard.team.addedSuccess') });
      if (user) await fetchDashboardData(token, user.role);
    } catch {
      setTeamFeedback({ type: 'error', text: t('dashboard.team.addError') });
    } finally {
      setAddingMember(false);
    }
  };

  const handleUpdateMember = async (
    member: PrintShopUser,
    updates: { role?: UserRole; is_active?: boolean }
  ) => {
    if (!token) return;
    setTeamFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/printshops/team/`, {
        method: 'POST',
        headers: buildAuthHeaders(token, true, selectedShopId || undefined),
        body: JSON.stringify({
          membership_id: member.id,
          ...updates,
        }),
      });
      if (!res.ok) throw new Error('team-update-failed');
      setTeamFeedback({ type: 'success', text: t('dashboard.team.updatedSuccess') });
      if (user) await fetchDashboardData(token, user.role);
    } catch {
      setTeamFeedback({ type: 'error', text: t('dashboard.team.updateError') });
    }
  };

  const handleDeleteMember = async (member: PrintShopUser) => {
    if (!token) return;
    if (!window.confirm(t('dashboard.team.confirmDelete', { username: member.username }))) {
      return;
    }
    setTeamFeedback(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/printshops/team/?membership_id=${encodeURIComponent(String(member.id))}`,
        {
          method: 'DELETE',
          headers: buildAuthHeaders(token, false, selectedShopId || undefined),
        }
      );
      if (!res.ok) throw new Error('team-delete-failed');
      setTeamFeedback({ type: 'success', text: t('dashboard.team.deletedSuccess') });
      if (user) await fetchDashboardData(token, user.role);
    } catch {
      setTeamFeedback({ type: 'error', text: t('dashboard.team.deleteError') });
    }
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (branchFilter !== 'all' && getOrderBranchId(order) !== branchFilter) return false;
      if (!q) return true;
      return (
        order.reference.toLowerCase().includes(q) ||
        order.customer_name.toLowerCase().includes(q) ||
        order.customer_phone.toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter, branchFilter]);

  const stats = useMemo(() => {
    const pending = orders.filter((o) =>
      ['new', 'to_verify', 'awaiting_quote', 'quote_sent', 'awaiting_validation', 'awaiting_payment'].includes(o.status)
    ).length;
    const prod = orders.filter((o) => ['validated', 'in_production', 'quality_check'].includes(o.status)).length;
    const ready = orders.filter((o) => ['completed', 'ready_for_pickup', 'delivered'].includes(o.status)).length;
    return { total: orders.length, pending, prod, ready };
  }, [orders]);

  // Session loading / redirecting to unified AdminLockScreen
  if (checkingSession || !token || !user) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="min-h-screen bg-[#F6F4EE] text-[#18232E] flex items-center justify-center p-6"
      >
        <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-white border border-[#172B3A]/10 shadow-sm">
          <RefreshCw className="w-5 h-5 animate-spin text-[#335A79]" />
          <span className="text-sm font-semibold">{t('dashboard.auth.sessionChecking')}</span>
        </div>
      </div>
    );
  }

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F6F4EE] text-[#18232E] pb-20 print:bg-white print:pb-0 print:min-h-0">
      {/* Header */}
      <header className="bg-[#172B3A] text-white border-b border-[#C8A44D]/30 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#335A79] border border-[#C8A44D]/40 flex items-center justify-center text-[#C8A44D]">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif font-extrabold text-lg sm:text-xl">{t('dashboard.header.title')}</h1>
                {user.shop_name && (
                  <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-[#C8A44D]/20 text-[#C8A44D] text-[11px] font-bold">
                    {user.shop_name}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">{t('dashboard.header.subtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {shops.length > 1 && (
              <select
                value={selectedShopId || String(user.shop_id || '')}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedShopId(nextId);
                  if (token) void fetchDashboardData(token, user.role, nextId);
                }}
                aria-label={user.shop_name || ''}
                className="px-2.5 py-1 rounded-lg bg-[#18232E] text-white border border-white/20 text-xs font-semibold"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            <span className="px-3 py-1 rounded-full bg-[#335A79] text-xs font-semibold flex items-center gap-1.5">
              <span>{user.username}</span>
              <span className="text-[#C8A44D]">•</span>
              <span>{t(`shared.roles.${user.role}`)}</span>
            </span>

            <LanguageSwitcher className="hidden md:inline-flex bg-[#18232E] text-white border-white/20" compact />

            <button
              type="button"
              onClick={() => fetchDashboardData(token, user.role)}
              disabled={loadingData}
              className="px-3 py-1.5 rounded-lg bg-[#335A79] hover:bg-[#335A79]/80 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>{t('dashboard.header.refresh')}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('dashboard.header.logout')}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 print:hidden">
          {[
            { label: t('dashboard.stats.totalOrders'), value: stats.total, icon: Package },
            { label: t('dashboard.stats.pendingOrders'), value: stats.pending, icon: FileText },
            { label: t('dashboard.stats.inProduction'), value: stats.prod, icon: Layers },
            { label: t('dashboard.stats.readyOrders'), value: stats.ready, icon: CheckCircle2 },
          ].map((stat, idx) => {
            const IconComp = stat.icon;
            return (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-[#172B3A]/10 p-4 flex items-center justify-between shadow-sm"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                  <p className="text-2xl font-extrabold text-[#172B3A] mt-1">{stat.value}</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#F6F4EE] text-[#335A79] flex items-center justify-center">
                  <IconComp className="w-5 h-5" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Role-aware Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#172B3A]/10 pb-3 print:hidden">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors ${
              activeTab === 'orders'
                ? 'bg-[#172B3A] text-white'
                : 'bg-white text-[#172B3A] border border-[#172B3A]/15 hover:bg-[#C8A44D]/15'
            }`}
          >
            <Package className="w-4 h-4 text-[#C8A44D]" />
            <span>{t('dashboard.tabs.orders')}</span>
          </button>

          {canManageQuotes && (
            <button
              type="button"
              onClick={() => setActiveTab('quotes')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors ${
                activeTab === 'quotes'
                  ? 'bg-[#172B3A] text-white'
                  : 'bg-white text-[#172B3A] border border-[#172B3A]/15 hover:bg-[#C8A44D]/15'
              }`}
            >
              <Receipt className="w-4 h-4 text-[#C8A44D]" />
              <span>{t('dashboard.tabs.quotes')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('branches')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors ${
              activeTab === 'branches'
                ? 'bg-[#172B3A] text-white'
                : 'bg-white text-[#172B3A] border border-[#172B3A]/15 hover:bg-[#C8A44D]/15'
            }`}
          >
            <QrCode className="w-4 h-4 text-[#C8A44D]" />
            <span>{t('dashboard.tabs.branches')}</span>
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors ${
                activeTab === 'team'
                  ? 'bg-[#172B3A] text-white'
                  : 'bg-white text-[#172B3A] border border-[#172B3A]/15 hover:bg-[#C8A44D]/15'
              }`}
            >
              <Users className="w-4 h-4 text-[#C8A44D]" />
              <span>{t('dashboard.tabs.team')}</span>
            </button>
          )}
        </div>

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-[#172B3A]/10 p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('dashboard.orders.searchPlaceholder')}
                  className="w-full ps-10 pe-4 py-2 rounded-xl border border-[#172B3A]/15 bg-[#F6F4EE]/50 text-sm focus:outline-none focus:border-[#335A79]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#172B3A]/15 bg-[#F6F4EE]/50 text-xs font-semibold text-[#172B3A]"
                >
                  <option value="all">{t('dashboard.orders.allStatuses')}</option>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t(`shared.statuses.${st}`)}
                    </option>
                  ))}
                </select>

                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#172B3A]/15 bg-[#F6F4EE]/50 text-xs font-semibold text-[#172B3A]"
                >
                  <option value="all">{t('dashboard.orders.allBranches')}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#172B3A]/10 overflow-hidden shadow-sm">
              {loadingData && orders.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">{t('dashboard.orders.loading')}</div>
              ) : filteredOrders.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">{t('dashboard.orders.empty')}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#172B3A] text-white text-xs">
                      <tr>
                        <th className="py-3 px-4 text-start">{t('dashboard.orders.columns.reference')}</th>
                        <th className="py-3 px-4 text-start">{t('dashboard.orders.columns.customer')}</th>
                        <th className="py-3 px-4 text-start">{t('dashboard.orders.columns.branch')}</th>
                        <th className="py-3 px-4 text-start">{t('dashboard.orders.columns.status')}</th>
                        <th className="py-3 px-4 text-start">{t('dashboard.orders.columns.total')}</th>
                        <th className="py-3 px-4 text-start">{t('dashboard.orders.columns.date')}</th>
                        <th className="py-3 px-4 text-end">{t('dashboard.orders.columns.actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-[#F6F4EE]/60 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-[#172B3A]" dir="ltr">
                            {order.reference}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#18232E]">{order.customer_name}</div>
                            <div className="text-xs text-slate-500" dir="ltr">
                              {order.customer_phone}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-slate-600">
                            {getOrderBranchName(order, branches)}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusBadgeClass(
                                order.status
                              )}`}
                            >
                              {t(`shared.statuses.${order.status}`, { defaultValue: order.status })}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-bold text-[#172B3A]">
                            {order.total_amount !== null && order.total_amount !== undefined
                              ? formatCurrency(Number(order.total_amount), order.currency || currency)
                              : '—'}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500">
                            {formatDate(order.created_at)}
                          </td>
                          <td className="py-3 px-4 text-end">
                            <button
                              type="button"
                              onClick={() => openOrderDetail(order)}
                              className="px-3 py-1.5 rounded-lg bg-[#335A79] hover:bg-[#172B3A] text-white text-xs font-bold transition-colors"
                            >
                              {t('dashboard.orders.viewDetails')}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* QUOTES TAB */}
        {activeTab === 'quotes' && canManageQuotes && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-2xl border border-[#172B3A]/10 p-5 space-y-4 shadow-sm">
                <div>
                  <h2 className="font-serif font-extrabold text-lg text-[#172B3A]">{t('dashboard.quotes.title')}</h2>
                  <p className="text-xs text-slate-500">{t('dashboard.quotes.subtitle')}</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#172B3A] mb-1.5">
                    {t('dashboard.quotes.selectOrderLabel')}
                  </label>
                  <select
                    value={quoteOrderId}
                    onChange={(e) => setQuoteOrderId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#172B3A]/20 bg-[#F6F4EE]/50 text-sm font-semibold"
                  >
                    <option value="">{t('dashboard.quotes.selectOrderPlaceholder')}</option>
                    {orders.map((o) => (
                      <option key={o.id} value={String(o.id)}>
                        {o.reference} — {o.customer_name}
                      </option>
                    ))}
                  </select>
                </div>

                {!selectedQuoteOrder ? (
                  <p className="text-xs text-slate-500 py-4">{t('dashboard.quotes.noOrderSelected')}</p>
                ) : (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#335A79]">
                      {t('dashboard.quotes.orderQuotesTitle')}
                    </h3>
                    {!selectedQuoteOrder.quotes || selectedQuoteOrder.quotes.length === 0 ? (
                      <p className="text-xs text-slate-500">{t('dashboard.orders.noQuotes')}</p>
                    ) : (
                      selectedQuoteOrder.quotes.map((q) => (
                        <div
                          key={q.id}
                          className="p-3.5 rounded-xl border border-[#172B3A]/15 bg-[#F6F4EE]/60 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#172B3A]">
                              {t(`shared.quoteStatuses.${q.status}`)}
                            </span>
                            <span className="text-sm font-extrabold text-[#172B3A]">
                              {formatCurrency(Number(q.total_amount || 0), currency)}
                            </span>
                          </div>
                          {q.invoice_number ? (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 text-[11px] font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{t('dashboard.quotes.invoiceBadge')}</span>
                              <span>·</span>
                              <span>{t('dashboard.quotes.invoiceNumber', { number: q.invoice_number })}</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleConvertToInvoice(q.id)}
                              disabled={convertingQuoteId === q.id}
                              className="w-full py-2 rounded-lg bg-[#C8A44D] hover:bg-[#b5923e] text-[#18232E] text-xs font-bold transition-colors disabled:opacity-60"
                            >
                              {convertingQuoteId === q.id
                                ? t('dashboard.quotes.converting')
                                : t('dashboard.quotes.convertToInvoice')}
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <form
                onSubmit={handleCreateQuote}
                className="bg-white rounded-2xl border border-[#172B3A]/10 p-5 space-y-4 shadow-sm"
              >
                <h3 className="font-serif font-extrabold text-base text-[#172B3A]">
                  {t('dashboard.quotes.createTitle')}
                </h3>

                {quoteFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                      quoteFeedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{quoteFeedback.text}</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  {quoteLines.map((line, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          {t('dashboard.quotes.designation')}
                        </label>
                        <input
                          type="text"
                          required
                          value={line.designation}
                          onChange={(e) =>
                            setQuoteLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, designation: e.target.value } : l))
                            )
                          }
                          placeholder={t('dashboard.quotes.designationPlaceholder')}
                          className="w-full px-3 py-2 rounded-lg border border-[#172B3A]/20 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          {t('dashboard.quotes.quantity')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={line.quantity}
                          onChange={(e) =>
                            setQuoteLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, quantity: Number(e.target.value) } : l))
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-[#172B3A]/20 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          {t('dashboard.quotes.unitPrice')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={line.unit_price}
                          onChange={(e) =>
                            setQuoteLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, unit_price: Number(e.target.value) } : l))
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-[#172B3A]/20 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        {quoteLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setQuoteLines((prev) => prev.filter((_, i) => i !== idx))}
                            title={t('dashboard.quotes.removeLine')}
                            className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setQuoteLines((prev) => [...prev, { designation: '', quantity: 1, unit_price: 0 }])
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#335A79] hover:text-[#172B3A]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('dashboard.quotes.addLine')}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-[#172B3A] mb-1">
                      {t('dashboard.quotes.discount')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={quoteDiscount}
                      onChange={(e) => setQuoteDiscount(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#172B3A] mb-1">
                      {t('dashboard.quotes.extraFees')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={quoteExtraFees}
                      onChange={(e) => setQuoteExtraFees(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#172B3A] mb-1">
                      {t('dashboard.quotes.validUntil')}
                    </label>
                    <input
                      type="date"
                      value={quoteValidUntil}
                      onChange={(e) => setQuoteValidUntil(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#172B3A] mb-1">
                    {t('dashboard.quotes.notes')}
                  </label>
                  <textarea
                    rows={2}
                    value={quoteNotes}
                    onChange={(e) => setQuoteNotes(e.target.value)}
                    placeholder={t('dashboard.quotes.notesPlaceholder')}
                    className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                  />
                </div>

                <div className="p-4 rounded-xl bg-[#F6F4EE] flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-600">
                    {t('dashboard.quotes.subtotal')}:{' '}
                    <span className="font-bold text-[#172B3A]">{formatCurrency(quoteSubtotal, currency)}</span>
                  </div>
                  <div className="text-base font-extrabold text-[#172B3A]">
                    {t('dashboard.quotes.total')}: {formatCurrency(quoteTotal, currency)}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!quoteOrderId || submittingQuote}
                  className="w-full py-3 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Send className="w-4 h-4 text-[#C8A44D]" />
                  <span>{submittingQuote ? t('dashboard.quotes.submitting') : t('dashboard.quotes.submitQuote')}</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* BRANCHES & QR TAB */}
        {activeTab === 'branches' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div>
                <h2 className="font-serif font-extrabold text-lg text-[#172B3A]">{t('dashboard.branches.title')}</h2>
                <p className="text-xs text-slate-500">{t('dashboard.branches.subtitle')}</p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-[#C8A44D] hover:bg-[#b5923e] text-[#18232E] text-xs font-bold flex items-center gap-2"
              >
                <Printer className="w-4 h-4" />
                <span>{t('dashboard.branches.printQr')}</span>
              </button>
            </div>

            {canManageQuotes && (
              <form
                onSubmit={handleCreateBranch}
                className="bg-white rounded-2xl border border-[#172B3A]/10 p-5 space-y-4 shadow-sm print:hidden"
              >
                <h3 className="font-bold text-sm text-[#172B3A]">{t('dashboard.branches.createTitle')}</h3>
                {branchFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-semibold ${
                      branchFeedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {branchFeedback.text}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder={t('dashboard.branches.namePlaceholder')}
                    aria-label={t('dashboard.branches.nameLabel')}
                    className="px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                  />
                  <input
                    type="text"
                    value={branchAddress}
                    onChange={(e) => setBranchAddress(e.target.value)}
                    placeholder={t('dashboard.branches.addressPlaceholder')}
                    aria-label={t('dashboard.branches.addressLabel')}
                    className="px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                  />
                  <input
                    type="text"
                    value={branchPhone}
                    onChange={(e) => setBranchPhone(e.target.value)}
                    placeholder={t('dashboard.branches.phonePlaceholder')}
                    aria-label={t('dashboard.branches.phoneLabel')}
                    className="px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                  />
                  <input
                    type="text"
                    value={branchHours}
                    onChange={(e) => setBranchHours(e.target.value)}
                    placeholder={t('dashboard.branches.hoursPlaceholder')}
                    aria-label={t('dashboard.branches.hoursLabel')}
                    className="px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingBranch}
                  className="px-5 py-2.5 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white text-xs font-bold flex items-center gap-2"
                >
                  <Plus className="w-4 h-4 text-[#C8A44D]" />
                  <span>{creatingBranch ? t('dashboard.branches.creating') : t('dashboard.branches.createButton')}</span>
                </button>
              </form>
            )}

            {branches.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#172B3A]/10 p-8 text-center text-sm text-slate-500">
                {t('dashboard.branches.empty')}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 print:grid-cols-2 print:gap-6">
                {branches.map((branch) => {
                  const orderUrl = `${window.location.origin}/print/${branch.slug}`;
                  return (
                    <div
                      key={branch.id}
                      className="bg-white rounded-3xl border border-[#172B3A]/15 p-5 shadow-sm flex flex-col justify-between gap-4 break-inside-avoid print:shadow-none print:border-[#172B3A]/30 print:p-6"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-serif font-extrabold text-base text-[#172B3A] flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-[#C8A44D] shrink-0" />
                            <span>{branch.name}</span>
                          </h3>
                          {canManageQuotes && (
                            <div className="flex items-center gap-1 print:hidden shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditBranch(branch)}
                                aria-label={t('dashboard.branches.editButton')}
                                title={t('dashboard.branches.editButton')}
                                className="p-1.5 rounded-lg border border-[#172B3A]/15 hover:bg-[#F6F4EE] text-[#335A79]"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteBranch(branch)}
                                disabled={deletingBranchId === branch.id}
                                aria-label={t('dashboard.branches.deleteButton')}
                                title={t('dashboard.branches.deleteButton')}
                                className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        {editingBranchId === branch.id ? (
                          <form onSubmit={handleUpdateBranch} className="space-y-2 pt-2 print:hidden">
                            <input
                              type="text"
                              required
                              value={editBranchName}
                              onChange={(e) => setEditBranchName(e.target.value)}
                              placeholder={t('dashboard.branches.namePlaceholder')}
                              aria-label={t('dashboard.branches.nameLabel')}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#172B3A]/20 text-xs"
                            />
                            <input
                              type="text"
                              value={editBranchSlug}
                              onChange={(e) => setEditBranchSlug(e.target.value)}
                              placeholder={t('dashboard.branches.slugPlaceholder')}
                              aria-label={t('dashboard.branches.slugInputLabel')}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#172B3A]/20 text-xs font-mono"
                              dir="ltr"
                            />
                            <input
                              type="text"
                              value={editBranchAddress}
                              onChange={(e) => setEditBranchAddress(e.target.value)}
                              placeholder={t('dashboard.branches.addressPlaceholder')}
                              aria-label={t('dashboard.branches.addressLabel')}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#172B3A]/20 text-xs"
                            />
                            <input
                              type="text"
                              value={editBranchPhone}
                              onChange={(e) => setEditBranchPhone(e.target.value)}
                              placeholder={t('dashboard.branches.phonePlaceholder')}
                              aria-label={t('dashboard.branches.phoneLabel')}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#172B3A]/20 text-xs"
                              dir="ltr"
                            />
                            <input
                              type="text"
                              value={editBranchHours}
                              onChange={(e) => setEditBranchHours(e.target.value)}
                              placeholder={t('dashboard.branches.hoursPlaceholder')}
                              aria-label={t('dashboard.branches.hoursLabel')}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#172B3A]/20 text-xs"
                            />
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="submit"
                                disabled={savingBranchEdit}
                                className="flex-1 py-1.5 px-3 rounded-lg bg-[#172B3A] hover:bg-[#335A79] text-white text-xs font-bold"
                              >
                                {savingBranchEdit ? t('dashboard.branches.savingEdit') : t('dashboard.branches.saveEdit')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingBranchId(null)}
                                className="py-1.5 px-3 rounded-lg border border-[#172B3A]/20 text-xs font-semibold text-slate-600"
                              >
                                {t('dashboard.branches.cancelEdit')}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <p className="text-[11px] font-mono text-[#335A79]">
                              {t('dashboard.branches.slugLabel', { slug: branch.slug })}
                            </p>
                            {branch.address && (
                              <p className="text-xs text-slate-600 flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{branch.address}</span>
                              </p>
                            )}
                            {branch.phone && (
                              <p className="text-xs text-slate-600 flex items-center gap-1.5" dir="ltr">
                                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{branch.phone}</span>
                              </p>
                            )}
                          </>
                        )}
                      </div>

                      <div className="p-4 rounded-2xl bg-[#F6F4EE] border border-[#172B3A]/10 flex flex-col items-center text-center gap-2">
                        <p className="text-xs font-bold text-[#172B3A]">{t('dashboard.branches.qrTitle')}</p>
                        <div data-qr-branch={branch.id} className="p-2.5 bg-white rounded-xl shadow-xs">
                          <QRCodeSVG value={orderUrl} size={136} fgColor="#172B3A" bgColor="#FFFFFF" />
                        </div>
                        <p className="text-[11px] text-slate-500">{t('dashboard.branches.qrSubtitle')}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 print:hidden">
                        <button
                          type="button"
                          onClick={() => handlePrintBranchPoster(branch)}
                          className="py-2 px-3 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#C8A44D]" />
                          <span>{t('dashboard.branches.printPoster')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadBranchPosterPdf(branch)}
                          className="py-2 px-3 rounded-xl border border-[#172B3A]/20 hover:bg-[#F6F4EE] text-xs font-bold text-[#172B3A] flex items-center justify-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{t('dashboard.branches.downloadPosterPdf')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyBranchLink(branch.slug)}
                          className="py-2 px-3 rounded-xl border border-[#172B3A]/20 hover:bg-[#F6F4EE] text-xs font-bold text-[#172B3A] flex items-center justify-center gap-1.5"
                        >
                          {copiedSlug === branch.slug ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>{t('dashboard.branches.copied')}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{t('dashboard.branches.copyLink')}</span>
                            </>
                          )}
                        </button>
                        <a
                          href={`/print/${branch.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-2 px-3 rounded-xl bg-[#335A79] hover:bg-[#172B3A] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{t('dashboard.branches.openOrderPage')}</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TEAM TAB (Owner only) */}
        {activeTab === 'team' && isOwner && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5">
              <form
                onSubmit={handleAddMember}
                className="bg-white rounded-2xl border border-[#172B3A]/10 p-5 space-y-4 shadow-sm"
              >
                <div>
                  <h2 className="font-serif font-extrabold text-lg text-[#172B3A]">{t('dashboard.team.addTitle')}</h2>
                  <p className="text-xs text-slate-500">{t('dashboard.team.subtitle')}</p>
                </div>

                {teamFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-semibold ${
                      teamFeedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {teamFeedback.text}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-[#172B3A] mb-1">
                    {t('dashboard.team.usernameLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={memberUsername}
                    onChange={(e) => setMemberUsername(e.target.value)}
                    placeholder={t('dashboard.team.usernamePlaceholder')}
                    className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#172B3A] mb-1">
                    {t('dashboard.team.emailLabel')}
                  </label>
                  <input
                    type="email"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder={t('dashboard.team.emailPlaceholder')}
                    className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#172B3A] mb-1">
                    {t('dashboard.team.passwordLabel')}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    placeholder={t('dashboard.team.passwordPlaceholder')}
                    className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#172B3A] mb-1">
                      {t('dashboard.team.roleLabel')}
                    </label>
                    <select
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value as UserRole)}
                      className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                    >
                      <option value="manager">{t('shared.roles.manager')}</option>
                      <option value="operator">{t('shared.roles.operator')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#172B3A] mb-1">
                      {t('dashboard.team.branchLabel')}
                    </label>
                    <select
                      value={memberBranch}
                      onChange={(e) => setMemberBranch(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                    >
                      <option value="">{t('dashboard.team.allBranchesOption')}</option>
                      {branches.map((b) => (
                        <option key={b.id} value={String(b.id)}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={addingMember}
                  className="w-full py-3 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white font-bold text-sm flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4 text-[#C8A44D]" />
                  <span>{addingMember ? t('dashboard.team.adding') : t('dashboard.team.addButton')}</span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#172B3A]/10 p-5 space-y-4 shadow-sm">
              <h3 className="font-serif font-extrabold text-base text-[#172B3A]">{t('dashboard.team.title')}</h3>
              {team.length === 0 ? (
                <p className="text-sm text-slate-500">{t('dashboard.team.empty')}</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {team.map((member) => {
                    const isActive = member.is_active !== false;
                    const isSelf = member.username === user.username;
                    return (
                      <div key={member.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#172B3A]">{member.username}</p>
                          <p className="text-xs text-slate-500">
                            {t(`shared.roles.${member.role}`)}
                            {member.branch_name ? ` · ${member.branch_name}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <select
                            value={member.role}
                            disabled={isSelf}
                            onChange={(e) =>
                              handleUpdateMember(member, { role: e.target.value as UserRole })
                            }
                            aria-label={t('dashboard.team.roleLabel')}
                            className="px-2 py-1 rounded-lg border border-[#172B3A]/20 text-xs font-semibold text-[#172B3A] bg-[#F6F4EE]/60 disabled:opacity-60"
                          >
                            <option value="owner">{t('shared.roles.owner')}</option>
                            <option value="manager">{t('shared.roles.manager')}</option>
                            <option value="operator">{t('shared.roles.operator')}</option>
                          </select>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => handleUpdateMember(member, { is_active: !isActive })}
                            title={t('dashboard.team.toggleActive')}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors disabled:opacity-60 ${
                              isActive
                                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700'
                                : 'bg-slate-200 hover:bg-slate-300 text-slate-600'
                            }`}
                          >
                            {isActive
                              ? t('dashboard.team.activeBadge')
                              : t('dashboard.team.inactiveBadge')}
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleDeleteMember(member)}
                              aria-label={t('dashboard.team.deleteButton')}
                              title={t('dashboard.team.deleteButton')}
                              className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ORDER DETAIL DRAWER */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end print:hidden">
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold text-[#335A79]">{t('dashboard.orders.detailTitle')}</p>
                <h2 className="text-xl font-serif font-extrabold text-[#172B3A]" dir="ltr">
                  {selectedOrder.reference}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label={t('dashboard.orders.closeDetail')}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {orderFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  orderFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{orderFeedback.text}</span>
              </div>
            )}

            {/* Customer Info & WhatsApp */}
            <div className="p-4 rounded-2xl bg-[#F6F4EE] space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#335A79]">
                  {t('dashboard.orders.customerInfo')}
                </h3>
                <button
                  type="button"
                  onClick={() => handleOpenWhatsApp(selectedOrder.id)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{t('dashboard.orders.whatsappButton')}</span>
                </button>
              </div>
              <p className="text-sm font-bold text-[#172B3A]">{selectedOrder.customer_name}</p>
              <p className="text-xs text-slate-600" dir="ltr">
                {t('dashboard.orders.phone')}: {selectedOrder.customer_phone}
              </p>
              {selectedOrder.customer_email && (
                <p className="text-xs text-slate-600">
                  {t('dashboard.orders.email')}: {selectedOrder.customer_email}
                </p>
              )}
              {selectedOrder.global_instructions && (
                <p className="text-xs text-slate-700 pt-1 border-t border-[#172B3A]/10">
                  <span className="font-bold">{t('dashboard.orders.notes')}:</span>{' '}
                  {selectedOrder.global_instructions}
                </p>
              )}
            </div>

            {/* Items */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#335A79]">
                {t('dashboard.orders.itemsTitle')}
              </h3>
              {!selectedOrder.items || selectedOrder.items.length === 0 ? (
                <p className="text-xs text-slate-500">{t('tracking.items.empty')}</p>
              ) : (
                selectedOrder.items.map((item) => (
                  <div key={item.id} className="p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-[#172B3A]">
                      <span>
                        {item.document_type} · {item.format_name}
                      </span>
                      <span>{t('tracking.items.quantityLabel', { count: item.quantity })}</span>
                    </div>
                    <p className="text-slate-600">
                      {t(`shared.colorModes.${item.color_mode}`, { defaultValue: item.color_mode })} ·{' '}
                      {t(`shared.sides.${item.sides}`, { defaultValue: item.sides })} · {item.paper_type}
                    </p>
                    {item.finishing_options && item.finishing_options.length > 0 && (
                      <p className="text-[#335A79] font-medium">{item.finishing_options.join(', ')}</p>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Private Files */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#335A79]">
                {t('dashboard.orders.filesTitle')}
              </h3>
              {!selectedOrder.files || selectedOrder.files.length === 0 ? (
                <p className="text-xs text-slate-500">{t('dashboard.orders.noFiles')}</p>
              ) : (
                selectedOrder.files.map((file) => (
                  <div
                    key={file.id}
                    className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#172B3A] truncate">{file.original_name}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadFile(file.id)}
                      disabled={downloadingFileId === file.id}
                      className="px-3 py-1.5 rounded-lg bg-[#172B3A] hover:bg-[#335A79] text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5 text-[#C8A44D]" />
                      <span>
                        {downloadingFileId === file.id
                          ? t('dashboard.orders.downloadingFile')
                          : t('dashboard.orders.downloadFile')}
                      </span>
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Status Transition */}
            <form onSubmit={handleTransitionOrder} className="p-4 rounded-2xl border border-[#172B3A]/15 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#335A79]">
                {t('dashboard.orders.transitionTitle')}
              </h3>
              <div>
                <label className="block text-xs font-bold text-[#172B3A] mb-1">
                  {t('dashboard.orders.nextStatusLabel')}
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm font-semibold"
                >
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t(`shared.statuses.${st}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#172B3A] mb-1">
                  {t('dashboard.orders.transitionNoteLabel')}
                </label>
                <input
                  type="text"
                  value={transitionNote}
                  onChange={(e) => setTransitionNote(e.target.value)}
                  placeholder={t('dashboard.orders.transitionNotePlaceholder')}
                  className="w-full px-3 py-2 rounded-xl border border-[#172B3A]/20 text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={transitioning}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#172B3A] hover:bg-[#335A79] text-white text-xs font-bold transition-colors disabled:opacity-60"
                >
                  {t('dashboard.orders.applyTransition')}
                </button>
                {canManageQuotes && (
                  <button
                    type="button"
                    onClick={() => jumpToQuoteForOrder(selectedOrder)}
                    className="py-2.5 px-4 rounded-xl bg-[#C8A44D] hover:bg-[#b5923e] text-[#18232E] text-xs font-bold"
                  >
                    {t('dashboard.orders.createQuoteForOrder')}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default GraphistePrintDashboard;
