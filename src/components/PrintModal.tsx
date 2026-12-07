import { BookOpen, Printer, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { formatDateId, formatRupiah, todayLocalIso } from '../lib/format';
import type { Loan, Member, SchoolSettings } from '../types';

export type PrintTarget =
  | { type: 'member-card'; member: Member }
  | { type: 'loan-receipt'; loans: Loan[] }
  | null;

interface PrintModalProps {
  target: PrintTarget;
  settings: SchoolSettings;
  onClose: () => void;
}

export function PrintModal({ target, settings, onClose }: PrintModalProps) {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    if (!target) return;
    let active = true;
    const text =
      target.type === 'member-card'
        ? `${target.member.member_code}|${target.member.full_name}|${target.member.identity_number}`
        : target.loans.map((l) => l.loan_code).join(',');

    QRCode.toDataURL(text, { width: 160, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('printing-sheet');
    };
  }, [target, onClose]);

  if (!target) return null;

  function triggerPrint() {
    document.body.classList.add('printing-sheet');
    const cleanup = () => {
      document.body.classList.remove('printing-sheet');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  }

  const accent = settings.accent_color || '#1D4ED8';

  return (
    <div
      id="print-modal-backdrop"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        id="print-modal-panel"
        className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden my-auto"
      >
        {/* Non-printable toolbar */}
        <div className="no-print flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {target.type === 'member-card'
                ? 'Pratinjau Cetak Kartu Anggota'
                : 'Pratinjau Cetak Bukti Peminjaman'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Klik tombol Cetak untuk mencetak ke printer atau menyimpan sebagai PDF.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={triggerPrint}
              className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              aria-label="Tutup pratinjau cetak"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable white canvas */}
        <div className="p-6 sm:p-8 bg-slate-100/80 dark:bg-slate-950/60 flex justify-center print-exact">
          {target.type === 'member-card' ? (
            <MemberCardSheet
              member={target.member}
              settings={settings}
              accent={accent}
              qrUrl={qrUrl}
            />
          ) : (
            <LoanReceiptSheet
              loans={target.loans}
              settings={settings}
              accent={accent}
              qrUrl={qrUrl}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function MemberCardSheet({
  member,
  settings,
  accent,
  qrUrl,
}: {
  member: Member;
  settings: SchoolSettings;
  accent: string;
  qrUrl: string;
}) {
  const initials = member.full_name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="grid sm:grid-cols-2 gap-6 w-full max-w-[700px] text-slate-900">
      {/* Front side (CR80 inspired ratio) */}
      <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-sm flex flex-col justify-between min-h-[218px] print-exact">
        <div
          className="px-4 py-3 text-white flex items-center gap-3 print-exact"
          style={{ backgroundColor: accent }}
        >
          {settings.logo_url ? (
            <img
              src={settings.logo_url}
              alt="Logo sekolah"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-md object-cover bg-white p-0.5 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-md bg-white/15 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
          )}
          <div className="min-w-0 leading-tight">
            <p className="text-[10px] tracking-wide opacity-90 font-medium">
              Kartu Anggota Perpustakaan
            </p>
            <p className="font-display font-bold text-xs truncate">{settings.school_name}</p>
            {settings.school_npsn && (
              <p className="text-[9px] opacity-80 font-mono">NPSN {settings.school_npsn}</p>
            )}
          </div>
        </div>

        <div className="p-4 flex gap-3.5 items-start flex-1">
          {member.photo_url ? (
            <img
              src={member.photo_url}
              alt={member.full_name}
              referrerPolicy="no-referrer"
              className="w-16 h-20 rounded-md object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-16 h-20 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 font-display font-bold text-lg text-slate-500">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1 text-[11px] space-y-1">
            <p className="font-display font-bold text-sm text-slate-900 leading-tight">
              {member.full_name}
            </p>
            <p className="font-mono text-[11px] font-semibold" style={{ color: accent }}>
              {member.member_code}
            </p>
            <div className="pt-1 space-y-0.5 text-[10px] text-slate-600">
              <p>
                <span className="text-slate-400">
                  {member.member_type === 'guru' ? 'NIP: ' : 'NIS: '}
                </span>
                <span className="font-mono text-slate-800">{member.identity_number || '—'}</span>
              </p>
              <p>
                <span className="text-slate-400">Status: </span>
                <span className="text-slate-800">
                  {member.member_type === 'guru' ? 'Guru / Staf' : 'Siswa'} · {member.class_name || '—'}
                </span>
              </p>
              <p>
                <span className="text-slate-400">Berlaku: </span>
                <span className="font-mono text-slate-800">TP {settings.academic_year}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="px-4 py-2 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-[9px] text-slate-500 print-exact">
          <span>Bergabung {formatDateId(member.joined_at)}</span>
          <span className="font-semibold text-slate-700">
            {member.status === 'aktif' ? 'AKTIF' : 'NONAKTIF'}
          </span>
        </div>
      </div>

      {/* Back side with rules, QR & signature */}
      <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-sm p-4 flex flex-col justify-between min-h-[218px] print-exact">
        <div>
          <p className="font-display font-bold text-xs text-slate-900 border-b border-slate-200 pb-1.5">
            Ketentuan Keanggotaan
          </p>
          <ol className="mt-2 space-y-1 text-[10px] text-slate-600 list-decimal pl-4 leading-snug">
            <li>{settings.card_note || 'Kartu wajib dibawa saat meminjam atau mengembalikan buku.'}</li>
            <li>
              Maksimal pinjam:{' '}
              {member.member_type === 'guru'
                ? `${settings.teacher_max_books} buku (${settings.teacher_loan_days} hari)`
                : `${settings.student_max_books} buku (${settings.student_loan_days} hari)`}
              .
            </li>
            <li>
              Keterlambatan dikenakan denda {formatRupiah(settings.fine_per_day)} per buku/hari.
            </li>
          </ol>
        </div>

        <div className="pt-3 mt-3 border-t border-slate-100 flex items-end justify-between gap-3">
          <div className="text-center">
            {qrUrl && (
              <img
                src={qrUrl}
                alt={`QR ${member.member_code}`}
                className="w-16 h-16 border border-slate-200 rounded p-0.5 bg-white"
              />
            )}
            <p className="text-[8.5px] font-mono text-slate-500 mt-0.5">{member.member_code}</p>
          </div>
          <div className="text-right text-[9.5px] text-slate-600 leading-tight">
            <p>Kepala Perpustakaan</p>
            <div className="h-9" />
            <p className="font-semibold text-slate-900">
              {settings.librarian_name || '______________________'}
            </p>
            <p className="text-[8.5px] text-slate-400 mt-0.5 truncate max-w-[160px]">
              {settings.school_address}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function LoanReceiptSheet({
  loans,
  settings,
  accent,
  qrUrl,
}: {
  loans: Loan[];
  settings: SchoolSettings;
  accent: string;
  qrUrl: string;
}) {
  const first = loans[0];
  if (!first) return null;
  const totalQty = loans.reduce((s, l) => s + l.quantity, 0);
  const totalFine = loans.reduce(
    (s, l) => s + (l.status === 'dipinjam' ? l.estimated_fine : l.fine_amount),
    0
  );
  const isReturnReceipt = loans.every((l) => l.status !== 'dipinjam');

  return (
    <div className="w-full max-w-[640px] bg-white text-slate-900 border border-slate-300 rounded-xl p-6 sm:p-7 shadow-sm print-exact">
      {/* Header */}
      <div
        className="flex items-start justify-between gap-4 pb-4 border-b-2 print-exact"
        style={{ borderColor: accent }}
      >
        <div className="flex items-center gap-3">
          {settings.logo_url ? (
            <img
              src={settings.logo_url}
              alt="Logo sekolah"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
            />
          ) : (
            <div
              className="w-12 h-12 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: accent }}
            >
              <BookOpen className="w-6 h-6" />
            </div>
          )}
          <div>
            <p className="font-display font-bold text-base leading-tight text-slate-900">
              {settings.school_name}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 leading-snug max-w-sm">
              {settings.school_address}
              {settings.school_phone ? ` · Telp. ${settings.school_phone}` : ''}
            </p>
            <p className="text-[11px] text-slate-500">
              Perpustakaan Sekolah · TP {settings.academic_year}
            </p>
          </div>
        </div>
        {qrUrl && (
          <img
            src={qrUrl}
            alt="QR Transaksi"
            className="w-16 h-16 border border-slate-200 rounded p-0.5 shrink-0"
          />
        )}
      </div>

      {/* Document title */}
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display font-bold text-sm tracking-wide text-slate-900">
          {isReturnReceipt ? 'BUKTI PENGEMBALIAN BUKU' : 'BUKTI PEMINJAMAN BUKU'}
        </h3>
        <p className="font-mono text-xs text-slate-500">
          Dicetak: {formatDateId(todayLocalIso(), true)}
        </p>
      </div>

      {/* Member Info */}
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5 print-exact">
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Nama Peminjam</span>
          <span className="font-semibold text-slate-900 text-right">{first.member_name}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Kode Anggota</span>
          <span className="font-mono font-semibold text-slate-900">{first.member_code}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Jenis / Kelas</span>
          <span className="text-slate-800 text-right">
            {first.member_type === 'guru' ? 'Guru' : 'Siswa'} · {first.member_class || '—'}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Petugas</span>
          <span className="text-slate-800 text-right">
            {first.staff_name || settings.librarian_name || '—'}
          </span>
        </div>
      </div>

      {/* Books Table */}
      <table className="w-full mt-4 text-left border-collapse text-xs">
        <thead>
          <tr className="border-y border-slate-300 text-slate-600 bg-slate-50 print-exact">
            <th className="py-2 px-2">No. Transaksi</th>
            <th className="py-2 px-2">Judul & Kode Buku</th>
            <th className="py-2 px-2 text-center">Jml</th>
            <th className="py-2 px-2">Tgl Pinjam</th>
            <th className="py-2 px-2">Batas Kembali</th>
            <th className="py-2 px-2 text-right">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {loans.map((l) => (
            <tr key={l.id}>
              <td className="py-2.5 px-2 font-mono text-[11px] whitespace-nowrap">{l.loan_code}</td>
              <td className="py-2.5 px-2">
                <p className="font-medium text-slate-900">{l.book_title}</p>
                <p className="font-mono text-[10px] text-slate-500">{l.book_code}</p>
              </td>
              <td className="py-2.5 px-2 text-center font-mono tabular-nums">{l.quantity}</td>
              <td className="py-2.5 px-2 font-mono text-[11px] whitespace-nowrap">
                {formatDateId(l.borrow_date)}
              </td>
              <td className="py-2.5 px-2 font-mono text-[11px] whitespace-nowrap">
                {formatDateId(l.due_date)}
              </td>
              <td className="py-2.5 px-2 text-right whitespace-nowrap font-medium">
                {l.status === 'dikembalikan'
                  ? `Kembali (${formatDateId(l.return_date)})`
                  : l.status === 'hilang'
                    ? 'Hilang'
                    : l.is_overdue
                      ? `Telat ${l.days_late} hr`
                      : 'Dipinjam'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Summary & Note */}
      <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap justify-between gap-2 text-xs">
        <p className="text-slate-600">
          Total koleksi: <strong className="font-mono text-slate-900">{totalQty} eksemplar</strong>
          {totalFine > 0 && (
            <>
              {' '}
              · Denda:{' '}
              <strong className="font-mono text-red-700">{formatRupiah(totalFine)}</strong>
            </>
          )}
        </p>
        <p className="text-slate-500">
          Denda keterlambatan: {formatRupiah(settings.fine_per_day)}/buku/hari
        </p>
      </div>

      {first.notes && (
        <p className="mt-2 text-xs text-slate-600">
          <span className="text-slate-400">Catatan: </span>
          {first.notes}
        </p>
      )}

      {/* Signatures */}
      <div className="mt-8 grid grid-cols-2 gap-8 text-center text-xs text-slate-700">
        <div>
          <p>Peminjam,</p>
          <div className="h-14" />
          <p className="font-semibold text-slate-900 border-t border-slate-300 inline-block pt-1 px-6">
            {first.member_name}
          </p>
        </div>
        <div>
          <p>Petugas Perpustakaan,</p>
          <div className="h-14" />
          <p className="font-semibold text-slate-900 border-t border-slate-300 inline-block pt-1 px-6">
            {first.staff_name || settings.librarian_name || 'Petugas'}
          </p>
        </div>
      </div>

      <p className="mt-6 text-[10px] text-center text-slate-400">
        Harap simpan bukti ini dan kembalikan buku tepat waktu dalam kondisi baik.
      </p>
    </div>
  );
}
