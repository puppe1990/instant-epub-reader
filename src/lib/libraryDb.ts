import {
  DEFAULT_READER_SETTINGS,
  type Bookmark,
  type ReaderSettings,
  type StoredBookRecord,
} from '../types/book';

const DB_NAME = 'folio-epub-library';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';
const SETTINGS_KEY = 'folio.reader.settings.v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        const store = db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
        store.createIndex('lastOpenedAt', 'lastOpenedAt', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Erro ao abrir biblioteca local.'));
  });
}

export async function listStoredBooks(): Promise<StoredBookRecord[]> {
  try {
    const db = await openDb();
    return await new Promise<StoredBookRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_BOOKS, 'readonly');
      const store = tx.objectStore(STORE_BOOKS);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as StoredBookRecord[]) || [];
        items.sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getStoredBook(id: string): Promise<StoredBookRecord | null> {
  try {
    const db = await openDb();
    return await new Promise<StoredBookRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_BOOKS, 'readonly');
      const req = tx.objectStore(STORE_BOOKS).get(id);
      req.onsuccess = () => resolve((req.result as StoredBookRecord) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveStoredBook(record: StoredBookRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BOOKS, 'readwrite');
      tx.objectStore(STORE_BOOKS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Gracefully continue in-memory if storage quota is exceeded or blocked
  }
}

export async function deleteStoredBook(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BOOKS, 'readwrite');
      tx.objectStore(STORE_BOOKS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage errors
  }
}

export async function updateBookProgress(
  id: string,
  chapterIndex: number,
  chapterProgress: number,
  overallProgress: number
): Promise<void> {
  const existing = await getStoredBook(id);
  if (!existing) return;
  await saveStoredBook({
    ...existing,
    lastChapterIndex: chapterIndex,
    lastChapterProgress: chapterProgress,
    overallProgress,
    lastOpenedAt: Date.now(),
  });
}

export async function updateBookBookmarks(id: string, bookmarks: Bookmark[]): Promise<void> {
  const existing = await getStoredBook(id);
  if (!existing) return;
  await saveStoredBook({
    ...existing,
    bookmarks,
  });
}

export function loadReaderSettings(): ReaderSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_READER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
    return {
      theme: parsed.theme === 'sepia' || parsed.theme === 'night' ? parsed.theme : 'paper',
      mode: parsed.mode === 'paginated' ? 'paginated' : 'scroll',
      font: parsed.font === 'display' || parsed.font === 'sans' ? parsed.font : 'serif',
      fontSize:
        typeof parsed.fontSize === 'number' && parsed.fontSize >= 14 && parsed.fontSize <= 28
          ? parsed.fontSize
          : DEFAULT_READER_SETTINGS.fontSize,
      lineHeight:
        typeof parsed.lineHeight === 'number' && parsed.lineHeight >= 1.35 && parsed.lineHeight <= 2.15
          ? parsed.lineHeight
          : DEFAULT_READER_SETTINGS.lineHeight,
      width:
        parsed.width === 'narrow' || parsed.width === 'wide' ? parsed.width : 'medium',
    };
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export function saveReaderSettings(settings: ReaderSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
