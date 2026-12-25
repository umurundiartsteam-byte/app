import { useState } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#168447] hover:bg-[#176B42] text-white font-medium transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{t('pwa.install')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setIosGuideOpen(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 font-medium transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
          }`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{t('pwa.install')}</span>
        </button>

        <Modal open={iosGuideOpen} onClose={() => setIosGuideOpen(false)} title={t('pwa.iosTitle')} maxWidthClass="max-w-sm">
          <div className="space-y-3 text-sm text-neutral-600 dark:text-neutral-300">
            <p>{t('pwa.iosStep1')}</p>
            <p>{t('pwa.iosStep2')}</p>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="w-full mt-2 py-2 rounded-lg bg-[#C92335] text-white text-sm font-medium"
            >
              {t('common.close')}
            </button>
          </div>
        </Modal>
      </>
    );
  }

  return null;
}
