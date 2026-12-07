import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router, type Response } from 'express';
import { z } from 'zod';
import {
  authRateLimit,
  constantTimeStringEqual,
  countAdmins,
  createSession,
  hasEnvAdminPassword,
  hashPassword,
  requireAdmin,
  requireAuth,
  revokeAllUserSessions,
  revokeSession,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import { db, UPLOADS_DIR, withTransaction } from './db.ts';
import { buildExcelWorkbook, buildSupabaseSqlDump } from './export.ts';
import {
  addDaysIso,
  bookSchema,
  categorySchema,
  changePasswordSchema,
  classSchema,
  diffDays,
  isSafeImageUrl,
  loanCreateSchema,
  loanRenewSchema,
  loanReturnSchema,
  loginSchema,
  memberSchema,
  settingsSchema,
  setupAdminSchema,
  staffCreateSchema,
  staffUpdateSchema,
  todayIso,
  uploadSchema,
} from './validation.ts';

export const apiRouter = Router();

function parseId(raw: string | string[] | undefined): number | null {
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (!s || !/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function sendZodError(res: Response, err: z.ZodError): void {
  const first = err.issues[0];
  res.status(400).json({ error: first?.message || 'Data input tidak valid.' });
}

function getSettingsRow(): Record<string, any> {
  return db.prepare(`SELECT * FROM settings WHERE id = 1`).get() as Record<string, any>;
}

function decorateLoanRow(row: Record<string, any>, finePerDay: number, today: string) {
  const refDate = row.status === 'dipinjam' ? today : row.return_date || today;
  const daysLate = Math.max(0, diffDays(row.due_date, refDate));
  const isOverdue = row.status === 'dipinjam' && daysLate > 0;
  const estimatedFine =
    row.status === 'dipinjam' ? daysLate * finePerDay * Number(row.quantity || 1) : Number(row.fine_amount || 0);
  return {
    ...row,
    days_late: daysLate,
    estimated_fine: estimatedFine,
    is_overdue: isOverdue,
  };
}

function generateNextLoanCode(borrowDate: string): string {
  const prefix = `PJM-${borrowDate.slice(0, 7).replace('-', '')}-`;
  const last = db
    .prepare(`SELECT loan_code FROM loans WHERE loan_code LIKE ? ORDER BY loan_code DESC LIMIT 1`)
    .get(`${prefix}%`) as { loan_code: string } | undefined;
  let seq = 1;
  if (last) {
    const tail = last.loan_code.slice(prefix.length);
    const parsed = parseInt(tail, 10);
    if (!Number.isNaN(parsed)) seq = parsed + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

function detectImageType(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

// ============================================================================
// PUBLIC ROUTES (No PII)
// ============================================================================

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true });
});

apiRouter.get('/public/branding', (_req, res) => {
  try {
    const s = getSettingsRow();
    res.json({
      school_name: s.school_name,
      academic_year: s.academic_year,
      logo_url: s.logo_url,
      accent_color: s.accent_color,
      theme_mode: s.theme_mode,
    });
  } catch (err) {
    console.error('Branding fetch failed:', err);
    res.status(500).json({ error: 'Gagal memuat identitas sekolah.' });
  }
});

// ============================================================================
// AUTH ROUTES
// ============================================================================

apiRouter.get('/auth/status', (_req, res) => {
  try {
    const envEnabled = hasEnvAdminPassword();
    const adminCount = countAdmins();
    res.json({
      needsSetup: !envEnabled && adminCount === 0,
      envAdminEnabled: envEnabled,
    });
  } catch (err) {
    console.error('Auth status failed:', err);
    res.status(500).json({ error: 'Gagal memeriksa status autentikasi.' });
  }
});

apiRouter.post('/auth/setup', authRateLimit, (req, res) => {
  const parsed = setupAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }

  if (hasEnvAdminPassword()) {
    res.status(409).json({ error: 'Akun admin telah dikonfigurasi melalui pengaturan server.' });
    return;
  }

  const { username, full_name, email, password, school_name } = parsed.data;
  try {
    const created = withTransaction(() => {
      if (countAdmins() > 0) {
        return null;
      }
      const passwordHash = hashPassword(password);
      const result = db
        .prepare(
          `INSERT INTO staff (username, full_name, email, role, password_hash, is_active)
           VALUES (?, ?, ?, 'admin', ?, 1)`
        )
        .run(username.toLowerCase(), full_name, email, passwordHash);

      if (school_name && school_name.trim().length >= 2) {
        db.prepare(
          `UPDATE settings SET school_name = ?, librarian_name = ?, updated_at = datetime('now') WHERE id = 1`
        ).run(school_name.trim(), full_name);
      }

      const id = Number(result.lastInsertRowid);
      const user = db
        .prepare(`SELECT id, username, full_name, email, role, is_active, created_at FROM staff WHERE id = ?`)
        .get(id) as Record<string, any>;
      const session = createSession(id);
      return { user, ...session };
    });

    if (!created) {
      res.status(409).json({ error: 'Akun administrator sudah dibuat. Silakan masuk menggunakan akun Anda.' });
      return;
    }

    res.status(201).json(created);
  } catch (err: any) {
    console.error('Setup admin failed:', err);
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Username sudah digunakan.' });
      return;
    }
    res.status(500).json({ error: 'Gagal membuat akun administrator.' });
  }
});

apiRouter.post('/auth/login', authRateLimit, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }

  const normalizedUser = parsed.data.username.toLowerCase();
  const password = parsed.data.password;

  try {
    // Server-configured ADMIN_PASSWORD always overrides/enables the primary 'admin' account
    if (hasEnvAdminPassword() && normalizedUser === 'admin') {
      const envPass = process.env.ADMIN_PASSWORD!.trim();
      if (!constantTimeStringEqual(password, envPass)) {
        res.status(401).json({ error: 'Username atau kata sandi salah.' });
        return;
      }
      const result = withTransaction(() => {
        let adminRow = db
          .prepare(`SELECT id, username, full_name, email, role, is_active, created_at FROM staff WHERE username = 'admin'`)
          .get() as Record<string, any> | undefined;
        if (!adminRow) {
          const inserted = db
            .prepare(
              `INSERT INTO staff (username, full_name, email, role, password_hash, is_active)
               VALUES ('admin', 'Administrator Perpustakaan', '', 'admin', ?, 1)`
            )
            .run(hashPassword(envPass));
          adminRow = db
            .prepare(`SELECT id, username, full_name, email, role, is_active, created_at FROM staff WHERE id = ?`)
            .get(Number(inserted.lastInsertRowid)) as Record<string, any>;
        } else if (!adminRow.is_active || adminRow.role !== 'admin') {
          db.prepare(`UPDATE staff SET is_active = 1, role = 'admin' WHERE id = ?`).run(adminRow.id);
          adminRow.is_active = 1;
          adminRow.role = 'admin';
        }
        const session = createSession(Number(adminRow.id));
        return { user: adminRow, ...session };
      });
      res.json(result);
      return;
    }

    const row = db
      .prepare(
        `SELECT id, username, full_name, email, role, password_hash, is_active, created_at
         FROM staff WHERE LOWER(username) = ? OR (email <> '' AND LOWER(email) = ?)`
      )
      .get(normalizedUser, normalizedUser) as Record<string, any> | undefined;

    if (!row || !row.is_active || !verifyPassword(password, String(row.password_hash))) {
      res.status(401).json({ error: 'Username atau kata sandi salah.' });
      return;
    }

    const session = createSession(Number(row.id));
    res.json({
      user: {
        id: row.id,
        username: row.username,
        full_name: row.full_name,
        email: row.email,
        role: row.role,
        is_active: row.is_active,
        created_at: row.created_at,
      },
      ...session,
    });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat masuk.' });
  }
});

apiRouter.post('/auth/logout', requireAuth, (req: AuthRequest, res) => {
  try {
    if (req.sessionTokenHash) revokeSession(req.sessionTokenHash);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal keluar dari sesi.' });
  }
});

apiRouter.get('/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

apiRouter.post('/auth/password', requireAuth, (req: AuthRequest, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }

  try {
    const staffId = req.user!.id;
    const row = db.prepare(`SELECT password_hash, username FROM staff WHERE id = ?`).get(staffId) as
      | { password_hash: string; username: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    if (hasEnvAdminPassword() && row.username === 'admin') {
      res.status(400).json({
        error: 'Kata sandi akun admin utama diatur melalui variabel server ADMIN_PASSWORD.',
      });
      return;
    }
    if (!verifyPassword(parsed.data.current_password, row.password_hash)) {
      res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
      return;
    }

    const newSession = withTransaction(() => {
      db.prepare(`UPDATE staff SET password_hash = ? WHERE id = ?`).run(
        hashPassword(parsed.data.new_password),
        staffId
      );
      revokeAllUserSessions(staffId);
      return createSession(staffId);
    });

    res.json({ ok: true, ...newSession });
  } catch (err) {
    console.error('Change password failed:', err);
    res.status(500).json({ error: 'Gagal memperbarui kata sandi.' });
  }
});

// ============================================================================
// PROTECTED IMAGE UPLOAD
// ============================================================================

apiRouter.post('/upload', requireAuth, (req: AuthRequest, res) => {
  const parsed = uploadSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }

  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    parsed.data.data_url.trim()
  );
  if (!match) {
    res.status(400).json({ error: 'Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP.' });
    return;
  }

  try {
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran gambar maksimal 2 MB.' });
      return;
    }
    const detected = detectImageType(buffer);
    if (!detected) {
      res.status(400).json({ error: 'Isi file bukan gambar JPG, PNG, atau WebP yang valid.' });
      return;
    }

    const filename = `${parsed.data.prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${detected.ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/uploads/${filename}` });
  } catch (err) {
    console.error('Upload failed:', err);
    res.status(500).json({ error: 'Gagal menyimpan file gambar.' });
  }
});

// ============================================================================
// DASHBOARD
// ============================================================================

apiRouter.get('/dashboard', requireAuth, (_req, res) => {
  try {
    const settings = getSettingsRow();
    const finePerDay = Number(settings.fine_per_day ?? 1000);
    const today = todayIso();

    const bookStats = db
      .prepare(
        `SELECT COUNT(*) AS totalTitles,
                COALESCE(SUM(stock_total), 0) AS totalCopies,
                COALESCE(SUM(stock_available), 0) AS availableCopies
         FROM books`
      )
      .get() as { totalTitles: number; totalCopies: number; availableCopies: number };

    const memberStats = db
      .prepare(
        `SELECT COUNT(*) AS totalMembers,
                COALESCE(SUM(CASE WHEN status = 'aktif' THEN 1 ELSE 0 END), 0) AS activeMembers,
                COALESCE(SUM(CASE WHEN member_type = 'siswa' THEN 1 ELSE 0 END), 0) AS studentCount,
                COALESCE(SUM(CASE WHEN member_type = 'guru' THEN 1 ELSE 0 END), 0) AS teacherCount
         FROM members`
      )
      .get() as {
      totalMembers: number;
      activeMembers: number;
      studentCount: number;
      teacherCount: number;
    };

    const loanStats = db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN status = 'dipinjam' THEN 1 ELSE 0 END), 0) AS activeLoansCount,
                COALESCE(SUM(CASE WHEN status = 'dipinjam' THEN quantity ELSE 0 END), 0) AS borrowedCopies,
                COALESCE(SUM(CASE WHEN status = 'dikembalikan' THEN 1 ELSE 0 END), 0) AS returnedCount,
                COALESCE(SUM(CASE WHEN status = 'dipinjam' AND due_date < ? THEN 1 ELSE 0 END), 0) AS overdueCount,
                COALESCE(SUM(CASE WHEN fine_paid = 1 THEN fine_amount ELSE 0 END), 0) AS paidFinesTotal,
                COALESCE(SUM(CASE WHEN status != 'dipinjam' AND fine_paid = 0 THEN fine_amount ELSE 0 END), 0) AS returnedUnpaidFines
         FROM loans`
      )
      .get(today) as Record<string, number>;

    const activeOverdueRows = db
      .prepare(
        `SELECT l.*, m.member_code, m.full_name AS member_name, m.member_type, m.class_name AS member_class, m.phone AS member_phone,
                b.code AS book_code, b.title AS book_title, b.author AS book_author, b.cover_url AS book_cover,
                c.name AS category_name
         FROM loans l
         JOIN members m ON m.id = l.member_id
         JOIN books b ON b.id = l.book_id
         JOIN categories c ON c.id = b.category_id
         WHERE l.status = 'dipinjam' AND l.due_date < ?
         ORDER BY l.due_date ASC`
      )
      .all(today) as Array<Record<string, any>>;

    const overdueLoans = activeOverdueRows.map((r) => decorateLoanRow(r, finePerDay, today));
    const activeEstimatedFines = overdueLoans.reduce((acc, r) => acc + r.estimated_fine, 0);

    const recentRows = db
      .prepare(
        `SELECT l.*, m.member_code, m.full_name AS member_name, m.member_type, m.class_name AS member_class, m.phone AS member_phone,
                b.code AS book_code, b.title AS book_title, b.author AS book_author, b.cover_url AS book_cover,
                c.name AS category_name
         FROM loans l
         JOIN members m ON m.id = l.member_id
         JOIN books b ON b.id = l.book_id
         JOIN categories c ON c.id = b.category_id
         ORDER BY l.id DESC
         LIMIT 8`
      )
      .all() as Array<Record<string, any>>;
    const recentLoans = recentRows.map((r) => decorateLoanRow(r, finePerDay, today));

    // 14-day circulation trend
    const start14 = addDaysIso(today, -13);
    const borrowCounts = new Map<string, number>();
    const returnCounts = new Map<string, number>();
    for (const r of db
      .prepare(`SELECT borrow_date AS d, SUM(quantity) AS total FROM loans WHERE borrow_date >= ? GROUP BY borrow_date`)
      .all(start14) as Array<{ d: string; total: number }>) {
      borrowCounts.set(r.d, Number(r.total));
    }
    for (const r of db
      .prepare(
        `SELECT return_date AS d, SUM(quantity) AS total FROM loans WHERE return_date IS NOT NULL AND return_date >= ? GROUP BY return_date`
      )
      .all(start14) as Array<{ d: string; total: number }>) {
      returnCounts.set(r.d, Number(r.total));
    }

    const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const circulationSeries = Array.from({ length: 14 }, (_, idx) => {
      const dateStr = addDaysIso(start14, idx);
      const [, mm, dd] = dateStr.split('-');
      return {
        date: dateStr,
        label: `${Number(dd)} ${monthShort[Number(mm) - 1]}`,
        peminjaman: borrowCounts.get(dateStr) ?? 0,
        pengembalian: returnCounts.get(dateStr) ?? 0,
      };
    });

    const categoryDistribution = db
      .prepare(
        `SELECT c.name, c.code, COUNT(b.id) AS titles, COALESCE(SUM(b.stock_total), 0) AS copies
         FROM categories c
         LEFT JOIN books b ON b.category_id = c.id
         GROUP BY c.id
         ORDER BY copies DESC, c.name ASC`
      )
      .all();

    const topBooks = db
      .prepare(
        `SELECT b.id, b.code, b.title, b.author, b.cover_url, b.stock_available, b.stock_total,
                c.name AS category_name,
                COUNT(l.id) AS loan_times
         FROM books b
         JOIN categories c ON c.id = b.category_id
         LEFT JOIN loans l ON l.book_id = b.id
         GROUP BY b.id
         ORDER BY loan_times DESC, b.title ASC
         LIMIT 5`
      )
      .all();

    res.json({
      summary: {
        totalTitles: Number(bookStats.totalTitles),
        totalCopies: Number(bookStats.totalCopies),
        availableCopies: Number(bookStats.availableCopies),
        borrowedCopies: Number(loanStats.borrowedCopies),
        totalMembers: Number(memberStats.totalMembers),
        activeMembers: Number(memberStats.activeMembers),
        studentCount: Number(memberStats.studentCount),
        teacherCount: Number(memberStats.teacherCount),
        activeLoansCount: Number(loanStats.activeLoansCount),
        returnedCount: Number(loanStats.returnedCount),
        overdueCount: Number(loanStats.overdueCount),
        unpaidFinesTotal: Number(loanStats.returnedUnpaidFines) + activeEstimatedFines,
        paidFinesTotal: Number(loanStats.paidFinesTotal),
      },
      circulationSeries,
      categoryDistribution,
      overdueLoans: overdueLoans.slice(0, 8),
      recentLoans,
      topBooks,
    });
  } catch (err) {
    console.error('Dashboard failed:', err);
    res.status(500).json({ error: 'Gagal memuat ringkasan dashboard.' });
  }
});

// ============================================================================
// CATEGORIES
// ============================================================================

apiRouter.get('/categories', requireAuth, (_req, res) => {
  try {
    const rows = db
      .prepare(
        `SELECT c.*, COUNT(b.id) AS book_count, COALESCE(SUM(b.stock_total), 0) AS copy_count
         FROM categories c
         LEFT JOIN books b ON b.category_id = c.id
         GROUP BY c.id
         ORDER BY c.name ASC`
      )
      .all();
    res.json(rows);
  } catch (err) {
    console.error('List categories failed:', err);
    res.status(500).json({ error: 'Gagal memuat kategori buku.' });
  }
});

apiRouter.post('/categories', requireAuth, (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  try {
    const { code, name, shelf_prefix, description } = parsed.data;
    const result = db
      .prepare(`INSERT INTO categories (code, name, shelf_prefix, description) VALUES (?, ?, ?, ?)`)
      .run(code.toUpperCase(), name, shelf_prefix.toUpperCase(), description);
    const created = db.prepare(`SELECT * FROM categories WHERE id = ?`).get(Number(result.lastInsertRowid));
    res.status(201).json(created);
  } catch (err: any) {
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Kode atau nama kategori sudah terdaftar.' });
      return;
    }
    res.status(500).json({ error: 'Gagal menambah kategori.' });
  }
});

apiRouter.put('/categories/:id', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID kategori tidak valid.' });
    return;
  }
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  try {
    const { code, name, shelf_prefix, description } = parsed.data;
    const info = db
      .prepare(`UPDATE categories SET code = ?, name = ?, shelf_prefix = ?, description = ? WHERE id = ?`)
      .run(code.toUpperCase(), name, shelf_prefix.toUpperCase(), description, id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    res.json(db.prepare(`SELECT * FROM categories WHERE id = ?`).get(id));
  } catch (err: any) {
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Kode atau nama kategori sudah digunakan.' });
      return;
    }
    res.status(500).json({ error: 'Gagal memperbarui kategori.' });
  }
});

apiRouter.delete('/categories/:id', requireAuth, requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID kategori tidak valid.' });
    return;
  }
  try {
    const used = db.prepare(`SELECT COUNT(*) AS count FROM books WHERE category_id = ?`).get(id) as {
      count: number;
    };
    if (used.count > 0) {
      res.status(409).json({
        error: `Kategori tidak dapat dihapus karena masih digunakan oleh ${used.count} judul buku.`,
      });
      return;
    }
    const info = db.prepare(`DELETE FROM categories WHERE id = ?`).run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus kategori.' });
  }
});

// ============================================================================
// CLASSES / UNITS
// ============================================================================

apiRouter.get('/classes', requireAuth, (_req, res) => {
  try {
    const rows = db
      .prepare(
        `SELECT cl.*, COUNT(m.id) AS member_count
         FROM classes cl
         LEFT JOIN members m ON m.class_name = cl.name
         GROUP BY cl.id
         ORDER BY cl.member_type DESC, cl.name ASC`
      )
      .all();
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Gagal memuat daftar kelas & unit.' });
  }
});

apiRouter.post('/classes', requireAuth, (req, res) => {
  const parsed = classSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  try {
    const { name, member_type, academic_year } = parsed.data;
    const result = db
      .prepare(`INSERT INTO classes (name, member_type, academic_year) VALUES (?, ?, ?)`)
      .run(name, member_type, academic_year);
    res.status(201).json(db.prepare(`SELECT * FROM classes WHERE id = ?`).get(Number(result.lastInsertRowid)));
  } catch (err: any) {
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Nama kelas/unit sudah terdaftar.' });
      return;
    }
    res.status(500).json({ error: 'Gagal menambah kelas/unit.' });
  }
});

apiRouter.put('/classes/:id', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID kelas tidak valid.' });
    return;
  }
  const parsed = classSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  try {
    const updated = withTransaction(() => {
      const old = db.prepare(`SELECT name FROM classes WHERE id = ?`).get(id) as { name: string } | undefined;
      if (!old) return null;
      db.prepare(`UPDATE classes SET name = ?, member_type = ?, academic_year = ? WHERE id = ?`).run(
        parsed.data.name,
        parsed.data.member_type,
        parsed.data.academic_year,
        id
      );
      if (old.name !== parsed.data.name) {
        db.prepare(`UPDATE members SET class_name = ? WHERE class_name = ?`).run(parsed.data.name, old.name);
      }
      return db.prepare(`SELECT * FROM classes WHERE id = ?`).get(id);
    });
    if (!updated) {
      res.status(404).json({ error: 'Kelas/unit tidak ditemukan.' });
      return;
    }
    res.json(updated);
  } catch (err: any) {
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Nama kelas/unit sudah digunakan.' });
      return;
    }
    res.status(500).json({ error: 'Gagal memperbarui kelas/unit.' });
  }
});

apiRouter.delete('/classes/:id', requireAuth, requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID kelas tidak valid.' });
    return;
  }
  try {
    const info = db.prepare(`DELETE FROM classes WHERE id = ?`).run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Kelas/unit tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus kelas/unit.' });
  }
});

// ============================================================================
// BOOKS
// ============================================================================

apiRouter.get('/books/next-code', requireAuth, (req, res) => {
  try {
    const catId = parseId(String(req.query.category_id || ''));
    let catCode = 'UMM';
    if (catId) {
      const c = db.prepare(`SELECT code FROM categories WHERE id = ?`).get(catId) as { code: string } | undefined;
      if (c) catCode = c.code;
    }
    const prefix = `BK-${catCode}-`;
    const rows = db
      .prepare(`SELECT code FROM books WHERE code LIKE ? ORDER BY code DESC LIMIT 20`)
      .all(`${prefix}%`) as Array<{ code: string }>;
    let maxNum = 0;
    for (const r of rows) {
      const m = /(\d+)$/.exec(r.code);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
    res.json({ code: `${prefix}${String(maxNum + 1).padStart(3, '0')}` });
  } catch {
    res.status(500).json({ error: 'Gagal membuat kode buku otomatis.' });
  }
});

apiRouter.get('/books', requireAuth, (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const categoryId = parseId(String(req.query.category_id || ''));
    const availability = String(req.query.availability || 'all');

    const where: string[] = [];
    const params: any[] = [];

    if (q) {
      const like = `%${q}%`;
      where.push(`(b.title LIKE ? OR b.code LIKE ? OR b.author LIKE ? OR b.isbn LIKE ? OR b.publisher LIKE ? OR c.name LIKE ?)`);
      params.push(like, like, like, like, like, like);
    }
    if (categoryId) {
      where.push(`b.category_id = ?`);
      params.push(categoryId);
    }
    if (availability === 'available') {
      where.push(`b.stock_available > 0`);
    } else if (availability === 'empty') {
      where.push(`b.stock_available = 0`);
    } else if (availability === 'borrowed') {
      where.push(`b.stock_available < b.stock_total`);
    }

    const rows = db
      .prepare(
        `SELECT b.*, c.name AS category_name, c.code AS category_code,
                (SELECT COALESCE(SUM(l.quantity), 0) FROM loans l WHERE l.book_id = b.id AND l.status = 'dipinjam') AS borrowed_count
         FROM books b
         JOIN categories c ON c.id = b.category_id
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY b.created_at DESC, b.id DESC`
      )
      .all(...params);

    res.json(rows);
  } catch (err) {
    console.error('List books failed:', err);
    res.status(500).json({ error: 'Gagal memuat data buku.' });
  }
});

apiRouter.post('/books', requireAuth, (req, res) => {
  const parsed = bookSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  const d = parsed.data;
  try {
    const cat = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(d.category_id);
    if (!cat) {
      res.status(400).json({ error: 'Kategori yang dipilih tidak ditemukan.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO books
         (code, isbn, title, category_id, author, publisher, publish_year, pages, shelf_location, stock_total, stock_available, cover_url, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        d.code.toUpperCase(),
        d.isbn,
        d.title,
        d.category_id,
        d.author,
        d.publisher,
        d.publish_year,
        d.pages,
        d.shelf_location,
        d.stock_total,
        d.stock_total,
        d.cover_url,
        d.description
      );
    const created = db
      .prepare(
        `SELECT b.*, c.name AS category_name, c.code AS category_code, 0 AS borrowed_count
         FROM books b JOIN categories c ON c.id = b.category_id WHERE b.id = ?`
      )
      .get(Number(info.lastInsertRowid));
    res.status(201).json(created);
  } catch (err: any) {
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Kode buku sudah digunakan oleh buku lain.' });
      return;
    }
    console.error('Create book failed:', err);
    res.status(500).json({ error: 'Gagal menambahkan buku.' });
  }
});

apiRouter.put('/books/:id', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID buku tidak valid.' });
    return;
  }
  const parsed = bookSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  const d = parsed.data;
  try {
    const result = withTransaction(() => {
      const existing = db.prepare(`SELECT id FROM books WHERE id = ?`).get(id);
      if (!existing) return { error: 'Buku tidak ditemukan.', status: 404 as const };

      const cat = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(d.category_id);
      if (!cat) return { error: 'Kategori tidak ditemukan.', status: 400 as const };

      const borrowedRow = db
        .prepare(`SELECT COALESCE(SUM(quantity), 0) AS qty FROM loans WHERE book_id = ? AND status = 'dipinjam'`)
        .get(id) as { qty: number };
      const borrowedQty = Number(borrowedRow.qty);

      if (d.stock_total < borrowedQty) {
        return {
          error: `Stok total (${d.stock_total}) tidak boleh kurang dari jumlah buku yang sedang dipinjam (${borrowedQty}).`,
          status: 400 as const,
        };
      }

      const newAvailable = d.stock_total - borrowedQty;
      db.prepare(
        `UPDATE books
         SET code = ?, isbn = ?, title = ?, category_id = ?, author = ?, publisher = ?,
             publish_year = ?, pages = ?, shelf_location = ?, stock_total = ?,
             stock_available = ?, cover_url = ?, description = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        d.code.toUpperCase(),
        d.isbn,
        d.title,
        d.category_id,
        d.author,
        d.publisher,
        d.publish_year,
        d.pages,
        d.shelf_location,
        d.stock_total,
        newAvailable,
        d.cover_url,
        d.description,
        id
      );

      const book = db
        .prepare(
          `SELECT b.*, c.name AS category_name, c.code AS category_code, ? AS borrowed_count
           FROM books b JOIN categories c ON c.id = b.category_id WHERE b.id = ?`
        )
        .get(borrowedQty, id);
      return { book };
    });

    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result.book);
  } catch (err: any) {
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Kode buku sudah digunakan.' });
      return;
    }
    console.error('Update book failed:', err);
    res.status(500).json({ error: 'Gagal memperbarui data buku.' });
  }
});

apiRouter.delete('/books/:id', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID buku tidak valid.' });
    return;
  }
  try {
    const active = db
      .prepare(`SELECT COUNT(*) AS count FROM loans WHERE book_id = ? AND status = 'dipinjam'`)
      .get(id) as { count: number };
    if (active.count > 0) {
      res.status(409).json({
        error: `Buku masih sedang dipinjam (${active.count} transaksi aktif). Selesaikan pengembalian terlebih dahulu.`,
      });
      return;
    }
    const history = db.prepare(`SELECT COUNT(*) AS count FROM loans WHERE book_id = ?`).get(id) as {
      count: number;
    };
    if (history.count > 0) {
      res.status(409).json({
        error: `Buku memiliki ${history.count} riwayat transaksi peminjaman sehingga tidak dapat dihapus demi arsip. Ubah stok menjadi 0 jika buku sudah ditarik.`,
      });
      return;
    }
    const info = db.prepare(`DELETE FROM books WHERE id = ?`).run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Buku tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus buku.' });
  }
});

// ============================================================================
// MEMBERS
// ============================================================================

apiRouter.get('/members/next-code', requireAuth, (req, res) => {
  try {
    const type = req.query.member_type === 'guru' ? 'guru' : 'siswa';
    const prefix = type === 'guru' ? 'AGT-G' : 'AGT-S';
    const rows = db
      .prepare(`SELECT member_code FROM members WHERE member_code LIKE ?`)
      .all(`${prefix}%`) as Array<{ member_code: string }>;
    let maxNum = 0;
    for (const r of rows) {
      const m = /(\d+)$/.exec(r.member_code);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
    res.json({ member_code: `${prefix}${String(maxNum + 1).padStart(3, '0')}` });
  } catch {
    res.status(500).json({ error: 'Gagal membuat kode anggota otomatis.' });
  }
});

apiRouter.get('/members', requireAuth, (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const memberType = String(req.query.member_type || 'all');
    const status = String(req.query.status || 'all');
    const className = String(req.query.class_name || '').trim();
    const today = todayIso();

    const where: string[] = [];
    const params: any[] = [today];

    if (q) {
      const like = `%${q}%`;
      where.push(`(m.full_name LIKE ? OR m.member_code LIKE ? OR m.identity_number LIKE ? OR m.class_name LIKE ? OR m.phone LIKE ?)`);
      params.push(like, like, like, like, like);
    }
    if (memberType === 'siswa' || memberType === 'guru') {
      where.push(`m.member_type = ?`);
      params.push(memberType);
    }
    if (status === 'aktif' || status === 'nonaktif') {
      where.push(`m.status = ?`);
      params.push(status);
    }
    if (className) {
      where.push(`m.class_name = ?`);
      params.push(className);
    }

    const rows = db
      .prepare(
        `SELECT m.*,
                (SELECT COUNT(*) FROM loans l WHERE l.member_id = m.id AND l.status = 'dipinjam') AS active_loans_count,
                (SELECT COALESCE(SUM(l.quantity), 0) FROM loans l WHERE l.member_id = m.id AND l.status = 'dipinjam') AS active_books_qty,
                (SELECT COUNT(*) FROM loans l WHERE l.member_id = m.id AND l.status = 'dipinjam' AND l.due_date < ?) AS overdue_count,
                (SELECT COUNT(*) FROM loans l WHERE l.member_id = m.id) AS total_loans_count,
                (SELECT COALESCE(SUM(l.fine_amount), 0) FROM loans l WHERE l.member_id = m.id AND l.fine_paid = 0 AND l.status != 'dipinjam') AS unpaid_fine
         FROM members m
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY m.member_type DESC, m.class_name ASC, m.full_name ASC`
      )
      .all(...params);

    res.json(rows);
  } catch (err) {
    console.error('List members failed:', err);
    res.status(500).json({ error: 'Gagal memuat data anggota.' });
  }
});

apiRouter.get('/members/:id/history', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID anggota tidak valid.' });
    return;
  }
  try {
    const member = db.prepare(`SELECT * FROM members WHERE id = ?`).get(id);
    if (!member) {
      res.status(404).json({ error: 'Anggota tidak ditemukan.' });
      return;
    }
    const settings = getSettingsRow();
    const finePerDay = Number(settings.fine_per_day ?? 1000);
    const today = todayIso();

    const rows = db
      .prepare(
        `SELECT l.*, m.member_code, m.full_name AS member_name, m.member_type, m.class_name AS member_class, m.phone AS member_phone,
                b.code AS book_code, b.title AS book_title, b.author AS book_author, b.cover_url AS book_cover,
                c.name AS category_name
         FROM loans l
         JOIN members m ON m.id = l.member_id
         JOIN books b ON b.id = l.book_id
         JOIN categories c ON c.id = b.category_id
         WHERE l.member_id = ?
         ORDER BY l.borrow_date DESC, l.id DESC`
      )
      .all(id) as Array<Record<string, any>>;

    const loans = rows.map((r) => decorateLoanRow(r, finePerDay, today));
    res.json({ member, loans });
  } catch (err) {
    console.error('Member history failed:', err);
    res.status(500).json({ error: 'Gagal memuat riwayat peminjaman anggota.' });
  }
});

apiRouter.post('/members', requireAuth, (req, res) => {
  const parsed = memberSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  const d = parsed.data;
  try {
    const info = db
      .prepare(
        `INSERT INTO members
         (member_code, identity_number, full_name, member_type, class_name, gender, phone, email, address, photo_url, status, joined_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        d.member_code.toUpperCase(),
        d.identity_number,
        d.full_name,
        d.member_type,
        d.class_name,
        d.gender,
        d.phone,
        d.email,
        d.address,
        d.photo_url,
        d.status,
        d.joined_at || todayIso()
      );
    res.status(201).json(db.prepare(`SELECT * FROM members WHERE id = ?`).get(Number(info.lastInsertRowid)));
  } catch (err: any) {
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Kode anggota sudah terdaftar.' });
      return;
    }
    res.status(500).json({ error: 'Gagal menambahkan anggota.' });
  }
});

apiRouter.put('/members/:id', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID anggota tidak valid.' });
    return;
  }
  const parsed = memberSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  const d = parsed.data;
  try {
    const info = db
      .prepare(
        `UPDATE members
         SET member_code = ?, identity_number = ?, full_name = ?, member_type = ?,
             class_name = ?, gender = ?, phone = ?, email = ?, address = ?,
             photo_url = ?, status = ?, joined_at = COALESCE(?, joined_at), updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(
        d.member_code.toUpperCase(),
        d.identity_number,
        d.full_name,
        d.member_type,
        d.class_name,
        d.gender,
        d.phone,
        d.email,
        d.address,
        d.photo_url,
        d.status,
        d.joined_at || null,
        id
      );
    if (info.changes === 0) {
      res.status(404).json({ error: 'Anggota tidak ditemukan.' });
      return;
    }
    res.json(db.prepare(`SELECT * FROM members WHERE id = ?`).get(id));
  } catch (err: any) {
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Kode anggota sudah digunakan oleh anggota lain.' });
      return;
    }
    res.status(500).json({ error: 'Gagal memperbarui data anggota.' });
  }
});

apiRouter.delete('/members/:id', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID anggota tidak valid.' });
    return;
  }
  try {
    const active = db
      .prepare(`SELECT COUNT(*) AS count FROM loans WHERE member_id = ? AND status = 'dipinjam'`)
      .get(id) as { count: number };
    if (active.count > 0) {
      res.status(409).json({
        error: `Anggota masih memiliki ${active.count} pinjaman aktif yang belum dikembalikan.`,
      });
      return;
    }
    const history = db.prepare(`SELECT COUNT(*) AS count FROM loans WHERE member_id = ?`).get(id) as {
      count: number;
    };
    if (history.count > 0) {
      res.status(409).json({
        error: `Anggota memiliki ${history.count} riwayat transaksi. Ubah status menjadi Nonaktif jika sudah lulus atau pindah.`,
      });
      return;
    }
    const info = db.prepare(`DELETE FROM members WHERE id = ?`).run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Anggota tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus anggota.' });
  }
});

// ============================================================================
// LOANS & RETURNS (Transactional Auto-Stock Updates)
// ============================================================================

apiRouter.get('/loans', requireAuth, (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || 'all');
    const memberId = parseId(String(req.query.member_id || ''));
    const dateFrom = String(req.query.date_from || '').trim();
    const dateTo = String(req.query.date_to || '').trim();

    const settings = getSettingsRow();
    const finePerDay = Number(settings.fine_per_day ?? 1000);
    const today = todayIso();

    const where: string[] = [];
    const params: any[] = [];

    if (q) {
      const like = `%${q}%`;
      where.push(`(l.loan_code LIKE ? OR m.full_name LIKE ? OR m.member_code LIKE ? OR b.title LIKE ? OR b.code LIKE ? OR m.class_name LIKE ?)`);
      params.push(like, like, like, like, like, like);
    }
    if (status === 'dipinjam') {
      where.push(`l.status = 'dipinjam'`);
    } else if (status === 'terlambat') {
      where.push(`l.status = 'dipinjam' AND l.due_date < ?`);
      params.push(today);
    } else if (status === 'overdue_all') {
      where.push(`((l.status = 'dipinjam' AND l.due_date < ?) OR (l.status = 'dikembalikan' AND l.return_date > l.due_date) OR l.fine_amount > 0)`);
      params.push(today);
    } else if (status === 'dikembalikan' || status === 'hilang') {
      where.push(`l.status = ?`);
      params.push(status);
    }
    if (memberId) {
      where.push(`l.member_id = ?`);
      params.push(memberId);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
      where.push(`l.borrow_date >= ?`);
      params.push(dateFrom);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
      where.push(`l.borrow_date <= ?`);
      params.push(dateTo);
    }

    const rows = db
      .prepare(
        `SELECT l.*, m.member_code, m.full_name AS member_name, m.member_type, m.class_name AS member_class, m.phone AS member_phone,
                b.code AS book_code, b.title AS book_title, b.author AS book_author, b.cover_url AS book_cover,
                c.name AS category_name
         FROM loans l
         JOIN members m ON m.id = l.member_id
         JOIN books b ON b.id = l.book_id
         JOIN categories c ON c.id = b.category_id
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY CASE WHEN l.status = 'dipinjam' AND l.due_date < ? THEN 0 WHEN l.status = 'dipinjam' THEN 1 ELSE 2 END,
                  l.borrow_date DESC, l.id DESC`
      )
      .all(...params, today) as Array<Record<string, any>>;

    res.json(rows.map((r) => decorateLoanRow(r, finePerDay, today)));
  } catch (err) {
    console.error('List loans failed:', err);
    res.status(500).json({ error: 'Gagal memuat data transaksi.' });
  }
});

apiRouter.post('/loans', requireAuth, (req: AuthRequest, res) => {
  const parsed = loanCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }

  const { member_id, items, borrow_date, due_date, notes } = parsed.data;
  try {
    const result = withTransaction(() => {
      const settings = getSettingsRow();
      const member = db.prepare(`SELECT * FROM members WHERE id = ?`).get(member_id) as
        | Record<string, any>
        | undefined;
      if (!member) return { status: 404 as const, error: 'Anggota tidak ditemukan.' };
      if (member.status !== 'aktif') {
        return { status: 400 as const, error: 'Anggota berstatus nonaktif dan tidak dapat meminjam buku.' };
      }

      const defaultDays =
        member.member_type === 'guru'
          ? Number(settings.teacher_loan_days ?? 14)
          : Number(settings.student_loan_days ?? 7);
      const maxBooks =
        member.member_type === 'guru'
          ? Number(settings.teacher_max_books ?? 6)
          : Number(settings.student_max_books ?? 3);

      const resolvedDue = due_date || addDaysIso(borrow_date, defaultDays);
      if (resolvedDue < borrow_date) {
        return { status: 400 as const, error: 'Batas pengembalian tidak boleh sebelum tanggal pinjam.' };
      }

      // Merge duplicate book_id entries
      const qtyByBook = new Map<number, number>();
      for (const item of items) {
        qtyByBook.set(item.book_id, (qtyByBook.get(item.book_id) ?? 0) + item.quantity);
      }

      const totalRequested = Array.from(qtyByBook.values()).reduce((a, b) => a + b, 0);
      const currentActive = db
        .prepare(`SELECT COALESCE(SUM(quantity), 0) AS qty FROM loans WHERE member_id = ? AND status = 'dipinjam'`)
        .get(member_id) as { qty: number };

      if (Number(currentActive.qty) + totalRequested > maxBooks) {
        const sisa = Math.max(0, maxBooks - Number(currentActive.qty));
        return {
          status: 400 as const,
          error: `Melebihi batas peminjaman ${member.member_type} (maksimal ${maxBooks} buku). Sedang dipinjam: ${currentActive.qty}, sisa kuota: ${sisa}.`,
        };
      }

      const createdIds: number[] = [];
      for (const [bookId, qty] of qtyByBook.entries()) {
        const book = db.prepare(`SELECT id, title, stock_available FROM books WHERE id = ?`).get(bookId) as
          | { id: number; title: string; stock_available: number }
          | undefined;
        if (!book) return { status: 404 as const, error: `Buku dengan ID ${bookId} tidak ditemukan.` };
        if (book.stock_available < qty) {
          return {
            status: 400 as const,
            error: `Stok tersedia untuk "${book.title}" hanya ${book.stock_available} eksemplar.`,
          };
        }

        const loanCode = generateNextLoanCode(borrow_date);
        const info = db
          .prepare(
            `INSERT INTO loans
             (loan_code, member_id, book_id, staff_id, staff_name, quantity, borrow_date, due_date, status, fine_amount, fine_paid, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'dipinjam', 0, 0, ?)`
          )
          .run(
            loanCode,
            member_id,
            bookId,
            req.user!.id,
            req.user!.full_name,
            qty,
            borrow_date,
            resolvedDue,
            notes
          );

        const stockUpdate = db
          .prepare(
            `UPDATE books SET stock_available = stock_available - ?, updated_at = datetime('now')
             WHERE id = ? AND stock_available >= ?`
          )
          .run(qty, bookId, qty);

        if (stockUpdate.changes === 0) {
          throw new Error('Gagal memperbarui stok buku secara atomik.');
        }

        createdIds.push(Number(info.lastInsertRowid));
      }

      const finePerDay = Number(settings.fine_per_day ?? 1000);
      const today = todayIso();
      const createdLoans = createdIds.map((id) => {
        const row = db
          .prepare(
            `SELECT l.*, m.member_code, m.full_name AS member_name, m.member_type, m.class_name AS member_class, m.phone AS member_phone,
                    b.code AS book_code, b.title AS book_title, b.author AS book_author, b.cover_url AS book_cover,
                    c.name AS category_name
             FROM loans l
             JOIN members m ON m.id = l.member_id
             JOIN books b ON b.id = l.book_id
             JOIN categories c ON c.id = b.category_id
             WHERE l.id = ?`
          )
          .get(id) as Record<string, any>;
        return decorateLoanRow(row, finePerDay, today);
      });

      return { loans: createdLoans };
    });

    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }

    res.status(201).json(result);
  } catch (err) {
    console.error('Create loan failed:', err);
    res.status(500).json({ error: 'Gagal mencatat transaksi peminjaman.' });
  }
});

apiRouter.post('/loans/:id/return', requireAuth, (req: AuthRequest, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID transaksi tidak valid.' });
    return;
  }
  const parsed = loanReturnSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }

  try {
    const result = withTransaction(() => {
      const loan = db.prepare(`SELECT * FROM loans WHERE id = ?`).get(id) as Record<string, any> | undefined;
      if (!loan) return { status: 404 as const, error: 'Transaksi peminjaman tidak ditemukan.' };
      if (loan.status !== 'dipinjam') {
        return { status: 400 as const, error: 'Transaksi ini sudah diselesaikan sebelumnya.' };
      }

      const settings = getSettingsRow();
      const finePerDay = Number(settings.fine_per_day ?? 1000);
      const returnDate = parsed.data.return_date || todayIso();
      const daysLate = Math.max(0, diffDays(loan.due_date, returnDate));
      const computedFine = daysLate * finePerDay * Number(loan.quantity);
      const finalFine = parsed.data.fine_amount !== undefined ? parsed.data.fine_amount : computedFine;
      const finePaid = finalFine === 0 ? 1 : parsed.data.fine_paid ? 1 : 0;
      const newNotes = parsed.data.notes !== undefined ? parsed.data.notes : loan.notes;

      db.prepare(
        `UPDATE loans
         SET status = ?, return_date = ?, fine_amount = ?, fine_paid = ?, notes = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(parsed.data.status, returnDate, finalFine, finePaid, newNotes, id);

      if (parsed.data.status === 'dikembalikan') {
        // Restore available stock atomically
        db.prepare(
          `UPDATE books
           SET stock_available = MIN(stock_total, stock_available + ?), updated_at = datetime('now')
           WHERE id = ?`
        ).run(Number(loan.quantity), Number(loan.book_id));
      } else if (parsed.data.status === 'hilang') {
        // Book lost: permanently reduce stock_total (stock_available was already decremented when borrowed)
        db.prepare(
          `UPDATE books
           SET stock_total = MAX(stock_available, stock_total - ?), updated_at = datetime('now')
           WHERE id = ?`
        ).run(Number(loan.quantity), Number(loan.book_id));
      }

      const row = db
        .prepare(
          `SELECT l.*, m.member_code, m.full_name AS member_name, m.member_type, m.class_name AS member_class, m.phone AS member_phone,
                  b.code AS book_code, b.title AS book_title, b.author AS book_author, b.cover_url AS book_cover,
                  c.name AS category_name
           FROM loans l
           JOIN members m ON m.id = l.member_id
           JOIN books b ON b.id = l.book_id
           JOIN categories c ON c.id = b.category_id
           WHERE l.id = ?`
        )
        .get(id) as Record<string, any>;
      return { loan: decorateLoanRow(row, finePerDay, todayIso()) };
    });

    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result.loan);
  } catch (err) {
    console.error('Return loan failed:', err);
    res.status(500).json({ error: 'Gagal memproses pengembalian buku.' });
  }
});

apiRouter.post('/loans/:id/renew', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID transaksi tidak valid.' });
    return;
  }
  const parsed = loanRenewSchema.safeParse(req.body || {});
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }

  try {
    const result = withTransaction(() => {
      const loan = db
        .prepare(
          `SELECT l.*, m.member_type FROM loans l JOIN members m ON m.id = l.member_id WHERE l.id = ?`
        )
        .get(id) as Record<string, any> | undefined;
      if (!loan) return { status: 404 as const, error: 'Transaksi tidak ditemukan.' };
      if (loan.status !== 'dipinjam') {
        return { status: 400 as const, error: 'Hanya pinjaman aktif yang dapat diperpanjang.' };
      }

      const settings = getSettingsRow();
      const maxRenewals = Number(settings.max_renewals ?? 1);
      if (Number(loan.renewal_count) >= maxRenewals) {
        return {
          status: 400 as const,
          error: `Batas maksimal perpanjangan (${maxRenewals}x) telah tercapai.`,
        };
      }

      const extraDays =
        parsed.data.extra_days ??
        (loan.member_type === 'guru'
          ? Number(settings.teacher_loan_days ?? 14)
          : Number(settings.student_loan_days ?? 7));
      const baseDate = loan.due_date > todayIso() ? loan.due_date : todayIso();
      const newDue = addDaysIso(baseDate, extraDays);

      db.prepare(
        `UPDATE loans SET due_date = ?, renewal_count = renewal_count + 1, updated_at = datetime('now') WHERE id = ?`
      ).run(newDue, id);

      const updated = db
        .prepare(
          `SELECT l.*, m.member_code, m.full_name AS member_name, m.member_type, m.class_name AS member_class, m.phone AS member_phone,
                  b.code AS book_code, b.title AS book_title, b.author AS book_author, b.cover_url AS book_cover,
                  c.name AS category_name
           FROM loans l
           JOIN members m ON m.id = l.member_id
           JOIN books b ON b.id = l.book_id
           JOIN categories c ON c.id = b.category_id
           WHERE l.id = ?`
        )
        .get(id) as Record<string, any>;
      return { loan: decorateLoanRow(updated, Number(settings.fine_per_day ?? 1000), todayIso()) };
    });

    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result.loan);
  } catch {
    res.status(500).json({ error: 'Gagal memperpanjang peminjaman.' });
  }
});

apiRouter.post('/loans/:id/pay-fine', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID transaksi tidak valid.' });
    return;
  }
  try {
    const info = db
      .prepare(`UPDATE loans SET fine_paid = 1, updated_at = datetime('now') WHERE id = ?`)
      .run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menandai denda lunas.' });
  }
});

apiRouter.delete('/loans/:id', requireAuth, requireAdmin, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID transaksi tidak valid.' });
    return;
  }
  try {
    const ok = withTransaction(() => {
      const loan = db.prepare(`SELECT book_id, quantity, status FROM loans WHERE id = ?`).get(id) as
        | { book_id: number; quantity: number; status: string }
        | undefined;
      if (!loan) return false;
      if (loan.status === 'dipinjam') {
        db.prepare(
          `UPDATE books SET stock_available = MIN(stock_total, stock_available + ?), updated_at = datetime('now') WHERE id = ?`
        ).run(loan.quantity, loan.book_id);
      }
      db.prepare(`DELETE FROM loans WHERE id = ?`).run(id);
      return true;
    });
    if (!ok) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus transaksi.' });
  }
});

// ============================================================================
// SETTINGS
// ============================================================================

apiRouter.get('/settings', requireAuth, (_req, res) => {
  try {
    res.json(getSettingsRow());
  } catch {
    res.status(500).json({ error: 'Gagal memuat pengaturan sekolah.' });
  }
});

apiRouter.put('/settings', requireAuth, requireAdmin, (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  const d = parsed.data;
  try {
    db.prepare(
      `UPDATE settings SET
         school_name = ?, school_npsn = ?, school_address = ?, school_phone = ?,
         school_email = ?, school_website = ?, headmaster_name = ?, librarian_name = ?,
         academic_year = ?, logo_url = ?, accent_color = ?, theme_mode = ?,
         student_max_books = ?, student_loan_days = ?, teacher_max_books = ?, teacher_loan_days = ?,
         fine_per_day = ?, max_renewals = ?, card_note = ?, updated_at = datetime('now')
       WHERE id = 1`
    ).run(
      d.school_name,
      d.school_npsn,
      d.school_address,
      d.school_phone,
      d.school_email,
      d.school_website,
      d.headmaster_name,
      d.librarian_name,
      d.academic_year,
      d.logo_url,
      d.accent_color,
      d.theme_mode,
      d.student_max_books,
      d.student_loan_days,
      d.teacher_max_books,
      d.teacher_loan_days,
      d.fine_per_day,
      d.max_renewals,
      d.card_note
    );
    res.json(getSettingsRow());
  } catch (err) {
    console.error('Update settings failed:', err);
    res.status(500).json({ error: 'Gagal menyimpan pengaturan.' });
  }
});

apiRouter.patch('/settings/theme', requireAuth, (req, res) => {
  const mode = req.body?.theme_mode;
  if (mode !== 'light' && mode !== 'dark') {
    res.status(400).json({ error: 'Mode tema tidak valid.' });
    return;
  }
  try {
    db.prepare(`UPDATE settings SET theme_mode = ?, updated_at = datetime('now') WHERE id = 1`).run(mode);
    res.json({ theme_mode: mode });
  } catch {
    res.status(500).json({ error: 'Gagal mengubah mode tema.' });
  }
});

// ============================================================================
// STAFF MANAGEMENT (Admin only)
// ============================================================================

apiRouter.get('/staff', requireAuth, requireAdmin, (_req, res) => {
  try {
    const rows = db
      .prepare(`SELECT id, username, full_name, email, role, is_active, created_at FROM staff ORDER BY id ASC`)
      .all();
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Gagal memuat daftar petugas.' });
  }
});

apiRouter.post('/staff', requireAuth, requireAdmin, (req, res) => {
  const parsed = staffCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  const d = parsed.data;
  try {
    const info = db
      .prepare(
        `INSERT INTO staff (username, full_name, email, role, password_hash, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`
      )
      .run(d.username.toLowerCase(), d.full_name, d.email, d.role, hashPassword(d.password));
    const created = db
      .prepare(`SELECT id, username, full_name, email, role, is_active, created_at FROM staff WHERE id = ?`)
      .get(Number(info.lastInsertRowid));
    res.status(201).json(created);
  } catch (err: any) {
    if (String(err?.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Username petugas sudah digunakan.' });
      return;
    }
    res.status(500).json({ error: 'Gagal menambahkan petugas.' });
  }
});

apiRouter.put('/staff/:id', requireAuth, requireAdmin, (req: AuthRequest, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID petugas tidak valid.' });
    return;
  }
  const parsed = staffUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error);
    return;
  }
  const d = parsed.data;
  try {
    const result = withTransaction(() => {
      const target = db.prepare(`SELECT * FROM staff WHERE id = ?`).get(id) as Record<string, any> | undefined;
      if (!target) return { status: 404 as const, error: 'Petugas tidak ditemukan.' };

      const newRole = d.role ?? target.role;
      const newActive = d.is_active !== undefined ? (d.is_active ? 1 : 0) : target.is_active;

      if (target.role === 'admin' && target.is_active === 1 && (newRole !== 'admin' || newActive === 0)) {
        if (countAdmins() <= 1) {
          return {
            status: 400 as const,
            error: 'Tidak dapat menonaktifkan atau menurunkan peran satu-satunya administrator aktif.',
          };
        }
      }

      db.prepare(`UPDATE staff SET full_name = ?, email = ?, role = ?, is_active = ? WHERE id = ?`).run(
        d.full_name ?? target.full_name,
        d.email !== undefined ? d.email : target.email,
        newRole,
        newActive,
        id
      );

      if (d.password && d.password.length >= 6) {
        db.prepare(`UPDATE staff SET password_hash = ? WHERE id = ?`).run(hashPassword(d.password), id);
        if (id !== req.user!.id) revokeAllUserSessions(id);
      }

      if (newActive === 0) revokeAllUserSessions(id);

      const updated = db
        .prepare(`SELECT id, username, full_name, email, role, is_active, created_at FROM staff WHERE id = ?`)
        .get(id);
      return { staff: updated };
    });

    if ('error' in result) {
      res.status(result.status!).json({ error: result.error });
      return;
    }
    res.json(result.staff);
  } catch {
    res.status(500).json({ error: 'Gagal memperbarui data petugas.' });
  }
});

apiRouter.delete('/staff/:id', requireAuth, requireAdmin, (req: AuthRequest, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID petugas tidak valid.' });
    return;
  }
  if (id === req.user!.id) {
    res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif.' });
    return;
  }
  try {
    const target = db.prepare(`SELECT role, is_active FROM staff WHERE id = ?`).get(id) as
      | { role: string; is_active: number }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'Petugas tidak ditemukan.' });
      return;
    }
    if (target.role === 'admin' && target.is_active === 1 && countAdmins() <= 1) {
      res.status(400).json({ error: 'Tidak dapat menghapus satu-satunya administrator aktif.' });
      return;
    }
    db.prepare(`DELETE FROM staff WHERE id = ?`).run(id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus petugas.' });
  }
});

// ============================================================================
// EXCEL EXPORT & BACKUP / RESTORE
// ============================================================================

apiRouter.get('/export/excel', requireAuth, async (req, res) => {
  const typeParam = String(req.query.type || 'all');
  const validTypes = ['books', 'members', 'loans', 'overdue', 'all'] as const;
  const reportType = validTypes.includes(typeParam as any)
    ? (typeParam as (typeof validTypes)[number])
    : 'all';

  const dateFrom = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date_from || ''))
    ? String(req.query.date_from)
    : undefined;
  const dateTo = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date_to || ''))
    ? String(req.query.date_to)
    : undefined;
  const categoryId = parseId(String(req.query.category_id || '')) ?? undefined;

  try {
    const buffer = await buildExcelWorkbook(reportType, { dateFrom, dateTo, categoryId });
    const filename = `laporan-perpustakaan-${reportType}-${todayIso()}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    console.error('Excel export failed:', err);
    res.status(500).json({ error: 'Gagal membuat file Excel.' });
  }
});

apiRouter.get('/backup/export', requireAuth, requireAdmin, (_req, res) => {
  try {
    const payload = {
      app: 'PustakaKu',
      version: 1,
      exported_at: new Date().toISOString(),
      data: {
        settings: getSettingsRow(),
        categories: db.prepare(`SELECT * FROM categories ORDER BY id ASC`).all(),
        classes: db.prepare(`SELECT * FROM classes ORDER BY id ASC`).all(),
        books: db.prepare(`SELECT * FROM books ORDER BY id ASC`).all(),
        members: db.prepare(`SELECT * FROM members ORDER BY id ASC`).all(),
        loans: db.prepare(`SELECT * FROM loans ORDER BY id ASC`).all(),
      },
    };
    const filename = `backup-perpustakaan-${todayIso()}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    console.error('Backup export failed:', err);
    res.status(500).json({ error: 'Gagal membuat file backup.' });
  }
});

apiRouter.get('/backup/export-sql', requireAuth, requireAdmin, (_req, res) => {
  try {
    const sql = buildSupabaseSqlDump();
    const filename = `supabase-backup-perpustakaan-${todayIso()}.sql`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(sql);
  } catch (err) {
    console.error('SQL export failed:', err);
    res.status(500).json({ error: 'Gagal membuat skrip SQL.' });
  }
});

const restoreSchema = z.object({
  version: z.number().int().optional(),
  data: z.object({
    settings: settingsSchema.partial().optional(),
    categories: z.array(
      z.object({
        id: z.number().int().positive(),
        code: z.string().min(1).max(16),
        name: z.string().min(1).max(80),
        shelf_prefix: z.string().max(16).default('A'),
        description: z.string().max(300).default(''),
      })
    ),
    classes: z.array(
      z.object({
        id: z.number().int().positive().optional(),
        name: z.string().min(1).max(60),
        member_type: z.enum(['siswa', 'guru']),
        academic_year: z.string().max(20).default('2026/2027'),
      })
    ),
    books: z.array(
      z.object({
        id: z.number().int().positive(),
        code: z.string().min(1).max(40),
        isbn: z.string().max(40).default(''),
        title: z.string().min(1).max(200),
        category_id: z.number().int().positive(),
        author: z.string().min(1).max(160),
        publisher: z.string().max(160).default(''),
        publish_year: z.number().int().min(1900).max(2100).default(2024),
        pages: z.number().int().min(0).default(0),
        shelf_location: z.string().max(60).default(''),
        stock_total: z.number().int().min(0),
        cover_url: z.string().max(500).default('').refine(isSafeImageUrl),
        description: z.string().max(1000).default(''),
      })
    ),
    members: z.array(
      z.object({
        id: z.number().int().positive(),
        member_code: z.string().min(1).max(40),
        identity_number: z.string().max(40).default(''),
        full_name: z.string().min(1).max(120),
        member_type: z.enum(['siswa', 'guru']),
        class_name: z.string().max(60).default(''),
        gender: z.enum(['L', 'P']).default('L'),
        phone: z.string().max(32).default(''),
        email: z.string().max(120).default(''),
        address: z.string().max(300).default(''),
        photo_url: z.string().max(500).default('').refine(isSafeImageUrl),
        status: z.enum(['aktif', 'nonaktif']).default('aktif'),
        joined_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayIso()),
      })
    ),
    loans: z.array(
      z.object({
        id: z.number().int().positive().optional(),
        loan_code: z.string().min(1).max(40),
        member_id: z.number().int().positive(),
        book_id: z.number().int().positive(),
        staff_name: z.string().max(120).default(''),
        quantity: z.number().int().min(1).default(1),
        borrow_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        return_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        status: z.enum(['dipinjam', 'dikembalikan', 'hilang']),
        fine_amount: z.number().int().min(0).default(0),
        fine_paid: z.union([z.number().int().min(0).max(1), z.boolean()]).default(0),
        renewal_count: z.number().int().min(0).default(0),
        notes: z.string().max(400).default(''),
      })
    ),
  }),
});

apiRouter.post('/backup/restore', requireAuth, requireAdmin, (req, res) => {
  const parsed = restoreSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Format file backup JSON tidak valid atau rusak.' });
    return;
  }

  const d = parsed.data.data;
  try {
    withTransaction(() => {
      db.exec(`DELETE FROM loans; DELETE FROM books; DELETE FROM members; DELETE FROM classes; DELETE FROM categories;`);

      const insCat = db.prepare(
        `INSERT INTO categories (id, code, name, shelf_prefix, description) VALUES (?, ?, ?, ?, ?)`
      );
      for (const c of d.categories) {
        insCat.run(c.id, c.code, c.name, c.shelf_prefix, c.description);
      }

      const insCls = db.prepare(
        `INSERT INTO classes (name, member_type, academic_year) VALUES (?, ?, ?)`
      );
      for (const cl of d.classes) {
        insCls.run(cl.name, cl.member_type, cl.academic_year);
      }

      const insBook = db.prepare(
        `INSERT INTO books
         (id, code, isbn, title, category_id, author, publisher, publish_year, pages, shelf_location, stock_total, stock_available, cover_url, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const b of d.books) {
        insBook.run(
          b.id,
          b.code,
          b.isbn,
          b.title,
          b.category_id,
          b.author,
          b.publisher,
          b.publish_year,
          b.pages,
          b.shelf_location,
          b.stock_total,
          b.stock_total,
          b.cover_url,
          b.description
        );
      }

      const insMember = db.prepare(
        `INSERT INTO members
         (id, member_code, identity_number, full_name, member_type, class_name, gender, phone, email, address, photo_url, status, joined_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const m of d.members) {
        insMember.run(
          m.id,
          m.member_code,
          m.identity_number,
          m.full_name,
          m.member_type,
          m.class_name,
          m.gender,
          m.phone,
          m.email,
          m.address,
          m.photo_url,
          m.status,
          m.joined_at
        );
      }

      const insLoan = db.prepare(
        `INSERT INTO loans
         (loan_code, member_id, book_id, staff_name, quantity, borrow_date, due_date, return_date, status, fine_amount, fine_paid, renewal_count, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const l of d.loans) {
        insLoan.run(
          l.loan_code,
          l.member_id,
          l.book_id,
          l.staff_name,
          l.quantity,
          l.borrow_date,
          l.due_date,
          l.return_date ?? null,
          l.status,
          l.fine_amount,
          l.fine_paid ? 1 : 0,
          l.renewal_count,
          l.notes
        );
      }

      // Recalculate stock_available accurately for all books
      db.exec(`
        UPDATE books
        SET stock_available = MAX(
          0,
          stock_total - COALESCE((SELECT SUM(quantity) FROM loans WHERE loans.book_id = books.id AND loans.status = 'dipinjam'), 0)
        );
      `);

      if (d.settings) {
        const current = getSettingsRow();
        const s = d.settings;
        db.prepare(
          `UPDATE settings SET
             school_name = ?, school_npsn = ?, school_address = ?, school_phone = ?,
             school_email = ?, school_website = ?, headmaster_name = ?, librarian_name = ?,
             academic_year = ?, logo_url = ?, accent_color = ?, theme_mode = ?,
             student_max_books = ?, student_loan_days = ?, teacher_max_books = ?, teacher_loan_days = ?,
             fine_per_day = ?, max_renewals = ?, card_note = ?, updated_at = datetime('now')
           WHERE id = 1`
        ).run(
          String(s.school_name ?? current.school_name),
          String(s.school_npsn ?? current.school_npsn),
          String(s.school_address ?? current.school_address),
          String(s.school_phone ?? current.school_phone),
          String(s.school_email ?? current.school_email),
          String(s.school_website ?? current.school_website),
          String(s.headmaster_name ?? current.headmaster_name),
          String(s.librarian_name ?? current.librarian_name),
          String(s.academic_year ?? current.academic_year),
          String(s.logo_url ?? current.logo_url),
          String(s.accent_color ?? current.accent_color),
          String(s.theme_mode ?? current.theme_mode),
          Number(s.student_max_books ?? current.student_max_books),
          Number(s.student_loan_days ?? current.student_loan_days),
          Number(s.teacher_max_books ?? current.teacher_max_books),
          Number(s.teacher_loan_days ?? current.teacher_loan_days),
          Number(s.fine_per_day ?? current.fine_per_day),
          Number(s.max_renewals ?? current.max_renewals),
          String(s.card_note ?? current.card_note)
        );
      }
    });

    res.json({
      ok: true,
      restored: {
        categories: d.categories.length,
        classes: d.classes.length,
        books: d.books.length,
        members: d.members.length,
        loans: d.loans.length,
      },
    });
  } catch (err) {
    console.error('Backup restore failed:', err);
    res.status(400).json({ error: 'Gagal memulihkan data backup. Pastikan referensi ID buku/anggota konsisten.' });
  }
});
