import {
  Database,
  Download,
  KeyRound,
  Moon,
  Pencil,
  Plus,
  Save,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest, setAuthToken, uploadImageFile } from '../lib/api';
import { ACCENT_PRESETS, applyThemeVariables } from '../lib/format';
import type { Category, SchoolClass, SchoolSettings, StaffAccount } from '../types';
import { ConfirmDialog, inputClass, labelClass, Modal } from './UiPrimitives';

interface SettingsPageProps {
  settings: SchoolSettings;
  categories: Category[];
  classes: SchoolClass[];
  currentUser: StaffAccount;
  onSettingsUpdated: (next: SchoolSettings) => void;
  onRefreshGlobal: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type SettingsTab = 'school' | 'rules' | 'categories' | 'classes' | 'staff' | 'backup';

export function SettingsPage({
  settings,
  categories,
  classes,
  currentUser,
  onSettingsUpdated,
  onRefreshGlobal,
  onNotify,
}: SettingsPageProps) {
  const isAdmin = currentUser.role === 'admin';
  const [tab, setTab] = useState<SettingsTab>(isAdmin ? 'school' : 'staff');
  const [form, setForm] = useState<SchoolSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  // Live preview of accent color & theme while editing
  function updateThemeField(nextAccent: string, nextMode: 'light' | 'dark') {
    setForm((prev) => ({ ...prev, accent_color: nextAccent, theme_mode: nextMode }));
    applyThemeVariables(nextAccent, nextMode);
  }

  async function saveSchoolSettings(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) {
      onNotify('error', 'Hanya Administrator yang dapat mengubah pengaturan sekolah.');
      return;
    }
    setSavingSettings(true);
    try {
      const updated = await apiRequest<SchoolSettings>('/api/settings', {
        method: 'PUT',
        body: {
          school_name: form.school_name,
          school_npsn: form.school_npsn,
          school_address: form.school_address,
          school_phone: form.school_phone,
          school_email: form.school_email,
          school_website: form.school_website,
          headmaster_name: form.headmaster_name,
          librarian_name: form.librarian_name,
          academic_year: form.academic_year,
          logo_url: form.logo_url,
          accent_color: form.accent_color,
          theme_mode: form.theme_mode,
          student_max_books: Number(form.student_max_books),
          student_loan_days: Number(form.student_loan_days),
          teacher_max_books: Number(form.teacher_max_books),
          teacher_loan_days: Number(form.teacher_loan_days),
          fine_per_day: Number(form.fine_per_day),
          max_renewals: Number(form.max_renewals),
          card_note: form.card_note,
        },
      });
      onSettingsUpdated(updated);
      onNotify('success', 'Pengaturan perpustakaan berhasil disimpan.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleLogoUpload(file?: File) {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadImageFile(file, 'logo');
      setForm((prev) => ({ ...prev, logo_url: url }));
      onNotify('success', 'Logo sekolah diunggah. Klik "Simpan Pengaturan" untuk menerapkan.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengunggah logo.');
    } finally {
      setUploadingLogo(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Pengaturan Sistem
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Sesuaikan identitas sekolah, logo, warna tampilan, kategori, kelas, aturan peminjaman, petugas, dan backup data.
        </p>
      </div>

      {/* Horizontal tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 text-xs overflow-x-auto max-w-full">
        {(
          [
            ['school', 'Sekolah & Tampilan'],
            ['rules', 'Aturan Peminjaman'],
            ['categories', 'Kategori Buku'],
            ['classes', 'Kelas & Unit'],
            ['staff', 'Petugas & Sandi'],
            ['backup', 'Backup & Migrasi'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: SCHOOL PROFILE & APPEARANCE */}
      {tab === 'school' && (
        <form
          onSubmit={saveSchoolSettings}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6"
        >
          {!isAdmin && (
            <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg px-3.5 py-2.5">
              Anda masuk sebagai Petugas. Hanya Administrator yang dapat mengubah profil sekolah dan tema.
            </p>
          )}

          {/* Logo & theme row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div className="lg:col-span-5 flex items-start gap-4">
              {form.logo_url ? (
                <img
                  src={form.logo_url}
                  alt="Logo sekolah"
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0"
                />
              ) : (
                <div className="w-20 h-20 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400 shrink-0">
                  Logo
                </div>
              )}
              <div className="space-y-2">
                <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Logo Sekolah
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ditampilkan di sidebar, login, kartu anggota, bukti pinjam, dan kop PDF.
                </p>
                {isAdmin && (
                  <div className="flex items-center gap-2 pt-1">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingLogo ? 'Mengunggah...' : 'Ganti Logo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={uploadingLogo}
                        onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                      />
                    </label>
                    {form.logo_url && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, logo_url: '' }))}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div>
                <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Warna Aksen Tampilan
                </p>
                <div className="mt-2.5 flex items-center gap-2.5 flex-wrap">
                  {ACCENT_PRESETS.map((preset) => {
                    const active = form.accent_color.toUpperCase() === preset.hex.toUpperCase();
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => updateThemeField(preset.hex, form.theme_mode)}
                        title={preset.name}
                        className={`w-8 h-8 rounded-lg transition-transform ${
                          active
                            ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-105'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                        aria-label={`Pilih warna ${preset.name}`}
                      />
                    );
                  })}
                  <label className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="color"
                      disabled={!isAdmin}
                      value={form.accent_color}
                      onChange={(e) => updateThemeField(e.target.value, form.theme_mode)}
                      className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span>{form.accent_color.toUpperCase()}</span>
                  </label>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Mode Tampilan Default
                </p>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => updateThemeField(form.accent_color, 'light')}
                    className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 font-medium ${
                      form.theme_mode === 'light'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    Terang
                  </button>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => updateThemeField(form.accent_color, 'dark')}
                    className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 font-medium ${
                      form.theme_mode === 'dark'
                        ? 'bg-slate-900 text-slate-100 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    Gelap
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Identity fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Nama Sekolah *</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={form.school_name}
                onChange={(e) => setForm({ ...form, school_name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Tahun Pelajaran *</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={form.academic_year}
                onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
                placeholder="2026/2027"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>NPSN</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.school_npsn}
                onChange={(e) => setForm({ ...form, school_npsn: e.target.value })}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>Telepon Sekolah</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.school_phone}
                onChange={(e) => setForm({ ...form, school_phone: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Email Perpustakaan</label>
              <input
                type="email"
                disabled={!isAdmin}
                value={form.school_email}
                onChange={(e) => setForm({ ...form, school_email: e.target.value })}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Alamat Lengkap Sekolah</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.school_address}
                onChange={(e) => setForm({ ...form, school_address: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Website Sekolah</label>
              <input
                type="url"
                disabled={!isAdmin}
                value={form.school_website}
                onChange={(e) => setForm({ ...form, school_website: e.target.value })}
                placeholder="https://sekolah.sch.id"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Nama Kepala Sekolah (Kop Laporan)</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.headmaster_name}
                onChange={(e) => setForm({ ...form, headmaster_name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Kepala / Penanggung Jawab Perpustakaan</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.librarian_name}
                onChange={(e) => setForm({ ...form, librarian_name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelClass}>Catatan pada Belakang Kartu Anggota</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.card_note}
                onChange={(e) => setForm({ ...form, card_note: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          {isAdmin && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2.5 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 2: LOAN RULES */}
      {tab === 'rules' && (
        <form
          onSubmit={saveSchoolSettings}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6 max-w-2xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Maks. Pinjam Siswa (eksemplar)</label>
              <input
                type="number"
                min={1}
                max={50}
                required
                disabled={!isAdmin}
                value={form.student_max_books}
                onChange={(e) => setForm({ ...form, student_max_books: Number(e.target.value) })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>Lama Pinjam Siswa (hari)</label>
              <input
                type="number"
                min={1}
                max={180}
                required
                disabled={!isAdmin}
                value={form.student_loan_days}
                onChange={(e) => setForm({ ...form, student_loan_days: Number(e.target.value) })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>Maks. Pinjam Guru / Staf (eksemplar)</label>
              <input
                type="number"
                min={1}
                max={100}
                required
                disabled={!isAdmin}
                value={form.teacher_max_books}
                onChange={(e) => setForm({ ...form, teacher_max_books: Number(e.target.value) })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>Lama Pinjam Guru / Staf (hari)</label>
              <input
                type="number"
                min={1}
                max={365}
                required
                disabled={!isAdmin}
                value={form.teacher_loan_days}
                onChange={(e) => setForm({ ...form, teacher_loan_days: Number(e.target.value) })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>Denda Keterlambatan (Rp / buku / hari)</label>
              <input
                type="number"
                min={0}
                step={100}
                required
                disabled={!isAdmin}
                value={form.fine_per_day}
                onChange={(e) => setForm({ ...form, fine_per_day: Number(e.target.value) })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>Maks. Perpanjangan per Transaksi</label>
              <input
                type="number"
                min={0}
                max={10}
                required
                disabled={!isAdmin}
                value={form.max_renewals}
                onChange={(e) => setForm({ ...form, max_renewals: Number(e.target.value) })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          {isAdmin && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2.5 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingSettings ? 'Menyimpan...' : 'Simpan Aturan'}</span>
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 3: CATEGORIES CRUD */}
      {tab === 'categories' && (
        <CategoriesManager
          categories={categories}
          isAdmin={isAdmin}
          onRefresh={onRefreshGlobal}
          onNotify={onNotify}
        />
      )}

      {/* TAB 4: CLASSES CRUD */}
      {tab === 'classes' && (
        <ClassesManager
          classes={classes}
          academicYear={settings.academic_year}
          isAdmin={isAdmin}
          onRefresh={onRefreshGlobal}
          onNotify={onNotify}
        />
      )}

      {/* TAB 5: STAFF & SECURITY */}
      {tab === 'staff' && (
        <StaffAndSecurityManager currentUser={currentUser} onNotify={onNotify} />
      )}

      {/* TAB 6: BACKUP & SUPABASE MIGRATION */}
      {tab === 'backup' && (
        <BackupManager isAdmin={isAdmin} onRestored={onRefreshGlobal} onNotify={onNotify} />
      )}
    </div>
  );
}

function CategoriesManager({
  categories,
  isAdmin,
  onRefresh,
  onNotify,
}: {
  categories: Category[];
  isAdmin: boolean;
  onRefresh: () => void;
  onNotify: (t: 'success' | 'error' | 'info', m: string) => void;
}) {
  const [editing, setEditing] = useState<Category | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [shelfPrefix, setShelfPrefix] = useState('A');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<Category | null>(null);

  function startEdit(c: Category) {
    setEditing(c);
    setCode(c.code);
    setName(c.name);
    setShelfPrefix(c.shelf_prefix);
    setDescription(c.description);
  }

  function resetForm() {
    setEditing(null);
    setCode('');
    setName('');
    setShelfPrefix('A');
    setDescription('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { code, name, shelf_prefix: shelfPrefix, description };
      if (editing) {
        await apiRequest(`/api/categories/${editing.id}`, { method: 'PUT', body });
        onNotify('success', `Kategori "${name}" diperbarui.`);
      } else {
        await apiRequest('/api/categories', { method: 'POST', body });
        onNotify('success', `Kategori "${name}" ditambahkan.`);
      }
      resetForm();
      onRefresh();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan kategori.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!delTarget) return;
    try {
      await apiRequest(`/api/categories/${delTarget.id}`, { method: 'DELETE' });
      onNotify('success', `Kategori "${delTarget.name}" dihapus.`);
      setDelTarget(null);
      onRefresh();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus kategori.');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5"
      >
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          {editing ? 'Edit Kategori' : 'Tambah Kategori Buku'}
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Kode *</label>
            <input
              type="text"
              required
              maxLength={12}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SEN"
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className={labelClass}>Awalan Rak</label>
            <input
              type="text"
              maxLength={8}
              value={shelfPrefix}
              onChange={(e) => setShelfPrefix(e.target.value.toUpperCase())}
              placeholder="I"
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>Nama Kategori *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Seni Budaya & Prakarya"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Keterangan</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Deskripsi singkat kategori"
            className={inputClass}
          />
        </div>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 h-9 text-xs font-semibold rounded-lg btn-accent inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Menyimpan...' : editing ? 'Simpan' : 'Tambah'}</span>
          </button>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Batal
            </button>
          )}
        </div>
      </form>

      <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Kode</th>
                <th className="py-3 px-3">Kategori</th>
                <th className="py-3 px-3">Rak</th>
                <th className="py-3 px-3 text-right">Koleksi</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {categories.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold">{c.code}</td>
                  <td className="py-2.5 px-3">
                    <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                      {c.name}
                    </p>
                    {c.description && (
                      <p className="text-xs text-slate-400 truncate max-w-xs">{c.description}</p>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500">
                    Rak {c.shelf_prefix}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {c.book_count ?? 0} jdl · {c.copy_count ?? 0} eks
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => startEdit(c)}
                      className="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label={`Edit kategori ${c.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setDelTarget(c)}
                        className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        aria-label={`Hapus kategori ${c.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(delTarget)}
        title="Hapus Kategori"
        message={`Hapus kategori "${delTarget?.name}"? Kategori yang masih memiliki buku tidak dapat dihapus.`}
        onConfirm={confirmDelete}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

function ClassesManager({
  classes,
  academicYear,
  isAdmin,
  onRefresh,
  onNotify,
}: {
  classes: SchoolClass[];
  academicYear: string;
  isAdmin: boolean;
  onRefresh: () => void;
  onNotify: (t: 'success' | 'error' | 'info', m: string) => void;
}) {
  const [editing, setEditing] = useState<SchoolClass | null>(null);
  const [name, setName] = useState('');
  const [memberType, setMemberType] = useState<'siswa' | 'guru'>('siswa');
  const [year, setYear] = useState(academicYear);
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<SchoolClass | null>(null);

  function resetForm() {
    setEditing(null);
    setName('');
    setMemberType('siswa');
    setYear(academicYear);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { name, member_type: memberType, academic_year: year };
      if (editing) {
        await apiRequest(`/api/classes/${editing.id}`, { method: 'PUT', body });
        onNotify('success', `Kelas/unit "${name}" diperbarui (anggota otomatis disinkronkan).`);
      } else {
        await apiRequest('/api/classes', { method: 'POST', body });
        onNotify('success', `Kelas/unit "${name}" ditambahkan.`);
      }
      resetForm();
      onRefresh();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan kelas/unit.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!delTarget) return;
    try {
      await apiRequest(`/api/classes/${delTarget.id}`, { method: 'DELETE' });
      onNotify('success', `Kelas/unit "${delTarget.name}" dihapus.`);
      setDelTarget(null);
      onRefresh();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus kelas/unit.');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5"
      >
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          {editing ? 'Edit Kelas / Unit' : 'Tambah Kelas / Unit'}
        </h2>
        <div>
          <label className={labelClass}>Nama Kelas / Unit *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: IX-C atau Guru IPA"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Kelompok Anggota</label>
          <select
            value={memberType}
            onChange={(e) => setMemberType(e.target.value as 'siswa' | 'guru')}
            className={inputClass}
          >
            <option value="siswa">Siswa</option>
            <option value="guru">Guru / Staf</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Tahun Pelajaran</label>
          <input
            type="text"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className={`${inputClass} font-mono`}
          />
        </div>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 h-9 text-xs font-semibold rounded-lg btn-accent inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Menyimpan...' : editing ? 'Simpan' : 'Tambah'}</span>
          </button>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Batal
            </button>
          )}
        </div>
      </form>

      <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Nama Kelas / Unit</th>
                <th className="py-3 px-3">Jenis</th>
                <th className="py-3 px-3">Tahun Pelajaran</th>
                <th className="py-3 px-3 text-right">Anggota</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {classes.map((cl) => (
                <tr key={cl.id}>
                  <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                    {cl.name}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                    {cl.member_type === 'guru' ? 'Guru / Staf' : 'Siswa'}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500">
                    {cl.academic_year}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                    {cl.member_count ?? 0}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(cl);
                        setName(cl.name);
                        setMemberType(cl.member_type);
                        setYear(cl.academic_year);
                      }}
                      className="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label={`Edit ${cl.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setDelTarget(cl)}
                        className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        aria-label={`Hapus ${cl.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(delTarget)}
        title="Hapus Kelas / Unit"
        message={`Hapus "${delTarget?.name}" dari daftar pilihan kelas? Data anggota yang sudah terdaftar tetap aman.`}
        onConfirm={confirmDelete}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

function StaffAndSecurityManager({
  currentUser,
  onNotify,
}: {
  currentUser: StaffAccount;
  onNotify: (t: 'success' | 'error' | 'info', m: string) => void;
}) {
  const isAdmin = currentUser.role === 'admin';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  const [staffList, setStaffList] = useState<StaffAccount[]>([]);
  const [staffModal, setStaffModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffAccount | null>(null);
  const [delStaff, setDelStaff] = useState<StaffAccount | null>(null);

  const [sUser, setSUser] = useState('');
  const [sName, setSName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sRole, setSRole] = useState<'admin' | 'petugas'>('petugas');
  const [sPass, setSPass] = useState('');
  const [sActive, setSActive] = useState(true);
  const [savingStaff, setSavingStaff] = useState(false);

  async function loadStaff() {
    if (!isAdmin) return;
    try {
      const rows = await apiRequest<StaffAccount[]>('/api/staff');
      setStaffList(rows);
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memuat daftar petugas.');
    }
  }

  useEffect(() => {
    loadStaff();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPass) {
      onNotify('error', 'Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setChangingPass(true);
    try {
      const res = await apiRequest<{ token: string }>('/api/auth/password', {
        method: 'POST',
        body: { current_password: currentPassword, new_password: newPassword },
      });
      if (res.token) setAuthToken(res.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPass('');
      onNotify('success', 'Kata sandi Anda berhasil diperbarui.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal mengganti kata sandi.');
    } finally {
      setChangingPass(false);
    }
  }

  function openNewStaff() {
    setEditingStaff(null);
    setSUser('');
    setSName('');
    setSEmail('');
    setSRole('petugas');
    setSPass('');
    setSActive(true);
    setStaffModal(true);
  }

  function openEditStaff(st: StaffAccount) {
    setEditingStaff(st);
    setSUser(st.username);
    setSName(st.full_name);
    setSEmail(st.email);
    setSRole(st.role);
    setSPass('');
    setSActive(Boolean(st.is_active));
    setStaffModal(true);
  }

  async function saveStaff(e: FormEvent) {
    e.preventDefault();
    setSavingStaff(true);
    try {
      if (editingStaff) {
        await apiRequest(`/api/staff/${editingStaff.id}`, {
          method: 'PUT',
          body: {
            full_name: sName.trim(),
            email: sEmail.trim(),
            role: sRole,
            is_active: sActive,
            password: sPass ? sPass : undefined,
          },
        });
        onNotify('success', `Akun petugas "${sName}" diperbarui.`);
      } else {
        await apiRequest('/api/staff', {
          method: 'POST',
          body: {
            username: sUser.trim(),
            full_name: sName.trim(),
            email: sEmail.trim(),
            role: sRole,
            password: sPass,
          },
        });
        onNotify('success', `Petugas "${sName}" berhasil ditambahkan.`);
      }
      setStaffModal(false);
      await loadStaff();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menyimpan akun petugas.');
    } finally {
      setSavingStaff(false);
    }
  }

  async function confirmDeleteStaff() {
    if (!delStaff) return;
    try {
      await apiRequest(`/api/staff/${delStaff.id}`, { method: 'DELETE' });
      onNotify('success', `Akun "${delStaff.full_name}" dihapus.`);
      setDelStaff(null);
      await loadStaff();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal menghapus akun.');
    }
  }

  return (
    <div className="space-y-5">
      {isAdmin && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daftar Akun Petugas & Administrator
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Kata sandi tersimpan dengan enkripsi acak (scrypt) di server.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewStaff}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Petugas</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5">Nama Lengkap</th>
                  <th className="py-2.5 px-3">Username</th>
                  <th className="py-2.5 px-3">Peran</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {staffList.map((st) => (
                  <tr key={st.id}>
                    <td className="py-2.5 px-5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {st.full_name}
                        {st.id === currentUser.id && (
                          <span className="text-xs text-slate-400 font-normal ml-1.5">(Anda)</span>
                        )}
                      </p>
                      {st.email && <p className="text-xs text-slate-400">{st.email}</p>}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs">{st.username}</td>
                    <td className="py-2.5 px-3 text-xs">
                      {st.role === 'admin' ? 'Administrator' : 'Petugas'}
                    </td>
                    <td className="py-2.5 px-3 text-xs font-medium">
                      {st.is_active ? (
                        <span className="text-emerald-700 dark:text-emerald-400">Aktif</span>
                      ) : (
                        <span className="text-slate-400">Nonaktif</span>
                      )}
                    </td>
                    <td className="py-2.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditStaff(st)}
                        className="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label={`Edit ${st.full_name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {st.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => setDelStaff(st)}
                          className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          aria-label={`Hapus ${st.full_name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Change own password */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 max-w-md space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-slate-500" />
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Ubah Kata Sandi Akun ({currentUser.username})
          </h2>
        </div>
        <div>
          <label className={labelClass}>Kata Sandi Saat Ini *</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Kata Sandi Baru (min. 6 karakter) *</label>
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Ulangi Kata Sandi Baru *</label>
          <input
            type="password"
            required
            minLength={6}
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            className={inputClass}
          />
        </div>
        <button
          type="submit"
          disabled={changingPass}
          className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent"
        >
          {changingPass ? 'Memperbarui...' : 'Perbarui Kata Sandi'}
        </button>
      </form>

      {/* Staff Add/Edit Modal */}
      <Modal
        open={staffModal}
        title={editingStaff ? 'Edit Akun Petugas' : 'Tambah Akun Petugas'}
        onClose={() => setStaffModal(false)}
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setStaffModal(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              form="staff-form"
              disabled={savingStaff}
              className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent"
            >
              {savingStaff ? 'Menyimpan...' : 'Simpan'}
            </button>
          </>
        }
      >
        <form id="staff-form" onSubmit={saveStaff} className="space-y-3.5">
          <div>
            <label className={labelClass}>Username *</label>
            <input
              type="text"
              required
              disabled={Boolean(editingStaff)}
              value={sUser}
              onChange={(e) => setSUser(e.target.value)}
              placeholder="petugas1"
              className={`${inputClass} font-mono disabled:opacity-60`}
            />
          </div>
          <div>
            <label className={labelClass}>Nama Lengkap *</label>
            <input
              type="text"
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Email (opsional)</label>
            <input
              type="email"
              value={sEmail}
              onChange={(e) => setSEmail(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Peran</label>
            <select
              value={sRole}
              onChange={(e) => setSRole(e.target.value as 'admin' | 'petugas')}
              className={inputClass}
            >
              <option value="petugas">Petugas (Kelola buku, anggota, transaksi, laporan)</option>
              <option value="admin">Administrator (Akses penuh termasuk pengaturan & backup)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>
              {editingStaff ? 'Reset Kata Sandi (kosongkan jika tidak diubah)' : 'Kata Sandi *'}
            </label>
            <input
              type="password"
              required={!editingStaff}
              minLength={sPass ? 6 : undefined}
              value={sPass}
              onChange={(e) => setSPass(e.target.value)}
              placeholder="Minimal 6 karakter"
              className={inputClass}
            />
          </div>
          {editingStaff && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={sActive}
                onChange={(e) => setSActive(e.target.checked)}
              />
              <span>Akun aktif (dapat masuk ke aplikasi)</span>
            </label>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(delStaff)}
        title="Hapus Akun Petugas"
        message={`Hapus akun "${delStaff?.full_name}" (${delStaff?.username}) secara permanen?`}
        onConfirm={confirmDeleteStaff}
        onCancel={() => setDelStaff(null)}
      />
    </div>
  );
}

function BackupManager({
  isAdmin,
  onRestored,
  onNotify,
}: {
  isAdmin: boolean;
  onRestored: () => void;
  onNotify: (t: 'success' | 'error' | 'info', m: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    filename: string;
    payload: any;
    counts: { books: number; members: number; loans: number };
  } | null>(null);

  if (!isAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-sm text-slate-500">
        Fitur backup, pemulihan data, dan ekspor SQL hanya dapat diakses oleh Administrator.
      </div>
    );
  }

  async function handleSelectRestoreFile(file?: File) {
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      if (!json?.data || !Array.isArray(json.data.books) || !Array.isArray(json.data.members)) {
        throw new Error('Struktur file backup JSON tidak dikenali.');
      }
      setPendingRestore({
        filename: file.name,
        payload: json,
        counts: {
          books: json.data.books.length,
          members: json.data.members.length,
          loans: Array.isArray(json.data.loans) ? json.data.loans.length : 0,
        },
      });
    } catch (err: any) {
      onNotify('error', err?.message || 'File JSON tidak valid.');
    }
  }

  async function executeRestore() {
    if (!pendingRestore) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ restored: Record<string, number> }>('/api/backup/restore', {
        method: 'POST',
        body: pendingRestore.payload,
      });
      onNotify(
        'success',
        `Backup dipulihkan: ${res.restored.books} buku, ${res.restored.members} anggota, ${res.restored.loans} transaksi.`
      );
      setPendingRestore(null);
      onRestored();
    } catch (err: any) {
      onNotify('error', err?.message || 'Gagal memulihkan data.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Database className="w-4 h-4 text-accent" />
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Cadangkan & Pulihkan Data (JSON)
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Unduh salinan lengkap seluruh kategori, kelas, katalog buku, anggota, transaksi sirkulasi, dan profil sekolah secara berkala. Akun petugas & kata sandi tetap terlindungi dan tidak ikut ditimpa saat restore.
        </p>
        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() =>
              apiDownload('/api/backup/export', 'backup-perpustakaan.json')
                .then(() => onNotify('success', 'File backup JSON berhasil diunduh.'))
                .catch((e) => onNotify('error', e.message))
            }
            className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Backup JSON</span>
          </button>
          <label className="cursor-pointer px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            <span>Pulihkan dari JSON</span>
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                handleSelectRestoreFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Ekspor SQL untuk Migrasi Supabase / PostgreSQL
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Saat ini data disimpan di database SQLite pada server aplikasi lokal (belum terhubung ke proyek Supabase atau hosting eksternal seperti Netlify/Vercel). Skema tabel, trigger pembaruan stok otomatis, dan kebijakan RLS telah disiapkan di file proyek{' '}
          <code className="font-mono text-slate-700 dark:text-slate-200">supabase/schema.sql</code>.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={() =>
              apiDownload('/api/backup/export-sql', 'supabase-backup-perpustakaan.sql')
                .then(() => onNotify('success', 'Skrip SQL PostgreSQL/Supabase berhasil diunduh.'))
                .catch((e) => onNotify('error', e.message))
            }
            className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Data SQL (PostgreSQL)</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        title="Konfirmasi Pemulihan Backup"
        message={
          pendingRestore
            ? `Memulihkan file "${pendingRestore.filename}" akan mengganti seluruh data saat ini dengan ${pendingRestore.counts.books} buku, ${pendingRestore.counts.members} anggota, dan ${pendingRestore.counts.loans} transaksi. Stok buku akan dihitung ulang otomatis. Lanjutkan?`
            : ''
        }
        confirmLabel="Ya, Pulihkan Data"
        busy={busy}
        onConfirm={executeRestore}
        onCancel={() => setPendingRestore(null)}
      />
    </div>
  );
}
