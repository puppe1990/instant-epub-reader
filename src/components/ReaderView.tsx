import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  List,
  Search,
} from 'lucide-react';
import type {
  Bookmark as BookmarkItem,
  ParsedBook,
  ReaderSettings,
  SearchHit,
} from '../types/book';
import {
  buildHighlightedHtml,
  clampProgress,
  computeBookProgress,
  extractChapterExcerpt,
  stripFragment,
} from '../lib/epubUtils';
import { ReaderSidebar, type SidebarTab } from './ReaderSidebar';
import { AppearancePopover } from './AppearancePopover';

interface ReaderViewProps {
  book: ParsedBook;
  initialChapterIndex: number;
  initialChapterProgress: number;
  bookmarks: BookmarkItem[];
  settings: ReaderSettings;
  onSettingsChange: (next: ReaderSettings) => void;
  onProgressChange: (chapterIndex: number, chapterProgress: number, overallProgress: number) => void;
  onBookmarksChange: (bookmarks: BookmarkItem[]) => void;
  onBackToLibrary: () => void;
}

const WIDTH_CLASS_MAP = {
  narrow: 'max-w-[580px]',
  medium: 'max-w-[680px]',
  wide: 'max-w-[820px]',
};

const FONT_CLASS_MAP = {
  serif: 'font-reading-serif',
  display: 'font-reading-display',
  sans: 'font-reading-sans',
};

export function ReaderView({
  book,
  initialChapterIndex,
  initialChapterProgress,
  bookmarks,
  settings,
  onSettingsChange,
  onProgressChange,
  onBookmarksChange,
  onBackToLibrary,
}: ReaderViewProps) {
  const safeInitialChapter = Math.max(
    0,
    Math.min(book.chapters.length - 1, initialChapterIndex)
  );

  const [chapterIndex, setChapterIndex] = useState(safeInitialChapter);
  const [chapterProgress, setChapterProgress] = useState(
    clampProgress(initialChapterProgress)
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('toc');
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingFragment, setPendingFragment] = useState<string | null>(null);
  const [pendingScrollMatch, setPendingScrollMatch] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Paginated mode state
  const [pageIndex, setPageIndex] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [viewportWidth, setViewportWidth] = useState(920);
  const [pageStride, setPageStride] = useState(720);
  const [pendingJumpToLastPage, setPendingJumpToLastPage] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pageViewportRef = useRef<HTMLDivElement>(null);
  const pageColumnsRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const hasRestoredInitialScroll = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const chapter = book.chapters[chapterIndex] || book.chapters[0];
  const overallProgress = useMemo(
    () => computeBookProgress(book.chapters, chapterIndex, chapterProgress),
    [book.chapters, chapterIndex, chapterProgress]
  );

  const renderedHtml = useMemo(() => {
    if (!chapter) return '';
    return searchQuery.trim().length >= 2
      ? buildHighlightedHtml(chapter.html, searchQuery)
      : chapter.html;
  }, [chapter, searchQuery]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Persist reading progress with gentle debounce
  useEffect(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      onProgressChange(chapterIndex, chapterProgress, overallProgress);
    }, 280);
  }, [chapterIndex, chapterProgress, overallProgress, onProgressChange]);

  // Restore scroll position on initial open in scroll mode
  useEffect(() => {
    if (settings.mode !== 'scroll' || hasRestoredInitialScroll.current) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    hasRestoredInitialScroll.current = true;
    window.requestAnimationFrame(() => {
      const maxScroll = container.scrollHeight - container.clientHeight;
      if (maxScroll > 0 && initialChapterProgress > 0) {
        container.scrollTop = initialChapterProgress * maxScroll;
      }
    });
  }, [settings.mode, initialChapterProgress]);

  // Handle fragment or search-hit jumps inside scroll mode
  useEffect(() => {
    if (!articleRef.current) return;
    if (pendingFragment) {
      const target = articleRef.current.querySelector(
        `[id="${CSS.escape(pendingFragment)}"]`
      );
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setPendingFragment(null);
      return;
    }
    if (pendingScrollMatch !== null) {
      const marks = articleRef.current.querySelectorAll('mark.epub-search-mark');
      const target = marks[pendingScrollMatch] || marks[0];
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setPendingScrollMatch(null);
    }
  }, [chapterIndex, renderedHtml, pendingFragment, pendingScrollMatch]);

  // Measure horizontal column pages when in paginated mode
  const measurePages = useCallback(() => {
    if (settings.mode !== 'paginated') return;
    const viewport = pageViewportRef.current;
    const columns = pageColumnsRef.current;
    if (!viewport || !columns) return;

    const width = viewport.clientWidth;
    if (width <= 0) return;

    const gap = width >= 900 ? 64 : 36;
    const stride = width + gap;
    setViewportWidth(width);
    setPageStride(stride);

    // Wait a frame so browser lays out the new columnWidth before reading scrollWidth
    window.requestAnimationFrame(() => {
      const rawScrollWidth = columns.scrollWidth;
      const computedPages = Math.max(1, Math.round((rawScrollWidth + gap) / stride));
      setTotalPages(computedPages);
      setPageIndex((prev) => {
        if (pendingJumpToLastPage) {
          setPendingJumpToLastPage(false);
          return computedPages - 1;
        }
        return Math.min(prev, computedPages - 1);
      });
    });
  }, [settings.mode, pendingJumpToLastPage]);

  useEffect(() => {
    if (settings.mode !== 'paginated') return;
    measurePages();
    const ro = new ResizeObserver(measurePages);
    if (pageViewportRef.current) {
      ro.observe(pageViewportRef.current);
    }
    return () => ro.disconnect();
  }, [
    settings.mode,
    renderedHtml,
    settings.fontSize,
    settings.lineHeight,
    settings.font,
    measurePages,
  ]);

  // Update chapterProgress when turning pages in paginated mode
  useEffect(() => {
    if (settings.mode !== 'paginated') return;
    const localProgress = totalPages <= 1 ? 1 : clampProgress(pageIndex / (totalPages - 1));
    setChapterProgress(localProgress);
  }, [settings.mode, pageIndex, totalPages]);

  const goToChapter = useCallback(
    (nextIndex: number, options?: { fragment?: string; lastPage?: boolean; scrollProgress?: number; matchIndex?: number }) => {
      const bounded = Math.max(0, Math.min(book.chapters.length - 1, nextIndex));
      setChapterIndex(bounded);
      setPageIndex(0);
      setPendingJumpToLastPage(Boolean(options?.lastPage));
      setPendingFragment(options?.fragment || null);
      setPendingScrollMatch(options?.matchIndex !== undefined ? options.matchIndex : null);

      const nextProg = options?.scrollProgress ?? (options?.lastPage ? 1 : 0);
      setChapterProgress(nextProg);

      if (settings.mode === 'scroll') {
        window.requestAnimationFrame(() => {
          const el = scrollContainerRef.current;
          if (!el) return;
          if (options?.scrollProgress !== undefined) {
            const max = el.scrollHeight - el.clientHeight;
            el.scrollTop = options.scrollProgress * Math.max(0, max);
          } else if (!options?.fragment && options?.matchIndex === undefined) {
            el.scrollTop = 0;
          }
        });
      }
    },
    [book.chapters.length, settings.mode]
  );

  const goPrev = useCallback(() => {
    if (settings.mode === 'paginated') {
      if (pageIndex > 0) {
        setPageIndex((p) => p - 1);
        return;
      }
      if (chapterIndex > 0) {
        goToChapter(chapterIndex - 1, { lastPage: true });
      }
      return;
    }
    if (chapterIndex > 0) {
      goToChapter(chapterIndex - 1);
    }
  }, [settings.mode, pageIndex, chapterIndex, goToChapter]);

  const goNext = useCallback(() => {
    if (settings.mode === 'paginated') {
      if (pageIndex < totalPages - 1) {
        setPageIndex((p) => p + 1);
        return;
      }
      if (chapterIndex < book.chapters.length - 1) {
        goToChapter(chapterIndex + 1);
      }
      return;
    }
    if (chapterIndex < book.chapters.length - 1) {
      goToChapter(chapterIndex + 1);
    }
  }, [settings.mode, pageIndex, totalPages, chapterIndex, book.chapters.length, goToChapter]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (e.key === 'Escape') {
        setAppearanceOpen(false);
        setSidebarOpen(false);
        return;
      }
      if (isInput || sidebarOpen) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, sidebarOpen]);

  const handleScroll = () => {
    if (settings.mode !== 'scroll') return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const maxScroll = container.scrollHeight - container.clientHeight;
    if (maxScroll <= 4) {
      setChapterProgress(1);
      return;
    }
    setChapterProgress(clampProgress(container.scrollTop / maxScroll));
  };

  // Intercept internal EPUB links inside chapter prose
  const handleProseClick = (e: React.MouseEvent<HTMLElement>) => {
    const anchor = (e.target as HTMLElement).closest('a[data-epub-href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    e.preventDefault();
    const rawTarget = anchor.getAttribute('data-epub-href') || '';
    if (!rawTarget) return;
    if (rawTarget.startsWith('#')) {
      setPendingFragment(rawTarget.slice(1));
      return;
    }
    const { path, fragment } = stripFragment(rawTarget);
    const targetChapter = book.chapters.find(
      (c) => c.href.toLowerCase() === path.toLowerCase()
    );
    if (targetChapter) {
      goToChapter(targetChapter.index, { fragment });
    }
  };

  const activeBookmarkHere = useMemo(
    () =>
      bookmarks.find(
        (bm) =>
          bm.chapterIndex === chapterIndex &&
          Math.abs(bm.progressInChapter - chapterProgress) < 0.08
      ),
    [bookmarks, chapterIndex, chapterProgress]
  );

  const toggleBookmark = () => {
    if (!chapter) return;
    if (activeBookmarkHere) {
      onBookmarksChange(bookmarks.filter((bm) => bm.id !== activeBookmarkHere.id));
      showToast('Marcador removido');
      return;
    }
    const excerpt = extractChapterExcerpt(chapter.plainText, chapterProgress, 115);
    const created: BookmarkItem = {
      id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      chapterIndex,
      chapterTitle: chapter.title,
      progressInChapter: chapterProgress,
      excerpt,
      createdAt: Date.now(),
    };
    onBookmarksChange([created, ...bookmarks]);
    showToast('Página marcada');
  };

  const handleSelectSearchHit = (hit: SearchHit) => {
    goToChapter(hit.chapterIndex, { matchIndex: hit.occurrenceIndex });
  };

  const fontClass = FONT_CLASS_MAP[settings.font];
  const widthClass = WIDTH_CLASS_MAP[settings.width];
  const progressPct = Math.round(overallProgress * 100);
  const canGoPrev =
    settings.mode === 'paginated'
      ? pageIndex > 0 || chapterIndex > 0
      : chapterIndex > 0;
  const canGoNext =
    settings.mode === 'paginated'
      ? pageIndex < totalPages - 1 || chapterIndex < book.chapters.length - 1
      : chapterIndex < book.chapters.length - 1;

  const pageGap = typeof window !== 'undefined' && window.innerWidth >= 900 ? 64 : 36;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--canvas)] text-[var(--ink)] transition-colors duration-200">
      {/* Minimal single-line reading toolbar */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface)]/95 px-3 sm:px-5 backdrop-blur-xs">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onBackToLibrary}
            aria-label="Voltar para a biblioteca"
            className="flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-[var(--ink)] whitespace-nowrap transition-colors hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Biblioteca</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarTab('toc');
              setSidebarOpen(true);
            }}
            aria-label="Abrir sumário"
            className="flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-[var(--ink-muted)] whitespace-nowrap transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <List className="h-4 w-4 shrink-0" />
            <span className="hidden md:inline">Sumário</span>
          </button>
        </div>

        <div className="min-w-0 flex-1 text-center px-2">
          <p className="font-display truncate text-sm font-medium text-[var(--ink)]">
            {book.title}
          </p>
          <p className="hidden sm:block truncate text-[11px] text-[var(--ink-muted)]">
            {chapter?.title}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSidebarTab('search');
              setSidebarOpen(true);
            }}
            aria-label="Buscar no livro"
            className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleBookmark}
            aria-label={activeBookmarkHere ? 'Remover marcador desta página' : 'Marcar esta página'}
            aria-pressed={Boolean(activeBookmarkHere)}
            className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              activeBookmarkHere
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Bookmark
              className="h-4 w-4"
              fill={activeBookmarkHere ? 'currentColor' : 'none'}
            />
          </button>

          <button
            type="button"
            data-appearance-trigger="true"
            onClick={() => setAppearanceOpen((open) => !open)}
            aria-label="Ajustar aparência do texto"
            aria-expanded={appearanceOpen}
            className={`flex h-9 items-center justify-center rounded-md px-2.5 text-sm font-semibold tracking-tight whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              appearanceOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--ink)] hover:bg-[var(--surface-muted)]'
            }`}
          >
            Aa
          </button>
        </div>

        {/* Hairline reading progress indicator */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[2px] bg-transparent"
        >
          <div
            className="h-full bg-[var(--accent)] transition-all duration-200"
            style={{ width: `${Math.max(1, progressPct)}%` }}
          />
        </div>
      </header>

      {/* Quiet active search bar so highlights can be cleared in one click */}
      {searchQuery.trim().length >= 2 && (
        <div className="flex shrink-0 items-center justify-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-muted)]/70 px-4 py-1.5 text-xs text-[var(--ink)]">
          <span className="truncate">
            Destacando “<strong className="font-semibold">{searchQuery.trim()}</strong>”
          </span>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="shrink-0 font-medium text-[var(--accent)] underline underline-offset-2 hover:text-[var(--accent-hover)] whitespace-nowrap"
          >
            Limpar busca
          </button>
        </div>
      )}

      {/* Main reading canvas */}
      {settings.mode === 'scroll' ? (
        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto scroll-smooth"
        >
          <div className={`mx-auto w-full px-5 sm:px-8 pt-10 pb-20 ${widthClass}`}>
            <article
              ref={articleRef}
              onClick={handleProseClick}
              data-testid="reader-prose"
              className={`epub-prose ${fontClass}`}
              style={{
                fontSize: `${settings.fontSize}px`,
                lineHeight: settings.lineHeight,
              }}
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />

            {/* Editorial chapter navigation footer */}
            <nav
              aria-label="Navegação entre capítulos"
              className="mt-16 flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-8"
            >
              {chapterIndex > 0 ? (
                <button
                  type="button"
                  onClick={goPrev}
                  className="group flex min-w-0 items-center gap-2 rounded-md px-3 py-2 text-left transition-colors hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:-translate-x-0.5" />
                  <div className="min-w-0">
                    <span className="block text-[11px] text-[var(--ink-muted)]">
                      Anterior
                    </span>
                    <span className="block truncate max-w-[160px] sm:max-w-[240px] text-sm font-medium text-[var(--ink)]">
                      {book.chapters[chapterIndex - 1]?.title}
                    </span>
                  </div>
                </button>
              ) : (
                <div />
              )}

              {chapterIndex < book.chapters.length - 1 ? (
                <button
                  type="button"
                  onClick={goNext}
                  className="group flex min-w-0 items-center gap-2 rounded-md px-3 py-2 text-right transition-colors hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <div className="min-w-0">
                    <span className="block text-[11px] text-[var(--ink-muted)]">
                      Próximo
                    </span>
                    <span className="block truncate max-w-[160px] sm:max-w-[240px] text-sm font-medium text-[var(--ink)]">
                      {book.chapters[chapterIndex + 1]?.title}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onBackToLibrary}
                  className="rounded-md border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-muted)] whitespace-nowrap"
                >
                  Concluir leitura
                </button>
              )}
            </nav>
          </div>
        </main>
      ) : (
        <main className="relative flex flex-1 items-stretch overflow-hidden px-3 sm:px-8 py-6">
          {/* Left turn button */}
          <button
            type="button"
            onClick={goPrev}
            disabled={!canGoPrev}
            aria-label="Página anterior"
            className="hidden sm:flex w-12 shrink-0 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] disabled:opacity-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          {/* Horizontal multi-column viewport */}
          <div
            ref={pageViewportRef}
            className="relative mx-auto w-full max-w-[920px] flex-1 overflow-hidden px-2"
          >
            <div
              ref={pageColumnsRef}
              onClick={handleProseClick}
              data-testid="reader-prose"
              className={`epub-prose h-full ${fontClass}`}
              style={{
                fontSize: `${settings.fontSize}px`,
                lineHeight: settings.lineHeight,
                columnWidth:
                  viewportWidth >= 820
                    ? `${Math.floor((viewportWidth - pageGap) / 2)}px`
                    : '100%',
                columnGap: `${pageGap}px`,
                columnFill: 'auto',
                transform: `translate3d(-${pageIndex * pageStride}px, 0, 0)`,
                transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          </div>

          {/* Right turn button */}
          <button
            type="button"
            onClick={goNext}
            disabled={!canGoNext}
            aria-label="Próxima página"
            className="hidden sm:flex w-12 shrink-0 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] disabled:opacity-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </main>
      )}

      {/* Quiet bottom reading bar */}
      <footer className="flex h-10 shrink-0 items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--surface)]/80 px-4 sm:px-6 text-xs text-[var(--ink-muted)] tabular-nums">
        <span className="truncate max-w-[48%]">
          Cap. {chapterIndex + 1} de {book.chapters.length}
        </span>

        {settings.mode === 'paginated' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={!canGoPrev}
              aria-label="Voltar página"
              className="sm:hidden p-1 disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="whitespace-nowrap">
              Pág. {pageIndex + 1} de {totalPages}
            </span>
            <button
              type="button"
              onClick={goNext}
              disabled={!canGoNext}
              aria-label="Avançar página"
              className="sm:hidden p-1 disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <span className="whitespace-nowrap">{progressPct}% lido</span>
      </footer>

      {/* Brief subtle confirmation message */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-14 left-1/2 z-50 -translate-x-1/2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--ink)] shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <ReaderSidebar
        open={sidebarOpen}
        activeTab={sidebarTab}
        onTabChange={setSidebarTab}
        onClose={() => setSidebarOpen(false)}
        book={book}
        currentChapterIndex={chapterIndex}
        bookmarks={bookmarks}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onSelectChapter={(idx, fragment) => goToChapter(idx, { fragment })}
        onSelectBookmark={(bm) =>
          goToChapter(bm.chapterIndex, { scrollProgress: bm.progressInChapter })
        }
        onRemoveBookmark={(bmId) =>
          onBookmarksChange(bookmarks.filter((bm) => bm.id !== bmId))
        }
        onSelectSearchHit={handleSelectSearchHit}
      />

      <AppearancePopover
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
        settings={settings}
        onChange={onSettingsChange}
      />
    </div>
  );
}
