import type { BookChapter, SearchHit, TocItem } from '../types/book';

export function stripFragment(href: string): { path: string; fragment?: string } {
  const hashIdx = href.indexOf('#');
  if (hashIdx === -1) {
    return { path: href };
  }
  const path = href.slice(0, hashIdx);
  const fragment = href.slice(hashIdx + 1);
  return { path, fragment: fragment || undefined };
}

export function safeDecodeUri(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function normalizeZipPath(path: string): string {
  const cleaned = path.replace(/\\/g, '/').replace(/^\/+/, '');
  const segments = cleaned.split('/');
  const resolved: string[] = [];
  for (const segment of segments) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      resolved.pop();
    } else {
      resolved.push(segment);
    }
  }
  return resolved.join('/');
}

/**
 * Resolves a relative href found inside an EPUB document (OPF, NCX, NAV, or XHTML)
 * into a normalized archive path relative to the ZIP root.
 */
export function resolveEpubPath(baseFilePath: string, relativeHref: string): string {
  const trimmed = relativeHref.trim();
  if (!trimmed) return normalizeZipPath(baseFilePath);
  if (/^(https?:|mailto:|tel:|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }
  const decoded = safeDecodeUri(trimmed);
  if (decoded.startsWith('/')) {
    return normalizeZipPath(decoded);
  }
  const lastSlash = baseFilePath.replace(/\\/g, '/').lastIndexOf('/');
  const baseDir = lastSlash >= 0 ? baseFilePath.slice(0, lastSlash + 1) : '';
  return normalizeZipPath(`${baseDir}${decoded}`);
}

export function getFileExtension(path: string): string {
  const clean = stripFragment(path).path.split('?')[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

export function getMimeType(path: string, fallback?: string): string {
  if (fallback && fallback !== 'application/octet-stream') return fallback;
  const ext = getFileExtension(path);
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    avif: 'image/avif',
    bmp: 'image/bmp',
    woff: 'font/woff',
    woff2: 'font/woff2',
    ttf: 'font/ttf',
    otf: 'font/otf',
    xhtml: 'application/xhtml+xml',
    html: 'text/html',
    htm: 'text/html',
    xml: 'application/xml',
    css: 'text/css',
  };
  return map[ext] || 'application/octet-stream';
}

export function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num: string) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

export function stripHtmlTags(html: string): string {
  return decodeXmlEntities(
    html
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function estimateReadingMinutes(wordCount: number, wordsPerMinute = 220): number {
  if (wordCount <= 0) return 0;
  return Math.max(1, Math.round(wordCount / wordsPerMinute));
}

export function formatReadingTimePt(wordCount: number): string {
  const mins = estimateReadingMinutes(wordCount);
  if (mins === 0) return 'Leitura rápida';
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}min`;
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return 'Edição incluída';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Computes overall book reading progress (0..1) weighted by chapter word counts
 * so long chapters advance progress proportionally to short front-matter pages.
 */
export function computeBookProgress(
  chapters: ReadonlyArray<{ wordCount: number }>,
  chapterIndex: number,
  progressInChapter: number
): number {
  if (chapters.length === 0) return 0;
  const clampedIdx = Math.max(0, Math.min(chapters.length - 1, chapterIndex));
  const clampedLocal = clampProgress(progressInChapter);

  const weights = chapters.map((ch) => Math.max(1, ch.wordCount));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) return 0;

  let readWeight = 0;
  for (let i = 0; i < clampedIdx; i++) {
    readWeight += weights[i];
  }
  readWeight += weights[clampedIdx] * clampedLocal;
  return clampProgress(readWeight / totalWeight);
}

/**
 * Flattens a hierarchical TOC into a linear list for lookup or simple displays.
 */
export function flattenToc(items: ReadonlyArray<TocItem>): TocItem[] {
  const result: TocItem[] = [];
  const visit = (nodes: ReadonlyArray<TocItem>) => {
    for (const node of nodes) {
      result.push(node);
      if (node.children.length > 0) {
        visit(node.children);
      }
    }
  };
  visit(items);
  return result;
}

/**
 * Searches chapter plain text case-insensitively and returns concise context snippets.
 */
export function searchChapters(
  chapters: ReadonlyArray<Pick<BookChapter, 'index' | 'title' | 'plainText'>>,
  query: string,
  maxResults = 60
): SearchHit[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const needle = normalizeSearchText(trimmed);
  const hits: SearchHit[] = [];

  for (const chapter of chapters) {
    if (hits.length >= maxResults) break;
    const text = chapter.plainText;
    if (!text) continue;
    const haystack = normalizeSearchText(text);

    let searchFrom = 0;
    let occurrenceIndex = 0;
    while (hits.length < maxResults) {
      const idx = haystack.indexOf(needle, searchFrom);
      if (idx === -1) break;

      const contextRadius = 56;
      const start = Math.max(0, idx - contextRadius);
      const end = Math.min(text.length, idx + trimmed.length + contextRadius);

      const prefix = start > 0 ? '…' : '';
      const suffix = end < text.length ? '…' : '';

      hits.push({
        chapterIndex: chapter.index,
        chapterTitle: chapter.title,
        snippetBefore: prefix + text.slice(start, idx),
        matchText: text.slice(idx, idx + trimmed.length),
        snippetAfter: text.slice(idx + trimmed.length, end) + suffix,
        occurrenceIndex,
      });

      occurrenceIndex += 1;
      searchFrom = idx + Math.max(1, trimmed.length);
    }
  }

  return hits;
}

function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Parses the rootfile full-path from META-INF/container.xml without requiring DOMParser.
 */
export function parseContainerXmlPath(xml: string): string | null {
  const match = xml.match(/<rootfile\b[^>]*\bfull-path\s*=\s*["']([^"']+)["'][^>]*\/?>/i);
  if (match && match[1]) {
    return normalizeZipPath(safeDecodeUri(decodeXmlEntities(match[1])));
  }
  const alt = xml.match(/\bfull-path\s*=\s*["']([^"']+\.opf)["']/i);
  return alt && alt[1] ? normalizeZipPath(safeDecodeUri(decodeXmlEntities(alt[1]))) : null;
}

export function extractTagText(xml: string, localName: string): string | null {
  const escaped = localName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<(?:[a-z0-9_-]+:)?${escaped}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${escaped}>`, 'i');
  const match = xml.match(regex);
  if (!match) return null;
  const cleaned = stripHtmlTags(match[1]);
  return cleaned || null;
}

export function parseXmlAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(attrString)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] !== undefined ? match[2] : match[3] || '';
    attrs[key] = decodeXmlEntities(val);
  }
  return attrs;
}

export function generateBookId(title: string, author: string, byteLength: number): string {
  const seed = `${title.trim().toLowerCase()}|${author.trim().toLowerCase()}|${byteLength}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `epub-${(hash >>> 0).toString(36)}`;
}

export function extractChapterExcerpt(plainText: string, progress: number, maxLength = 120): string {
  const cleaned = plainText.trim();
  if (!cleaned) return '';
  const idx = Math.floor(clampProgress(progress) * Math.max(0, cleaned.length - maxLength));
  let start = idx;
  if (start > 0) {
    const nextSpace = cleaned.indexOf(' ', start);
    if (nextSpace !== -1 && nextSpace - start < 24) {
      start = nextSpace + 1;
    }
  }
  const slice = cleaned.slice(start, start + maxLength).trim();
  const suffix = start + maxLength < cleaned.length ? '…' : '';
  return `${start > 0 ? '…' : ''}${slice}${suffix}`;
}

export function buildHighlightedHtml(html: string, query: string): string {
  const trimmed = query.trim();
  if (trimmed.length < 2) return html;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(${escaped})`, 'gi');

  // Split by HTML tags so we only highlight text nodes and never corrupt attributes or tag names
  const parts = html.split(/(<[^>]+>)/g);
  let inTag = false;
  return parts
    .map((part) => {
      if (part.startsWith('<') && part.endsWith('>')) {
        inTag = true;
        return part;
      }
      inTag = false;
      if (inTag || !part) return part;
      return part.replace(pattern, '<mark class="epub-search-mark">$1</mark>');
    })
    .join('');
}

export function formatRelativeDatePt(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Agora';
  if (diffMin < 60) return `Há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Há ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ontem';
  if (diffDays < 7) return `Há ${diffDays} dias`;
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' }).format(new Date(timestamp));
}
