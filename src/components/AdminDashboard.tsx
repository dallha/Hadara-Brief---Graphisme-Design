import React, { useState, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { BriefData, BriefStatus, UserRole } from '../types';
import { KanbanTab } from './admin/KanbanTab';
import { Project360Modal } from './admin/Project360Modal';
import { MigrationTool } from './admin/MigrationTool';
import { BillingTool } from './BillingTool';
import { LayoutDashboard, LogOut, Briefcase, FileText, Download, BarChart3 } from 'lucide-react';

const AnalyticsDashboardPanel = lazy(() => import('./admin/AnalyticsDashboardPanel').then(m => ({ default: m.AnalyticsDashboardPanel })));

interface AdminDashboardProps {
  briefs: BriefData[];
  onUpdateStatus: (briefId: string, status: BriefStatus, notes?: string) => Promise<void>;
  onLogout?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  briefs,
  onUpdateStatus,
  onLogout,
}) => {
  const { t } = useTranslation('billing');
  const [userRole] = useState<UserRole>('admin');
  const [selected360Brief, setSelected360Brief] = useState<BriefData | null>(null);
  const [activeTab, setActiveTab] = useState<'kanban' | 'billing' | 'migration' | 'analytics'>('kanban');

  // Safe parsing for briefs in case any fields are missing
  const safeBriefs = (briefs || []).map(b => ({
    ...b,
    stylePreferences: Array.isArray(b.stylePreferences) ? b.stylePreferences : [],
    targetAudienceChips: Array.isArray(b.targetAudienceChips) ? b.targetAudienceChips : [],
    attachments: Array.isArray(b.attachments) ? b.attachments : [],
  }));

  return (
    <div className="min-h-screen bg-[#0d131f] text-slate-300 font-sans flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#141c2e]/95 backdrop-blur-md border-b border-[#335A79]/30">
        <div className="flex flex-col sm:flex-row items-center justify-between px-4 sm:px-6 py-3 gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-[#816C07] to-[#F5F5DC] flex items-center justify-center shadow-lg shadow-[#816C07]/20">
              <LayoutDashboard className="w-4 h-4 sm:w-5 sm:h-5 text-slate-900" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-[#F5F5DC] tracking-tight flex items-center space-x-2">
                <span>{t('adminDashboard.brandName')}</span>
                <span className="text-[10px] uppercase font-bold tracking-widest bg-[#335A79]/30 text-[#D4C9BF] px-2 py-0.5 rounded-full border border-[#335A79]/50">
                  {activeTab === 'kanban' ? t('adminDashboard.tabs.kanban') : activeTab === 'billing' ? t('adminDashboard.tabs.billingShort') : activeTab === 'analytics' ? t('adminDashboard.tabs.analytics') : t('adminDashboard.tabs.migration')}
                </span>
              </h1>
              <p className="text-[10px] sm:text-xs text-[#D4C9BF]/70 font-mono">
                {t(`adminDashboard.subtitles.${activeTab}`)}
              </p>
            </div>
          </div>
          
          <div className="flex items-center space-x-3 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <div className="flex bg-slate-800/50 p-1 rounded-lg border border-slate-700/50 mr-4">
              <button 
                onClick={() => setActiveTab('kanban')}
                className={`px-3 py-1 flex items-center space-x-1.5 text-xs font-bold rounded-md transition-colors ${activeTab === 'kanban' ? 'bg-amber-500 text-slate-900' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('adminDashboard.tabs.kanban')}</span>
              </button>
              <button 
                onClick={() => setActiveTab('billing')}
                className={`px-3 py-1 flex items-center space-x-1.5 text-xs font-bold rounded-md transition-colors ${activeTab === 'billing' ? 'bg-amber-500 text-slate-900' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('adminDashboard.tabs.billing')}</span>
              </button>
              <button 
                onClick={() => setActiveTab('migration')}
                className={`px-3 py-1 flex items-center space-x-1.5 text-xs font-bold rounded-md transition-colors ${activeTab === 'migration' ? 'bg-amber-500 text-slate-900' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('adminDashboard.tabs.migration')}</span>
              </button>
              <button 
                onClick={() => setActiveTab('analytics')}
                className={`px-3 py-1 flex items-center space-x-1.5 text-xs font-bold rounded-md transition-colors ${activeTab === 'analytics' ? 'bg-amber-500 text-slate-900' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('adminDashboard.tabs.analytics')}</span>
              </button>
            </div>

            {onLogout && (
              <button
                onClick={onLogout}
                className="flex-shrink-0 flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 hover:border-red-500/50 transition-colors text-xs font-bold"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('adminDashboard.logout')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-2 sm:p-4 overflow-y-auto">
        {activeTab === 'kanban' && (
          <KanbanTab 
            briefs={safeBriefs} 
            userRole={userRole}
            onOpenProject360={(b) => setSelected360Brief(b)}
            onUpdateStatus={async (id, st) => onUpdateStatus(id, st)}
          />
        )}
        {activeTab === 'billing' && (
          <BillingTool />
        )}
        {activeTab === 'migration' && (
          <MigrationTool />
        )}
        {activeTab === 'analytics' && (
          <Suspense fallback={<div className="text-center py-12 text-slate-500">{t('common:actions.loading')}</div>}>
            <div className="max-w-4xl mx-auto">
              <AnalyticsDashboardPanel />
            </div>
          </Suspense>
        )}
      </main>

      {/* Modals */}
      {selected360Brief && (
        <Project360Modal 
          brief={selected360Brief}
          userRole={userRole}
          onClose={() => setSelected360Brief(null)}
          onUpdateStatus={onUpdateStatus}
          onUpdateBriefEnriched={async () => {}}
          onPrintBrief={() => window.print()}
        />
      )}
    </div>
  );
};
