import {
  CreditCard,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest, uploadImageFile } from '../lib/api';
import { formatDateId, formatNumber, formatRupiah, todayLocalIso } from '../lib/format';
import type { Loan, Member, MemberType, SchoolClass } from '../types';
import {
  ConfirmDialog,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  TableSkeleton,
} from './UiPrimitives';

interface MembersPageProps {
  classes: SchoolClass[];
  onRefreshGlobal: () => void;
  onPrintCard: (member: Member) => void;
  onPrintReceipt: (loans: Loan[]) => void;
  onNewLoanForMember: (member: Member) => void;
  onQuickReturn: (loan: Loan, afterReturn?: () => void) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function MembersPage({
  classes,
  onRefreshGlobal,
  onPrintCard,
  onPrintReceipt,
  onNewLoanForMember,
  onQuickReturn,
  onNotify,
}: MembersPageProps) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [memberType, setMemberType] = useState<'all' | MemberType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'aktif' | 'nonaktif'>('all');
  const [classFilter, setClassFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [historyMember, setHistoryMember] = useState<Member | null>(null);
  const [historyLoans, setHistoryLoans] = useState<Loan[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadMembers() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (memberType !== 'all') params.set('member_type', memberType);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (classFilter) params.set('class_name', classFilter);
      const rows = await apiRequest<Member[]>(`/api/members?${params.toString()}`);
      setMembers(rows);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memuat data anggota.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMembers();
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, memberType, statusFilter, classFilter]);

  async function openHistory(member: Member) {
    setHistoryMember(member);
    setHistoryLoading(true);
    try {
      const res = await apiRequest<{ member: Member; loans: Loan[] }>(
        `/api/members/${member.id}/history`
      );
      setHistoryMember(res.member);
      setHistoryLoans(res.loans);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memuat riwayat anggota.');
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/members/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', `Anggota "${deleteTarget.full_name}" berhasil dihapus.`);
      setDeleteTarget(null);
      await loadMembers();
      onRefreshGlobal();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus anggota.');
    } finally {
      setDeleting(false);
    }
  }

  const siswaCount = members.filter((m) => m.member_type === 'siswa').length;
  const guruCount = members.filter((m) => m.member_type === 'guru').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Anggota Perpustakaan
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {formatNumber(members.length)} anggota · {formatNumber(siswaCount)} siswa ·{' '}
            {formatNumber(guruCount)} guru/staf
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Anggota</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, kode anggota, NIS/NIP, kelas..."
              className={`${inputClass} pl-9 h-9 text-xs`}
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter kelas atau unit"
            className={`${inputClass} h-9 text-xs sm:w-44`}
          >
            <option value="">Semua Kelas / Unit</option>
            {classes.map((cl) => (
              <option key={cl.id} value={cl.name}>
                {cl.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            aria-label="Filter status anggota"
            className={`${inputClass} h-9 text-xs sm:w-36`}
          >
            <option value="all">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
        </div>

        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs self-start lg:self-auto">
          {(
            [
              ['all', 'Semua'],
              ['siswa', 'Siswa'],
              ['guru', 'Guru & Staf'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setMemberType(val)}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                memberType === val
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Members Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={7} cols={6} />
        ) : members.length === 0 ? (
          <EmptyState
            title="Anggota tidak ditemukan"
            description="Tidak ada data siswa atau guru yang cocok dengan pencarian Anda."
            actionLabel={query || memberType !== 'all' || classFilter ? 'Reset Filter' : 'Tambah Anggota'}
            onAction={() => {
              if (query || memberType !== 'all' || classFilter || statusFilter !== 'all') {
                setQuery('');
                setMemberType('all');
                setClassFilter('');
                setStatusFilter('all');
              } else {
                setEditing(null);
                setFormOpen(true);
              }
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Nama Anggota</th>
                  <th className="py-3 px-3">Kode · NIS/NIP</th>
                  <th className="py-3 px-3">Jenis · Kelas/Unit</th>
                  <th className="py-3 px-3">Kontak</th>
                  <th className="py-3 px-3 text-right">Pinjaman</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {members.map((m) => {
                  const initials = m.full_name
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((s) => s[0]?.toUpperCase() || '')
                    .join('');
                  return (
                    <tr
                      key={m.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => openHistory(m)}
                          className="flex items-center gap-3 text-left group"
                        >
                          {m.photo_url ? (
                            <img
                              src={m.photo_url}
                              alt={m.full_name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[11px] font-display font-bold text-slate-600 dark:text-slate-300 shrink-0">
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-accent transition-colors truncate max-w-[200px]">
                              {m.full_name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {m.gender === 'P' ? 'Perempuan' : 'Laki-laki'} · Gabung{' '}
                              {formatDateId(m.joined_at)}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs whitespace-nowrap">
                        <p className="text-slate-800 dark:text-slate-200">{m.member_code}</p>
                        <p className="text-[11px] text-slate-400">{m.identity_number || '—'}</p>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {m.member_type === 'guru' ? 'Guru' : 'Siswa'}
                        </span>
                        <span className="text-slate-400"> · {m.class_name || '—'}</span>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        <p className="font-mono">{m.phone || '—'}</p>
                        {m.email && <p className="text-[11px] truncate max-w-[160px]">{m.email}</p>}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap text-xs font-mono tabular-nums">
                        <p
                          className={
                            (m.overdue_count ?? 0) > 0
                              ? 'font-semibold text-red-600 dark:text-red-400'
                              : (m.active_books_qty ?? 0) > 0
                                ? 'font-semibold text-amber-700 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-400'
                          }
                        >
                          {m.active_books_qty ?? 0} aktif
                          {(m.overdue_count ?? 0) > 0 && ` (${m.overdue_count} telat)`}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {m.total_loans_count ?? 0} total riwayat
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-medium whitespace-nowrap">
                        {m.status === 'aktif' ? (
                          <span className="text-emerald-700 dark:text-emerald-400">Aktif</span>
                        ) : (
                          <span className="text-slate-400">Nonaktif</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openHistory(m)}
                            title="Riwayat peminjaman"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800"
                            aria-label={`Riwayat ${m.full_name}`}
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPrintCard(m)}
                            title="Cetak kartu anggota"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800"
                            aria-label={`Cetak kartu ${m.full_name}`}
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(m);
                              setFormOpen(true);
                            }}
                            title="Edit anggota"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800"
                            aria-label={`Edit ${m.full_name}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            title="Hapus anggota"
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40"
                            aria-label={`Hapus ${m.full_name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {/* Member Loan History Modal */}
      <Modal
        open={Boolean(historyMember)}
        title={historyMember ? `Riwayat Peminjaman — ${historyMember.full_name}` : ''}
        subtitle={
          historyMember
            ? `${historyMember.member_code} · ${
                historyMember.member_type === 'guru' ? 'Guru/Staf' : 'Siswa'
              } · ${historyMember.class_name || '—'}`
            : ''
        }
        onClose={() => setHistoryMember(null)}
        maxWidth="max-w-3xl"
        footer={
          historyMember && (
            <>
              <button
                type="button"
                onClick={() => onPrintCard(historyMember)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Cetak Kartu</span>
              </button>
              {historyMember.status === 'aktif' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = historyMember;
                    setHistoryMember(null);
                    onNewLoanForMember(target);
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Pinjamkan Buku</span>
                </button>
              )}
            </>
          )
        }
      >
        {historyMember && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <p className="text-slate-400">
                  {historyMember.member_type === 'guru' ? 'NIP' : 'NIS / NISN'}
                </p>
                <p className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                  {historyMember.identity_number || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Telepon</p>
                <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                  {historyMember.phone || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Sedang Dipinjam</p>
                <p className="font-mono font-semibold text-amber-700 dark:text-amber-400 mt-0.5 tabular-nums">
                  {historyLoans
                    .filter((l) => l.status === 'dipinjam')
                    .reduce((s, l) => s + l.quantity, 0)}{' '}
                  buku
                </p>
              </div>
              <div>
                <p className="text-slate-400">Total Transaksi</p>
                <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {historyLoans.length} transaksi
                </p>
              </div>
            </div>

            {historyLoading ? (
              <TableSkeleton rows={4} cols={5} />
            ) : historyLoans.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Anggota ini belum pernah melakukan peminjaman buku.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3">Kode</th>
                      <th className="py-2 px-2">Judul Buku</th>
                      <th className="py-2 px-2">Pinjam · Batas</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 px-2 text-right">Denda</th>
                      <th className="py-2 pl-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {historyLoans.map((l) => {
                      const fine = l.status === 'dipinjam' ? l.estimated_fine : l.fine_amount;
                      return (
                        <tr key={l.id}>
                          <td className="py-2.5 pr-3 font-mono whitespace-nowrap text-slate-600 dark:text-slate-300">
                            {l.loan_code}
                          </td>
                          <td className="py-2.5 px-2">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {l.book_title}
                              {l.quantity > 1 && (
                                <span className="font-mono text-slate-400 ml-1">({l.quantity})</span>
                              )}
                            </p>
                            <p className="font-mono text-[11px] text-slate-400">{l.book_code}</p>
                          </td>
                          <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                            {formatDateId(l.borrow_date)} → {formatDateId(l.due_date)}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap font-medium">
                            {l.status === 'dikembalikan' ? (
                              <span className="text-emerald-700 dark:text-emerald-400">
                                Kembali {formatDateId(l.return_date)}
                              </span>
                            ) : l.status === 'hilang' ? (
                              <span className="text-red-600 dark:text-red-400">Hilang</span>
                            ) : l.is_overdue ? (
                              <span className="text-red-600 dark:text-red-400">
                                Telat {l.days_late} hr
                              </span>
                            ) : (
                              <span className="text-amber-700 dark:text-amber-400">Dipinjam</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {fine > 0 ? (
                              <span
                                className={
                                  l.fine_paid
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }
                              >
                                {formatRupiah(fine)} {l.fine_paid ? '(Lunas)' : ''}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2.5 pl-2 text-right whitespace-nowrap space-x-1">
                            {l.status === 'dipinjam' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onQuickReturn(l, () => {
                                    if (historyMember) openHistory(historyMember);
                                    loadMembers();
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Kembali
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onPrintReceipt([l])}
                              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              Bukti
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      {formOpen && (
        <MemberFormModal
          member={editing}
          classes={classes}
          onClose={() => setFormOpen(false)}
          onSaved={async () => {
            setFormOpen(false);
            await loadMembers();
            onRefreshGlobal();
          }}
          onNotify={onNotify}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Anggota"
        message={`Hapus anggota "${deleteTarget?.full_name}" (${deleteTarget?.member_code})? Anggota yang sudah memiliki riwayat peminjaman tidak dapat dihapus — ubah statusnya menjadi Nonaktif sebagai gantinya.`}
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function MemberFormModal({
  member,
  classes,
  onClose,
  onSaved,
  onNotify,
}: {
  member: Member | null;
  classes: SchoolClass[];
  onClose: () => void;
  onSaved: () => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [memberType, setMemberType] = useState<MemberType>(member?.member_type || 'siswa');
  const [memberCode, setMemberCode] = useState(member?.member_code || '');
  const [identityNumber, setIdentityNumber] = useState(member?.identity_number || '');
  const [fullName, setFullName] = useState(member?.full_name || '');
  const [className, setClassName] = useState(member?.class_name || '');
  const [gender, setGender] = useState<'L' | 'P'>(member?.gender || 'L');
  const [phone, setPhone] = useState(member?.phone || '');
  const [email, setEmail] = useState(member?.email || '');
  const [address, setAddress] = useState(member?.address || '');
  const [photoUrl, setPhotoUrl] = useState(member?.photo_url || '');
  const [status, setStatus] = useState<'aktif' | 'nonaktif'>(member?.status || 'aktif');
  const [joinedAt, setJoinedAt] = useState(member?.joined_at || todayLocalIso());
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const filteredClasses = classes.filter((c) => c.member_type === memberType);

  async function suggestCode(t: MemberType) {
    try {
      const res = await apiRequest<{ member_code: string }>(
        `/api/members/next-code?member_type=${t}`
      );
      setMemberCode(res.member_code);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (!member) {
      suggestCode(memberType);
      const firstMatch = classes.find((c) => c.member_type === memberType);
      if (firstMatch) setClassName(firstMatch.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberType]);

  async function handlePhoto(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file, 'member');
      setPhotoUrl(url);
      onNotify('success', 'Foto anggota berhasil diunggah.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengunggah foto.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        member_code: memberCode.trim().toUpperCase(),
        identity_number: identityNumber.trim(),
        full_name: fullName.trim(),
        member_type: memberType,
        class_name: className.trim(),
        gender,
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        photo_url: photoUrl.trim(),
        status,
        joined_at: joinedAt,
      };
      if (member) {
        await apiRequest(`/api/members/${member.id}`, { method: 'PUT', body: payload });
        onNotify('success', `Data anggota "${payload.full_name}" berhasil diperbarui.`);
      } else {
        await apiRequest('/api/members', { method: 'POST', body: payload });
        onNotify('success', `Anggota "${payload.full_name}" berhasil didaftarkan.`);
      }
      onSaved();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan data anggota.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      title={member ? 'Edit Data Anggota' : 'Daftarkan Anggota Baru'}
      subtitle="Data ini akan digunakan untuk transaksi peminjaman dan cetak kartu anggota."
      onClose={onClose}
      maxWidth="max-w-xl"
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
            form="member-form"
            disabled={saving || uploading}
            className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent"
          >
            {saving ? 'Menyimpan...' : member ? 'Simpan Perubahan' : 'Simpan Anggota'}
          </button>
        </>
      }
    >
      <form id="member-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt="Foto anggota"
              referrerPolicy="no-referrer"
              className="w-16 h-20 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-16 h-20 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400 shrink-0">
              Foto
            </div>
          )}
          <div className="space-y-1.5">
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Mengunggah...' : 'Unggah Pas Foto (opsional)'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => handlePhoto(e.target.files?.[0])}
              />
            </label>
            {photoUrl && (
              <button
                type="button"
                onClick={() => setPhotoUrl('')}
                className="block text-[11px] text-red-600 hover:underline"
              >
                Hapus foto
              </button>
            )}
            <p className="text-[11px] text-slate-400">JPG, PNG, atau WebP (maks. 2 MB).</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className={labelClass}>Jenis Anggota *</label>
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 h-10">
              {(['siswa', 'guru'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setMemberType(t)}
                  className={`rounded-md text-xs font-medium transition-colors ${
                    memberType === t
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t === 'siswa' ? 'Siswa' : 'Guru / Staf'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelClass}>Kode Anggota *</label>
            <input
              type="text"
              required
              value={memberCode}
              onChange={(e) => setMemberCode(e.target.value)}
              placeholder="AGT-S001"
              className={`${inputClass} font-mono`}
            />
          </div>

          <div className="sm:col-span-2">
            <label className={labelClass}>Nama Lengkap *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nama lengkap siswa atau guru"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>{memberType === 'guru' ? 'NIP / NUPTK' : 'NIS / NISN'}</label>
            <input
              type="text"
              value={identityNumber}
              onChange={(e) => setIdentityNumber(e.target.value)}
              placeholder={memberType === 'guru' ? '1989...' : '242507...'}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label className={labelClass}>{memberType === 'guru' ? 'Unit / Bagian' : 'Kelas'}</label>
            <input
              list="class-suggestions"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder={memberType === 'guru' ? 'Dewan Guru' : 'VIII-A'}
              className={inputClass}
            />
            <datalist id="class-suggestions">
              {filteredClasses.map((cl) => (
                <option key={cl.id} value={cl.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className={labelClass}>Jenis Kelamin</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as 'L' | 'P')}
              className={inputClass}
            >
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>Status Keanggotaan</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'aktif' | 'nonaktif')}
              className={inputClass}
            >
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>No. Telepon / WhatsApp</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812-xxxx-xxxx"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@sekolah.sch.id"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Tanggal Bergabung</label>
            <input
              type="date"
              value={joinedAt}
              onChange={(e) => setJoinedAt(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div className="sm:col-span-2">
            <label className={labelClass}>Alamat</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Alamat tempat tinggal"
              className={inputClass}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
