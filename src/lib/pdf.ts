import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Book, Loan, Member, SchoolSettings } from '../types';
import { formatDateId, formatRupiah, hexToRgb, todayLocalIso } from './format';

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function renderReportHeader(
  doc: jsPDF,
  settings: SchoolSettings,
  title: string,
  subtitle: string
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const { r, g, b } = hexToRgb(settings.accent_color || '#1D4ED8');

  let textX = 14;
  if (settings.logo_url) {
    const logoData = await loadImageAsDataUrl(settings.logo_url);
    if (logoData) {
      try {
        doc.addImage(logoData, 'JPEG', 14, 11, 16, 16);
        textX = 34;
      } catch {
        // ignore logo failure
      }
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.school_name || 'Perpustakaan Sekolah', textX, 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const addrParts = [
    settings.school_address,
    settings.school_npsn ? `NPSN: ${settings.school_npsn}` : '',
    settings.school_phone ? `Telp: ${settings.school_phone}` : '',
  ].filter(Boolean);
  doc.text(addrParts.join(' · '), textX, 21.5, { maxWidth: pageWidth - textX - 14 });
  doc.text(
    `Tahun Pelajaran ${settings.academic_year} · Dicetak ${formatDateId(todayLocalIso(), true)}`,
    textX,
    26
  );

  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.7);
  doc.line(14, 30.5, pageWidth - 14, 30.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, 37.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, 14, 42.5);

  return 47;
}

function renderSignatureBlock(doc: jsPDF, settings: SchoolSettings, startY: number): void {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = startY + 12;
  if (y + 32 > pageHeight - 10) {
    doc.addPage();
    y = 24;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);

  // Left: Kepala Sekolah
  doc.text('Mengetahui,', 22, y);
  doc.text('Kepala Sekolah', 22, y + 4.5);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.headmaster_name || '( ________________________ )', 22, y + 23);

  // Right: Petugas Perpustakaan
  const rightX = pageWidth - 78;
  doc.setFont('helvetica', 'normal');
  doc.text(`Tanggal: ${formatDateId(todayLocalIso(), true)}`, rightX, y);
  doc.text('Kepala / Petugas Perpustakaan', rightX, y + 4.5);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.librarian_name || '( ________________________ )', rightX, y + 23);
}

function addPageNumbers(doc: jsPDF, schoolName: string): void {
  const total = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`Perpustakaan ${schoolName}`, 14, pageHeight - 7);
    doc.text(`Halaman ${i} dari ${total}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
  }
}

export async function exportBooksPdf(books: Book[], settings: SchoolSettings): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const { r, g, b } = hexToRgb(settings.accent_color || '#1D4ED8');

  const totalCopies = books.reduce((s, item) => s + item.stock_total, 0);
  const availCopies = books.reduce((s, item) => s + item.stock_available, 0);

  const startY = await renderReportHeader(
    doc,
    settings,
    'LAPORAN DATA KOLEKSI BUKU',
    `Total ${books.length} judul · ${totalCopies} eksemplar · ${availCopies} tersedia · ${
      totalCopies - availCopies
    } sedang dipinjam`
  );

  autoTable(doc, {
    startY,
    head: [['No', 'Kode', 'Judul Buku', 'Kategori', 'Pengarang', 'Penerbit', 'Thn', 'Rak', 'Total', 'Sedia', 'Pinjam']],
    body: books.map((bk, idx) => [
      idx + 1,
      bk.code,
      bk.title,
      bk.category_name || '-',
      bk.author,
      bk.publisher || '-',
      bk.publish_year,
      bk.shelf_location || '-',
      bk.stock_total,
      bk.stock_available,
      Math.max(0, bk.stock_total - bk.stock_available),
    ]),
    styles: { fontSize: 8, cellPadding: 2.3, textColor: [30, 41, 59] },
    headStyles: { fillColor: [r, g, b], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 24, font: 'courier', fontSize: 7.5 },
      6: { halign: 'center', cellWidth: 12 },
      7: { cellWidth: 18 },
      8: { halign: 'right', cellWidth: 13 },
      9: { halign: 'right', cellWidth: 13 },
      10: { halign: 'right', cellWidth: 14 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || startY + 20;
  renderSignatureBlock(doc, settings, finalY);
  addPageNumbers(doc, settings.school_name);
  doc.save(`laporan-koleksi-buku-${todayLocalIso()}.pdf`);
}

export async function exportMembersPdf(members: Member[], settings: SchoolSettings): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const { r, g, b } = hexToRgb(settings.accent_color || '#1D4ED8');

  const students = members.filter((m) => m.member_type === 'siswa').length;
  const teachers = members.filter((m) => m.member_type === 'guru').length;

  const startY = await renderReportHeader(
    doc,
    settings,
    'LAPORAN DATA ANGGOTA PERPUSTAKAAN',
    `Total ${members.length} anggota · ${students} siswa · ${teachers} guru/staf`
  );

  autoTable(doc, {
    startY,
    head: [['No', 'Kode', 'NIS / NIP', 'Nama Lengkap', 'Jenis', 'Kelas / Unit', 'L/P', 'Telepon', 'Status', 'Bergabung']],
    body: members.map((m, idx) => [
      idx + 1,
      m.member_code,
      m.identity_number || '-',
      m.full_name,
      m.member_type === 'guru' ? 'Guru' : 'Siswa',
      m.class_name || '-',
      m.gender,
      m.phone || '-',
      m.status === 'aktif' ? 'Aktif' : 'Nonaktif',
      formatDateId(m.joined_at),
    ]),
    styles: { fontSize: 8, cellPadding: 2.3, textColor: [30, 41, 59] },
    headStyles: { fillColor: [r, g, b], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 22, font: 'courier', fontSize: 7.5 },
      6: { halign: 'center', cellWidth: 10 },
      8: { cellWidth: 18 },
      9: { cellWidth: 25 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || startY + 20;
  renderSignatureBlock(doc, settings, finalY);
  addPageNumbers(doc, settings.school_name);
  doc.save(`laporan-anggota-${todayLocalIso()}.pdf`);
}

export async function exportLoansPdf(
  loans: Loan[],
  settings: SchoolSettings,
  options?: { title?: string; dateRangeLabel?: string; filenamePrefix?: string }
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const { r, g, b } = hexToRgb(settings.accent_color || '#1D4ED8');

  const totalFine = loans.reduce(
    (sum, l) => sum + (l.status === 'dipinjam' ? l.estimated_fine : l.fine_amount),
    0
  );
  const startY = await renderReportHeader(
    doc,
    settings,
    options?.title || 'LAPORAN TRANSAKSI PEMINJAMAN & PENGEMBALIAN',
    `${options?.dateRangeLabel ? options.dateRangeLabel + ' · ' : ''}Total ${
      loans.length
    } transaksi · Total denda/estimasi ${formatRupiah(totalFine)}`
  );

  autoTable(doc, {
    startY,
    head: [
      [
        'No',
        'Kode Transaksi',
        'Anggota',
        'Kelas',
        'Judul Buku',
        'Jml',
        'Pinjam',
        'Batas',
        'Kembali',
        'Status',
        'Telat',
        'Denda',
      ],
    ],
    body: loans.map((l, idx) => {
      const fine = l.status === 'dipinjam' ? l.estimated_fine : l.fine_amount;
      const statusText =
        l.status === 'dipinjam'
          ? l.is_overdue
            ? 'Terlambat'
            : 'Dipinjam'
          : l.status === 'dikembalikan'
            ? 'Dikembalikan'
            : 'Hilang';
      return [
        idx + 1,
        l.loan_code,
        `${l.member_name} (${l.member_code})`,
        l.member_class || '-',
        l.book_title,
        l.quantity,
        formatDateId(l.borrow_date),
        formatDateId(l.due_date),
        l.return_date ? formatDateId(l.return_date) : '—',
        statusText,
        l.days_late > 0 ? `${l.days_late} hr` : '—',
        fine > 0 ? formatRupiah(fine) : '—',
      ];
    }),
    styles: { fontSize: 7.7, cellPadding: 2.1, textColor: [30, 41, 59] },
    headStyles: { fillColor: [r, g, b], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { cellWidth: 27, font: 'courier', fontSize: 7 },
      5: { halign: 'center', cellWidth: 10 },
      10: { halign: 'right', cellWidth: 13 },
      11: { halign: 'right', cellWidth: 22 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || startY + 20;
  renderSignatureBlock(doc, settings, finalY);
  addPageNumbers(doc, settings.school_name);
  doc.save(`${options?.filenamePrefix || 'laporan-transaksi'}-${todayLocalIso()}.pdf`);
}
