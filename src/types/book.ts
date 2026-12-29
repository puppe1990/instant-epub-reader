export type ReadingTheme = 'paper' | 'sepia' | 'night';
export type ReadingMode = 'scroll' | 'paginated';
export type ReaderFont = 'serif' | 'display' | 'sans';
export type ReadingWidth = 'narrow' | 'medium' | 'wide';

export interface TocItem {
  id: string;
  label: string;
  href: string;
  chapterIndex: number;
  fragment?: string;
  children: TocItem[];
}

export interface BookChapter {
  index: number;
  id: string;
  href: string;
  title: string;
  html: string;
  plainText: string;
  wordCount: number;
}

export interface ParsedBook {
  id: string;
  title: string;
  author: string;
  language: string;
  publisher: string;
  description: string;
  coverUrl: string | null;
  totalWords: number;
  chapters: BookChapter[];
  toc: TocItem[];
  source: 'upload' | 'sample';
  fileSizeBytes: number;
  addedAt: number;
}

export interface Bookmark {
  id: string;
  chapterIndex: number;
  chapterTitle: string;
  progressInChapter: number;
  excerpt: string;
  createdAt: number;
}

export interface StoredBookRecord {
  id: string;
  title: string;
  author: string;
  language: string;
  publisher: string;
  description: string;
  coverUrl: string | null;
  totalWords: number;
  chapterCount: number;
  source: 'upload' | 'sample';
  fileSizeBytes: number;
  addedAt: number;
  lastOpenedAt: number;
  lastChapterIndex: number;
  lastChapterProgress: number;
  overallProgress: number;
  bookmarks: Bookmark[];
  /** Stored only for user-uploaded books so they can reopen offline instantly */
  epubData?: ArrayBuffer;
}

export interface ReaderSettings {
  theme: ReadingTheme;
  mode: ReadingMode;
  font: ReaderFont;
  fontSize: number;
  lineHeight: number;
  width: ReadingWidth;
}

export interface SearchHit {
  chapterIndex: number;
  chapterTitle: string;
  snippetBefore: string;
  matchText: string;
  snippetAfter: string;
  occurrenceIndex: number;
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'paper',
  mode: 'scroll',
  font: 'serif',
  fontSize: 19,
  lineHeight: 1.75,
  width: 'medium',
};
