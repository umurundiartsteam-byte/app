import { ExternalLink, FileText, Headphones, Play } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MediaImage } from '../MediaImage';
import { getSafeExternalUrl, getYouTubeEmbedUrl } from './textFormat';

interface MediaGalleryProps {
  imageUrl?: string;
  mediaUrls?: string[];
  videoUrl?: string;
  audioUrl?: string;
  documentUrl?: string;
  documentName?: string;
  title?: string;
}

export function MediaGallery({
  imageUrl,
  mediaUrls,
  videoUrl,
  audioUrl,
  documentUrl,
  documentName,
  title = 'Publication media',
}: MediaGalleryProps) {
  const { openLightbox } = useApp();

  const images = Array.from(
    new Set(
      [
        ...(Array.isArray(mediaUrls) ? mediaUrls : []),
        ...(imageUrl ? [imageUrl] : []),
      ].filter((u) => Boolean(u && u.trim()))
    )
  ).slice(0, 6);

  const ytEmbed = getYouTubeEmbedUrl(videoUrl);
  const safeVideo = getSafeExternalUrl(videoUrl);
  const safeAudio = getSafeExternalUrl(audioUrl);
  const safeDoc = getSafeExternalUrl(documentUrl);

  if (images.length === 0 && !safeVideo && !safeAudio && !safeDoc) {
    return null;
  }

  return (
    <div className="space-y-3">
      {images.length === 1 && (
        <div className="rounded-xl overflow-hidden bg-neutral-950 border border-neutral-200 dark:border-[#222427]">
          <MediaImage
            src={images[0]}
            alt={title}
            className="w-full max-h-[460px] object-cover cursor-pointer hover:opacity-95 transition-opacity"
            onClick={() => openLightbox(images[0], title)}
          />
        </div>
      )}

      {images.length === 2 && (
        <div className="grid grid-cols-2 gap-1.5 rounded-xl overflow-hidden border border-neutral-200 dark:border-[#222427]">
          {images.map((url, idx) => (
            <div key={idx} className="aspect-[4/3] bg-neutral-950 overflow-hidden">
              <MediaImage
                src={url}
                alt={`${title} ${idx + 1}`}
                className="w-full h-full object-cover cursor-pointer hover:scale-[1.02] transition-transform"
                onClick={() => openLightbox(url, `${title} (${idx + 1}/${images.length})`)}
              />
            </div>
          ))}
        </div>
      )}

      {images.length >= 3 && (
        <div className="grid grid-cols-2 gap-1.5 rounded-xl overflow-hidden border border-neutral-200 dark:border-[#222427]">
          {images.slice(0, 4).map((url, idx) => (
            <div key={idx} className="relative aspect-[4/3] bg-neutral-950 overflow-hidden">
              <MediaImage
                src={url}
                alt={`${title} ${idx + 1}`}
                className="w-full h-full object-cover cursor-pointer hover:scale-[1.02] transition-transform"
                onClick={() => openLightbox(url, `${title} (${idx + 1}/${images.length})`)}
              />
              {idx === 3 && images.length > 4 && (
                <button
                  type="button"
                  onClick={() => openLightbox(url, `${title} (${idx + 1}/${images.length})`)}
                  className="absolute inset-0 bg-black/60 flex items-center justify-center text-white font-display text-xl font-bold"
                >
                  +{images.length - 4}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {ytEmbed ? (
        <div className="aspect-video w-full rounded-xl overflow-hidden border border-neutral-200 dark:border-[#222427] bg-black">
          <iframe
            src={ytEmbed}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full"
          />
        </div>
      ) : safeVideo ? (
        <a
          href={safeVideo}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-neutral-200 dark:border-[#222427] bg-neutral-50 dark:bg-[#16181B] hover:border-[#C92335] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#C92335]/15 text-[#C92335] flex items-center justify-center shrink-0">
              <Play className="w-4 h-4 fill-current" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">Video Attachment</p>
              <p className="text-[11px] text-neutral-500 truncate">{safeVideo}</p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-neutral-400 shrink-0" />
        </a>
      ) : null}

      {safeAudio && (
        <a
          href={safeAudio}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-neutral-200 dark:border-[#222427] bg-neutral-50 dark:bg-[#16181B] hover:border-[#168447] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#168447]/15 text-[#168447] flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">Audio / Music Track</p>
              <p className="text-[11px] text-neutral-500 truncate">{safeAudio}</p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-neutral-400 shrink-0" />
        </a>
      )}

      {safeDoc && (
        <a
          href={safeDoc}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-neutral-200 dark:border-[#222427] bg-neutral-50 dark:bg-[#16181B] hover:border-neutral-400 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                {documentName || 'Attached Document'}
              </p>
              <p className="text-[11px] text-neutral-500 truncate">{safeDoc}</p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-neutral-400 shrink-0" />
        </a>
      )}
    </div>
  );
}
