import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'pustaka.db');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      school_name TEXT NOT NULL DEFAULT 'SMP Negeri 1 Harapan',
      school_npsn TEXT NOT NULL DEFAULT '20208412',
      school_address TEXT NOT NULL DEFAULT 'Jl. Pendidikan Raya No. 24, Kec. Cendekia, Kab. Sumedang 45372',
      school_phone TEXT NOT NULL DEFAULT '(0261) 204-812',
      school_email TEXT NOT NULL DEFAULT 'perpustakaan@smpn1harapan.sch.id',
      school_website TEXT NOT NULL DEFAULT 'https://smpn1harapan.sch.id',
      headmaster_name TEXT NOT NULL DEFAULT 'Drs. Hendra Wijaya, M.Pd.',
      librarian_name TEXT NOT NULL DEFAULT 'Siti Rahmawati, S.I.Pust.',
      academic_year TEXT NOT NULL DEFAULT '2026/2027',
      logo_url TEXT NOT NULL DEFAULT '/src/assets/images/school_emblem_default_1796652378644.jpg',
      accent_color TEXT NOT NULL DEFAULT '#1D4ED8',
      theme_mode TEXT NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light', 'dark')),
      student_max_books INTEGER NOT NULL DEFAULT 3,
      student_loan_days INTEGER NOT NULL DEFAULT 7,
      teacher_max_books INTEGER NOT NULL DEFAULT 6,
      teacher_loan_days INTEGER NOT NULL DEFAULT 14,
      fine_per_day INTEGER NOT NULL DEFAULT 1000,
      max_renewals INTEGER NOT NULL DEFAULT 1,
      card_note TEXT NOT NULL DEFAULT 'Kartu ini bersifat pribadi dan wajib dibawa saat meminjam atau mengembalikan koleksi buku perpustakaan.',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'petugas' CHECK (role IN ('admin', 'petugas')),
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      shelf_prefix TEXT NOT NULL DEFAULT 'A',
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      member_type TEXT NOT NULL DEFAULT 'siswa' CHECK (member_type IN ('siswa', 'guru')),
      academic_year TEXT NOT NULL DEFAULT '2026/2027',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      isbn TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      author TEXT NOT NULL,
      publisher TEXT NOT NULL DEFAULT '',
      publish_year INTEGER NOT NULL DEFAULT 2024,
      pages INTEGER NOT NULL DEFAULT 0,
      shelf_location TEXT NOT NULL DEFAULT '',
      stock_total INTEGER NOT NULL DEFAULT 1 CHECK (stock_total >= 0),
      stock_available INTEGER NOT NULL DEFAULT 1 CHECK (stock_available >= 0 AND stock_available <= stock_total),
      cover_url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_code TEXT NOT NULL UNIQUE,
      identity_number TEXT NOT NULL DEFAULT '',
      full_name TEXT NOT NULL,
      member_type TEXT NOT NULL CHECK (member_type IN ('siswa', 'guru')),
      class_name TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT 'L' CHECK (gender IN ('L', 'P')),
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      photo_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'nonaktif')),
      joined_at TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      loan_code TEXT NOT NULL UNIQUE,
      member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
      staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
      staff_name TEXT NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
      borrow_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      return_date TEXT,
      status TEXT NOT NULL DEFAULT 'dipinjam' CHECK (status IN ('dipinjam', 'dikembalikan', 'hilang')),
      fine_amount INTEGER NOT NULL DEFAULT 0 CHECK (fine_amount >= 0),
      fine_paid INTEGER NOT NULL DEFAULT 0 CHECK (fine_paid IN (0, 1)),
      renewal_count INTEGER NOT NULL DEFAULT 0 CHECK (renewal_count >= 0),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_books_category ON books(category_id);
    CREATE INDEX IF NOT EXISTS idx_books_title ON books(title);
    CREATE INDEX IF NOT EXISTS idx_members_type ON members(member_type);
    CREATE INDEX IF NOT EXISTS idx_loans_member ON loans(member_id);
    CREATE INDEX IF NOT EXISTS idx_loans_book ON loans(book_id);
    CREATE INDEX IF NOT EXISTS idx_loans_status ON loans(status);
    CREATE INDEX IF NOT EXISTS idx_loans_due_date ON loans(due_date);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
  `);

  // Ensure default singleton settings row exists
  db.prepare(`INSERT OR IGNORE INTO settings (id) VALUES (1)`).run();

  // Seed initial sample school data once (guarded by sentinel key in meta table)
  const seeded = db.prepare(`SELECT value FROM meta WHERE key = 'seeded'`).get() as { value: string } | undefined;
  if (!seeded) {
    seedInitialData();
  }
}

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function isoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function seedInitialData(): void {
  withTransaction(() => {
    const insertCat = db.prepare(
      `INSERT OR IGNORE INTO categories (code, name, shelf_prefix, description) VALUES (?, ?, ?, ?)`
    );
    const categories = [
      ['FIK', 'Fiksi & Sastra', 'A', 'Novel remaja, cerpen, puisi, dan karya sastra Indonesia maupun dunia.'],
      ['MAT', 'Matematika', 'B', 'Buku teks, latihan olimpiade, dan pengayaan aljabar serta geometri.'],
      ['IPA', 'IPA & Biologi', 'C', 'Ilmu pengetahuan alam, biologi, fisika, kimia, dan eksperimen sains.'],
      ['IPS', 'Sejarah & IPS', 'D', 'Sejarah Nusantara, geografi, ekonomi, sosiologi, dan kewarganegaraan.'],
      ['INF', 'Informatika & TIK', 'E', 'Pemrograman dasar, literasi digital, logika komputasi, dan jaringan.'],
      ['BHS', 'Bahasa & Kamus', 'F', 'Bahasa Indonesia, Bahasa Inggris, Bahasa Daerah, dan kamus istilah.'],
      ['AGM', 'Pendidikan Agama', 'G', 'Buku pendidikan agama, budi pekerti, dan sejarah peradaban.'],
      ['REF', 'Referensi & Ensiklopedia', 'H', 'Ensiklopedia bergambar, atlas dunia, dan buku panduan belajar.'],
    ];
    for (const c of categories) insertCat.run(...c);

    const catMap = new Map<string, number>();
    const catRows = db.prepare(`SELECT id, code FROM categories`).all() as Array<{ id: number; code: string }>;
    for (const r of catRows) catMap.set(r.code, r.id);

    const insertClass = db.prepare(
      `INSERT OR IGNORE INTO classes (name, member_type, academic_year) VALUES (?, ?, '2026/2027')`
    );
    const classList: Array<[string, string]> = [
      ['VII-A', 'siswa'],
      ['VII-B', 'siswa'],
      ['VII-C', 'siswa'],
      ['VIII-A', 'siswa'],
      ['VIII-B', 'siswa'],
      ['VIII-C', 'siswa'],
      ['IX-A', 'siswa'],
      ['IX-B', 'siswa'],
      ['Dewan Guru', 'guru'],
      ['Staf & Tata Usaha', 'guru'],
    ];
    for (const cl of classList) insertClass.run(...cl);

    const insertBook = db.prepare(`
      INSERT OR IGNORE INTO books
      (code, isbn, title, category_id, author, publisher, publish_year, pages, shelf_location, stock_total, stock_available, cover_url, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const books = [
      [
        'BK-FIK-001',
        '978-979-3062-79-2',
        'Laskar Pelangi',
        catMap.get('FIK')!,
        'Andrea Hirata',
        'Bentang Pustaka',
        2019,
        529,
        'Rak A-01',
        8,
        8,
        '/src/assets/images/cover_sastra_nusantara_1796652380305.jpg',
        'Kisah inspiratif sepuluh anak Belitung dalam memperjuangkan hak pendidikan di sekolah sederhana.',
      ],
      [
        'BK-MAT-001',
        '978-602-244-514-2',
        'Matematika SMP/MTs Kelas VIII Kurikulum Merdeka',
        catMap.get('MAT')!,
        'Tim Gakko Tosho & Kemendikbud',
        'Kemendikbudristek',
        2023,
        296,
        'Rak B-02',
        18,
        18,
        '/src/assets/images/cover_matematika_modern_1796652380877.jpg',
        'Buku teks resmi membahas sistem persamaan linear, fungsi, geometri ruang, dan peluang.',
      ],
      [
        'BK-IPA-001',
        '978-602-427-918-9',
        'Ilmu Pengetahuan Alam: Ekosistem & Biologi Sel',
        catMap.get('IPA')!,
        'Victoriani Inabuy, dkk.',
        'Kemendikbudristek',
        2023,
        248,
        'Rak C-01',
        14,
        14,
        '/src/assets/images/cover_sains_biologi_1796652382626.jpg',
        'Pengantar biologi sel, keanekaragaman hayati Indonesia, dan interaksi ekosistem tropis.',
      ],
      [
        'BK-IPS-001',
        '978-602-481-312-4',
        'Jejak Maritim Nusantara: Dari Sriwijaya hingga Phinisi',
        catMap.get('IPS')!,
        'Prof. Susanto Zuhdi',
        'Balai Pustaka',
        2021,
        342,
        'Rak D-03',
        6,
        6,
        '/src/assets/images/cover_sejarah_maritim_1796652384609.jpg',
        'Sejarah perdagangan laut, jalur rempah, dan kebudayaan bahari kepulauan Indonesia.',
      ],
      [
        'BK-INF-001',
        '978-602-244-682-8',
        'Informatika & Berpikir Komputasional untuk SMP',
        catMap.get('INF')!,
        'Maresha Caroline Wijanto, dkk.',
        'Kemendikbudristek',
        2024,
        274,
        'Rak E-01',
        12,
        12,
        '/src/assets/images/cover_informatika_kode_1796652383966.jpg',
        'Panduan algoritma dasar, analisis data, keamanan digital, dan pemrograman visual.',
      ],
      [
        'BK-FIK-002',
        '978-979-22-4861-6',
        'Negeri 5 Menara',
        catMap.get('FIK')!,
        'Ahmad Fuadi',
        'Gramedia Pustaka Utama',
        2020,
        423,
        'Rak A-02',
        7,
        7,
        '',
        'Perjalanan enam sahabat dari berbagai daerah menuntut ilmu dengan semangat man jadda wajada.',
      ],
      [
        'BK-FIK-003',
        '978-602-03-3295-6',
        'Hujan',
        catMap.get('FIK')!,
        'Tere Liye',
        'Gramedia Pustaka Utama',
        2022,
        320,
        'Rak A-03',
        5,
        5,
        '',
        'Novel fiksi ilmiah remaja tentang persahabatan, ketangguhan, dan ingatan di masa depan.',
      ],
      [
        'BK-MAT-002',
        '978-623-266-102-8',
        'Strategi Sukses Olimpiade Matematika SMP',
        catMap.get('MAT')!,
        'Dr. Agus Suharjana',
        'Erlangga',
        2022,
        264,
        'Rak B-05',
        5,
        5,
        '',
        'Kumpulan soal kombinatorika, teori bilangan, dan geometri beserta pembahasan bertahap.',
      ],
      [
        'BK-IPA-002',
        '978-602-434-712-3',
        'Eksperimen Fisika Sederhana di Sekolah',
        catMap.get('IPA')!,
        'Yohanes Surya',
        'Kandel Edukasi',
        2021,
        192,
        'Rak C-04',
        6,
        6,
        '',
        'Panduan praktikum optik, listrik statis, mekanika, dan kalor dengan alat sehari-hari.',
      ],
      [
        'BK-BHS-001',
        '978-979-069-260-2',
        'Kamus Besar Bahasa Indonesia Edisi V (Pelajar)',
        catMap.get('BHS')!,
        'Badan Pengembangan Bahasa',
        'Balai Pustaka',
        2020,
        1120,
        'Rak F-01',
        10,
        10,
        '',
        'Referensi resmi kosakata baku, ejaan yang disempurnakan, dan contoh penggunaan kalimat.',
      ],
      [
        'BK-AGM-001',
        '978-602-244-436-7',
        'Pendidikan Agama & Budi Pekerti Kelas IX',
        catMap.get('AGM')!,
        'Iis Suryatini & Hasyim Asyari',
        'Kemendikbudristek',
        2023,
        280,
        'Rak G-02',
        15,
        15,
        '',
        'Pembelajaran akhlak mulia, toleransi, dan sejarah peradaban untuk peserta didik.',
      ],
      [
        'BK-REF-001',
        '978-602-04-9811-9',
        'Atlas Indonesia & Dunia Edisi Terbaru 38 Provinsi',
        catMap.get('REF')!,
        'Tim Kartografi Nusantara',
        'Elex Media Komputindo',
        2024,
        144,
        'Rak H-01',
        9,
        9,
        '',
        'Peta tematik lengkap 38 provinsi Indonesia, bentang alam, serta profil negara dunia.',
      ],
    ];
    for (const b of books) insertBook.run(...b);

    const insertMember = db.prepare(`
      INSERT OR IGNORE INTO members
      (member_code, identity_number, full_name, member_type, class_name, gender, phone, email, address, status, joined_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?)
    `);

    const members = [
      ['AGT-S001', '242507001', 'Nadia Putri Maharani', 'siswa', 'VIII-A', 'P', '0812-2341-8801', 'nadia.putri@siswa.sch.id', 'Jl. Melati No. 12, Sumedang', isoDateOffset(-210)],
      ['AGT-S002', '242507014', 'Raka Pratama Wijaya', 'siswa', 'VIII-A', 'L', '0813-9021-4410', 'raka.pratama@siswa.sch.id', 'Dusun Sukamaju RT 02/04', isoDateOffset(-205)],
      ['AGT-S003', '242507029', 'Aulia Zahra Ramadhani', 'siswa', 'VIII-B', 'P', '0857-2201-9914', 'aulia.zahra@siswa.sch.id', 'Jl. Raya Darmaraja No. 45', isoDateOffset(-198)],
      ['AGT-S004', '252607008', 'Fajar Nugraha Santoso', 'siswa', 'VII-A', 'L', '0821-1455-7720', 'fajar.nugraha@siswa.sch.id', 'Perum Griya Asri Blok C-4', isoDateOffset(-120)],
      ['AGT-S005', '252607032', 'Kirana Dewi Lestari', 'siswa', 'VII-B', 'P', '0852-9918-3021', 'kirana.dewi@siswa.sch.id', 'Jl. Cempaka Putih No. 9', isoDateOffset(-118)],
      ['AGT-S006', '232407019', 'Dimas Aditya Kusuma', 'siswa', 'IX-A', 'L', '0819-7721-5400', 'dimas.aditya@siswa.sch.id', 'Kp. Babakan Jaya RT 01/03', isoDateOffset(-340)],
      ['AGT-S007', '232407044', 'Salma Khairunnisa', 'siswa', 'IX-B', 'P', '0878-3320-1189', 'salma.k@siswa.sch.id', 'Jl. Pahlawan No. 78', isoDateOffset(-338)],
      ['AGT-G001', '198405122010012014', 'Dra. Ratna Kusumawati', 'guru', 'Dewan Guru', 'P', '0812-8800-3142', 'ratna.k@smpn1harapan.sch.id', 'Jl. Anggrek Raya No. 3', isoDateOffset(-520)],
      ['AGT-G002', '198911242015031006', 'Budi Santoso, S.Pd., Gr.', 'guru', 'Dewan Guru', 'L', '0813-4421-0098', 'budi.santoso@smpn1harapan.sch.id', 'Perum Bukit Indah Blok B-11', isoDateOffset(-490)],
      ['AGT-G003', '199203082019022009', 'Indah Permatasari, M.Pd.', 'guru', 'Dewan Guru', 'P', '0822-6612-8874', 'indah.p@smpn1harapan.sch.id', 'Jl. Kartini No. 19', isoDateOffset(-410)],
    ];
    for (const m of members) insertMember.run(...m);

    const bookIdByCode = new Map<string, number>();
    for (const row of db.prepare(`SELECT id, code FROM books`).all() as Array<{ id: number; code: string }>) {
      bookIdByCode.set(row.code, row.id);
    }
    const memberIdByCode = new Map<string, number>();
    for (const row of db.prepare(`SELECT id, member_code FROM members`).all() as Array<{ id: number; member_code: string }>) {
      memberIdByCode.set(row.member_code, row.id);
    }

    const insertLoan = db.prepare(`
      INSERT OR IGNORE INTO loans
      (loan_code, member_id, book_id, staff_name, quantity, borrow_date, due_date, return_date, status, fine_amount, fine_paid, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const loansData: Array<[string, string, string, string, number, string, string, string | null, string, number, number, string]> = [
      // Active - overdue loans (to populate Rekap Keterlambatan realistically)
      ['PJM-2026-0001', 'AGT-S002', 'BK-FIK-001', 'Siti Rahmawati', 1, isoDateOffset(-12), isoDateOffset(-5), null, 'dipinjam', 0, 0, 'Untuk tugas resensi Bahasa Indonesia'],
      ['PJM-2026-0002', 'AGT-S006', 'BK-MAT-002', 'Siti Rahmawati', 1, isoDateOffset(-10), isoDateOffset(-3), null, 'dipinjam', 0, 0, 'Persiapan OSN Matematika'],
      ['PJM-2026-0003', 'AGT-S004', 'BK-IPS-001', 'Siti Rahmawati', 1, isoDateOffset(-8), isoDateOffset(-1), null, 'dipinjam', 0, 0, 'Referensi kliping sejarah'],
      // Active - due soon / on time
      ['PJM-2026-0004', 'AGT-S001', 'BK-IPA-001', 'Siti Rahmawati', 1, isoDateOffset(-5), isoDateOffset(2), null, 'dipinjam', 0, 0, 'Praktikum biologi sel'],
      ['PJM-2026-0005', 'AGT-S003', 'BK-INF-001', 'Siti Rahmawati', 1, isoDateOffset(-3), isoDateOffset(4), null, 'dipinjam', 0, 0, ''],
      ['PJM-2026-0006', 'AGT-G001', 'BK-REF-001', 'Siti Rahmawati', 2, isoDateOffset(-4), isoDateOffset(10), null, 'dipinjam', 0, 0, 'Media ajar kelas VIII-A & VIII-B'],
      ['PJM-2026-0007', 'AGT-G002', 'BK-MAT-001', 'Siti Rahmawati', 1, isoDateOffset(-1), isoDateOffset(13), null, 'dipinjam', 0, 0, 'Pegangan mengajar'],
      // Returned loans (for history & charts)
      ['PJM-2026-0008', 'AGT-S005', 'BK-FIK-002', 'Siti Rahmawati', 1, isoDateOffset(-18), isoDateOffset(-11), isoDateOffset(-12), 'dikembalikan', 0, 0, 'Kondisi buku sangat baik'],
      ['PJM-2026-0009', 'AGT-S007', 'BK-FIK-003', 'Siti Rahmawati', 1, isoDateOffset(-21), isoDateOffset(-14), isoDateOffset(-11), 'dikembalikan', 3000, 1, 'Terlambat 3 hari, denda lunas'],
      ['PJM-2026-0010', 'AGT-S001', 'BK-BHS-001', 'Siti Rahmawati', 1, isoDateOffset(-14), isoDateOffset(-7), isoDateOffset(-7), 'dikembalikan', 0, 0, ''],
      ['PJM-2026-0011', 'AGT-G003', 'BK-IPA-002', 'Siti Rahmawati', 1, isoDateOffset(-25), isoDateOffset(-11), isoDateOffset(-13), 'dikembalikan', 0, 0, ''],
      ['PJM-2026-0012', 'AGT-S003', 'BK-AGM-001', 'Siti Rahmawati', 1, isoDateOffset(-6), isoDateOffset(1), isoDateOffset(-1), 'dikembalikan', 0, 0, ''],
    ];

    for (const l of loansData) {
      const mId = memberIdByCode.get(l[1]);
      const bId = bookIdByCode.get(l[2]);
      if (!mId || !bId) continue;
      insertLoan.run(l[0], mId, bId, l[3], l[4], l[5], l[6], l[7], l[8], l[9], l[10], l[11]);
      if (l[8] === 'dipinjam') {
        db.prepare(`UPDATE books SET stock_available = MAX(0, stock_available - ?) WHERE id = ?`).run(l[4], bId);
      }
    }

    db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded', '1')`).run();
  });
}
