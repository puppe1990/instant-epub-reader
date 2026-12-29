import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, BookOpen, Moon, Sun, Trash2, Upload, X } from 'lucide-react';
import type { ReadingTheme, StoredBookRecord } from '../types/book';
import { formatFileSize, formatReadingTimePt, formatRelativeDatePt } from '../lib/epubUtils';
import { BookCover } from './BookCover';

type LibraryFilter = 'all' | 'reading' | 'upload' | 'sample';

interface LibraryViewProps {
  books: StoredBookRecord[];
  isLoadingBook: boolean;
  errorMessage: string | null;
  theme: ReadingTheme;
  onDismissError: () => void;
  onUploadFile: (file: File) => void;
  onOpenBook: (book: StoredBookRecord) => void;
  onDeleteBook: (bookId: string) => void;
  onToggleTheme: () => void;
}

export function LibraryView({
  books,
  isLoadingBook,
  errorMessage,
  theme,
  onDismissError,
  onUploadFile,
  onOpenBook,
  onDeleteBook,
  onToggleTheme,
}: LibraryViewProps) {
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    // Reset input so uploading the exact same file again still triggers onChange
    e.target.value = '';
  };

  // Global window drag-and-drop so the user can drop an EPUB anywhere on screen
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDragging(false);
      }
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        onUploadFile(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [onUploadFile]);

  const filteredBooks = useMemo(() => {
    return books.filter((book) => {
      if (filter === 'reading') return book.overallProgress > 0 && book.overallProgress < 0.99;
      if (filter === 'upload') return book.source === 'upload';
      if (filter === 'sample') return book.source === 'sample';
      return true;
    });
  }, [books, filter]);

  const uploadedCount = useMemo(
    () => books.filter((b) => b.source === 'upload').length,
    [books]
  );

  const recentBook = useMemo(() => {
    return books.find((b) => b.overallProgress > 0 && b.overallProgress < 0.99) || null;
  }, [books]);

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] transition-colors duration-200">
      {/* Hidden global file input */}
      <input
        ref={fileInputRef}
        id="epub-file-input"
        type="file"
        accept=".epub,application/epub+zip"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Selecionar arquivo EPUB"
      />

      {/* Full-window drag overlay */}
      {isDragging && (
        <div
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--canvas)]/92 backdrop-blur-xs p-6"
        >
          <div className="flex max-w-md flex-col items-center rounded-xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface)] px-10 py-14 text-center shadow-xl">
            <Upload className="h-9 w-9 text-[var(--accent)]" />
            <p className="font-display mt-4 text-2xl font-medium text-[var(--ink)]">
              Solte o livro aqui
            </p>
            <p className="mt-2 text-sm text-[var(--ink-muted)]">
              Seu arquivo EPUB será aberto imediatamente neste navegador.
            </p>
          </div>
        </div>
      )}

      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--canvas)]/92 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-8 px-5 sm:px-8">
          {/* Zone 1: Single-line brand wordmark */}
          <a
            href="#inicio"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-xl font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0"
          >
            Fólio
          </a>

          {/* Zone 2: Clean single-line text links */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--ink-muted)]"
          >
            <a
              href="#estante"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[var(--ink)] hover:underline underline-offset-4"
            >
              Biblioteca
            </a>
            <a
              href="#enviar"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[var(--ink)] hover:underline underline-offset-4"
            >
              Enviar EPUB
            </a>
            <button
              type="button"
              onClick={onToggleTheme}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[var(--ink)] hover:underline underline-offset-4"
            >
              {theme === 'night' ? 'Modo claro' : 'Modo noturno'}
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'night' ? 'Ativar modo claro' : 'Ativar modo noturno'}
              className="flex md:hidden h-10 w-10 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            >
              {theme === 'night' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={openFilePicker}
              disabled={isLoadingBook}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-[var(--accent)] px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas)] dark:text-[#0F172A]"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Abrir EPUB</span>
            </button>
          </div>
        </div>
      </header>

      <main id="inicio" className="mx-auto max-w-[1160px] px-5 sm:px-8 pt-8 pb-16 sm:pt-10">
        {/* Error alert */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-8 flex items-start justify-between gap-4 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Fechar aviso"
              className="shrink-0 rounded p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Asymmetric Split Hero + Instant Upload Zone */}
        <section
          id="enviar"
          className="grid grid-cols-1 items-stretch gap-7 pb-10 lg:grid-cols-12 lg:gap-12 border-b border-[var(--border-subtle)]"
        >
          <div className="flex flex-col justify-center lg:col-span-6">
            <h1 className="font-display text-[clamp(2.25rem,4vw,3.4rem)] leading-[1.08] font-medium tracking-tight text-[var(--ink)] [text-wrap:balance]">
              Suba seu livro e comece a ler na hora.
            </h1>
            <p className="mt-5 max-w-[48ch] text-[15px] sm:text-base leading-relaxed text-[var(--ink-muted)]">
              Leitura imediata direto no navegador, sem cadastro nem espera. Seus arquivos ficam guardados neste aparelho com progresso automático, marcadores e busca em todo o texto.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              {recentBook ? (
                <button
                  type="button"
                  onClick={() => onOpenBook(recentBook)}
                  className="inline-flex h-11 items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-5 text-sm font-medium text-[var(--ink)] whitespace-nowrap transition-colors hover:bg-[var(--surface-muted)]"
                >
                  <BookOpen className="h-4 w-4 text-[var(--accent)]" />
                  <span className="max-w-[220px] truncate">
                    Continuar: {recentBook.title}
                  </span>
                </button>
              ) : null}

              <p className="text-xs text-[var(--ink-muted)]">
                EPUB 2 e EPUB 3 · Leitura privada no dispositivo
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <button
              type="button"
              onClick={openFilePicker}
              disabled={isLoadingBook}
              className="group flex w-full min-h-[212px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface)] px-8 py-8 text-center transition-all hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-70"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--accent)] transition-transform duration-200 group-hover:-translate-y-0.5">
                <Upload className="h-5 w-5" />
              </div>

              {isLoadingBook ? (
                <>
                  <p className="font-display mt-5 text-xl font-medium text-[var(--ink)]">
                    Preparando o livro…
                  </p>
                  <p className="mt-2 text-sm text-[var(--ink-muted)]">
                    Organizando capítulos, capa e sumário para leitura.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-display mt-5 text-xl font-medium text-[var(--ink)]">
                    Arraste um arquivo .epub ou clique aqui
                  </p>
                  <p className="mt-2 max-w-xs text-sm text-[var(--ink-muted)]">
                    O leitor abre o primeiro capítulo assim que o envio terminar.
                  </p>
                  <span className="mt-5 inline-flex items-center text-xs font-semibold text-[var(--accent)] underline underline-offset-4">
                    Escolher arquivo no computador
                  </span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Shelf / Library */}
        <section id="estante" className="pt-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-medium tracking-tight text-[var(--ink)]">
                Sua estante
              </h2>
              <p className="mt-1 text-sm tabular-nums text-[var(--ink-muted)]">
                {books.length} {books.length === 1 ? 'livro' : 'livros'}
                <span aria-hidden="true"> · </span>
                {uploadedCount} {uploadedCount === 1 ? 'enviado por você' : 'enviados por você'}
              </p>
            </div>

            {/* Functional segmented filter tabs */}
            <div
              role="tablist"
              aria-label="Filtrar livros da estante"
              className="inline-flex w-fit items-center gap-1 rounded-lg bg-[var(--surface-muted)] p-1"
            >
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'reading', label: 'Em leitura' },
                  { id: 'upload', label: 'Enviados' },
                  { id: 'sample', label: 'Amostras' },
                ] as Array<{ id: LibraryFilter; label: string }>
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredBooks.length === 0 ? (
            <div className="mt-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-6 py-14 text-center">
              <p className="font-display text-lg font-medium text-[var(--ink)]">
                Nenhum livro nesta seleção
              </p>
              <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                {filter === 'upload'
                  ? 'Envie seu primeiro arquivo EPUB para vê-lo guardado aqui.'
                  : filter === 'reading'
                  ? 'Abra qualquer livro da estante para acompanhar seu progresso.'
                  : 'Escolha outro filtro acima ou envie um novo livro.'}
              </p>
              <button
                type="button"
                onClick={() => (filter === 'upload' ? openFilePicker() : setFilter('all'))}
                className="mt-5 rounded-md border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-muted)]"
              >
                {filter === 'upload' ? 'Enviar EPUB' : 'Ver todos os livros'}
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
              {filteredBooks.map((book) => {
                const progressPct = Math.round(book.overallProgress * 100);
                const confirming = confirmDeleteId === book.id;

                return (
                  <article key={book.id} className="group flex flex-col">
                    <button
                      type="button"
                      onClick={() => onOpenBook(book)}
                      aria-label={`Ler ${book.title} de ${book.author}`}
                      className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--canvas)] rounded-sm"
                    >
                      <div className="transition-transform duration-200 group-hover:-translate-y-1">
                        <BookCover
                          title={book.title}
                          author={book.author}
                          coverUrl={book.coverUrl}
                          source={book.source}
                        />
                      </div>
                    </button>

                    <div className="mt-4 flex flex-1 flex-col">
                      <button
                        type="button"
                        onClick={() => onOpenBook(book)}
                        className="text-left focus-visible:outline-none"
                      >
                        <h3 className="font-display text-base leading-snug font-medium text-[var(--ink)] line-clamp-2 group-hover:text-[var(--accent)] transition-colors">
                          {book.title}
                        </h3>
                      </button>

                      <p className="mt-1 text-xs text-[var(--ink-muted)] truncate">
                        {book.author}
                      </p>

                      {/* Quiet unboxed metadata separated by typographic middots */}
                      <p className="mt-2 text-xs tabular-nums text-[var(--ink-muted)] leading-relaxed">
                        <span>{formatReadingTimePt(book.totalWords)}</span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {progressPct > 0
                            ? `${progressPct}% lido`
                            : book.source === 'sample'
                            ? 'Amostra'
                            : formatFileSize(book.fileSizeBytes)}
                        </span>
                        {book.lastOpenedAt > 0 && progressPct > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{formatRelativeDatePt(book.lastOpenedAt)}</span>
                          </>
                        )}
                      </p>

                      {/* Subtle 2px progress line */}
                      <div className="mt-3 h-[2px] w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                        <div
                          className="h-full bg-[var(--accent)] transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      {book.source === 'upload' && (
                        <div className="mt-2.5 flex items-center justify-end">
                          {confirming ? (
                            <div className="flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteBook(book.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="font-medium text-[var(--danger)] hover:underline"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[var(--ink-muted)] hover:text-[var(--ink)]"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(book.id)}
                              aria-label={`Remover ${book.title} da estante`}
                              className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)] transition-colors hover:text-[var(--danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remover</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] py-8">
        <div className="mx-auto flex max-w-[1160px] flex-col gap-2 px-5 sm:flex-row sm:items-center sm:justify-between sm:px-8 text-xs text-[var(--ink-muted)]">
          <span>Fólio — leitura digital simples e privada.</span>
          <span>Seus arquivos EPUB permanecem somente neste navegador.</span>
        </div>
      </footer>
    </div>
  );
}
