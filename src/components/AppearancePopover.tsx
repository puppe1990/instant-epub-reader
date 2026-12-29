import { useEffect, useRef } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import {
  DEFAULT_READER_SETTINGS,
  type ReaderFont,
  type ReaderSettings,
  type ReadingMode,
  type ReadingTheme,
  type ReadingWidth,
} from '../types/book';

interface AppearancePopoverProps {
  open: boolean;
  onClose: () => void;
  settings: ReaderSettings;
  onChange: (next: ReaderSettings) => void;
}

const THEMES: Array<{ id: ReadingTheme; label: string; bg: string; border: string; text: string }> = [
  { id: 'paper', label: 'Papel', bg: '#F9F8F6', border: '#D7D1C8', text: '#1C1917' },
  { id: 'sepia', label: 'Sépia', bg: '#F4ECE0', border: '#CDBA9F', text: '#2C2118' },
  { id: 'night', label: 'Noturno', bg: '#13161A', border: '#38404E', text: '#E8E6E1' },
];

const FONTS: Array<{ id: ReaderFont; label: string; className: string }> = [
  { id: 'serif', label: 'Serifa', className: 'font-reading-serif' },
  { id: 'display', label: 'Editorial', className: 'font-reading-display' },
  { id: 'sans', label: 'Sem serifa', className: 'font-reading-sans' },
];

const WIDTHS: Array<{ id: ReadingWidth; label: string }> = [
  { id: 'narrow', label: 'Estreita' },
  { id: 'medium', label: 'Média' },
  { id: 'wide', label: 'Larga' },
];

const LINE_HEIGHTS: Array<{ value: number; label: string }> = [
  { value: 1.5, label: 'Compacta' },
  { value: 1.75, label: 'Confortável' },
  { value: 2.0, label: 'Ampla' },
];

export function AppearancePopover({ open, onClose, settings, onChange }: AppearancePopoverProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('[data-appearance-trigger="true"]')) return;
      onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open, onClose]);

  if (!open) return null;

  const update = (patch: Partial<ReaderSettings>) => onChange({ ...settings, ...patch });

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Aparência da leitura"
      className="fixed top-14 right-3 z-50 w-[308px] max-w-[calc(100vw-24px)] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-4 shadow-xl"
    >
      <div className="space-y-4">
        {/* Theme */}
        <div>
          <p className="mb-2 text-xs font-medium text-[var(--ink-muted)]">Tema</p>
          <div className="grid grid-cols-3 gap-2">
            {THEMES.map((theme) => {
              const active = settings.theme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => update({ theme: theme.id })}
                  className={`flex flex-col items-center justify-center rounded-md border py-2.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    active ? 'ring-2 ring-[var(--accent)]' : 'hover:opacity-90'
                  }`}
                  style={{
                    backgroundColor: theme.bg,
                    borderColor: active ? 'var(--accent)' : theme.border,
                    color: theme.text,
                  }}
                >
                  <span>{theme.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Reading Mode */}
        <div>
          <p className="mb-2 text-xs font-medium text-[var(--ink-muted)]">Modo de leitura</p>
          <div className="grid grid-cols-2 gap-1 rounded-md bg-[var(--surface-muted)] p-1">
            {(
              [
                { id: 'scroll', label: 'Rolagem' },
                { id: 'paginated', label: 'Páginas' },
              ] as Array<{ id: ReadingMode; label: string }>
            ).map((option) => {
              const active = settings.mode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => update({ mode: option.id })}
                  className={`rounded py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Font family */}
        <div>
          <p className="mb-2 text-xs font-medium text-[var(--ink-muted)]">Tipografia</p>
          <div className="grid grid-cols-3 gap-1 rounded-md bg-[var(--surface-muted)] p-1">
            {FONTS.map((f) => {
              const active = settings.font === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => update({ font: f.id })}
                  className={`rounded py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${f.className} ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Font size */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--ink-muted)]">Tamanho do texto</p>
            <span className="text-xs font-medium tabular-nums text-[var(--ink)]">
              {settings.fontSize} px
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Diminuir tamanho do texto"
              disabled={settings.fontSize <= 14}
              onClick={() => update({ fontSize: Math.max(14, settings.fontSize - 1) })}
              className="flex h-9 flex-1 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--canvas)] text-[var(--ink)] transition-colors hover:bg-[var(--surface-muted)] disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Aumentar tamanho do texto"
              disabled={settings.fontSize >= 28}
              onClick={() => update({ fontSize: Math.min(28, settings.fontSize + 1) })}
              className="flex h-9 flex-1 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--canvas)] text-[var(--ink)] transition-colors hover:bg-[var(--surface-muted)] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Line height */}
        <div>
          <p className="mb-2 text-xs font-medium text-[var(--ink-muted)]">Entrelinha</p>
          <div className="grid grid-cols-3 gap-1 rounded-md bg-[var(--surface-muted)] p-1">
            {LINE_HEIGHTS.map((lh) => {
              const active = Math.abs(settings.lineHeight - lh.value) < 0.05;
              return (
                <button
                  key={lh.label}
                  type="button"
                  onClick={() => update({ lineHeight: lh.value })}
                  className={`rounded py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {lh.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Column width (only meaningful in scroll mode) */}
        {settings.mode === 'scroll' && (
          <div>
            <p className="mb-2 text-xs font-medium text-[var(--ink-muted)]">Largura da coluna</p>
            <div className="grid grid-cols-3 gap-1 rounded-md bg-[var(--surface-muted)] p-1">
              {WIDTHS.map((w) => {
                const active = settings.width === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => update({ width: w.id })}
                    className={`rounded py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="border-t border-[var(--border-subtle)] pt-3">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_READER_SETTINGS)}
            className="flex w-full items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restaurar padrão</span>
          </button>
        </div>
      </div>
    </div>
  );
}
