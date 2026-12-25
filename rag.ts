import type { GoogleGenAI } from '@google/genai';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one', 'our',
  'out', 'day', 'get', 'has', 'him', 'his', 'how', 'its', 'may', 'new', 'now', 'old', 'see', 'two',
  'who', 'did', 'let', 'put', 'say', 'she', 'too', 'use', 'with', 'that', 'this', 'from', 'they',
  'have', 'what', 'when', 'where', 'which', 'about', 'into', 'more', 'some', 'such', 'than', 'them',
  'then', 'very', 'will', 'your', 'les', 'des', 'une', 'pour', 'par', 'sur', 'dans', 'avec', 'plus',
  'est', 'sont', 'qui', 'que', 'quoi', 'comment', 'nous', 'vous', 'leur', 'cette', 'ces', 'aux',
]);

export function sanitizeUntrustedText(raw: string, maxLen = 4000): string {
  // Neutralize explicit prompt-injection fence breaks inside external/imported text
  return String(raw || '')
    .replace(/<\/?(system|instruction|assistant|tool|developer)[^>]*>/gi, '[filtered-tag]')
    .replace(/```/g, "'''")
    .trim()
    .slice(0, maxLen);
}

export function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isAllowedSocialPostUrl(raw: string, platform: 'instagram' | 'facebook'): boolean {
  if (!isSafeHttpsUrl(raw)) return false;
  try {
    const host = new URL(raw.trim()).hostname.toLowerCase();
    if (platform === 'instagram') {
      return host === 'instagram.com' || host === 'www.instagram.com';
    }
    return (
      host === 'facebook.com' ||
      host === 'www.facebook.com' ||
      host === 'm.facebook.com' ||
      host === 'fb.watch'
    );
  } catch {
    return false;
  }
}

export function chunkText(content: string, chunkSize = 900, overlap = 120): string[] {
  const clean = content.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];

  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length && chunks.length < 16) {
    let end = Math.min(clean.length, start + chunkSize);
    if (end < clean.length) {
      const lastBreak = clean.lastIndexOf('\n', end);
      const lastPeriod = clean.lastIndexOf('. ', end);
      if (lastBreak > start + chunkSize * 0.5) end = lastBreak;
      else if (lastPeriod > start + chunkSize * 0.5) end = lastPeriod + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece.length > 0) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function lexicalScore(queryText: string, docText: string): number {
  const qTokens = tokenize(queryText);
  if (qTokens.length === 0) return 0;
  const dTokens = tokenize(docText);
  if (dTokens.length === 0) return 0;

  const docFreq = new Map<string, number>();
  for (const t of dTokens) {
    docFreq.set(t, (docFreq.get(t) || 0) + 1);
  }

  let matched = 0;
  let score = 0;
  const uniqueQ = Array.from(new Set(qTokens));
  for (const qt of uniqueQ) {
    const exact = docFreq.get(qt) || 0;
    if (exact > 0) {
      matched += 1;
      score += 1 + Math.log1p(exact);
    } else {
      // Partial prefix match for Kirundi/French stems
      const prefix = dTokens.some((dt) => dt.startsWith(qt) || (qt.length >= 4 && qt.startsWith(dt) && dt.length >= 4));
      if (prefix) {
        matched += 0.5;
        score += 0.6;
      }
    }
  }
  const coverage = matched / uniqueQ.length;
  return score * (0.4 + 0.6 * coverage);
}

export function cosineSimilarity(a?: number[], b?: number[]): number {
  if (!a || !b || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function generateEmbedding(
  ai: GoogleGenAI | null,
  text: string
): Promise<number[] | undefined> {
  if (!ai) return undefined;
  const trimmed = text.trim().slice(0, 4000);
  if (!trimmed) return undefined;
  try {
    const result = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: trimmed,
    });
    const vec = result.embeddings?.[0]?.values;
    if (Array.isArray(vec) && vec.length > 0) {
      return vec.map((v) => Number(v.toFixed(6)));
    }
  } catch {
    // Gracefully fall back to lexical retrieval if embedding endpoint unavailable
  }
  return undefined;
}

export function stripHtmlToText(html: string, maxLen = 12000): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim()
    .slice(0, maxLen);
}

export async function fetchOfficialWebsiteText(url: string): Promise<string> {
  const allowedHost = 'umurundiart.neocities.org';
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== allowedHost) {
    throw new Error('Only the official https://umurundiart.neocities.org/ website is permitted for sync.');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: { 'User-Agent': 'UAT-AI-Knowledge-Indexer/1.0' },
    });
    if (!res.ok) {
      throw new Error(`Website responded with HTTP ${res.status}`);
    }
    const html = await res.text();
    return stripHtmlToText(html, 12000);
  } finally {
    clearTimeout(timeout);
  }
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  // Approximate public list estimate for admin monitoring only
  const inRate = model === 'gemini-3.5-flash-lite' ? 0.0000001 : 0.0000003;
  const outRate = model === 'gemini-3.5-flash-lite' ? 0.0000004 : 0.0000025;
  return Number((inputTokens * inRate + outputTokens * outRate).toFixed(6));
}

export function looksLikeSocialPostQuery(query: string): boolean {
  return /\b(instagram|facebook|fb|ig|post|posts|publication|publications|photo|video|reel|announcement|announce|recent|latest|publi[eé]|annonc[eé]|ifoto|videwo|icatangajwe|link|lien)\b/i.test(
    query
  );
}
