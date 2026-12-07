import { BookOpen, Eye, EyeOff, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '../lib/api';
import type { PublicBranding, StaffAccount } from '../types';
import { inputClass, labelClass } from './UiPrimitives';

interface AuthScreenProps {
  branding: PublicBranding;
  needsSetup: boolean;
  envAdminEnabled: boolean;
  onAuthenticated: (token: string, user: StaffAccount) => void;
}

export function AuthScreen({
  branding,
  needsSetup,
  envAdminEnabled,
  onAuthenticated,
}: AuthScreenProps) {
  const [username, setUsername] = useState(needsSetup ? 'admin' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [schoolName, setSchoolName] = useState(branding.school_name || 'SMP Negeri 1 Harapan');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (needsSetup) {
      if (password.length < 6) {
        setError('Kata sandi minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
      setBusy(true);
      try {
        const res = await apiRequest<{ token: string; user: StaffAccount }>('/api/auth/setup', {
          method: 'POST',
          skipAuth: true,
          body: {
            username: username.trim(),
            full_name: fullName.trim(),
            email: email.trim(),
            password,
            school_name: schoolName.trim(),
          },
        });
        onAuthenticated(res.token, res.user);
      } catch (err: any) {
        setError(err?.message || 'Gagal menyiapkan akun administrator.');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: StaffAccount }>('/api/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: { username: username.trim(), password },
      });
      onAuthenticated(res.token, res.user);
    } catch (err: any) {
      setError(err?.message || 'Username atau kata sandi salah.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950">
      {/* Left institutional showcase column */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-between p-10 xl:p-12 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-3.5">
            {branding.logo_url ? (
              <img
                src={branding.logo_url}
                alt={`Logo ${branding.school_name}`}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-white"
              />
            ) : (
              <div className="w-11 h-11 rounded-lg btn-accent flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display font-bold text-slate-900 dark:text-slate-50 text-base truncate">
                PustakaKu
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {branding.school_name}
              </p>
            </div>
          </div>

          <h1 className="mt-12 font-display font-bold text-3xl xl:text-[34px] leading-tight tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            Sistem Manajemen Perpustakaan Sekolah
          </h1>
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-md">
            Kelola katalog buku, keanggotaan siswa dan guru, sirkulasi peminjaman dengan pembaruan stok otomatis, cetak kartu anggota, serta laporan PDF dan Excel dari satu ruang kerja.
          </p>

          <dl className="mt-10 grid grid-cols-2 gap-6 pt-8 border-t border-slate-200 dark:border-slate-800 max-w-md">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Tahun Pelajaran</dt>
              <dd className="mt-1 font-mono font-semibold text-base text-slate-900 dark:text-slate-100 tabular-nums">
                {branding.academic_year}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Keamanan Akses</dt>
              <dd className="mt-1 font-medium text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Sandi terenkripsi</span>
              </dd>
            </div>
          </dl>
        </div>

        {/* Visual strip of 3 curated book covers */}
        <div className="pt-8">
          <div className="grid grid-cols-3 gap-3 max-w-sm">
            <img
              src="/src/assets/images/cover_sastra_nusantara_1796652380305.jpg"
              alt="Ilustrasi koleksi sastra"
              referrerPolicy="no-referrer"
              className="aspect-[3/4] w-full rounded-md object-cover border border-slate-200 dark:border-slate-800"
            />
            <img
              src="/src/assets/images/cover_sains_biologi_1796652382626.jpg"
              alt="Ilustrasi koleksi sains"
              referrerPolicy="no-referrer"
              className="aspect-[3/4] w-full rounded-md object-cover border border-slate-200 dark:border-slate-800"
            />
            <img
              src="/src/assets/images/cover_sejarah_maritim_1796652384609.jpg"
              alt="Ilustrasi koleksi sejarah"
              referrerPolicy="no-referrer"
              className="aspect-[3/4] w-full rounded-md object-cover border border-slate-200 dark:border-slate-800"
            />
          </div>
          <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">
            Seluruh identitas sekolah, logo, warna tampilan, dan aturan peminjaman dapat disesuaikan setelah masuk.
          </p>
        </div>
      </div>

      {/* Right auth form column */}
      <div className="lg:col-span-7 xl:col-span-7 flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md">
          {/* Mobile header */}
          <div className="flex lg:hidden items-center gap-3 mb-7">
            {branding.logo_url ? (
              <img
                src={branding.logo_url}
                alt={`Logo ${branding.school_name}`}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-white"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg btn-accent flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display font-bold text-slate-900 dark:text-slate-50 text-base">
                PustakaKu
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {branding.school_name} · {branding.academic_year}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                {needsSetup ? 'Siapkan Akun Admin Pertama' : 'Masuk Petugas Perpustakaan'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {needsSetup
                  ? 'Buat akun administrator utama untuk mengamankan data perpustakaan sekolah Anda. Formulir ini hanya muncul sekali.'
                  : envAdminEnabled
                    ? 'Masuk menggunakan akun admin (sandi server) atau akun petugas yang telah didaftarkan.'
                    : 'Masukkan username atau email serta kata sandi petugas Anda.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 leading-relaxed"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {needsSetup && (
                <>
                  <div>
                    <label htmlFor="setup-school" className={labelClass}>
                      Nama Sekolah
                    </label>
                    <input
                      id="setup-school"
                      type="text"
                      required
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="Contoh: SMP Negeri 2 Darmaraja"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-fullname" className={labelClass}>
                      Nama Lengkap Kepala / Admin Perpustakaan
                    </label>
                    <input
                      id="setup-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Contoh: Siti Rahmawati, S.I.Pust."
                      className={inputClass}
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-username" className={labelClass}>
                  {needsSetup ? 'Username Admin' : 'Username atau Email'}
                </label>
                <input
                  id="auth-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={needsSetup ? 'admin' : 'Masukkan username'}
                  className={inputClass}
                />
              </div>

              {needsSetup && (
                <div>
                  <label htmlFor="setup-email" className={labelClass}>
                    Email (opsional)
                  </label>
                  <input
                    id="setup-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@sekolah.sch.id"
                    className={inputClass}
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-password" className={labelClass}>
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={needsSetup ? 6 : 1}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={needsSetup ? 'Minimal 6 karakter' : 'Masukkan kata sandi'}
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {needsSetup && (
                <div>
                  <label htmlFor="setup-confirm" className={labelClass}>
                    Ulangi Kata Sandi
                  </label>
                  <input
                    id="setup-confirm"
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang kata sandi"
                    className={inputClass}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 mt-2 rounded-lg btn-accent text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {needsSetup ? <UserPlus className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>
                  {busy
                    ? 'Memproses...'
                    : needsSetup
                      ? 'Buat Akun Admin & Masuk'
                      : 'Masuk ke Aplikasi'}
                </span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
