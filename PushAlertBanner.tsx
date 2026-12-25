import { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppView } from '../lib/types';
import { MediaImage } from './MediaImage';

export function PushAlertBanner() {
  const { activePushAlert, dismissPushAlert, setActiveView, language, branding } = useApp();
  const [hovered, setHovered] = useState(false);
  const isFr = language === 'fr';
  const isRn = language === 'rn';

  useEffect(() => {
    if (!activePushAlert || hovered) return;
    const timer = window.setTimeout(() => {
      dismissPushAlert();
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [activePushAlert, hovered, dismissPushAlert]);

  if (!activePushAlert) return null;

  const handleOpen = () => {
    if (activePushAlert.targetView) {
      setActiveView(activePushAlert.targetView as AppView);
    }
    dismissPushAlert();
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      role="status"
      aria-live="polite"
      className="fixed top-3 left-3 right-3 sm:left-auto sm:right-4 sm:top-4 sm:w-[372px] z-[80] animate-view-enter"
    >
      <div
        onClick={handleOpen}
        className="cursor-pointer rounded-2xl bg-[#111B21]/95 dark:bg-[#111B21]/98 text-white border border-[#25D366]/35 shadow-2xl backdrop-blur-md p-3 flex items-start gap-3 hover:border-[#25D366]/65 transition-colors"
      >
        {/* Left: Mini app badge + avatar/content icon */}
        <div className="relative shrink-0 mt-0.5">
          <img
            src={branding.logoUrl}
            alt={branding.orgName}
            className="w-10 h-10 rounded-full object-cover border border-white/15"
          />
          <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#25D366] text-[#081C15] flex items-center justify-center ring-2 ring-[#111B21]">
            <BellRing className="w-2.5 h-2.5" />
          </span>
        </div>

        {/* Center: Sender + preview text */}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-white truncate">
              {activePushAlert.title}
            </p>
            <span className="text-[10px] text-[#25D366] font-medium shrink-0">
              {isFr ? 'Maintenant' : isRn ? 'Ubu' : 'Now'}
            </span>
          </div>
          {activePushAlert.actorName && (
            <p className="text-[11px] font-medium text-neutral-300 truncate">
              {activePushAlert.actorName}
            </p>
          )}
          <p className="text-xs text-neutral-200/90 line-clamp-2 leading-snug">
            {activePushAlert.body}
          </p>
        </div>

        {/* Right: Content thumbnail photo (WhatsApp-style media preview) */}
        {activePushAlert.imageUrl && (
          <div className="w-12 h-12 rounded-lg overflow-hidden bg-black shrink-0 border border-white/10 mt-0.5">
            <MediaImage
              src={activePushAlert.imageUrl}
              alt={activePushAlert.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismissPushAlert();
          }}
          aria-label={isFr ? 'Fermer' : 'Dismiss'}
          className="p-1 -mr-1 -mt-0.5 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
