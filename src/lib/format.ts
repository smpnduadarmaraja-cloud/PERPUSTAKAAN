export const ACCENT_PRESETS = [
  { name: 'Biru Akademik', hex: '#1D4ED8' },
  { name: 'Hijau Zamrud', hex: '#047857' },
  { name: 'Teal Cendekia', hex: '#0F766E' },
  { name: 'Merah Marun', hex: '#9F1239' },
  { name: 'Biru Dongker', hex: '#1E3A8A' },
  { name: 'Kuning Emas', hex: '#B45309' },
  { name: 'Abu Sabak', hex: '#334155' },
];

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID').format(Number.isFinite(value) ? value : 0);
}

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const MONTHS_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatDateId(iso?: string | null, fullMonth = false): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const year = m[1];
  const monthIdx = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  const label = (fullMonth ? MONTHS_FULL_ID : MONTHS_ID)[monthIdx] || m[2];
  return `${day} ${label} ${year}`;
}

export function todayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToIso(iso: string, days: number): string {
  const base = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return iso;
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 29, g: 78, b: 216 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function applyThemeVariables(accentHex: string, themeMode: 'light' | 'dark'): void {
  const root = document.documentElement;
  if (themeMode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const safeHex = /^#[0-9A-Fa-f]{6}$/.test(accentHex) ? accentHex : '#1D4ED8';
  const { r, g, b } = hexToRgb(safeHex);
  const darken = (v: number) => Math.max(0, Math.round(v * 0.82));
  const hoverHex = `#${darken(r).toString(16).padStart(2, '0')}${darken(g)
    .toString(16)
    .padStart(2, '0')}${darken(b).toString(16).padStart(2, '0')}`;

  // Relative luminance for accessible button text contrast
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const fg = luminance > 0.68 ? '#0F172A' : '#FFFFFF';

  root.style.setProperty('--accent', safeHex);
  root.style.setProperty('--accent-hover', hoverHex);
  root.style.setProperty('--accent-fg', fg);
  root.style.setProperty(
    '--accent-soft',
    themeMode === 'dark' ? `rgba(${r}, ${g}, ${b}, 0.22)` : `rgba(${r}, ${g}, ${b}, 0.09)`
  );
  root.style.setProperty(
    '--accent-border',
    themeMode === 'dark' ? `rgba(${r}, ${g}, ${b}, 0.48)` : `rgba(${r}, ${g}, ${b}, 0.28)`
  );
}
