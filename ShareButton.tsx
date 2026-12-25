import { useState } from 'react';
import { doc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import { buildPostDirectUrl } from '../../lib/qrLinks';
import type { PostItem } from '../../lib/types';
import { Modal } from '../Modal';

interface ShareButtonProps {
  post: PostItem;
  onShared?: (postId: string) => void;
  showLabel?: boolean;
}

export function ShareButton({ post, onShared, showLabel = true }: ShareButtonProps) {
  const { user, can, language, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const label = language === 'fr' ? 'Partager' : language === 'rn' ? 'Sangiza' : 'Share';
  const shareUrl = buildPostDirectUrl(post.id);
  const shareText = `${post.authorName} on UMURUNDI ART TEAM: "${post.content.slice(0, 140)}"`;

  const bumpShares = async () => {
    if (!user || !can('posts.create')) return;
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        sharesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      onShared?.(post.id);
    } catch {
      // non-fatal for public readers
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast(language === 'fr' ? 'Lien direct copié !' : 'Direct link copied!', 'success');
      void bumpShares();
    } catch {
      toast('Unable to copy link', 'error');
    }
  };

  const handleSocial = (platform: 'whatsapp' | 'facebook') => {
    const encodedUrl = encodeURIComponent(shareUrl);
    const encodedText = encodeURIComponent(`${shareText}\n${shareUrl}`);
    const href =
      platform === 'whatsapp'
        ? `https://wa.me/?text=${encodedText}`
        : `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
    void bumpShares();
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E] transition-colors whitespace-nowrap"
      >
        <Share2 className="w-4 h-4 shrink-0" />
        {showLabel && <span>{label}</span>}
        <span className="font-mono tabular-nums opacity-80">{post.sharesCount || 0}</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={language === 'fr' ? 'Partager la publication' : 'Share Publication'}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2">
            {shareText}
          </p>

          {/* Direct scannable QR code */}
          <div className="flex flex-col items-center gap-2 py-3 rounded-xl bg-neutral-50 dark:bg-[#17191C] border border-neutral-200 dark:border-neutral-800">
            <div className="p-2.5 bg-white rounded-lg border border-neutral-200">
              <QRCodeSVG value={shareUrl} size={132} />
            </div>
            <p className="text-[11px] text-neutral-500 text-center px-3">
              {language === 'fr'
                ? 'Scannez pour ouvrir directement cette publication'
                : 'Scan to open this publication directly'}
            </p>
          </div>

          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-neutral-100 dark:bg-[#191B1E] border border-neutral-200 dark:border-neutral-800">
            <span className="text-[11px] text-neutral-600 dark:text-neutral-300 truncate flex-1 font-mono select-all">
              {shareUrl}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-medium shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : language === 'fr' ? 'Copier' : 'Copy'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSocial('whatsapp')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold bg-[#168447] hover:bg-[#176B42] text-white"
            >
              WhatsApp
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleSocial('facebook')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold bg-[#1877F2] hover:bg-[#166FE5] text-white"
            >
              Facebook
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
