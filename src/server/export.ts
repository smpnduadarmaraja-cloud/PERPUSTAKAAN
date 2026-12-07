import ExcelJS from 'exceljs';
import { db } from './db.ts';
import { diffDays, sanitizeSpreadsheetCell, todayIso } from './validation.ts';

function sqlEscape(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '0';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  return `'${String(val).replace(/'/g, "''")}'`;
}

export async function buildExcelWorkbook(
  reportType: 'books' | 'members' | 'loans' | 'overdue' | 'all',
  filters?: { dateFrom?: string; dateTo?: string; categoryId?: number }
): Promise<Buffer> {
  const settings = db.prepare(`SELECT * FROM settings WHERE id = 1`).get() as Record<string, any>;
  const accentHex = String(settings?.accent_color || '#1D4ED8').replace('#', '').toUpperCase();
  const finePerDay = Number(settings?.fine_per_day ?? 1000);
  const today = todayIso();

  const workbook = new ExcelJS.Workbook();
  workbook.creator = String(settings?.school_name || 'PustakaKu');
  workbook.created = new Date();

  const styleSheetHeader = (sheet: ExcelJS.Worksheet, title: string, colCount: number) => {
    sheet.mergeCells(1, 1, 1, colCount);
    const titleCell = sheet.getCell(1, 1);
    titleCell.value = sanitizeSpreadsheetCell(`${settings?.school_name || 'Perpustakaan Sekolah'} — ${title}`);
    titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
    sheet.getRow(1).height = 26;

    sheet.mergeCells(2, 1, 2, colCount);
    const subCell = sheet.getCell(2, 1);
    subCell.value = sanitizeSpreadsheetCell(
      `Tahun Pelajaran ${settings?.academic_year || '-'} · Dicetak pada ${today}${
        settings?.school_npsn ? ` · NPSN ${settings.school_npsn}` : ''
      }`
    );
    subCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF475569' } };
    sheet.getRow(2).height = 18;
    sheet.getRow(3).height = 8;
  };

  const styleTableHeader = (row: ExcelJS.Row) => {
    row.height = 24;
    row.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: `FF${accentHex.length === 6 ? accentHex : '1D4ED8'}` },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });
  };

  const styleDataRow = (row: ExcelJS.Row, index: number) => {
    row.height = 20;
    const isEven = index % 2 === 1;
    row.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      if (isEven) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      cell.border = {
        bottom: { style: 'hair', color: { argb: 'FFCBD5E1' } },
        left: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        right: { style: 'hair', color: { argb: 'FFE2E8F0' } },
      };
    });
  };

  if (reportType === 'books' || reportType === 'all') {
    const sheet = workbook.addWorksheet('Koleksi Buku');
    const headers = [
      'No',
      'Kode Buku',
      'ISBN',
      'Judul Buku',
      'Kategori',
      'Pengarang',
      'Penerbit',
      'Tahun',
      'Lokasi Rak',
      'Stok Total',
      'Tersedia',
      'Dipinjam',
    ];
    styleSheetHeader(sheet, 'Laporan Koleksi Buku', headers.length);
    const headerRow = sheet.addRow(headers);
    styleTableHeader(headerRow);

    const params: any[] = [];
    let sql = `
      SELECT b.*, c.name AS category_name
      FROM books b
      JOIN categories c ON c.id = b.category_id
    `;
    if (filters?.categoryId) {
      sql += ` WHERE b.category_id = ?`;
      params.push(filters.categoryId);
    }
    sql += ` ORDER BY b.code ASC`;
    const rows = db.prepare(sql).all(...params) as Array<Record<string, any>>;

    rows.forEach((b, i) => {
      const r = sheet.addRow([
        i + 1,
        sanitizeSpreadsheetCell(b.code),
        sanitizeSpreadsheetCell(b.isbn || '-'),
        sanitizeSpreadsheetCell(b.title),
        sanitizeSpreadsheetCell(b.category_name),
        sanitizeSpreadsheetCell(b.author),
        sanitizeSpreadsheetCell(b.publisher || '-'),
        Number(b.publish_year),
        sanitizeSpreadsheetCell(b.shelf_location || '-'),
        Number(b.stock_total),
        Number(b.stock_available),
        Math.max(0, Number(b.stock_total) - Number(b.stock_available)),
      ]);
      styleDataRow(r, i);
    });

    sheet.columns = [
      { width: 5 },
      { width: 14 },
      { width: 18 },
      { width: 38 },
      { width: 22 },
      { width: 24 },
      { width: 22 },
      { width: 8 },
      { width: 12 },
      { width: 11 },
      { width: 11 },
      { width: 11 },
    ];
    sheet.autoFilter = { from: 'A4', to: 'L4' };
  }

  if (reportType === 'members' || reportType === 'all') {
    const sheet = workbook.addWorksheet('Data Anggota');
    const headers = [
      'No',
      'Kode Anggota',
      'NIS / NIP',
      'Nama Lengkap',
      'Jenis',
      'Kelas / Unit',
      'L/P',
      'No. Telepon',
      'Email',
      'Status',
      'Tanggal Bergabung',
    ];
    styleSheetHeader(sheet, 'Laporan Data Anggota', headers.length);
    const headerRow = sheet.addRow(headers);
    styleTableHeader(headerRow);

    const rows = db
      .prepare(`SELECT * FROM members ORDER BY member_type ASC, class_name ASC, full_name ASC`)
      .all() as Array<Record<string, any>>;

    rows.forEach((m, i) => {
      const r = sheet.addRow([
        i + 1,
        sanitizeSpreadsheetCell(m.member_code),
        sanitizeSpreadsheetCell(m.identity_number || '-'),
        sanitizeSpreadsheetCell(m.full_name),
        m.member_type === 'guru' ? 'Guru / Staf' : 'Siswa',
        sanitizeSpreadsheetCell(m.class_name || '-'),
        sanitizeSpreadsheetCell(m.gender),
        sanitizeSpreadsheetCell(m.phone || '-'),
        sanitizeSpreadsheetCell(m.email || '-'),
        m.status === 'aktif' ? 'Aktif' : 'Nonaktif',
        sanitizeSpreadsheetCell(m.joined_at),
      ]);
      styleDataRow(r, i);
    });

    sheet.columns = [
      { width: 5 },
      { width: 14 },
      { width: 20 },
      { width: 28 },
      { width: 12 },
      { width: 16 },
      { width: 6 },
      { width: 16 },
      { width: 26 },
      { width: 10 },
      { width: 16 },
    ];
    sheet.autoFilter = { from: 'A4', to: 'K4' };
  }

  if (reportType === 'loans' || reportType === 'overdue' || reportType === 'all') {
    const addLoanSheet = (onlyOverdue: boolean) => {
      const sheet = workbook.addWorksheet(onlyOverdue ? 'Rekap Keterlambatan' : 'Transaksi Sirkulasi');
      const headers = [
        'No',
        'Kode Transaksi',
        'Kode Anggota',
        'Nama Anggota',
        'Kelas / Unit',
        'Kode Buku',
        'Judul Buku',
        'Jml',
        'Tgl Pinjam',
        'Batas Kembali',
        'Tgl Kembali',
        'Status',
        'Terlambat (Hari)',
        'Denda (Rp)',
        'Status Denda',
        'Petugas',
      ];
      styleSheetHeader(
        sheet,
        onlyOverdue ? 'Rekap Keterlambatan Pengembalian' : 'Laporan Transaksi Peminjaman & Pengembalian',
        headers.length
      );
      const headerRow = sheet.addRow(headers);
      styleTableHeader(headerRow);

      const where: string[] = [];
      const params: any[] = [];
      if (onlyOverdue) {
        where.push(`( (l.status = 'dipinjam' AND l.due_date < ?) OR (l.status = 'dikembalikan' AND l.return_date > l.due_date) OR l.fine_amount > 0 )`);
        params.push(today);
      }
      if (filters?.dateFrom) {
        where.push(`l.borrow_date >= ?`);
        params.push(filters.dateFrom);
      }
      if (filters?.dateTo) {
        where.push(`l.borrow_date <= ?`);
        params.push(filters.dateTo);
      }

      const sql = `
        SELECT l.*, m.member_code, m.full_name AS member_name, m.class_name AS member_class,
               b.code AS book_code, b.title AS book_title
        FROM loans l
        JOIN members m ON m.id = l.member_id
        JOIN books b ON b.id = l.book_id
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY l.borrow_date DESC, l.id DESC
      `;
      const rows = db.prepare(sql).all(...params) as Array<Record<string, any>>;

      rows.forEach((l, i) => {
        const refDate = l.status === 'dipinjam' ? today : l.return_date || today;
        const daysLate = Math.max(0, diffDays(l.due_date, refDate));
        const fine = l.status === 'dipinjam' ? daysLate * finePerDay * Number(l.quantity) : Number(l.fine_amount);
        const statusLabel =
          l.status === 'dipinjam'
            ? daysLate > 0
              ? 'Terlambat'
              : 'Dipinjam'
            : l.status === 'dikembalikan'
              ? 'Dikembalikan'
              : 'Hilang';

        const r = sheet.addRow([
          i + 1,
          sanitizeSpreadsheetCell(l.loan_code),
          sanitizeSpreadsheetCell(l.member_code),
          sanitizeSpreadsheetCell(l.member_name),
          sanitizeSpreadsheetCell(l.member_class || '-'),
          sanitizeSpreadsheetCell(l.book_code),
          sanitizeSpreadsheetCell(l.book_title),
          Number(l.quantity),
          sanitizeSpreadsheetCell(l.borrow_date),
          sanitizeSpreadsheetCell(l.due_date),
          sanitizeSpreadsheetCell(l.return_date || '-'),
          statusLabel,
          daysLate,
          fine,
          fine > 0 ? (l.fine_paid ? 'Lunas' : 'Belum Bayar') : '-',
          sanitizeSpreadsheetCell(l.staff_name || '-'),
        ]);
        styleDataRow(r, i);
        r.getCell(14).numFmt = '#,##0';
      });

      sheet.columns = [
        { width: 5 },
        { width: 17 },
        { width: 13 },
        { width: 24 },
        { width: 14 },
        { width: 13 },
        { width: 32 },
        { width: 6 },
        { width: 12 },
        { width: 13 },
        { width: 12 },
        { width: 13 },
        { width: 14 },
        { width: 13 },
        { width: 13 },
        { width: 18 },
      ];
      sheet.autoFilter = { from: 'A4', to: 'P4' };
    };

    if (reportType === 'all') {
      addLoanSheet(false);
      addLoanSheet(true);
    } else {
      addLoanSheet(reportType === 'overdue');
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function buildSupabaseSqlDump(): string {
  const settings = db.prepare(`SELECT * FROM settings WHERE id = 1`).get() as Record<string, any>;
  const categories = db.prepare(`SELECT * FROM categories ORDER BY id ASC`).all() as Array<Record<string, any>>;
  const classes = db.prepare(`SELECT * FROM classes ORDER BY id ASC`).all() as Array<Record<string, any>>;
  const books = db.prepare(`SELECT * FROM books ORDER BY id ASC`).all() as Array<Record<string, any>>;
  const members = db.prepare(`SELECT * FROM members ORDER BY id ASC`).all() as Array<Record<string, any>>;
  const loans = db.prepare(`SELECT * FROM loans ORDER BY id ASC`).all() as Array<Record<string, any>>;

  const lines: string[] = [
    `-- PustakaKu Backup SQL (Kompatibel PostgreSQL / Supabase)`,
    `-- Dibuat pada: ${new Date().toISOString()}`,
    `-- Catatan: Jalankan supabase/schema.sql terlebih dahulu sebelum mengimpor data ini.`,
    ``,
    `BEGIN;`,
    `ALTER TABLE public.loans DISABLE TRIGGER trg_sync_book_stock;`,
    ``,
  ];

  if (settings) {
    lines.push(
      `INSERT INTO public.settings (id, school_name, school_npsn, school_address, school_phone, school_email, school_website, headmaster_name, librarian_name, academic_year, logo_url, accent_color, theme_mode, student_max_books, student_loan_days, teacher_max_books, teacher_loan_days, fine_per_day, max_renewals, card_note) VALUES (1, ${sqlEscape(
        settings.school_name
      )}, ${sqlEscape(settings.school_npsn)}, ${sqlEscape(settings.school_address)}, ${sqlEscape(
        settings.school_phone
      )}, ${sqlEscape(settings.school_email)}, ${sqlEscape(settings.school_website)}, ${sqlEscape(
        settings.headmaster_name
      )}, ${sqlEscape(settings.librarian_name)}, ${sqlEscape(settings.academic_year)}, ${sqlEscape(
        settings.logo_url
      )}, ${sqlEscape(settings.accent_color)}, ${sqlEscape(settings.theme_mode)}, ${sqlEscape(
        settings.student_max_books
      )}, ${sqlEscape(settings.student_loan_days)}, ${sqlEscape(settings.teacher_max_books)}, ${sqlEscape(
        settings.teacher_loan_days
      )}, ${sqlEscape(settings.fine_per_day)}, ${sqlEscape(settings.max_renewals)}, ${sqlEscape(
        settings.card_note
      )}) ON CONFLICT (id) DO UPDATE SET school_name = EXCLUDED.school_name, academic_year = EXCLUDED.academic_year, accent_color = EXCLUDED.accent_color;`
    );
    lines.push('');
  }

  for (const c of categories) {
    lines.push(
      `INSERT INTO public.categories (id, code, name, shelf_prefix, description) VALUES (${sqlEscape(
        c.id
      )}, ${sqlEscape(c.code)}, ${sqlEscape(c.name)}, ${sqlEscape(c.shelf_prefix)}, ${sqlEscape(
        c.description
      )}) ON CONFLICT (code) DO NOTHING;`
    );
  }
  lines.push('');

  for (const cl of classes) {
    lines.push(
      `INSERT INTO public.classes (id, name, member_type, academic_year) VALUES (${sqlEscape(
        cl.id
      )}, ${sqlEscape(cl.name)}, ${sqlEscape(cl.member_type)}, ${sqlEscape(
        cl.academic_year
      )}) ON CONFLICT (name) DO NOTHING;`
    );
  }
  lines.push('');

  for (const b of books) {
    lines.push(
      `INSERT INTO public.books (id, code, isbn, title, category_id, author, publisher, publish_year, pages, shelf_location, stock_total, stock_available, cover_url, description) VALUES (${sqlEscape(
        b.id
      )}, ${sqlEscape(b.code)}, ${sqlEscape(b.isbn)}, ${sqlEscape(b.title)}, ${sqlEscape(
        b.category_id
      )}, ${sqlEscape(b.author)}, ${sqlEscape(b.publisher)}, ${sqlEscape(b.publish_year)}, ${sqlEscape(
        b.pages
      )}, ${sqlEscape(b.shelf_location)}, ${sqlEscape(b.stock_total)}, ${sqlEscape(
        b.stock_available
      )}, ${sqlEscape(b.cover_url)}, ${sqlEscape(b.description)}) ON CONFLICT (code) DO NOTHING;`
    );
  }
  lines.push('');

  for (const m of members) {
    lines.push(
      `INSERT INTO public.members (id, member_code, identity_number, full_name, member_type, class_name, gender, phone, email, address, photo_url, status, joined_at) VALUES (${sqlEscape(
        m.id
      )}, ${sqlEscape(m.member_code)}, ${sqlEscape(m.identity_number)}, ${sqlEscape(
        m.full_name
      )}, ${sqlEscape(m.member_type)}, ${sqlEscape(m.class_name)}, ${sqlEscape(m.gender)}, ${sqlEscape(
        m.phone
      )}, ${sqlEscape(m.email)}, ${sqlEscape(m.address)}, ${sqlEscape(m.photo_url)}, ${sqlEscape(
        m.status
      )}, ${sqlEscape(m.joined_at)}) ON CONFLICT (member_code) DO NOTHING;`
    );
  }
  lines.push('');

  for (const l of loans) {
    lines.push(
      `INSERT INTO public.loans (id, loan_code, member_id, book_id, staff_name, quantity, borrow_date, due_date, return_date, status, fine_amount, fine_paid, renewal_count, notes) VALUES (${sqlEscape(
        l.id
      )}, ${sqlEscape(l.loan_code)}, ${sqlEscape(l.member_id)}, ${sqlEscape(l.book_id)}, ${sqlEscape(
        l.staff_name
      )}, ${sqlEscape(l.quantity)}, ${sqlEscape(l.borrow_date)}, ${sqlEscape(l.due_date)}, ${sqlEscape(
        l.return_date
      )}, ${sqlEscape(l.status)}, ${sqlEscape(l.fine_amount)}, ${sqlEscape(
        Boolean(l.fine_paid)
      )}, ${sqlEscape(l.renewal_count)}, ${sqlEscape(l.notes)}) ON CONFLICT (loan_code) DO NOTHING;`
    );
  }

  lines.push(
    ``,
    `SELECT setval(pg_get_serial_sequence('public.categories','id'), COALESCE((SELECT MAX(id) FROM public.categories), 1));`,
    `SELECT setval(pg_get_serial_sequence('public.classes','id'), COALESCE((SELECT MAX(id) FROM public.classes), 1));`,
    `SELECT setval(pg_get_serial_sequence('public.books','id'), COALESCE((SELECT MAX(id) FROM public.books), 1));`,
    `SELECT setval(pg_get_serial_sequence('public.members','id'), COALESCE((SELECT MAX(id) FROM public.members), 1));`,
    `SELECT setval(pg_get_serial_sequence('public.loans','id'), COALESCE((SELECT MAX(id) FROM public.loans), 1));`,
    `ALTER TABLE public.loans ENABLE TRIGGER trg_sync_book_stock;`,
    `COMMIT;`
  );

  return lines.join('\n');
}
