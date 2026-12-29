import JSZip from 'jszip';
import DOMPurify from 'dompurify';
import type { BookChapter, ParsedBook, TocItem } from '../types/book';
import {
  countWords,
  decodeXmlEntities,
  extractTagText,
  generateBookId,
  getMimeType,
  normalizeZipPath,
  parseContainerXmlPath,
  parseXmlAttributes,
  resolveEpubPath,
  stripFragment,
  stripHtmlTags,
} from './epubUtils';

export class EpubParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EpubParseError';
  }
}

interface ManifestItem {
  id: string;
  href: string;
  resolvedPath: string;
  mediaType: string;
  properties: string;
}

interface ParseOptions {
  source?: 'upload' | 'sample';
  fileName?: string;
  /** Optional custom sanitizer used in Node unit tests where window DOM is absent */
  sanitizeHtml?: (html: string) => string;
}

const DEFAULT_ALLOWED_TAGS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr', 'div', 'section', 'article', 'aside', 'header', 'footer', 'main',
  'span', 'em', 'i', 'strong', 'b', 'u', 's', 'small', 'sub', 'sup', 'mark', 'abbr', 'cite', 'q', 'dfn', 'kbd', 'time',
  'blockquote', 'pre', 'code',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
  'figure', 'figcaption', 'img', 'svg', 'image', 'g', 'path', 'circle', 'rect', 'line', 'polygon', 'polyline', 'ellipse',
  'a',
];

const DEFAULT_ALLOWED_ATTR = [
  'id', 'class', 'title', 'alt', 'src', 'href', 'xlink:href', 'data-epub-href',
  'width', 'height', 'viewbox', 'viewBox', 'preserveaspectratio', 'preserveAspectRatio',
  'colspan', 'rowspan', 'scope', 'lang', 'dir', 'role', 'aria-label',
  'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'points', 'fill', 'stroke', 'stroke-width', 'transform',
];

function findZipEntry(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const normalized = normalizeZipPath(targetPath);
  const direct = zip.file(normalized);
  if (direct) return direct;

  const lowerTarget = normalized.toLowerCase();
  const files = Object.values(zip.files);
  for (const file of files) {
    if (!file.dir && normalizeZipPath(file.name).toLowerCase() === lowerTarget) {
      return file;
    }
  }
  return null;
}

function arrayBufferToBase64(bytes: Uint8Array): string {
  // Works reliably in both browsers and Node.js without stack overflow on large images
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function entryToDataUrl(entry: JSZip.JSZipObject, mimeType: string): Promise<string> {
  const bytes = await entry.async('uint8array');
  const base64 = arrayBufferToBase64(bytes);
  return `data:${mimeType};base64,${base64}`;
}

function parseManifest(opfXml: string, opfPath: string): Map<string, ManifestItem> {
  const manifest = new Map<string, ManifestItem>();
  const itemRegex = /<(?:[a-z0-9_-]+:)?item\b([^>]*?)\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(opfXml)) !== null) {
    const attrs = parseXmlAttributes(match[1]);
    if (!attrs.id || !attrs.href) continue;
    const resolvedPath = resolveEpubPath(opfPath, attrs.href);
    manifest.set(attrs.id, {
      id: attrs.id,
      href: attrs.href,
      resolvedPath,
      mediaType: attrs['media-type'] || getMimeType(attrs.href),
      properties: attrs.properties || '',
    });
  }
  return manifest;
}

function parseSpineIds(opfXml: string): string[] {
  const spineMatch = opfXml.match(/<(?:[a-z0-9_-]+:)?spine\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?spine>/i);
  if (!spineMatch) return [];
  const ids: string[] = [];
  const refRegex = /<(?:[a-z0-9_-]+:)?itemref\b([^>]*?)\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = refRegex.exec(spineMatch[1])) !== null) {
    const attrs = parseXmlAttributes(match[1]);
    if (!attrs.idref) continue;
    if (attrs.linear && attrs.linear.toLowerCase() === 'no') continue;
    ids.push(attrs.idref);
  }
  return ids;
}

function parseSpineTocAttr(opfXml: string): string | null {
  const spineOpen = opfXml.match(/<(?:[a-z0-9_-]+:)?spine\b([^>]*)>/i);
  if (!spineOpen) return null;
  const attrs = parseXmlAttributes(spineOpen[1]);
  return attrs.toc || null;
}

function findCoverItem(opfXml: string, manifest: Map<string, ManifestItem>): ManifestItem | null {
  const items = Array.from(manifest.values());

  // 1. EPUB 3 cover-image property
  const propCover = items.find((item) =>
    item.properties.split(/\s+/).includes('cover-image')
  );
  if (propCover && propCover.mediaType.startsWith('image/')) return propCover;

  // 2. EPUB 2 <meta name="cover" content="id" />
  const metaRegex = /<(?:[a-z0-9_-]+:)?meta\b([^>]*?)\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(opfXml)) !== null) {
    const attrs = parseXmlAttributes(match[1]);
    if (attrs.name?.toLowerCase() === 'cover' && attrs.content) {
      const candidate = manifest.get(attrs.content);
      if (candidate && candidate.mediaType.startsWith('image/')) return candidate;
    }
  }

  // 3. Heuristic fallback by id/href name
  const heuristic = items.find(
    (item) =>
      item.mediaType.startsWith('image/') &&
      /(^|\/|_|-)cover(\.|_|-)*/i.test(`${item.id} ${item.href}`)
  );
  return heuristic || null;
}

function parseMetadata(opfXml: string, fallbackTitle: string) {
  const metaMatch = opfXml.match(/<(?:[a-z0-9_-]+:)?metadata\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?metadata>/i);
  const block = metaMatch ? metaMatch[1] : opfXml;

  const title = extractTagText(block, 'title') || fallbackTitle || 'Livro sem título';
  const author = extractTagText(block, 'creator') || 'Autor desconhecido';
  const language = extractTagText(block, 'language') || 'pt-BR';
  const publisher = extractTagText(block, 'publisher') || '';
  const description = extractTagText(block, 'description') || '';

  return { title, author, language, publisher, description };
}

function parseTocFromNcx(
  ncxXml: string,
  ncxPath: string,
  pathToChapterIndex: Map<string, number>
): TocItem[] {
  let seq = 0;

  const parsePoints = (xmlFragment: string): TocItem[] => {
    const items: TocItem[] = [];
    const tagToken = /<(\/)?(?:[a-z0-9_-]+:)?navPoint\b([^>]*)>/gi;
    let depth = 0;
    let startIdx = -1;
    let openAttrs = '';
    let match: RegExpExecArray | null;

    while ((match = tagToken.exec(xmlFragment)) !== null) {
      const isClose = Boolean(match[1]);
      if (!isClose) {
        if (depth === 0) {
          startIdx = match.index + match[0].length;
          openAttrs = match[2];
        }
        depth += 1;
      } else {
        depth -= 1;
        if (depth === 0 && startIdx >= 0) {
          const inner = xmlFragment.slice(startIdx, match.index);
          const attrs = parseXmlAttributes(openAttrs);
          const labelMatch = inner.match(/<(?:[a-z0-9_-]+:)?navLabel\b[^>]*>[\s\S]*?<(?:[a-z0-9_-]+:)?text\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?text>/i);
          const contentMatch = inner.match(/<(?:[a-z0-9_-]+:)?content\b([^>]*?)\/?>/i);
          const label = labelMatch ? stripHtmlTags(labelMatch[1]) : 'Capítulo';
          const rawSrc = contentMatch ? parseXmlAttributes(contentMatch[1]).src || '' : '';

          const { path: rawPath, fragment } = stripFragment(rawSrc);
          const resolved = resolveEpubPath(ncxPath, rawPath);
          const chapterIndex = pathToChapterIndex.get(resolved.toLowerCase()) ?? -1;

          const children = parsePoints(inner);
          seq += 1;
          items.push({
            id: attrs.id || `toc-${seq}`,
            label: label || `Seção ${seq}`,
            href: resolved,
            chapterIndex: chapterIndex >= 0 ? chapterIndex : 0,
            fragment,
            children,
          });
          startIdx = -1;
        }
      }
    }
    return items;
  };

  const navMapMatch = ncxXml.match(/<(?:[a-z0-9_-]+:)?navMap\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?navMap>/i);
  return parsePoints(navMapMatch ? navMapMatch[1] : ncxXml);
}

function parseTocFromNavXhtml(
  navXml: string,
  navPath: string,
  pathToChapterIndex: Map<string, number>
): TocItem[] {
  // Prefer <nav epub:type="toc"> or fall back to first <nav>
  const navRegex = /<nav\b([^>]*)>([\s\S]*?)<\/nav>/gi;
  let chosenNav = '';
  let match: RegExpExecArray | null;
  while ((match = navRegex.exec(navXml)) !== null) {
    const attrs = match[1];
    if (!chosenNav) chosenNav = match[2];
    if (/epub:type\s*=\s*["'][^"']*\btoc\b/i.test(attrs) || /role\s*=\s*["']doc-toc["']/i.test(attrs)) {
      chosenNav = match[2];
      break;
    }
  }
  if (!chosenNav) return [];

  let seq = 0;

  const parseList = (olFragment: string): TocItem[] => {
    const items: TocItem[] = [];
    const liToken = /<(\/)?li\b[^>]*>/gi;
    let depth = 0;
    let startIdx = -1;
    let m: RegExpExecArray | null;

    while ((m = liToken.exec(olFragment)) !== null) {
      const isClose = Boolean(m[1]);
      if (!isClose) {
        if (depth === 0) startIdx = m.index + m[0].length;
        depth += 1;
      } else {
        depth -= 1;
        if (depth === 0 && startIdx >= 0) {
          const inner = olFragment.slice(startIdx, m.index);
          const nestedOlIdx = inner.search(/<ol\b/i);
          const head = nestedOlIdx >= 0 ? inner.slice(0, nestedOlIdx) : inner;
          const rest = nestedOlIdx >= 0 ? inner.slice(nestedOlIdx) : '';

          const anchorMatch = head.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/i);
          if (anchorMatch) {
            const attrs = parseXmlAttributes(anchorMatch[1]);
            const label = stripHtmlTags(anchorMatch[2]);
            const rawHref = attrs.href || '';
            const { path: rawPath, fragment } = stripFragment(rawHref);
            const resolved = resolveEpubPath(navPath, rawPath);
            const chapterIndex = pathToChapterIndex.get(resolved.toLowerCase()) ?? -1;

            const children = rest ? parseNestedOl(rest) : [];
            seq += 1;
            items.push({
              id: `nav-${seq}`,
              label: label || `Seção ${seq}`,
              href: resolved,
              chapterIndex: chapterIndex >= 0 ? chapterIndex : 0,
              fragment,
              children,
            });
          } else if (rest) {
            items.push(...parseNestedOl(rest));
          }
          startIdx = -1;
        }
      }
    }
    return items;
  };

  const parseNestedOl = (fragment: string): TocItem[] => {
    const start = fragment.search(/<ol\b[^>]*>/i);
    if (start === -1) return [];
    const openMatch = fragment.slice(start).match(/^<ol\b[^>]*>/i);
    if (!openMatch) return [];
    const contentStart = start + openMatch[0].length;
    const olToken = /<(\/)?ol\b[^>]*>/gi;
    olToken.lastIndex = contentStart;
    let depth = 1;
    let m: RegExpExecArray | null;
    while ((m = olToken.exec(fragment)) !== null) {
      depth += m[1] ? -1 : 1;
      if (depth === 0) {
        return parseList(fragment.slice(contentStart, m.index));
      }
    }
    return parseList(fragment.slice(contentStart));
  };

  return parseNestedOl(chosenNav);
}

function extractBodyContent(xhtml: string): { bodyHtml: string; docTitle: string | null } {
  const titleMatch = xhtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const docTitle = titleMatch ? stripHtmlTags(titleMatch[1]) : null;
  const bodyMatch = xhtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) {
    return { bodyHtml: bodyMatch[1], docTitle };
  }
  return {
    bodyHtml: xhtml
      .replace(/<\?xml[\s\S]*?\?>/gi, '')
      .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
      .replace(/<head\b[\s\S]*?<\/head>/gi, ''),
    docTitle,
  };
}

function extractFirstHeading(html: string): string | null {
  const match = html.match(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/i);
  if (!match) return null;
  const text = stripHtmlTags(match[2]).trim();
  return text && text.length <= 120 ? text : null;
}

function fallbackSanitizeHtml(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<(object|embed|form|input|button|meta|link|base)\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href\s*=\s*(["'])\s*javascript:[^"']*\1/gi, 'href="#"');
}

function defaultSanitizeHtml(html: string): string {
  if (typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function') {
    return DOMPurify.sanitize(html, {
      ALLOWED_TAGS: DEFAULT_ALLOWED_TAGS,
      ALLOWED_ATTR: DEFAULT_ALLOWED_ATTR,
      ALLOW_DATA_ATTR: true,
      ALLOW_UNKNOWN_PROTOCOLS: false,
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'meta', 'link', 'base'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'style'],
    });
  }
  return fallbackSanitizeHtml(html);
}

async function rewriteChapterAssetsAndLinks(
  rawHtml: string,
  chapterPath: string,
  zip: JSZip,
  mediaCache: Map<string, string>,
  pathToChapterIndex: Map<string, number>
): Promise<string> {
  // Rewrite <img src="..."> and SVG <image href="..." / xlink:href="...">
  const srcMatches: Array<{ original: string; resolved: string }> = [];
  const srcRegex = /\b(?:src|xlink:href|href)\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
  let match: RegExpExecArray | null;
  while ((match = srcRegex.exec(rawHtml)) !== null) {
    const rawVal = decodeXmlEntities(match[1] ?? match[2] ?? '');
    if (!rawVal || rawVal.startsWith('#') || /^(https?:|mailto:|tel:|data:|blob:|javascript:)/i.test(rawVal)) {
      continue;
    }
    const { path } = stripFragment(rawVal);
    if (!path) continue;
    const resolved = resolveEpubPath(chapterPath, path);
    const mime = getMimeType(resolved);
    if (mime.startsWith('image/')) {
      srcMatches.push({ original: rawVal, resolved });
    }
  }

  for (const item of srcMatches) {
    const cacheKey = item.resolved.toLowerCase();
    if (!mediaCache.has(cacheKey)) {
      const entry = findZipEntry(zip, item.resolved);
      if (entry) {
        try {
          const dataUrl = await entryToDataUrl(entry, getMimeType(item.resolved));
          mediaCache.set(cacheKey, dataUrl);
        } catch {
          mediaCache.set(cacheKey, '');
        }
      } else {
        mediaCache.set(cacheKey, '');
      }
    }
  }

  // Replace image sources with data URLs
  let processed = rawHtml.replace(
    /(<(?:img|image)\b[^>]*?\b(?:src|xlink:href|href)\s*=\s*)(?:"([^"]+)"|'([^']+)')/gi,
    (full, prefix: string, q1?: string, q2?: string) => {
      const rawVal = decodeXmlEntities(q1 ?? q2 ?? '');
      if (!rawVal || /^(data:|blob:|https?:)/i.test(rawVal)) return full;
      const { path } = stripFragment(rawVal);
      const resolved = resolveEpubPath(chapterPath, path);
      const dataUrl = mediaCache.get(resolved.toLowerCase());
      if (dataUrl) {
        return `${prefix}"${dataUrl}"`;
      }
      return full;
    }
  );

  // Rewrite internal chapter links <a href="..."> to data-epub-href
  processed = processed.replace(
    /<a\b([^>]*?)\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')([^>]*)>/gi,
    (full, before: string, q1: string | undefined, q2: string | undefined, after: string) => {
      const rawHref = decodeXmlEntities(q1 ?? q2 ?? '').trim();
      if (!rawHref) return full;
      if (/^javascript:/i.test(rawHref)) {
        return `<a${before}href="#"${after}>`;
      }
      if (/^(https?:|mailto:|tel:)/i.test(rawHref)) {
        return `<a${before}href="${rawHref}" target="_blank" rel="noopener noreferrer"${after}>`;
      }
      if (rawHref.startsWith('#')) {
        return `<a${before}href="${rawHref}" data-epub-href="${rawHref}"${after}>`;
      }
      const { path, fragment } = stripFragment(rawHref);
      const resolved = resolveEpubPath(chapterPath, path);
      const targetIdx = pathToChapterIndex.get(resolved.toLowerCase());
      if (targetIdx !== undefined) {
        const target = fragment ? `${resolved}#${fragment}` : resolved;
        return `<a${before}href="#epub-nav" data-epub-href="${target}"${after}>`;
      }
      return full;
    }
  );

  return processed;
}

export async function parseEpubArrayBuffer(
  buffer: ArrayBuffer,
  options: ParseOptions = {}
): Promise<ParsedBook> {
  if (!buffer || buffer.byteLength === 0) {
    throw new EpubParseError('O arquivo selecionado está vazio.');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new EpubParseError('Não foi possível abrir o arquivo. Verifique se é um EPUB válido.');
  }

  // Locate OPF package path
  let opfPath: string | null = null;
  const containerEntry = findZipEntry(zip, 'META-INF/container.xml');
  if (containerEntry) {
    const containerXml = await containerEntry.async('string');
    opfPath = parseContainerXmlPath(containerXml);
  }
  if (!opfPath || !findZipEntry(zip, opfPath)) {
    const opfFile = Object.values(zip.files).find(
      (f) => !f.dir && f.name.toLowerCase().endsWith('.opf')
    );
    if (!opfFile) {
      throw new EpubParseError('Estrutura EPUB inválida: arquivo de pacote (.opf) não encontrado.');
    }
    opfPath = normalizeZipPath(opfFile.name);
  }

  const opfEntry = findZipEntry(zip, opfPath);
  if (!opfEntry) {
    throw new EpubParseError('Estrutura EPUB inválida: não foi possível ler os metadados do livro.');
  }

  const opfXml = await opfEntry.async('string');
  const fallbackTitle = (options.fileName || '')
    .replace(/\.epub$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  const metadata = parseMetadata(opfXml, fallbackTitle);
  const manifest = parseManifest(opfXml, opfPath);
  const spineIds = parseSpineIds(opfXml);

  if (spineIds.length === 0) {
    throw new EpubParseError('Este EPUB não contém capítulos legíveis na sequência principal.');
  }

  // Build path -> chapterIndex lookup before parsing TOC & links
  const spineItems: ManifestItem[] = [];
  for (const id of spineIds) {
    const item = manifest.get(id);
    if (item && findZipEntry(zip, item.resolvedPath)) {
      spineItems.push(item);
    }
  }

  if (spineItems.length === 0) {
    throw new EpubParseError('Os arquivos de capítulo referenciados no EPUB não foram encontrados.');
  }

  const pathToChapterIndex = new Map<string, number>();
  spineItems.forEach((item, idx) => {
    pathToChapterIndex.set(item.resolvedPath.toLowerCase(), idx);
  });

  // Extract cover image as Data URL
  let coverUrl: string | null = null;
  const coverItem = findCoverItem(opfXml, manifest);
  if (coverItem) {
    const coverEntry = findZipEntry(zip, coverItem.resolvedPath);
    if (coverEntry) {
      try {
        coverUrl = await entryToDataUrl(coverEntry, coverItem.mediaType);
      } catch {
        coverUrl = null;
      }
    }
  }

  // Parse TOC (EPUB 3 nav.xhtml preferred, fallback to EPUB 2 toc.ncx)
  let toc: TocItem[] = [];
  const manifestItems = Array.from(manifest.values());
  const navItem = manifestItems.find((item) =>
    item.properties.split(/\s+/).includes('nav')
  );
  if (navItem) {
    const navEntry = findZipEntry(zip, navItem.resolvedPath);
    if (navEntry) {
      const navXml = await navEntry.async('string');
      toc = parseTocFromNavXhtml(navXml, navItem.resolvedPath, pathToChapterIndex);
    }
  }

  if (toc.length === 0) {
    const tocId = parseSpineTocAttr(opfXml);
    const ncxItem =
      (tocId ? manifest.get(tocId) : undefined) ||
      manifestItems.find(
        (item) =>
          item.mediaType.toLowerCase() === 'application/x-dtbncx+xml' ||
          item.href.toLowerCase().endsWith('.ncx')
      );
    if (ncxItem) {
      const ncxEntry = findZipEntry(zip, ncxItem.resolvedPath);
      if (ncxEntry) {
        const ncxXml = await ncxEntry.async('string');
        toc = parseTocFromNcx(ncxXml, ncxItem.resolvedPath, pathToChapterIndex);
      }
    }
  }

  // Map TOC labels by chapterIndex for nicer fallback chapter titles
  const tocTitleByChapter = new Map<number, string>();
  const registerTocLabels = (nodes: TocItem[]) => {
    for (const node of nodes) {
      if (!tocTitleByChapter.has(node.chapterIndex) && node.label.trim()) {
        tocTitleByChapter.set(node.chapterIndex, node.label.trim());
      }
      if (node.children.length > 0) registerTocLabels(node.children);
    }
  };
  registerTocLabels(toc);

  const sanitize = options.sanitizeHtml || defaultSanitizeHtml;
  const mediaCache = new Map<string, string>();
  const chapters: BookChapter[] = [];
  let totalWords = 0;

  for (let i = 0; i < spineItems.length; i++) {
    const item = spineItems[i];
    const entry = findZipEntry(zip, item.resolvedPath);
    if (!entry) continue;

    const rawXhtml = await entry.async('string');
    const { bodyHtml, docTitle } = extractBodyContent(rawXhtml);
    const rewritten = await rewriteChapterAssetsAndLinks(
      bodyHtml,
      item.resolvedPath,
      zip,
      mediaCache,
      pathToChapterIndex
    );
    const safeHtml = sanitize(rewritten);
    const plainText = stripHtmlTags(safeHtml);
    const wordCount = countWords(plainText);
    totalWords += wordCount;

    const headingTitle = extractFirstHeading(safeHtml);
    const genericTitle = docTitle && !/^(chapter|untitled|index|document|unknown)/i.test(docTitle) ? docTitle : null;
    const title =
      tocTitleByChapter.get(i) ||
      headingTitle ||
      genericTitle ||
      `Seção ${i + 1}`;

    chapters.push({
      index: i,
      id: item.id,
      href: item.resolvedPath,
      title,
      html: safeHtml,
      plainText,
      wordCount,
    });
  }

  if (toc.length === 0) {
    toc = chapters.map((ch) => ({
      id: `spine-${ch.index}`,
      label: ch.title,
      href: ch.href,
      chapterIndex: ch.index,
      children: [],
    }));
  }

  return {
    id: generateBookId(metadata.title, metadata.author, buffer.byteLength),
    title: metadata.title,
    author: metadata.author,
    language: metadata.language,
    publisher: metadata.publisher,
    description: metadata.description,
    coverUrl,
    totalWords,
    chapters,
    toc,
    source: options.source || 'upload',
    fileSizeBytes: buffer.byteLength,
    addedAt: Date.now(),
  };
}
