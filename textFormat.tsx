import type { Timestamp } from 'firebase/firestore';
import type { ReactNode } from 'react';

export function formatRelativeDate(ts?: Timestamp): string {
  if (!ts?.toDate) return 'Just now';
  const date = ts.toDate();
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function extractHashtags(text: string, manualRaw = ''): string[] {
  const found = new Set<string>();
  const matches = text.match(/#[a-zA-Z0-9_]{2,36}/g) || [];
  for (const m of matches) found.add(m.slice(1));
  for (const part of manualRaw.split(/[,\s]+/)) {
    const clean = part.replace(/^#+/, '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 36);
    if (clean.length >= 2) found.add(clean);
  }
  return Array.from(found).slice(0, 10);
}

export function extractMentions(text: string): string[] {
  const found = new Set<string>();
  const matches = text.match(/@[a-zA-Z0-9_.-]{2,36}/g) || [];
  for (const m of matches) {
    found.add(m.slice(1).toLowerCase());
  }
  return Array.from(found).slice(0, 12);
}

export function getSafeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getYouTubeEmbedUrl(raw?: string): string | null {
  const safe = getSafeExternalUrl(raw);
  if (!safe) return null;
  try {
    const url = new URL(safe);
    const host = url.hostname.replace(/^www\./, '');
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = url.pathname.slice(1).split('/')[0];
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (url.pathname === '/watch') {
        videoId = url.searchParams.get('v') || '';
      } else if (url.pathname.startsWith('/shorts/') || url.pathname.startsWith('/embed/')) {
        videoId = url.pathname.split('/')[2] || '';
      }
    }
    if (/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return `https://www.youtube-nocookie.com/embed/${videoId}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function renderRichPostText(
  text: string,
  onHashtagClick?: (tag: string) => void
): ReactNode[] {
  const parts = text.split(/(#[a-zA-Z0-9_]{2,36}|@[a-zA-Z0-9_.-]{2,36})/g);
  return parts.map((part, idx) => {
    if (part.startsWith('#') && part.length > 2) {
      const tag = part.slice(1);
      return (
        <button
          key={`tag-${idx}`}
          type="button"
          onClick={() => onHashtagClick?.(tag)}
          className="text-[#168447] dark:text-[#44B878] hover:underline font-medium"
        >
          {part}
        </button>
      );
    }
    if (part.startsWith('@') && part.length > 2) {
      return (
        <span
          key={`men-${idx}`}
          className="text-[#C92335] dark:text-[#F06C7A] font-medium"
        >
          {part}
        </span>
      );
    }
    return <span key={`txt-${idx}`}>{part}</span>;
  });
}
