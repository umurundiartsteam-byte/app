export function getAppBaseUrl(): string {
  if (typeof window === 'undefined') return 'https://umurundiart.neocities.org';
  return `${window.location.origin}${window.location.pathname}`.replace(/\/+$/, '');
}

export function buildPostDirectUrl(postId: string): string {
  return `${getAppBaseUrl()}/?view=community&post=${encodeURIComponent(postId)}`;
}

export function buildEventDirectUrl(eventId: string): string {
  return `${getAppBaseUrl()}/?view=activities&event=${encodeURIComponent(eventId)}`;
}

export function buildMemberDirectUrl(uid: string, memberCode?: string): string {
  const base = `${getAppBaseUrl()}/?view=members&member=${encodeURIComponent(uid)}`;
  return memberCode ? `${base}&code=${encodeURIComponent(memberCode)}` : base;
}

export function buildGoogleMapsUrl(location: string): string {
  const query = location.trim() || 'Ngozi, Burundi';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
