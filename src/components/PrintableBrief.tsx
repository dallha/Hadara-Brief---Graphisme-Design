import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BriefData } from '../types';
import { formatDate } from '../i18n';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

interface PrintableBriefProps {
  brief: BriefData;
  onClose: () => void;
}

export const PrintableBrief: React.FC<PrintableBriefProps> = ({ brief, onClose }) => {
  const { t } = useTranslation(['brief', 'common']);
  const [isGenerating, setIsGenerating] = useState(false);

  const handleDownloadPDF = async () => {
    setIsGenerating(true);
    try {
      const element = document.getElementById('printable-brief-content');
      if (!element) return;
      
      const canvas = await html2canvas(element, { scale: 2, useCORS: true });
      const imgData = canvas.toDataURL('image/png');
      
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`Brief_Hadara_${brief.id}.pdf`);
    } catch (error) {
      console.error('Failed to generate PDF', error);
      alert(t('brief:printable.pdfError'));
    } finally {
      setIsGenerating(false);
    }
  };

  const formattedCreatedAt = formatDate(brief.createdAt, { year: 'numeric', month: '2-digit', day: '2-digit' }) || brief.createdAt;
  const formattedDesiredDelivery = formatDate(brief.desiredDeliveryDate, { year: 'numeric', month: 'short', day: 'numeric' }) || brief.desiredDeliveryDate;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 overflow-y-auto p-4 sm:p-8">
      
      {/* Control bar */}
      <div className="max-w-4xl mx-auto mb-6 flex items-center justify-between bg-slate-900 p-4 rounded-2xl border border-slate-800 text-slate-100 print:hidden">
        <div>
          <h2 className="font-serif font-bold text-base">{t('brief:printable.controlTitle')}</h2>
          <p className="text-xs text-slate-400">{t('brief:printable.controlSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => window.print()}
            className="px-5 py-2 rounded-xl bg-slate-800 text-slate-100 font-bold text-xs shadow hover:bg-slate-700"
            disabled={isGenerating}
          >
            {t('brief:printable.printClassic')}
          </button>
          <button
            onClick={handleDownloadPDF}
            className="px-5 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs shadow hover:brightness-110 flex items-center space-x-2"
            disabled={isGenerating}
          >
            {isGenerating ? <span>{t('brief:printable.generating')}</span> : <span>{t('brief:printable.downloadPdf')}</span>}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs hover:bg-slate-700"
          >
            {t('common:actions.close')}
          </button>
        </div>
      </div>

      {/* Print Paper Sheet */}
      <div id="printable-brief-content" className="max-w-4xl mx-auto bg-white text-slate-900 p-8 sm:p-12 rounded-2xl shadow-2xl space-y-8 font-sans print:shadow-none print:p-0">
        
        {/* Header Branding */}
        <div className="border-b-2 border-emerald-900 pb-6 flex items-start justify-between">
          <div>
            <span className="text-xs font-bold text-emerald-800 uppercase tracking-widest">
              {t('brief:printable.studioEyebrow')}
            </span>
            <h1 className="text-2xl font-serif font-bold text-slate-900 mt-1">
              {t('brief:printable.docTitle')}
            </h1>
            <p className="text-xs text-slate-600">
              {t('brief:printable.docSubtitle')}
            </p>
          </div>

          <div className="text-right">
            <span className="px-3 py-1 bg-amber-100 text-amber-900 font-mono font-bold text-sm rounded border border-amber-300">
              {brief.id}
            </span>
            <p className="text-[11px] text-slate-700 mt-1">
              {t('brief:printable.dateLabel', { date: formattedCreatedAt })}
            </p>
          </div>
        </div>

        {/* Client & Project Specs Grid */}
        <div className="grid grid-cols-2 gap-6 text-xs">
          
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="font-bold text-emerald-900 uppercase text-[10px]">{t('brief:printable.section1')}</p>
            <p className="font-bold text-sm text-slate-900">{brief.clientName}</p>
            <p className="text-slate-700">{t('brief:printable.orgLabel', { org: brief.organization || t('brief:confirmation.individual') })}</p>
            <p className="text-slate-700">{t('brief:printable.whatsappLabel', { whatsapp: brief.whatsapp })}</p>
            <p className="text-slate-700">{t('brief:printable.emailLabel', { email: brief.email || 'N/A' })}</p>
            <p className="text-slate-700">{t('brief:printable.cityLabel', { city: brief.cityCountry })}</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="font-bold text-emerald-900 uppercase text-[10px]">{t('brief:printable.section2')}</p>
            <p className="font-bold text-sm text-amber-800 uppercase">{brief.projectType}</p>
            <p className="text-slate-700">{t('brief:printable.formatLabel', { format: brief.technicalFormat })}</p>
            <p className="text-slate-700">{t('brief:printable.dimensionsLabel', { dimensions: brief.customDimensions || t('brief:printable.standard') })}</p>
            <p className="text-slate-700">{t('brief:printable.usageLabel', { usage: brief.usageType.toUpperCase() })}</p>
            <p className="text-slate-700">{t('brief:printable.budgetLabel', { budget: brief.budgetRange })}</p>
          </div>

        </div>

        {/* Context & Objective */}
        <div className="space-y-3 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="font-bold text-emerald-900 uppercase text-[10px]">{t('brief:printable.section3')}</p>
            <p className="text-slate-800">{brief.contextDescription}</p>
            <p className="font-semibold text-slate-900 mt-1">{t('brief:printable.primaryObjectiveLabel', { objective: brief.primaryObjective })}</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="font-bold text-emerald-900 uppercase text-[10px]">{t('brief:printable.section4')}</p>
            <p className="text-slate-800">{t('brief:printable.audienceLabel', { chips: brief.targetAudienceChips.join(', ') })}</p>
            <p className="text-slate-700">{brief.targetAudience}</p>
          </div>

          {/* Full Text Content */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="font-bold text-emerald-900 uppercase text-[10px]">{t('brief:printable.section5')}</p>
            <p className="font-bold text-base text-slate-900">"{brief.mainTitle}"</p>
            <p className="font-mono text-xs text-slate-800 whitespace-pre-wrap bg-white p-3 rounded border border-slate-300">
              {brief.fullTextContent}
            </p>
          </div>

          {/* Style & Colors */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="font-bold text-emerald-900 uppercase text-[10px]">{t('brief:printable.section6')}</p>
              <p className="text-slate-800">{t('brief:printable.stylesLabel', { styles: brief.stylePreferences.join(', ') })}</p>
              <p className="text-slate-800">{t('brief:printable.preferredColorsLabel', { colors: brief.preferredColors })}</p>
              <p className="text-slate-800">{t('brief:printable.avoidColorsLabel', { colors: brief.avoidColors })}</p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="font-bold text-emerald-900 uppercase text-[10px]">{t('brief:printable.section7')}</p>
              <p className="font-bold text-slate-900">{t('brief:printable.desiredDeliveryLabel', { date: formattedDesiredDelivery })}</p>
              {brief.criticalDeadline && (
                <p className="text-rose-700 font-semibold">{t('brief:printable.criticalDeadlineLabel', { deadline: brief.criticalDeadline })}</p>
              )}
              <p className="text-slate-600 text-[10px] pt-1">{t('brief:printable.depositAccepted')}</p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-300 pt-6 text-center text-[10px] text-slate-700 space-y-1">
          <p className="font-bold text-slate-700">{t('brief:printable.footerLine1')}</p>
          <p>{t('brief:printable.footerLine2')}</p>
          <p>{t('brief:printable.footerLine3')}</p>
        </div>

      </div>

    </div>
  );
};
