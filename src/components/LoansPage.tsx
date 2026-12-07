import {
  CalendarPlus,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../lib/api';
import {
  addDaysToIso,
  formatDateId,
  formatNumber,
  formatRupiah,
  todayLocalIso,
} from '../lib/format';
import { exportLoansPdf } from '../lib/pdf';
import type { Book, Loan, Member, SchoolSettings, UserRole } from '../types';
import { BookCover } from './BookCover';
import {
  ConfirmDialog,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  TableSkeleton,
} from './UiPrimitives';

interface LoansPageProps {
  mode: 'all' | 'borrowed' | 'overdue';
  settings: SchoolSettings;
  userRole: UserRole;
  refreshSignal: number;
  onNewLoan: () => void;
  onReturnLoan: (loan: Loan) => void;
  onPrintReceipt: (loans: Loan[]) => void;
  onRefreshGlobal: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function LoansPage({
  mode,
  settings,
  userRole,
  refreshSignal,
  onNewLoan,
  onReturnLoan,
  onPrintReceipt,
  onRefreshGlobal,
  onNotify,
}: LoansPageProps) {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(
    mode === 'borrowed' ? 'dipinjam' : mode === 'overdue' ? 'overdue_all' : 'all'
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Loan | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    setStatusFilter(mode === 'borrowed' ? 'dipinjam' : mode === 'overdue' ? 'overdue_all' : 'all');
  }, [mode]);

  async function loadLoans() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);
      const rows = await apiRequest<Loan[]>(`/api/loans?${params.toString()}`);
      setLoans(rows);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memuat data transaksi.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(loadLoans, 160);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, statusFilter, dateFrom, dateTo, refreshSignal]);

  async function handleRenew(loan: Loan) {
    setBusyId(loan.id);
    try {
      await apiRequest(`/api/loans/${loan.id}/renew`, { method: 'POST', body: {} });
      onNotify('success', `Batas pengembalian "${loan.book_title}" berhasil diperpanjang.`);
      await loadLoans();
      onRefreshGlobal();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memperpanjang pinjaman.');
    } finally {
      setBusyId(null);
    }
  }

  async function handlePayFine(loan: Loan) {
    setBusyId(loan.id);
    try {
      await apiRequest(`/api/loans/${loan.id}/pay-fine`, { method: 'POST' });
      onNotify('success', `Denda transaksi ${loan.loan_code} ditandai lunas.`);
      await loadLoans();
      onRefreshGlobal();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memperbarui status denda.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await apiRequest(`/api/loans/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', `Transaksi ${deleteTarget.loan_code} dihapus & stok disesuaikan.`);
      setDeleteTarget(null);
      await loadLoans();
      onRefreshGlobal();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus transaksi.');
    } finally {
      setBusyId(null);
    }
  }

  const pageTitle =
    mode === 'borrowed'
      ? 'Buku Sedang Dipinjam'
      : mode === 'overdue'
        ? 'Rekap Keterlambatan & Denda'
        : 'Transaksi Sirkulasi';

  const pageSubtitle =
    mode === 'borrowed'
      ? 'Pantau koleksi aktif yang sedang berada di tangan siswa dan guru beserta sisa hari pengembalian.'
      : mode === 'overdue'
        ? `Tarif denda aktif: ${formatRupiah(settings.fine_per_day)} per eksemplar/hari.`
        : 'Catat peminjaman dan pengembalian buku. Stok buku diperbarui otomatis pada setiap transaksi.';

  const activeLateCount = loans.filter((l) => l.status === 'dipinjam' && l.is_overdue).length;
  const totalUnpaidFine = loans.reduce((sum, l) => {
    if (l.status === 'dipinjam') return sum + l.estimated_fine;
    return l.fine_paid ? sum : sum + l.fine_amount;
  }, 0);
  const totalPaidFine = loans.reduce((sum, l) => (l.fine_paid ? sum + l.fine_amount : sum), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {pageTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{pageSubtitle}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {mode === 'overdue' && (
            <>
              <button
                type="button"
                onClick={() =>
                  exportLoansPdf(loans, settings, {
                    title: 'REKAP KETERLAMBATAN PENGEMBALIAN & DENDA',
                    filenamePrefix: 'rekap-keterlambatan',
                  })
                }
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  apiDownload('/api/export/excel?type=overdue', 'rekap-keterlambatan.xlsx').catch(
                    (e) => onNotify('error', e.message)
                  )
                }
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onNewLoan}
            className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Peminjaman Baru</span>
          </button>
        </div>
      </div>

      {/* Overdue KPI summary strip */}
      {mode === 'overdue' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Belum Dikembalikan (Terlambat)</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
              {formatNumber(activeLateCount)} transaksi
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Denda Belum Lunas / Estimasi</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
              {formatRupiah(totalUnpaidFine)}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Denda Terbayar</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatRupiah(totalPaidFine)}
            </p>
          </div>
        </div>
      )}

      {/* Filter toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col xl:flex-row gap-3 xl:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kode transaksi, anggota, kelas, buku..."
              className={`${inputClass} pl-9 h-9 text-xs`}
            />
          </div>
          {mode === 'all' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Dari tanggal"
                className={`${inputClass} h-9 text-xs font-mono w-36`}
              />
              <span className="text-xs text-slate-400">s/d</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Sampai tanggal"
                className={`${inputClass} h-9 text-xs font-mono w-36`}
              />
            </div>
          )}
        </div>

        {mode === 'all' && (
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs overflow-x-auto max-w-full">
            {(
              [
                ['all', 'Semua'],
                ['dipinjam', 'Dipinjam'],
                ['terlambat', 'Terlambat'],
                ['dikembalikan', 'Dikembalikan'],
                ['hilang', 'Hilang'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === val
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {mode === 'overdue' && (
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs self-start">
            <button
              type="button"
              onClick={() => setStatusFilter('overdue_all')}
              className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap ${
                statusFilter === 'overdue_all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Semua Riwayat Telat
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('terlambat')}
              className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap ${
                statusFilter === 'terlambat'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Belum Kembali Saja
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={7} cols={6} />
        ) : loans.length === 0 ? (
          <EmptyState
            title={
              mode === 'overdue'
                ? 'Tidak ada keterlambatan'
                : mode === 'borrowed'
                  ? 'Tidak ada buku sedang dipinjam'
                  : 'Belum ada transaksi'
            }
            description={
              mode === 'overdue'
                ? 'Semua koleksi buku dikembalikan tepat waktu.'
                : 'Mulai catat peminjaman buku untuk melihat riwayat sirkulasi di sini.'
            }
            actionLabel={mode !== 'overdue' ? 'Catat Peminjaman' : undefined}
            onAction={mode !== 'overdue' ? onNewLoan : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Transaksi</th>
                  <th className="py-3 px-3">Anggota</th>
                  <th className="py-3 px-3">Buku</th>
                  <th className="py-3 px-3">Pinjam · Batas</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Denda</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {loans.map((l) => {
                  const fine = l.status === 'dipinjam' ? l.estimated_fine : l.fine_amount;
                  const canRenew =
                    l.status === 'dipinjam' && l.renewal_count < settings.max_renewals;
                  return (
                    <tr
                      key={l.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs font-medium text-slate-800 dark:text-slate-200">
                          {l.loan_code}
                        </p>
                        <p className="text-[11px] text-slate-400">{l.staff_name || '—'}</p>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[170px]">
                          {l.member_name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {l.member_class || l.member_type} · {l.member_code}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5 min-w-[200px]">
                          <BookCover src={l.book_cover} title={l.book_title} size="xs" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate max-w-[240px]">
                              {l.book_title}
                            </p>
                            <p className="text-xs font-mono text-slate-400 tabular-nums">
                              {l.book_code} · {l.quantity} eks
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        <p>{formatDateId(l.borrow_date)}</p>
                        <p
                          className={`text-[11px] ${
                            l.is_overdue
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : 'text-slate-400'
                          }`}
                        >
                          s/d {formatDateId(l.due_date)}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-medium whitespace-nowrap">
                        {l.status === 'dikembalikan' ? (
                          <div>
                            <span className="text-emerald-700 dark:text-emerald-400">
                              Dikembalikan
                            </span>
                            <p className="text-[11px] font-mono text-slate-400">
                              {formatDateId(l.return_date)}
                            </p>
                          </div>
                        ) : l.status === 'hilang' ? (
                          <span className="text-red-700 dark:text-red-400">Hilang</span>
                        ) : l.is_overdue ? (
                          <span className="text-red-600 dark:text-red-400 font-semibold">
                            Terlambat {l.days_late} hari
                          </span>
                        ) : (
                          <div>
                            <span className="text-amber-700 dark:text-amber-400">Dipinjam</span>
                            {l.renewal_count > 0 && (
                              <p className="text-[11px] text-slate-400">
                                Diperpanjang {l.renewal_count}×
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        {fine > 0 ? (
                          <div>
                            <p
                              className={
                                l.fine_paid
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : 'text-red-600 dark:text-red-400 font-semibold'
                              }
                            >
                              {formatRupiah(fine)}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {l.status === 'dipinjam'
                                ? 'Estimasi'
                                : l.fine_paid
                                  ? 'Lunas'
                                  : 'Belum bayar'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {l.status === 'dipinjam' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onReturnLoan(l)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Kembali</span>
                              </button>
                              {canRenew && (
                                <button
                                  type="button"
                                  disabled={busyId === l.id}
                                  onClick={() => handleRenew(l)}
                                  title="Perpanjang batas waktu"
                                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800"
                                  aria-label={`Perpanjang ${l.loan_code}`}
                                >
                                  <CalendarPlus className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                          {l.status !== 'dipinjam' && fine > 0 && !l.fine_paid && (
                            <button
                              type="button"
                              disabled={busyId === l.id}
                              onClick={() => handlePayFine(l)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Lunasi</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onPrintReceipt([l])}
                            title="Cetak bukti transaksi"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800"
                            aria-label={`Cetak bukti ${l.loan_code}`}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {userRole === 'admin' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(l)}
                              title="Hapus transaksi (Admin)"
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40"
                              aria-label={`Hapus transaksi ${l.loan_code}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Transaksi"
        message={`Hapus catatan transaksi ${deleteTarget?.loan_code}? ${
          deleteTarget?.status === 'dipinjam'
            ? 'Stok buku tersedia akan dikembalikan otomatis.'
            : ''
        }`}
        busy={busyId === deleteTarget?.id}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ============================================================================
// NEW LOAN MODAL (supports multi-book selection & automatic due-date calc)
// ============================================================================

export function NewLoanModal({
  open,
  settings,
  initialMember,
  initialBook,
  onClose,
  onCreated,
  onNotify,
}: {
  open: boolean;
  settings: SchoolSettings;
  initialMember?: Member | null;
  initialBook?: Book | null;
  onClose: () => void;
  onCreated: (createdLoans: Loan[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [bookSearch, setBookSearch] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [items, setItems] = useState<Array<{ book: Book; quantity: number }>>([]);
  const [borrowDate, setBorrowDate] = useState(todayLocalIso());
  const [dueDate, setDueDate] = useState(addDaysToIso(todayLocalIso(), settings.student_loan_days));
  const [notes, setNotes] = useState('');
  const [printAfter, setPrintAfter] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setBorrowDate(todayLocalIso());
    setNotes('');
    setMemberSearch('');
    setBookSearch('');

    Promise.all([
      apiRequest<Member[]>('/api/members?status=aktif'),
      apiRequest<Book[]>('/api/books?availability=available'),
    ])
      .then(([mRows, bRows]) => {
        setMembers(mRows);
        setBooks(bRows);
        if (initialMember) {
          setSelectedMemberId(String(initialMember.id));
          const days =
            initialMember.member_type === 'guru'
              ? settings.teacher_loan_days
              : settings.student_loan_days;
          setDueDate(addDaysToIso(todayLocalIso(), days));
        } else {
          setSelectedMemberId('');
          setDueDate(addDaysToIso(todayLocalIso(), settings.student_loan_days));
        }
        if (initialBook && initialBook.stock_available > 0) {
          setItems([{ book: initialBook, quantity: 1 }]);
        } else {
          setItems([]);
        }
      })
      .catch((err) => onNotify('error', err?.message || 'Gagal memuat daftar anggota & buku.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMember, initialBook]);

  const selectedMember = members.find((m) => String(m.id) === selectedMemberId) || null;

  useEffect(() => {
    if (!selectedMember) return;
    const days =
      selectedMember.member_type === 'guru'
        ? settings.teacher_loan_days
        : settings.student_loan_days;
    setDueDate(addDaysToIso(borrowDate, days));
  }, [selectedMemberId, borrowDate, selectedMember, settings.student_loan_days, settings.teacher_loan_days]);

  const maxQuota = selectedMember
    ? selectedMember.member_type === 'guru'
      ? settings.teacher_max_books
      : settings.student_max_books
    : settings.student_max_books;
  const activeQty = selectedMember?.active_books_qty ?? 0;
  const remainingQuota = Math.max(0, maxQuota - activeQty);
  const cartQty = items.reduce((s, it) => s + it.quantity, 0);

  const visibleMembers = members.filter((m) => {
    if (!memberSearch.trim()) return true;
    const q = memberSearch.toLowerCase();
    return (
      m.full_name.toLowerCase().includes(q) ||
      m.member_code.toLowerCase().includes(q) ||
      m.class_name.toLowerCase().includes(q) ||
      m.identity_number.toLowerCase().includes(q)
    );
  });

  const visibleBooks = books.filter((b) => {
    if (!bookSearch.trim()) return true;
    const q = bookSearch.toLowerCase();
    return (
      b.title.toLowerCase().includes(q) ||
      b.code.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q)
    );
  });

  function addBookToCart(book: Book) {
    setItems((prev) => {
      const idx = prev.findIndex((p) => p.book.id === book.id);
      if (idx >= 0) {
        const next = [...prev];
        if (next[idx].quantity < book.stock_available) {
          next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        }
        return next;
      }
      return [...prev, { book, quantity: 1 }];
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedMember) {
      onNotify('error', 'Pilih anggota peminjam terlebih dahulu.');
      return;
    }
    if (items.length === 0) {
      onNotify('error', 'Pilih minimal 1 buku yang akan dipinjam.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ loans: Loan[] }>('/api/loans', {
        method: 'POST',
        body: {
          member_id: selectedMember.id,
          items: items.map((it) => ({ book_id: it.book.id, quantity: it.quantity })),
          borrow_date: borrowDate,
          due_date: dueDate,
          notes: notes.trim(),
        },
      });
      onNotify(
        'success',
        `Peminjaman ${cartQty} eksemplar untuk ${selectedMember.full_name} berhasil dicatat. Stok otomatis diperbarui.`
      );
      onCreated(printAfter ? res.loans : []);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mencatat peminjaman.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Catat Peminjaman Buku"
      subtitle="Stok buku tersedia akan otomatis berkurang saat transaksi disimpan."
      onClose={onClose}
      maxWidth="max-w-2xl"
      footer={
        <>
          <label className="mr-auto flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={printAfter}
              onChange={(e) => setPrintAfter(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Tampilkan bukti cetak setelah simpan</span>
          </label>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Batal
          </button>
          <button
            type="submit"
            form="new-loan-form"
            disabled={saving || !selectedMember || items.length === 0}
            className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent"
          >
            {saving ? 'Menyimpan...' : `Simpan Peminjaman (${cartQty})`}
          </button>
        </>
      }
    >
      <form id="new-loan-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Member selector */}
        <div>
          <label className={labelClass}>Anggota Peminjam (Aktif) *</label>
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              type="search"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Saring nama / NIS / kelas..."
              className={`${inputClass} h-9 text-xs`}
            />
            <select
              required
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className={`${inputClass} h-9 text-xs`}
            >
              <option value="">-- Pilih Anggota ({visibleMembers.length}) --</option>
              {visibleMembers.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.full_name} ({m.member_code} · {m.class_name || m.member_type})
                </option>
              ))}
            </select>
          </div>
          {selectedMember && (
            <p
              className={`mt-1.5 text-xs tabular-nums ${
                cartQty > remainingQuota
                  ? 'text-red-600 dark:text-red-400 font-medium'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {selectedMember.member_type === 'guru' ? 'Guru/Staf' : 'Siswa'} · Sedang dipinjam:{' '}
              <span className="font-mono">{activeQty}</span> dari maks.{' '}
              <span className="font-mono">{maxQuota}</span> buku (sisa kuota{' '}
              <span className="font-mono font-semibold">{remainingQuota}</span>).
            </p>
          )}
        </div>

        {/* Book picker */}
        <div>
          <label className={labelClass}>Pilih Buku yang Dipinjam *</label>
          <input
            type="search"
            value={bookSearch}
            onChange={(e) => setBookSearch(e.target.value)}
            placeholder="Ketik judul, kode buku, atau pengarang untuk memilih..."
            className={`${inputClass} h-9 text-xs mb-2`}
          />
          <div className="max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
            {visibleBooks.length === 0 ? (
              <p className="p-3 text-xs text-slate-400 text-center">
                Tidak ada buku tersedia yang cocok.
              </p>
            ) : (
              visibleBooks.slice(0, 25).map((b) => {
                const picked = items.find((i) => i.book.id === b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => addBookToCart(b)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {b.title}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono truncate">
                        {b.code} · {b.author}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                      {picked ? `+ Tambah (${picked.quantity})` : `Sedia ${b.stock_available}`}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected cart */}
        {items.length > 0 && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
            {items.map((it) => (
              <div key={it.book.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {it.book.title}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {it.book.code} · maks {it.book.stock_available} eks
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min={1}
                    max={it.book.stock_available}
                    value={it.quantity}
                    onChange={(e) => {
                      const val = Math.max(
                        1,
                        Math.min(it.book.stock_available, Number(e.target.value) || 1)
                      );
                      setItems((prev) =>
                        prev.map((p) => (p.book.id === it.book.id ? { ...p, quantity: val } : p))
                      );
                    }}
                    className="w-16 h-8 px-2 text-center font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((p) => p.book.id !== it.book.id))}
                    className="p-1 text-slate-400 hover:text-red-600"
                    aria-label="Hapus dari daftar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Dates & notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className={labelClass}>Tanggal Pinjam *</label>
            <input
              type="date"
              required
              value={borrowDate}
              onChange={(e) => setBorrowDate(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className={labelClass}>Batas Waktu Pengembalian *</label>
            <input
              type="date"
              required
              min={borrowDate}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Catatan (opsional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Untuk tugas IPA bab ekosistem"
            className={inputClass}
          />
        </div>
      </form>
    </Modal>
  );
}

// ============================================================================
// RETURN LOAN MODAL (computes overdue days & fine automatically)
// ============================================================================

export function ReturnLoanModal({
  loan,
  settings,
  onClose,
  onCompleted,
  onNotify,
}: {
  loan: Loan | null;
  settings: SchoolSettings;
  onClose: () => void;
  onCompleted: (updated: Loan) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [returnDate, setReturnDate] = useState(todayLocalIso());
  const [status, setStatus] = useState<'dikembalikan' | 'hilang'>('dikembalikan');
  const [fineAmount, setFineAmount] = useState(0);
  const [finePaid, setFinePaid] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loan) return;
    const today = todayLocalIso();
    setReturnDate(today);
    setStatus('dikembalikan');
    setNotes(loan.notes || '');
    const d1 = new Date(`${loan.due_date}T00:00:00Z`).getTime();
    const d2 = new Date(`${today}T00:00:00Z`).getTime();
    const late = Math.max(0, Math.floor((d2 - d1) / 86_400_000));
    const calc = late * settings.fine_per_day * loan.quantity;
    setFineAmount(calc);
    setFinePaid(calc === 0 ? true : true);
  }, [loan, settings.fine_per_day]);

  function recalcFine(nextDate: string) {
    setReturnDate(nextDate);
    if (!loan) return;
    const d1 = new Date(`${loan.due_date}T00:00:00Z`).getTime();
    const d2 = new Date(`${nextDate}T00:00:00Z`).getTime();
    const late = Math.max(0, Math.floor((d2 - d1) / 86_400_000));
    setFineAmount(late * settings.fine_per_day * loan.quantity);
  }

  if (!loan) return null;

  const daysLate = Math.max(
    0,
    Math.floor(
      (new Date(`${returnDate}T00:00:00Z`).getTime() -
        new Date(`${loan.due_date}T00:00:00Z`).getTime()) /
        86_400_000
    )
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!loan) return;
    setSaving(true);
    try {
      const updated = await apiRequest<Loan>(`/api/loans/${loan.id}/return`, {
        method: 'POST',
        body: {
          return_date: returnDate,
          status,
          fine_amount: Math.max(0, Number(fineAmount) || 0),
          fine_paid: fineAmount === 0 ? true : finePaid,
          notes: notes.trim(),
        },
      });
      onNotify(
        'success',
        status === 'dikembalikan'
          ? `Pengembalian "${loan.book_title}" dicatat. Stok tersedia bertambah +${loan.quantity}.`
          : `Buku "${loan.book_title}" ditandai hilang & stok total diperbarui.`
      );
      onCompleted(updated);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memproses pengembalian.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      title="Proses Pengembalian Buku"
      subtitle={`${loan.loan_code} · ${loan.member_name} (${loan.member_code})`}
      onClose={onClose}
      maxWidth="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Batal
          </button>
          <button
            type="submit"
            form="return-loan-form"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent"
          >
            {saving ? 'Menyimpan...' : 'Konfirmasi Pengembalian'}
          </button>
        </>
      }
    >
      <form id="return-loan-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
          <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            {loan.book_title}
          </p>
          <p className="text-slate-500 font-mono">
            {loan.book_code} · {loan.quantity} eksemplar · Batas {formatDateId(loan.due_date)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Tanggal Kembali *</label>
            <input
              type="date"
              required
              value={returnDate}
              onChange={(e) => recalcFine(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className={labelClass}>Kondisi / Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'dikembalikan' | 'hilang')}
              className={inputClass}
            >
              <option value="dikembalikan">Dikembalikan (Normal)</option>
              <option value="hilang">Hilang (Kurangi Stok Total)</option>
            </select>
          </div>
        </div>

        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Keterlambatan</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                daysLate > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {daysLate > 0 ? `${daysLate} hari terlambat` : 'Tepat waktu'}
            </span>
          </div>
          <div>
            <label className={labelClass}>Denda (Rp)</label>
            <input
              type="number"
              min={0}
              step={500}
              value={fineAmount}
              onChange={(e) => setFineAmount(Math.max(0, Number(e.target.value) || 0))}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          {fineAmount > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={finePaid}
                onChange={(e) => setFinePaid(e.target.checked)}
              />
              <span>Denda sudah dibayar lunas saat pengembalian</span>
            </label>
          )}
        </div>

        <div>
          <label className={labelClass}>Catatan Kondisi Buku</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Kondisi sampul dan halaman baik"
            className={inputClass}
          />
        </div>
      </form>
    </Modal>
  );
}
