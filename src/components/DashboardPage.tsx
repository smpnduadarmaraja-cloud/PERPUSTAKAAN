import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ClockAlert,
  Plus,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateId, formatNumber, formatRupiah } from '../lib/format';
import type { ActivePage, DashboardData, Loan, SchoolSettings } from '../types';
import { BookCover } from './BookCover';

interface DashboardPageProps {
  data: DashboardData | null;
  loading: boolean;
  error: string | null;
  settings: SchoolSettings;
  onNavigate: (page: ActivePage) => void;
  onNewLoan: () => void;
  onQuickReturn: (loan: Loan) => void;
  onRetry: () => void;
}

export function DashboardPage({
  data,
  loading,
  error,
  settings,
  onNavigate,
  onNewLoan,
  onQuickReturn,
  onRetry,
}: DashboardPageProps) {
  if (error) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
        <p className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 px-4 py-2 text-xs font-medium rounded-lg btn-accent"
        >
          Muat Ulang
        </button>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5"
            >
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-4 h-7 w-20 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-3 h-3 w-36 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          ))}
        </div>
        <div className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 h-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          <div className="lg:col-span-4 h-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
        </div>
      </div>
    );
  }

  const { summary, circulationSeries, categoryDistribution, overdueLoans, recentLoans, topBooks } =
    data;
  const maxCategoryCopies = Math.max(1, ...categoryDistribution.map((c) => c.copies));

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Ringkasan Perpustakaan
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {settings.school_name} · Tahun Pelajaran {settings.academic_year}
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Ekspor Laporan
          </button>
          <button
            type="button"
            onClick={onNewLoan}
            className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Catat Peminjaman</span>
          </button>
        </div>
      </div>

      {/* 4-column KPI strip (flat hairline cards, unboxed metadata, tabular-nums) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('books')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Koleksi Buku</span>
            <BookOpen className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-colors" />
          </div>
          <p className="mt-2.5 font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {formatNumber(summary.totalCopies)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatNumber(summary.totalTitles)} judul · {formatNumber(summary.availableCopies)} tersedia
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('members')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Anggota Terdaftar</span>
            <Users className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-colors" />
          </div>
          <p className="mt-2.5 font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {formatNumber(summary.totalMembers)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatNumber(summary.studentCount)} siswa · {formatNumber(summary.teacherCount)} guru
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('borrowed')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Sedang Dipinjam</span>
            <ArrowUpRight className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2.5 font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {formatNumber(summary.borrowedCopies)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatNumber(summary.activeLoansCount)} transaksi aktif · {formatNumber(summary.returnedCount)} kembali
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('overdue')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Terlambat Kembali</span>
            <ClockAlert
              className={`w-4 h-4 ${
                summary.overdueCount > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            />
          </div>
          <p
            className={`mt-2.5 font-display text-3xl font-bold tabular-nums ${
              summary.overdueCount > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {formatNumber(summary.overdueCount)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Estimasi denda {formatRupiah(summary.unpaidFinesTotal)}
          </p>
        </button>
      </div>

      {/* Main Analytics Row: 14-day Circulation Bar Chart + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Aktivitas Sirkulasi 14 Hari Terakhir
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Jumlah eksemplar dipinjam dan dikembalikan per hari
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-[2px] inline-block"
                  style={{ backgroundColor: settings.accent_color }}
                />
                Peminjaman
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-600 inline-block" />
                Pengembalian
              </span>
            </div>
          </div>

          <div className="w-full h-60 mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={circulationSeries} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  interval={1}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                  }}
                />
                <Bar
                  dataKey="peminjaman"
                  name="Dipinjam"
                  fill={settings.accent_color || '#1D4ED8'}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={20}
                />
                <Bar
                  dataKey="pengembalian"
                  name="Dikembalikan"
                  fill="#16A34A"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Sebaran Koleksi per Kategori
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('books')}
              className="text-xs text-accent hover:underline whitespace-nowrap"
            >
              Lihat katalog
            </button>
          </div>
          <div className="space-y-3 flex-1">
            {categoryDistribution.slice(0, 7).map((cat) => {
              const pct = Math.round((cat.copies / maxCategoryCopies) * 100);
              return (
                <div key={cat.code}>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                      {cat.name}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {cat.copies} eks · {cat.titles} jdl
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(pct, cat.copies > 0 ? 4 : 0)}%`,
                        backgroundColor: settings.accent_color || '#1D4ED8',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Overdue Alert Table & Top Books */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Perlu Pengembalian (Terlambat)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Daftar pinjaman yang telah melewati batas waktu pengembalian
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('overdue')}
              className="text-xs text-accent hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Semua keterlambatan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {overdueLoans.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Tidak ada pinjaman yang terlambat saat ini. Semua koleksi dalam jadwal.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5">Anggota</th>
                    <th className="py-2.5 px-3">Buku</th>
                    <th className="py-2.5 px-3">Batas</th>
                    <th className="py-2.5 px-3 text-right">Terlambat</th>
                    <th className="py-2.5 px-3 text-right">Est. Denda</th>
                    <th className="py-2.5 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {overdueLoans.map((loan) => (
                    <tr
                      key={loan.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-5">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[170px]">
                          {loan.member_name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {loan.member_class || loan.member_type} · {loan.member_code}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
                          {loan.book_title}
                        </p>
                        <p className="text-xs font-mono text-slate-400">{loan.book_code}</p>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatDateId(loan.due_date)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs font-mono font-semibold text-red-600 dark:text-red-400 tabular-nums whitespace-nowrap">
                        {loan.days_late} hari
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs font-mono text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatRupiah(loan.estimated_fine)}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onQuickReturn(loan)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Kembalikan</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Buku Paling Sering Dipinjam
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {topBooks.map((b) => (
              <div key={b.id} className="px-5 py-3 flex items-center gap-3">
                <BookCover src={b.cover_url} title={b.title} size="xs" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {b.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {b.author} · Sedia {b.stock_available}/{b.stock_total}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                  {b.loan_times}×
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Transactions */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Transaksi Terbaru
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('loans')}
            className="text-xs text-accent hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Lihat semua transaksi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5">Kode</th>
                <th className="py-2.5 px-3">Anggota</th>
                <th className="py-2.5 px-3">Judul Buku</th>
                <th className="py-2.5 px-3">Tgl Pinjam</th>
                <th className="py-2.5 px-3">Batas Kembali</th>
                <th className="py-2.5 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentLoans.map((l) => (
                <tr
                  key={l.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 px-5 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {l.loan_code}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {l.member_name}
                    </span>
                    <span className="text-xs text-slate-400 ml-1.5">· {l.member_class}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 truncate max-w-[260px]">
                    {l.book_title}
                    {l.quantity > 1 && (
                      <span className="font-mono text-xs text-slate-400 ml-1">({l.quantity})</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatDateId(l.borrow_date)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatDateId(l.due_date)}
                  </td>
                  <td className="py-2.5 px-5 text-right text-xs font-medium whitespace-nowrap">
                    {l.status === 'dikembalikan' ? (
                      <span className="text-emerald-700 dark:text-emerald-400">Dikembalikan</span>
                    ) : l.status === 'hilang' ? (
                      <span className="text-red-700 dark:text-red-400">Hilang</span>
                    ) : l.is_overdue ? (
                      <span className="text-red-600 dark:text-red-400">
                        Terlambat {l.days_late} hr
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400">Dipinjam</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
