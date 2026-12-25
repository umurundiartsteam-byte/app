import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[92dvh] flex flex-col bg-white dark:bg-[#121314] border border-neutral-200 dark:border-neutral-800 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden animate-view-enter pb-safe sm:pb-0`}
      >
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-5 sm:py-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
          <h3 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white truncate pr-4">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

export function GlobalLightbox() {
  const { lightboxUrl, lightboxTitle, closeLightbox } = useApp();

  useEffect(() => {
    if (!lightboxUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxUrl, closeLightbox]);

  if (!lightboxUrl) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/92 backdrop-blur-sm flex flex-col items-center justify-center p-4"
      onClick={closeLightbox}
    >
      <button
        type="button"
        onClick={closeLightbox}
        aria-label="Close image viewer"
        className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-neutral-900/80 text-white hover:bg-[#C92335] transition-colors"
      >
        <X className="w-5 h-5" />
      </button>
      <img
        src={lightboxUrl}
        alt={lightboxTitle || 'Artwork view'}
        referrerPolicy="no-referrer"
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-[82vh] object-contain rounded-lg"
      />
      {lightboxTitle && (
        <p className="mt-3 text-sm text-neutral-200 text-center max-w-xl">
          {lightboxTitle}
        </p>
      )}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 z-[70] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)]">
      {toasts.map((t) => (
        <div
          key={t.id}
          onClick={() => dismissToast(t.id)}
          className={`cursor-pointer px-4 py-3 rounded-lg border text-sm font-medium shadow-lg transition-all ${
            t.kind === 'error'
              ? 'bg-[#2A1013] border-[#C92335]/50 text-red-100'
              : t.kind === 'success'
              ? 'bg-[#0E2218] border-[#168447]/60 text-emerald-100'
              : 'bg-neutral-900 border-neutral-700 text-white'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
