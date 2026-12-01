import React from 'react';
import { motion } from 'framer-motion';
import { MessageSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BriefData } from '../../types';

interface Step3MessageProps {
  formData: Partial<BriefData>;
  setFormData: (data: Partial<BriefData>) => void;
  direction: number;
  stepVariants: any;
}

const AUDIENCE_CHIP_DEFS = [
  { key: 'disciples', value: 'Disciples & Talibés' },
  { key: 'dignitaires', value: 'Dignitaires Religieux' },
  { key: 'jeunes', value: 'Jeunes & Étudiants' },
  { key: 'entrepreneurs', value: 'Entrepreneurs & Partenaires' },
  { key: 'familles', value: 'Familles' },
  { key: 'femmes', value: 'Femmes & Dahira Féminin' },
  { key: 'grandPublic', value: 'Grand Public' },
];

export const Step3Message: React.FC<Step3MessageProps> = ({ formData, setFormData, direction, stepVariants }) => {
  const { t } = useTranslation('brief');

  const handleChipToggle = (chipValue: string) => {
    const currentChips = formData.targetAudienceChips || [];
    if (currentChips.includes(chipValue)) {
      setFormData({ ...formData, targetAudienceChips: currentChips.filter(c => c !== chipValue) });
    } else {
      setFormData({ ...formData, targetAudienceChips: [...currentChips, chipValue] });
    }
  };

  return (
    <motion.div
      key="step-3"
      custom={direction}
      variants={stepVariants}
      initial="enter"
      animate="center"
      exit="exit"
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className="space-y-6"
    >
      <div className="border-b border-slate-800 pb-3">
        <h3 className="text-lg font-bold text-slate-100 flex items-center space-x-2">
          <MessageSquare className="w-5 h-5 text-amber-400" />
          <span>{t('step3.title')}</span>
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          {t('step3.subtitle')}
        </p>
      </div>

      <div className="space-y-5">
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center justify-between">
            <span>{t('step3.mainTitleLabel')}</span>
            <span className="text-amber-400 text-[10px]">{t('step3.required')}</span>
          </label>
          <input
            type="text"
            required
            placeholder={t('step3.mainTitlePlaceholder')}
            value={formData.mainTitle || ''}
            onChange={(e) => setFormData({ ...formData, mainTitle: e.target.value })}
            className="w-full p-4 rounded-2xl bg-slate-950 border border-amber-500/50 text-slate-100 font-bold text-lg focus:border-amber-400 focus:outline-none transition-colors shadow-inner"
          />
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-200 uppercase tracking-wider">
            {t('step3.fullTextLabel')}
          </label>
          <textarea
            rows={6}
            placeholder={t('step3.fullTextPlaceholder')}
            value={formData.fullTextContent || ''}
            onChange={(e) => setFormData({ ...formData, fullTextContent: e.target.value })}
            className="w-full p-4 rounded-2xl bg-slate-950 border border-slate-800 text-slate-100 text-sm font-mono focus:border-amber-500 focus:outline-none transition-colors"
          />
        </div>

        {/* Target Audience */}
        <div className="space-y-3 pt-2">
          <label className="text-xs font-bold text-slate-200 uppercase tracking-wider block">
            {t('step3.audienceLabel')}
          </label>
          <div className="flex flex-wrap gap-2">
            {AUDIENCE_CHIP_DEFS.map((chip) => {
              const isChecked = (formData.targetAudienceChips || []).includes(chip.value);
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => handleChipToggle(chip.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    isChecked
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {t(`step3.chips.${chip.key}`)} {isChecked ? '✓' : '+'}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </motion.div>
  );
};
