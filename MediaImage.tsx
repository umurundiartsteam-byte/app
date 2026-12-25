import { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface MediaImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  onClick?: () => void;
}

export function MediaImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  onClick,
}: MediaImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        onClick={onClick}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1A1B1D] via-[#121314] to-[#0E1A14] text-neutral-400 p-4 text-center ${
          onClick ? 'cursor-pointer' : ''
        } ${className}`}
      >
        <ImageOff className="w-6 h-6 mb-2 opacity-60" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-neutral-300 line-clamp-2">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      onClick={onClick}
      className={`${onClick ? 'cursor-zoom-in' : ''} ${className}`}
    />
  );
}
