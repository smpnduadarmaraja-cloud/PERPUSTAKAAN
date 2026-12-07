import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiDownload, apiRequest } from '../lib/api';
import { formatDateId, formatNumber, formatRupiah } from '../lib/format';
import { exportBooksPdf, exportLoansPdf, exportMembersPdf } from '../lib/pdf';
import type { Book, Category, Loan, Member, SchoolSettings } from '../types';
import { inputClass, labelClass, TableSkeleton } from './UiPrimitives';

interface ReportsPageProps {
  settings: SchoolSettings;
  categories: Category[];
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type ReportTab = 'books' | 'members' | 'loans' | 'overdue';

export function ReportsPage({ settings, categories, onNotify }: ReportsPageProps) {
  const [tab, setTab] = useState<ReportTab>('books');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);

  const [books, setBooks] = useState<Book[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const run = async () => {
      try {
        if (tab === 'books') {
          const qs = categoryId ? `?category_id=${encodeURIComponent(categoryId)}` : '';
          const rows = await apiRequest<Book[]>(`/api/books${qs}`);
          if (active) setBooks(rows);
        } else if (tab === 'members') {
          const rows = await apiRequest<Member[]>('/api/members');
          if (active) setMembers(rows);
        } else {
          const p = new URLSearchParams();
          if (tab === 'overdue') p.set('status', 'overdue_all');
          if (dateFrom) p.set('date_from', dateFrom);
          if (dateTo) p.set('date_to', dateTo);
          const rows = await apiRequest<Loan[]>(`/api/loans?${p.toString()}`);
          if (active) setLoans(rows);
        }
      } catch (err: any) {
        if (active) onNotify('error', err?.message || 'Gagal memuat pratinjau laporan.');
      } finally {
        if (active) setLoading(false);
      }
    };
    run();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, dateFrom, dateTo, categoryId]);

  async function handlePdf() {
    setExporting('pdf');
    try {
      const rangeLabel =
        dateFrom || dateTo
          ? `Periode ${dateFrom ? formatDateId(dateFrom) : 'Awal'} s/d ${
              dateTo ? formatDateId(dateTo) : 'Sekarang'
            }`
          : '';
      if (tab === 'books') {
        await exportBooksPdf(books, settings);
      } else if (tab === 'members') {
        await exportMembersPdf(members, settings);
      } else if (tab === 'overdue') {
        await exportLoansPdf(loans, settings, {
          title: 'REKAP KETERLAMBATAN PENGEMBALIAN & DENDA',
          dateRangeLabel: rangeLabel,
          filenamePrefix: 'rekap-keterlambatan',
        });
      } else {
        await exportLoansPdf(loans, settings, {
          title: 'LAPORAN TRANSAKSI PEMINJAMAN & PENGEMBALIAN',
          dateRangeLabel: rangeLabel,
          filenamePrefix: 'laporan-transaksi',
        });
      }
      onNotify('success', 'Laporan PDF berhasil dibuat dan diunduh.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengekspor PDF.');
    } finally {
      setExporting(null);
    }
  }

  async function handleExcel(type: ReportTab | 'all') {
    setExporting(`xlsx-${type}`);
    try {
      const p = new URLSearchParams({ type });
      if (dateFrom) p.set('date_from', dateFrom);
      if (dateTo) p.set('date_to', dateTo);
      if (categoryId && (type === 'books' || type === 'all')) p.set('category_id', categoryId);
      await apiDownload(`/api/export/excel?${p.toString()}`, `laporan-${type}.xlsx`);
      onNotify('success', 'File Excel (.xlsx) berhasil diunduh.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengekspor Excel.');
    } finally {
      setExporting(null);
    }
  }

  const totalBookCopies = books.reduce((s, b) => s + b.stock_total, 0);
  const availBookCopies = books.reduce((s, b) => s + b.stock_available, 0);
  const totalFines = loans.reduce(
    (s, l) => s + (l.status === 'dipinjam' ? l.estimated_fine : l.fine_amount),
    0
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Laporan & Ekspor
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Cetak laporan resmi berkop {settings.school_name} dalam format PDF atau Excel (.xlsx).
          </p>
        </div>
        <button
          type="button"
          disabled={exporting !== null}
          onClick={() => handleExcel('all')}
          className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>
            {exporting === 'xlsx-all' ? 'Menyiapkan...' : 'Unduh Paket Lengkap Excel (4 Sheet)'}
          </span>
        </button>
      </div>

      {/* Report tabs & filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs overflow-x-auto max-w-full">
            {(
              [
                ['books', 'Koleksi Buku'],
                ['members', 'Data Anggota'],
                ['loans', 'Transaksi Sirkulasi'],
                ['overdue', 'Rekap Keterlambatan'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                  tab === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || exporting !== null}
              onClick={handlePdf}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
              <span>{exporting === 'pdf' ? 'Membuat PDF...' : 'Unduh PDF'}</span>
            </button>
            <button
              type="button"
              disabled={loading || exporting !== null}
              onClick={() => handleExcel(tab)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{exporting === `xlsx-${tab}` ? 'Mengunduh...' : 'Unduh Excel'}</span>
            </button>
          </div>
        </div>

        {tab === 'books' && (
          <div className="flex flex-wrap items-end gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="w-full sm:w-64">
              <label className={labelClass}>Filter Kategori</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={`${inputClass} h-9 text-xs`}
              >
                <option value="">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 pb-2 tabular-nums">
              Menampilkan <strong>{formatNumber(books.length)}</strong> judul ·{' '}
              <strong>{formatNumber(totalBookCopies)}</strong> eksemplar ·{' '}
              <strong>{formatNumber(availBookCopies)}</strong> tersedia
            </p>
          </div>
        )}

        {(tab === 'loans' || tab === 'overdue') && (
          <div className="flex flex-wrap items-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className={labelClass}>Dari Tanggal Pinjam</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className={`${inputClass} h-9 text-xs font-mono w-40`}
              />
            </div>
            <div>
              <label className={labelClass}>Sampai Tanggal</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className={`${inputClass} h-9 text-xs font-mono w-40`}
              />
            </div>
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="h-9 px-3 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Reset tanggal
              </button>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400 pb-2 ml-auto tabular-nums">
              {formatNumber(loans.length)} transaksi · Total denda/estimasi{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {formatRupiah(totalFines)}
              </strong>
            </p>
          </div>
        )}
      </div>

      {/* Live Preview Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={7} cols={6} />
        ) : tab === 'books' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">No</th>
                  <th className="py-2.5 px-3">Kode</th>
                  <th className="py-2.5 px-3">Judul Buku</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3">Pengarang</th>
                  <th className="py-2.5 px-3">Tahun</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3 text-right">Sedia</th>
                  <th className="py-2.5 px-4 text-right">Dipinjam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {books.map((b, i) => (
                  <tr key={b.id}>
                    <td className="py-2 px-4 font-mono text-slate-400 tabular-nums">{i + 1}</td>
                    <td className="py-2 px-3 font-mono whitespace-nowrap">{b.code}</td>
                    <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                      {b.title}
                    </td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {b.category_name}
                    </td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{b.author}</td>
                    <td className="py-2 px-3 font-mono tabular-nums">{b.publish_year}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{b.stock_total}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {b.stock_available}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums">
                      {Math.max(0, b.stock_total - b.stock_available)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === 'members' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">No</th>
                  <th className="py-2.5 px-3">Kode</th>
                  <th className="py-2.5 px-3">NIS / NIP</th>
                  <th className="py-2.5 px-3">Nama Lengkap</th>
                  <th className="py-2.5 px-3">Jenis</th>
                  <th className="py-2.5 px-3">Kelas / Unit</th>
                  <th className="py-2.5 px-3">Telepon</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m, i) => (
                  <tr key={m.id}>
                    <td className="py-2 px-4 font-mono text-slate-400 tabular-nums">{i + 1}</td>
                    <td className="py-2 px-3 font-mono whitespace-nowrap">{m.member_code}</td>
                    <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                      {m.identity_number || '—'}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                      {m.full_name}
                    </td>
                    <td className="py-2 px-3">{m.member_type === 'guru' ? 'Guru' : 'Siswa'}</td>
                    <td className="py-2 px-3">{m.class_name || '—'}</td>
                    <td className="py-2 px-3 font-mono text-slate-500">{m.phone || '—'}</td>
                    <td className="py-2 px-4">{m.status === 'aktif' ? 'Aktif' : 'Nonaktif'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">No</th>
                  <th className="py-2.5 px-3">Kode</th>
                  <th className="py-2.5 px-3">Anggota</th>
                  <th className="py-2.5 px-3">Judul Buku</th>
                  <th className="py-2.5 px-3">Pinjam</th>
                  <th className="py-2.5 px-3">Batas</th>
                  <th className="py-2.5 px-3">Kembali</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Denda</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loans.map((l, i) => {
                  const fine = l.status === 'dipinjam' ? l.estimated_fine : l.fine_amount;
                  return (
                    <tr key={l.id}>
                      <td className="py-2 px-4 font-mono text-slate-400 tabular-nums">{i + 1}</td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap">{l.loan_code}</td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {l.member_name} <span className="text-slate-400">· {l.member_class}</span>
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                        {l.book_title}
                      </td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap tabular-nums">
                        {formatDateId(l.borrow_date)}
                      </td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap tabular-nums">
                        {formatDateId(l.due_date)}
                      </td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap tabular-nums">
                        {l.return_date ? formatDateId(l.return_date) : '—'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {l.status === 'dikembalikan'
                          ? 'Dikembalikan'
                          : l.status === 'hilang'
                            ? 'Hilang'
                            : l.is_overdue
                              ? `Telat ${l.days_late} hr`
                              : 'Dipinjam'}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {fine > 0 ? formatRupiah(fine) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
