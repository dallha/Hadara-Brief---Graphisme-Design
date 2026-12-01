import React from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { motion, AnimatePresence } from 'framer-motion'
import { Download, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

function PWAReloadPrompt() {
  const { t } = useTranslation('app')
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      console.log('SW Registered: ' + r)
    },
    onRegisterError(error) {
      console.log('SW registration error', error)
    },
  })

  const close = () => {
    setOfflineReady(false)
    setNeedRefresh(false)
  }

  return (
    <AnimatePresence>
      {(offlineReady || needRefresh) && (
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 50 }}
          className="fixed bottom-24 md:bottom-28 end-4 start-4 md:start-auto md:w-96 z-[9999]"
        >
          <div className="bg-slate-900 border border-slate-700 shadow-2xl rounded-2xl p-4 flex flex-col gap-3 relative overflow-hidden">
            <div className="absolute top-0 start-0 w-full h-1 bg-amber-400" />
            <div className="flex justify-between items-start">
              <h3 className="text-white font-bold font-sans">
                {offlineReady ? t('pwa.offlineTitle') : t('pwa.updateTitle')}
              </h3>
              <button onClick={close} className="text-slate-400 hover:text-white" aria-label={t('whatsapp.close')}>
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <p className="text-slate-300 text-sm">
              {offlineReady 
                ? t('pwa.offlineDesc')
                : t('pwa.updateDesc')}
            </p>

            {needRefresh && (
              <button 
                onClick={() => updateServiceWorker(true)}
                className="bg-amber-400 text-slate-900 font-bold py-2 rounded-xl flex items-center justify-center gap-2 mt-2 hover:bg-amber-300 transition-colors"
              >
                <Download className="w-4 h-4" />
                {t('pwa.updateButton')}
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default PWAReloadPrompt
