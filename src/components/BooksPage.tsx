import {
  BookPlus,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest, uploadImageFile } from '../lib/api';
import { formatNumber } from '../lib/format';
import type { Book, Category } from '../types';
import { BookCover } from './BookCover';
import {
  ConfirmDialog,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  TableSkeleton,
} from './UiPrimitives';

interface BooksPageProps {
  categories: Category[];
  onRefreshGlobal: () => void;
  onBorrowBook: (book: Book) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const PRESET_COVERS = [
  { label: 'Sastra', url: '/src/assets/images/cover_sastra_nusantara_1796652380305.jpg' },
  { label: 'Matematika', url: '/src/assets/images/cover_matematika_modern_1796652380877.jpg' },
  { label: 'Sains', url: '/src/assets/images/cover_sains_biologi_1796652382626.jpg' },
  { label: 'Sejarah', url: '/src/assets/images/cover_sejarah_maritim_1796652384609.jpg' },
  { label: 'Informatika', url: '/src/assets/images/cover_informatika_kode_1796652383966.jpg' },
];

export function BooksPage({
  categories,
  onRefreshGlobal,
  onBorrowBook,
  onNotify,
}: BooksPageProps) {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [availability, setAvailability] = useState<'all' | 'available' | 'borrowed' | 'empty'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Book | null>(null);
  const [detailBook, setDetailBook] = useState<Book | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadBooks() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (categoryId) params.set('category_id', categoryId);
      if (availability !== 'all') params.set('availability', availability);
      const rows = await apiRequest<Book[]>(`/api/books?${params.toString()}`);
      setBooks(rows);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memuat katalog buku.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadBooks();
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, categoryId, availability]);

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/books/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', `Buku "${deleteTarget.title}" berhasil dihapus.`);
      setDeleteTarget(null);
      await loadBooks();
      onRefreshGlobal();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus buku.');
    } finally {
      setDeleting(false);
    }
  }

  const totalCopies = books.reduce((s, b) => s + b.stock_total, 0);
  const totalAvail = books.reduce((s, b) => s + b.stock_available, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Katalog Buku
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {formatNumber(books.length)} judul · {formatNumber(totalCopies)} eksemplar ·{' '}
            {formatNumber(totalAvail)} tersedia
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
          <span>Tambah Buku</span>
        </button>
      </div>

      {/* Filter toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul, kode buku, pengarang, ISBN..."
              className={`${inputClass} pl-9 h-9 text-xs`}
            />
          </div>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="Filter kategori"
            className={`${inputClass} h-9 text-xs sm:w-52`}
          >
            <option value="">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
            {(
              [
                ['all', 'Semua'],
                ['available', 'Tersedia'],
                ['borrowed', 'Dipinjam'],
                ['empty', 'Habis'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setAvailability(val)}
                className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                  availability === val
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
              aria-label="Tampilan tabel"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
              aria-label="Tampilan katalog sampul"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <TableSkeleton rows={7} cols={6} />
        </div>
      ) : books.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <EmptyState
            title="Buku tidak ditemukan"
            description="Belum ada buku yang sesuai dengan pencarian atau filter yang dipilih."
            actionLabel={query || categoryId || availability !== 'all' ? 'Reset Filter' : 'Tambah Buku Pertama'}
            onAction={() => {
              if (query || categoryId || availability !== 'all') {
                setQuery('');
                setCategoryId('');
                setAvailability('all');
              } else {
                setEditing(null);
                setFormOpen(true);
              }
            }}
          />
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Buku</th>
                  <th className="py-3 px-3">Kode</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3">Penerbit · Tahun</th>
                  <th className="py-3 px-3">Rak</th>
                  <th className="py-3 px-3 text-right">Stok</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {books.map((bk) => {
                  const borrowed = Math.max(0, bk.stock_total - bk.stock_available);
                  return (
                    <tr
                      key={bk.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => setDetailBook(bk)}
                          className="flex items-center gap-3 text-left group min-w-[220px]"
                        >
                          <BookCover
                            src={bk.cover_url}
                            title={bk.title}
                            categoryCode={bk.category_code}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-accent transition-colors truncate max-w-[280px]">
                              {bk.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[280px]">
                              {bk.author}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {bk.code}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {bk.category_name}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {bk.publisher || '—'} ·{' '}
                        <span className="font-mono tabular-nums">{bk.publish_year}</span>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {bk.shelf_location || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <p
                          className={`text-xs font-mono font-semibold tabular-nums ${
                            bk.stock_available === 0
                              ? 'text-red-600 dark:text-red-400'
                              : bk.stock_available <= 2
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {bk.stock_available} / {bk.stock_total}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {borrowed > 0 ? `${borrowed} dipinjam` : 'Tersedia'}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={bk.stock_available === 0}
                            onClick={() => onBorrowBook(bk)}
                            title="Pinjamkan buku ini"
                            className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Pinjam
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(bk);
                              setFormOpen(true);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800"
                            aria-label={`Edit ${bk.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(bk)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40"
                            aria-label={`Hapus ${bk.title}`}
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
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
          {books.map((bk) => (
            <div
              key={bk.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div>
                <button
                  type="button"
                  onClick={() => setDetailBook(bk)}
                  className="block w-full text-left group"
                >
                  <BookCover
                    src={bk.cover_url}
                    title={bk.title}
                    author={bk.author}
                    categoryCode={bk.category_code}
                    size="md"
                  />
                  <h3 className="mt-2.5 font-display text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 group-hover:text-accent transition-colors leading-snug">
                    {bk.title}
                  </h3>
                </button>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {bk.author}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400 truncate font-mono">
                  {bk.code} · {bk.publish_year}
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-mono font-semibold tabular-nums ${
                    bk.stock_available === 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {bk.stock_available}/{bk.stock_total} sedia
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={bk.stock_available === 0}
                    onClick={() => onBorrowBook(bk)}
                    className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                    title="Pinjamkan buku"
                    aria-label={`Pinjam ${bk.title}`}
                  >
                    <BookPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(bk);
                      setFormOpen(true);
                    }}
                    className="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label={`Edit ${bk.title}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Book Detail Modal */}
      <Modal
        open={Boolean(detailBook)}
        title={detailBook?.title || ''}
        subtitle={detailBook ? `${detailBook.code} · ${detailBook.category_name}` : ''}
        onClose={() => setDetailBook(null)}
        maxWidth="max-w-xl"
        footer={
          detailBook && (
            <>
              <button
                type="button"
                onClick={() => {
                  const target = detailBook;
                  setDetailBook(null);
                  setEditing(target);
                  setFormOpen(true);
                }}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Edit Buku
              </button>
              <button
                type="button"
                disabled={detailBook.stock_available === 0}
                onClick={() => {
                  const target = detailBook;
                  setDetailBook(null);
                  onBorrowBook(target);
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent"
              >
                {detailBook.stock_available > 0 ? 'Pinjamkan Buku Ini' : 'Stok Habis'}
              </button>
            </>
          )
        }
      >
        {detailBook && (
          <div className="flex flex-col sm:flex-row gap-5">
            <BookCover
              src={detailBook.cover_url}
              title={detailBook.title}
              author={detailBook.author}
              categoryCode={detailBook.category_code}
              size="lg"
              className="mx-auto sm:mx-0"
            />
            <div className="flex-1 space-y-3 text-sm">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                <div>
                  <dt className="text-slate-400">Pengarang</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {detailBook.author}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Penerbit</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {detailBook.publisher || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Tahun Terbit</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums">
                    {detailBook.publish_year}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">ISBN</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                    {detailBook.isbn || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Lokasi Rak</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                    {detailBook.shelf_location || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Halaman</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums">
                    {detailBook.pages > 0 ? `${detailBook.pages} hlm` : '—'}
                  </dd>
                </div>
                <div className="col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-6">
                  <div>
                    <dt className="text-slate-400">Stok Total</dt>
                    <dd className="font-mono text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                      {detailBook.stock_total}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Tersedia</dt>
                    <dd className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {detailBook.stock_available}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Sedang Dipinjam</dt>
                    <dd className="font-mono text-base font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      {Math.max(0, detailBook.stock_total - detailBook.stock_available)}
                    </dd>
                  </div>
                </div>
              </dl>
              {detailBook.description && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
                  {detailBook.description}
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Add / Edit Book Modal */}
      {formOpen && (
        <BookFormModal
          book={editing}
          categories={categories}
          onClose={() => setFormOpen(false)}
          onSaved={async () => {
            setFormOpen(false);
            await loadBooks();
            onRefreshGlobal();
          }}
          onNotify={onNotify}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Buku"
        message={`Anda yakin ingin menghapus "${deleteTarget?.title}" (${deleteTarget?.code})? Buku yang masih memiliki riwayat peminjaman tidak dapat dihapus demi arsip.`}
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function BookFormModal({
  book,
  categories,
  onClose,
  onSaved,
  onNotify,
}: {
  book: Book | null;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const defaultCatId = book?.category_id || categories[0]?.id || 1;
  const [code, setCode] = useState(book?.code || '');
  const [isbn, setIsbn] = useState(book?.isbn || '');
  const [title, setTitle] = useState(book?.title || '');
  const [categoryId, setCategoryId] = useState(String(defaultCatId));
  const [author, setAuthor] = useState(book?.author || '');
  const [publisher, setPublisher] = useState(book?.publisher || '');
  const [publishYear, setPublishYear] = useState(String(book?.publish_year || new Date().getFullYear()));
  const [pages, setPages] = useState(String(book?.pages || ''));
  const [shelfLocation, setShelfLocation] = useState(book?.shelf_location || '');
  const [stockTotal, setStockTotal] = useState(String(book?.stock_total ?? 5));
  const [coverUrl, setCoverUrl] = useState(book?.cover_url || '');
  const [description, setDescription] = useState(book?.description || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function suggestCode(catIdStr: string) {
    try {
      const res = await apiRequest<{ code: string }>(
        `/api/books/next-code?category_id=${encodeURIComponent(catIdStr)}`
      );
      setCode(res.code);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (!book && defaultCatId) {
      suggestCode(String(defaultCatId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleFileSelect(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file, 'cover');
      setCoverUrl(url);
      onNotify('success', 'Foto sampul berhasil diunggah.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengunggah sampul.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        isbn: isbn.trim(),
        title: title.trim(),
        category_id: Number(categoryId),
        author: author.trim(),
        publisher: publisher.trim(),
        publish_year: Number(publishYear) || new Date().getFullYear(),
        pages: Number(pages) || 0,
        shelf_location: shelfLocation.trim(),
        stock_total: Number(stockTotal),
        cover_url: coverUrl.trim(),
        description: description.trim(),
      };
      if (book) {
        await apiRequest(`/api/books/${book.id}`, { method: 'PUT', body: payload });
        onNotify('success', `Data buku "${payload.title}" berhasil diperbarui.`);
      } else {
        await apiRequest('/api/books', { method: 'POST', body: payload });
        onNotify('success', `Buku "${payload.title}" berhasil ditambahkan.`);
      }
      onSaved();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan data buku.');
    } finally {
      setSaving(false);
    }
  }

  const selectedCat = categories.find((c) => String(c.id) === categoryId);

  return (
    <Modal
      open
      title={book ? 'Edit Data Buku' : 'Tambah Koleksi Buku'}
      subtitle={
        book
          ? `Sedang dipinjam: ${Math.max(0, book.stock_total - book.stock_available)} eksemplar`
          : 'Lengkapi informasi bibliografi dan stok eksemplar.'
      }
      onClose={onClose}
      maxWidth="max-w-2xl"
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
            form="book-form"
            disabled={saving || uploading}
            className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent"
          >
            {saving ? 'Menyimpan...' : book ? 'Simpan Perubahan' : 'Simpan Buku'}
          </button>
        </>
      }
    >
      <form id="book-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          {/* Cover uploader column */}
          <div className="sm:col-span-4 flex flex-col items-center">
            <BookCover
              src={coverUrl}
              title={title || 'Judul Buku'}
              author={author}
              categoryCode={selectedCat?.code}
              size="lg"
            />
            <label className="mt-3 w-full cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Mengunggah...' : 'Unggah Sampul'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
              />
            </label>
            <div className="mt-2 flex flex-wrap justify-center gap-1">
              {PRESET_COVERS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setCoverUrl(p.url)}
                  className="text-[10px] px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  {p.label}
                </button>
              ))}
              {coverUrl && (
                <button
                  type="button"
                  onClick={() => setCoverUrl('')}
                  className="text-[10px] px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-red-600"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Fields column */}
          <div className="sm:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelClass}>Kategori *</label>
              <select
                required
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  if (!book) suggestCode(e.target.value);
                }}
                className={inputClass}
              >
                {categories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Kode Buku *</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="BK-FIK-001"
                  className={`${inputClass} font-mono`}
                />
                {!book && (
                  <button
                    type="button"
                    onClick={() => suggestCode(categoryId)}
                    title="Buat kode otomatis"
                    className="px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Judul Buku *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Masukkan judul lengkap buku"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Pengarang *</label>
              <input
                type="text"
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Nama pengarang"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Penerbit</label>
              <input
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="Nama penerbit"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Tahun Terbit *</label>
              <input
                type="number"
                required
                min={1900}
                max={2100}
                value={publishYear}
                onChange={(e) => setPublishYear(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>Stok Total (Eksemplar) *</label>
              <input
                type="number"
                required
                min={book ? Math.max(0, book.stock_total - book.stock_available) : 0}
                max={100000}
                value={stockTotal}
                onChange={(e) => setStockTotal(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>ISBN</label>
              <input
                type="text"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="978-xxx-xxx-xxx-x"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>Lokasi Rak</label>
              <input
                type="text"
                value={shelfLocation}
                onChange={(e) => setShelfLocation(e.target.value)}
                placeholder={`Rak ${selectedCat?.shelf_prefix || 'A'}-01`}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Jumlah Halaman</label>
              <input
                type="number"
                min={0}
                value={pages}
                onChange={(e) => setPages(e.target.value)}
                placeholder="250"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>URL Sampul (opsional)</label>
              <input
                type="text"
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="https://... atau unggah file"
                className={inputClass}
              />
            </div>
          </div>
        </div>

        <div>
          <label className={labelClass}>Sinopsis / Keterangan</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ringkasan singkat isi buku atau catatan kondisi koleksi..."
            className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>
      </form>
    </Modal>
  );
}
