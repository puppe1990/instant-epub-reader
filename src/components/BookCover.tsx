import { useState } from 'react';

interface BookCoverProps {
  title: string;
  author: string;
  coverUrl: string | null;
  source?: 'upload' | 'sample';
  className?: string;
}

const ARCHIVAL_PALETTES = [
  { bg: '#1E3A5F', text: '#F4F1EA', accent: '#9AB8DA' },
  { bg: '#2C3E35', text: '#F2EFE9', accent: '#A8BFA9' },
  { bg: '#3E2E2B', text: '#F5F0EA', accent: '#CBB2A3' },
  { bg: '#2B3038', text: '#EFECE6', accent: '#A3AEBD' },
  { bg: '#42364A', text: '#F3EFF5', accent: '#C0B0C9' },
];

function pickPalette(seedText: string) {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) | 0;
  }
  return ARCHIVAL_PALETTES[Math.abs(hash) % ARCHIVAL_PALETTES.length];
}

export function BookCover({
  title,
  author,
  coverUrl,
  source = 'upload',
  className = '',
}: BookCoverProps) {
  const [imageError, setImageError] = useState(false);
  const showImage = Boolean(coverUrl) && !imageError;
  const palette = pickPalette(title || author);

  // Generated sample book photographs include a narrow table/background rim around the hardcover.
  // Scaling slightly crops neatly onto the clothbound book face itself.
  const isSamplePhoto =
    source === 'sample' &&
    Boolean(coverUrl) &&
    coverUrl!.includes('/src/assets/images/cover_');

  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-sm select-none ${className}`}
      style={{
        backgroundColor: palette.bg,
        boxShadow:
          '0 10px 26px -12px rgba(28, 25, 23, 0.28), 0 2px 6px -2px rgba(28, 25, 23, 0.14)',
      }}
    >
      {showImage ? (
        <img
          src={coverUrl!}
          alt={`Capa do livro ${title}`}
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
          className={`h-full w-full object-cover object-center transition-transform duration-300 ${
            isSamplePhoto ? 'scale-[1.24]' : ''
          }`}
        />
      ) : (
        <div
          className="flex h-full w-full flex-col justify-between p-5"
          style={{ color: palette.text }}
        >
          <div
            className="h-px w-8 opacity-60"
            style={{ backgroundColor: palette.accent }}
          />
          <div className="my-auto py-2">
            <p className="font-display text-lg leading-snug font-medium tracking-tight line-clamp-4">
              {title}
            </p>
            <p
              className="mt-3 text-xs font-medium tracking-wide opacity-80 line-clamp-2"
              style={{ color: palette.accent }}
            >
              {author}
            </p>
          </div>
          <div
            className="h-px w-full opacity-25"
            style={{ backgroundColor: palette.text }}
          />
        </div>
      )}

      {/* Subtle clothbound spine crease */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/25 via-black/5 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-black/10 dark:ring-white/10"
      />
    </div>
  );
}
