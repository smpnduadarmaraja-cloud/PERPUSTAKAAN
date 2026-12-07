import { z } from 'zod';

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed === '') return true;
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/uploads/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const safeImageUrlSchema = z
  .string()
  .max(500)
  .default('')
  .refine(isSafeImageUrl, 'URL gambar harus berupa path lokal yang sah atau http/https.');

const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Warna harus berformat kode hex 6 digit (contoh: #1D4ED8).');

export const setupAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username minimal 3 karakter.')
    .max(32, 'Username maksimal 32 karakter.')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username hanya boleh berisi huruf, angka, titik, underscore, atau strip.'),
  full_name: z.string().trim().min(2, 'Nama lengkap wajib diisi.').max(100),
  email: z.string().trim().email('Format email tidak valid.').or(z.literal('')).default(''),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.').max(128),
  school_name: z.string().trim().min(2).max(120).optional(),
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username wajib diisi.').max(64),
  password: z.string().min(1, 'Kata sandi wajib diisi.').max(128),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1).max(128),
  new_password: z.string().min(6, 'Kata sandi baru minimal 6 karakter.').max(128),
});

export const staffCreateSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9._-]+$/),
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().or(z.literal('')).default(''),
  role: z.enum(['admin', 'petugas']),
  password: z.string().min(6).max(128),
});

export const staffUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().or(z.literal('')).optional(),
  role: z.enum(['admin', 'petugas']).optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(6).max(128).optional().or(z.literal('')),
});

export const categorySchema = z.object({
  code: z.string().trim().min(1, 'Kode kategori wajib diisi.').max(16),
  name: z.string().trim().min(2, 'Nama kategori wajib diisi.').max(80),
  shelf_prefix: z.string().trim().max(16).default('A'),
  description: z.string().trim().max(300).default(''),
});

export const classSchema = z.object({
  name: z.string().trim().min(1, 'Nama kelas/unit wajib diisi.').max(60),
  member_type: z.enum(['siswa', 'guru']),
  academic_year: z.string().trim().max(20).default('2026/2027'),
});

export const bookSchema = z.object({
  code: z.string().trim().min(2, 'Kode buku wajib diisi.').max(40),
  isbn: z.string().trim().max(40).default(''),
  title: z.string().trim().min(1, 'Judul buku wajib diisi.').max(200),
  category_id: z.coerce.number().int().positive('Kategori wajib dipilih.'),
  author: z.string().trim().min(1, 'Pengarang wajib diisi.').max(160),
  publisher: z.string().trim().max(160).default(''),
  publish_year: z.coerce.number().int().min(1900).max(2100).default(2024),
  pages: z.coerce.number().int().min(0).max(20000).default(0),
  shelf_location: z.string().trim().max(60).default(''),
  stock_total: z.coerce.number().int().min(0).max(100000),
  cover_url: safeImageUrlSchema,
  description: z.string().trim().max(1000).default(''),
});

export const memberSchema = z.object({
  member_code: z.string().trim().min(2, 'Kode anggota wajib diisi.').max(40),
  identity_number: z.string().trim().max(40).default(''),
  full_name: z.string().trim().min(2, 'Nama lengkap wajib diisi.').max(120),
  member_type: z.enum(['siswa', 'guru']),
  class_name: z.string().trim().max(60).default(''),
  gender: z.enum(['L', 'P']).default('L'),
  phone: z.string().trim().max(32).default(''),
  email: z.string().trim().email('Format email tidak valid.').or(z.literal('')).default(''),
  address: z.string().trim().max(300).default(''),
  photo_url: safeImageUrlSchema,
  status: z.enum(['aktif', 'nonaktif']).default('aktif'),
  joined_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const loanCreateSchema = z.object({
  member_id: z.coerce.number().int().positive('Anggota wajib dipilih.'),
  items: z
    .array(
      z.object({
        book_id: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1).max(20).default(1),
      })
    )
    .min(1, 'Minimal pilih 1 buku untuk dipinjam.')
    .max(20),
  borrow_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal pinjam tidak valid.'),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format batas pengembalian tidak valid.').optional(),
  notes: z.string().trim().max(400).default(''),
});

export const loanReturnSchema = z.object({
  return_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(['dikembalikan', 'hilang']).default('dikembalikan'),
  fine_amount: z.coerce.number().int().min(0).max(100000000).optional(),
  fine_paid: z.boolean().default(false),
  notes: z.string().trim().max(400).optional(),
});

export const loanRenewSchema = z.object({
  extra_days: z.coerce.number().int().min(1).max(60).optional(),
});

export const settingsSchema = z.object({
  school_name: z.string().trim().min(2).max(140),
  school_npsn: z.string().trim().max(30).default(''),
  school_address: z.string().trim().max(300).default(''),
  school_phone: z.string().trim().max(40).default(''),
  school_email: z.string().trim().email().or(z.literal('')).default(''),
  school_website: z
    .string()
    .trim()
    .max(200)
    .default('')
    .refine((v) => {
      if (!v) return true;
      try {
        const u = new URL(v);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    }, 'Website harus diawali http:// atau https://'),
  headmaster_name: z.string().trim().max(120).default(''),
  librarian_name: z.string().trim().max(120).default(''),
  academic_year: z.string().trim().min(4).max(20),
  logo_url: safeImageUrlSchema,
  accent_color: hexColorSchema,
  theme_mode: z.enum(['light', 'dark']).default('light'),
  student_max_books: z.coerce.number().int().min(1).max(50),
  student_loan_days: z.coerce.number().int().min(1).max(180),
  teacher_max_books: z.coerce.number().int().min(1).max(100),
  teacher_loan_days: z.coerce.number().int().min(1).max(365),
  fine_per_day: z.coerce.number().int().min(0).max(1000000),
  max_renewals: z.coerce.number().int().min(0).max(10),
  card_note: z.string().trim().max(400).default(''),
});

export const uploadSchema = z.object({
  data_url: z.string().min(20).max(3_200_000, 'Ukuran file maksimal ~2 MB.'),
  prefix: z.enum(['cover', 'logo', 'member']).default('cover'),
});

export function sanitizeSpreadsheetCell(value: unknown): string | number {
  if (typeof value === 'number') return value;
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function diffDays(startIso: string, endIso: string): number {
  const s = new Date(`${startIso}T00:00:00Z`).getTime();
  const e = new Date(`${endIso}T00:00:00Z`).getTime();
  return Math.floor((e - s) / 86_400_000);
}

export function addDaysIso(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
