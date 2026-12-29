import { useMemo } from 'react';
import { Bookmark, List, Search, Trash2, X } from 'lucide-react';
import type { Bookmark as BookmarkItem, ParsedBook, SearchHit, TocItem } from '../types/book';
import { formatReadingTimePt, searchChapters } from '../lib/epubUtils';

export type SidebarTab = 'toc' | 'bookmarks' | 'search';

interface ReaderSidebarProps {
  open: boolean;
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  onClose: () => void;
  book: ParsedBook;
  currentChapterIndex: number;
  bookmarks: BookmarkItem[];
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onSelectChapter: (chapterIndex: number, fragment?: string) => void;
  onSelectBookmark: (bookmark: BookmarkItem) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
  onSelectSearchHit: (hit: SearchHit) => void;
}

function TocBranch({
  items,
  depth,
  currentChapterIndex,
  onSelect,
}: {
  items: TocItem[];
  depth: number;
  currentChapterIndex: number;
  onSelect: (chapterIndex: number, fragment?: string) => void;
}) {
  return (
    <ul className={depth === 0 ? 'space-y-0.5' : 'mt-0.5 space-y-0.5 pl-4'}>
      {items.map((item) => {
        const isActive = item.chapterIndex === currentChapterIndex && depth === 0;
        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onSelect(item.chapterIndex, item.fragment)}
              className={`group flex w-full items-start justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                isActive
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                  : 'text-[var(--ink)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              <span className="line-clamp-2 leading-snug">{item.label}</span>
            </button>
            {item.children.length > 0 && (
              <TocBranch
                items={item.children}
                depth={depth + 1}
                currentChapterIndex={currentChapterIndex}
                onSelect={onSelect}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ReaderSidebar({
  open,
  activeTab,
  onTabChange,
  onClose,
  book,
  currentChapterIndex,
  bookmarks,
  searchQuery,
  onSearchQueryChange,
  onSelectChapter,
  onSelectBookmark,
  onRemoveBookmark,
  onSelectSearchHit,
}: ReaderSidebarProps) {
  const hits = useMemo(
    () => searchChapters(book.chapters, searchQuery, 60),
    [book.chapters, searchQuery]
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Fechar painel lateral"
        onClick={onClose}
        className="fixed inset-0 bg-black/25 backdrop-blur-[1px] transition-opacity"
      />

      {/* Drawer */}
      <aside
        aria-label="Navegação do livro"
        className="relative z-10 flex h-full w-full max-w-[340px] flex-col border-r border-[var(--border-subtle)] bg-[var(--surface)] shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 pt-4 pb-3.5">
          <div className="min-w-0">
            <h2 className="font-display truncate text-base font-medium text-[var(--ink)]">
              {book.title}
            </h2>
            <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
              {book.author} · {book.chapters.length}{' '}
              {book.chapters.length === 1 ? 'capítulo' : 'capítulos'} ·{' '}
              {formatReadingTimePt(book.totalWords)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar sumário"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div
          role="tablist"
          aria-label="Seções do painel"
          className="grid grid-cols-3 gap-1 border-b border-[var(--border-subtle)] px-4 py-2.5"
        >
          {[
            { id: 'toc' as const, label: 'Sumário', icon: List },
            { id: 'bookmarks' as const, label: 'Marcadores', icon: Bookmark },
            { id: 'search' as const, label: 'Buscar', icon: Search },
          ].map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onTabChange(id)}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  active
                    ? 'bg-[var(--surface-muted)] text-[var(--ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-3 py-3">
          {activeTab === 'toc' && (
            <nav aria-label="Sumário de capítulos">
              <TocBranch
                items={book.toc}
                depth={0}
                currentChapterIndex={currentChapterIndex}
                onSelect={(chapterIdx, fragment) => {
                  onSelectChapter(chapterIdx, fragment);
                  onClose();
                }}
              />
            </nav>
          )}

          {activeTab === 'bookmarks' && (
            <div>
              {bookmarks.length === 0 ? (
                <div className="px-3 py-10 text-center">
                  <p className="text-sm font-medium text-[var(--ink)]">
                    Nenhum marcador salvo
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
                    Use o ícone de marcador na barra superior para guardar um trecho e voltar depois.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {bookmarks.map((bm) => (
                    <li key={bm.id} className="py-2.5 px-2">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectBookmark(bm);
                            onClose();
                          }}
                          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                        >
                          <p className="text-xs font-semibold text-[var(--accent)] truncate">
                            {bm.chapterTitle}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--ink)] line-clamp-3">
                            {bm.excerpt || 'Posição salva neste capítulo.'}
                          </p>
                          <p className="mt-1 text-[11px] tabular-nums text-[var(--ink-muted)]">
                            {Math.round(bm.progressInChapter * 100)}% do capítulo
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBookmark(bm.id)}
                          aria-label={`Remover marcador de ${bm.chapterTitle}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'search' && (
            <div className="px-1">
              <div className="relative">
                <label htmlFor="reader-search-input" className="sr-only">
                  Buscar no livro
                </label>
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  id="reader-search-input"
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Buscar palavra ou trecho…"
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--canvas)] py-2 pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              {searchQuery.trim().length < 2 ? (
                <p className="mt-5 px-2 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Digite ao menos 2 letras para procurar em todos os capítulos do livro.
                </p>
              ) : hits.length === 0 ? (
                <p className="mt-5 px-2 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Nenhum resultado encontrado para “{searchQuery.trim()}”.
                </p>
              ) : (
                <div className="mt-3">
                  <p className="px-2 pb-2 text-xs tabular-nums text-[var(--ink-muted)]">
                    {hits.length} {hits.length === 1 ? 'resultado' : 'resultados'}
                  </p>
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {hits.map((hit, idx) => (
                      <li key={`${hit.chapterIndex}-${hit.occurrenceIndex}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSearchHit(hit);
                            onClose();
                          }}
                          className="w-full px-2 py-2.5 text-left transition-colors hover:bg-[var(--surface-muted)] rounded-md"
                        >
                          <p className="text-xs font-semibold text-[var(--accent)] truncate">
                            {hit.chapterTitle}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--ink)]">
                            {hit.snippetBefore}
                            <mark className="epub-search-mark font-medium">
                              {hit.matchText}
                            </mark>
                            {hit.snippetAfter}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
