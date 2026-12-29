import { useCallback, useEffect, useState } from 'react';
import type {
  Bookmark,
  ParsedBook,
  ReaderSettings,
  StoredBookRecord,
} from './types/book';
import { EpubParseError, parseEpubArrayBuffer } from './lib/epubParser';
import {
  deleteStoredBook,
  getStoredBook,
  listStoredBooks,
  loadReaderSettings,
  saveReaderSettings,
  saveStoredBook,
  updateBookBookmarks,
  updateBookProgress,
} from './lib/libraryDb';
import { getSampleBookById, SAMPLE_BOOKS } from './lib/sampleBooks';
import { LibraryView } from './components/LibraryView';
import { ReaderView } from './components/ReaderView';

function sampleToRecord(book: ParsedBook): StoredBookRecord {
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    language: book.language,
    publisher: book.publisher,
    description: book.description,
    coverUrl: book.coverUrl,
    totalWords: book.totalWords,
    chapterCount: book.chapters.length,
    source: 'sample',
    fileSizeBytes: 0,
    addedAt: book.addedAt,
    lastOpenedAt: 0,
    lastChapterIndex: 0,
    lastChapterProgress: 0,
    overallProgress: 0,
    bookmarks: [],
  };
}

export default function App() {
  const [settings, setSettings] = useState<ReaderSettings>(() => loadReaderSettings());
  const [library, setLibrary] = useState<StoredBookRecord[]>(() =>
    SAMPLE_BOOKS.map(sampleToRecord)
  );
  const [activeBook, setActiveBook] = useState<ParsedBook | null>(null);
  const [activeMeta, setActiveMeta] = useState<StoredBookRecord | null>(null);
  const [isLoadingBook, setIsLoadingBook] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync Tailwind v4 .dark class and sepia theme class onto <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'night');
    root.classList.toggle('theme-night', settings.theme === 'night');
    root.classList.toggle('theme-sepia', settings.theme === 'sepia');
    saveReaderSettings(settings);
  }, [settings]);

  // Hydrate persisted books from IndexedDB (merging with curated samples)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const stored = await listStoredBooks();
      if (!mounted) return;

      const byId = new Map<string, StoredBookRecord>();
      for (const sample of SAMPLE_BOOKS) {
        byId.set(sample.id, sampleToRecord(sample));
      }
      for (const item of stored) {
        byId.set(item.id, item);
      }
      const merged = Array.from(byId.values()).sort((a, b) => {
        const scoreA = a.lastOpenedAt || a.addedAt;
        const scoreB = b.lastOpenedAt || b.addedAt;
        return scoreB - scoreA;
      });
      setLibrary(merged);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleUploadFile = useCallback(async (file: File) => {
    setErrorMessage(null);
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.epub') && file.type !== 'application/epub+zip') {
      setErrorMessage(
        'Formato não suportado. Selecione um arquivo com extensão .epub.'
      );
      return;
    }

    setIsLoadingBook(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parseEpubArrayBuffer(buffer, {
        source: 'upload',
        fileName: file.name,
      });

      const existing = await getStoredBook(parsed.id);
      const record: StoredBookRecord = {
        id: parsed.id,
        title: parsed.title,
        author: parsed.author,
        language: parsed.language,
        publisher: parsed.publisher,
        description: parsed.description,
        coverUrl: parsed.coverUrl,
        totalWords: parsed.totalWords,
        chapterCount: parsed.chapters.length,
        source: 'upload',
        fileSizeBytes: parsed.fileSizeBytes,
        addedAt: existing?.addedAt || Date.now(),
        lastOpenedAt: Date.now(),
        lastChapterIndex: existing?.lastChapterIndex ?? 0,
        lastChapterProgress: existing?.lastChapterProgress ?? 0,
        overallProgress: existing?.overallProgress ?? 0,
        bookmarks: existing?.bookmarks || [],
        epubData: buffer,
      };

      await saveStoredBook(record);

      setLibrary((prev) => {
        const without = prev.filter((item) => item.id !== record.id);
        return [record, ...without];
      });

      setActiveMeta(record);
      setActiveBook(parsed);
    } catch (err) {
      if (err instanceof EpubParseError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          'Não foi possível abrir este arquivo EPUB. Verifique se ele não está protegido ou corrompido.'
        );
      }
    } finally {
      setIsLoadingBook(false);
    }
  }, []);

  const handleOpenBook = useCallback(async (record: StoredBookRecord) => {
    setErrorMessage(null);
    setIsLoadingBook(true);
    try {
      if (record.source === 'sample') {
        const sample = getSampleBookById(record.id);
        if (!sample) {
          setErrorMessage('Esta edição de amostra não foi encontrada.');
          return;
        }
        const persisted = (await getStoredBook(record.id)) || record;
        const updatedRecord: StoredBookRecord = {
          ...persisted,
          lastOpenedAt: Date.now(),
        };
        await saveStoredBook(updatedRecord);
        setLibrary((prev) => [
          updatedRecord,
          ...prev.filter((b) => b.id !== updatedRecord.id),
        ]);
        setActiveMeta(updatedRecord);
        setActiveBook(sample);
        return;
      }

      const full = record.epubData ? record : await getStoredBook(record.id);
      if (!full?.epubData) {
        setErrorMessage(
          'O arquivo original deste livro não está mais salvo. Envie o arquivo EPUB novamente para continuar lendo.'
        );
        return;
      }

      const parsed = await parseEpubArrayBuffer(full.epubData, {
        source: 'upload',
        fileName: `${full.title}.epub`,
      });
      const updatedRecord: StoredBookRecord = {
        ...full,
        lastOpenedAt: Date.now(),
      };
      await saveStoredBook(updatedRecord);
      setLibrary((prev) => [
        updatedRecord,
        ...prev.filter((b) => b.id !== updatedRecord.id),
      ]);
      setActiveMeta(updatedRecord);
      setActiveBook(parsed);
    } catch (err) {
      setErrorMessage(
        err instanceof EpubParseError
          ? err.message
          : 'Erro ao reabrir o livro selecionado.'
      );
    } finally {
      setIsLoadingBook(false);
    }
  }, []);

  const handleDeleteBook = useCallback(async (bookId: string) => {
    await deleteStoredBook(bookId);
    setLibrary((prev) => prev.filter((item) => item.id !== bookId));
    if (activeBook?.id === bookId) {
      setActiveBook(null);
      setActiveMeta(null);
    }
  }, [activeBook?.id]);

  const handleProgressChange = useCallback(
    (chapterIndex: number, chapterProgress: number, overallProgress: number) => {
      if (!activeBook) return;
      setActiveMeta((prev) =>
        prev
          ? {
              ...prev,
              lastChapterIndex: chapterIndex,
              lastChapterProgress: chapterProgress,
              overallProgress,
              lastOpenedAt: Date.now(),
            }
          : prev
      );
      setLibrary((prev) =>
        prev.map((item) =>
          item.id === activeBook.id
            ? {
                ...item,
                lastChapterIndex: chapterIndex,
                lastChapterProgress: chapterProgress,
                overallProgress,
                lastOpenedAt: Date.now(),
              }
            : item
        )
      );
      void updateBookProgress(activeBook.id, chapterIndex, chapterProgress, overallProgress);
    },
    [activeBook]
  );

  const handleBookmarksChange = useCallback(
    (nextBookmarks: Bookmark[]) => {
      if (!activeBook) return;
      setActiveMeta((prev) => (prev ? { ...prev, bookmarks: nextBookmarks } : prev));
      setLibrary((prev) =>
        prev.map((item) =>
          item.id === activeBook.id ? { ...item, bookmarks: nextBookmarks } : item
        )
      );
      void updateBookBookmarks(activeBook.id, nextBookmarks);
    },
    [activeBook]
  );

  const handleToggleLibraryTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'night' ? 'paper' : 'night',
    }));
  }, []);

  if (activeBook && activeMeta) {
    return (
      <ReaderView
        key={activeBook.id}
        book={activeBook}
        initialChapterIndex={activeMeta.lastChapterIndex}
        initialChapterProgress={activeMeta.lastChapterProgress}
        bookmarks={activeMeta.bookmarks}
        settings={settings}
        onSettingsChange={setSettings}
        onProgressChange={handleProgressChange}
        onBookmarksChange={handleBookmarksChange}
        onBackToLibrary={() => {
          setActiveBook(null);
          setActiveMeta(null);
        }}
      />
    );
  }

  return (
    <LibraryView
      books={library}
      isLoadingBook={isLoadingBook}
      errorMessage={errorMessage}
      theme={settings.theme}
      onDismissError={() => setErrorMessage(null)}
      onUploadFile={handleUploadFile}
      onOpenBook={handleOpenBook}
      onDeleteBook={handleDeleteBook}
      onToggleTheme={handleToggleLibraryTheme}
    />
  );
}
