import { useState } from 'react';

interface BookCoverProps {
  src?: string;
  title: string;
  categoryCode?: string;
  author?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const PALETTES: Record<string, { bg: string; stripe: string; text: string }> = {
  FIK: { bg: '#0F4C5C', stripe: '#E36414', text: '#F8FAFC' },
  MAT: { bg: '#1E3A8A', stripe: '#D97706', text: '#F8FAFC' },
  IPA: { bg: '#065F46', stripe: '#34D399', text: '#F8FAFC' },
  IPS: { bg: '#4A3728', stripe: '#D4A373', text: '#FAF7F2' },
  INF: { bg: '#1E293B', stripe: '#38BDF8', text: '#F8FAFC' },
  BHS: { bg: '#6B21A8', stripe: '#F59E0B', text: '#FAF5FF' },
  AGM: { bg: '#14532D', stripe: '#FACC15', text: '#F0FDF4' },
  REF: { bg: '#7F1D1D', stripe: '#FBBF24', text: '#FEF2F2' },
};

function getPalette(code?: string, title?: string) {
  if (code && PALETTES[code.toUpperCase()]) return PALETTES[code.toUpperCase()];
  const keys = Object.keys(PALETTES);
  const hash = (title || 'B').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return PALETTES[keys[hash % keys.length]];
}

const SIZE_CLASSES: Record<NonNullable<BookCoverProps['size']>, string> = {
  xs: 'w-8 h-11 rounded',
  sm: 'w-11 h-15 rounded-md',
  md: 'w-full aspect-[3/4] rounded-lg',
  lg: 'w-32 aspect-[3/4] rounded-lg',
};

export function BookCover({
  src,
  title,
  categoryCode,
  author,
  size = 'sm',
  className = '',
}: BookCoverProps) {
  const [failed, setFailed] = useState(false);
  const palette = getPalette(categoryCode, title);
  const showImage = Boolean(src && src.trim() !== '' && !failed);

  if (showImage) {
    return (
      <div
        className={`relative overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200/80 dark:border-slate-700/80 ${SIZE_CLASSES[size]} ${className}`}
      >
        <img
          src={src}
          alt={`Sampul buku ${title}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // Editorial typographic cover fallback (never broken image frame)
  const initials = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`relative overflow-hidden shrink-0 select-none flex flex-col justify-between border border-black/10 ${SIZE_CLASSES[size]} ${className}`}
      style={{ backgroundColor: palette.bg, color: palette.text }}
      aria-label={`Sampul ${title}`}
    >
      {/* Subtle book spine & geometric motif */}
      <div
        className="absolute inset-y-0 left-0 w-[10%] opacity-25"
        style={{ backgroundColor: '#000000' }}
      />
      <svg
        className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
        viewBox="0 0 120 160"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <circle cx="98" cy="34" r="44" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <line x1="16" y1="126" x2="108" y2="126" stroke={palette.stripe} strokeWidth="2.5" />
      </svg>

      {size === 'xs' || size === 'sm' ? (
        <div className="relative z-10 w-full h-full flex items-center justify-center pl-1">
          <span className="font-display font-bold tracking-tight text-[10px] leading-none">
            {initials || 'BK'}
          </span>
        </div>
      ) : (
        <>
          <div className="relative z-10 p-3 pl-4 flex items-center justify-between text-[10px] font-mono opacity-80">
            <span>{categoryCode || 'KOLEKSI'}</span>
            <span
              className="w-2.5 h-2.5 inline-block rounded-[2px]"
              style={{ backgroundColor: palette.stripe }}
            />
          </div>
          <div className="relative z-10 p-3 pl-4">
            <p className="font-display font-bold text-sm leading-snug line-clamp-3">{title}</p>
            {author && (
              <p className="mt-1.5 text-[11px] opacity-75 truncate">{author}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
