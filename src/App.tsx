import {
  ArrowLeftRight,
  BookMarked,
  BookOpen,
  ClockAlert,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { BooksPage } from './components/BooksPage';
import { DashboardPage } from './components/DashboardPage';
import { LoansPage, NewLoanModal, ReturnLoanModal } from './components/LoansPage';
import { MembersPage } from './components/MembersPage';
import { PrintModal, type PrintTarget } from './components/PrintModal';
import { ReportsPage } from './components/ReportsPage';
import { SettingsPage } from './components/SettingsPage';
import { ToastStack, type ToastItem } from './components/UiPrimitives';
import { apiRequest, setAuthToken, setUnauthorizedHandler } from './lib/api';
import { applyThemeVariables } from './lib/format';
import type {
  ActivePage,
  Book,
  Category,
  DashboardData,
  Loan,
  Member,
  PublicBranding,
  SchoolClass,
  SchoolSettings,
  StaffAccount,
} from './types';

const DEFAULT_BRANDING: PublicBranding = {
  school_name: 'SMP Negeri 1 Harapan',
  academic_year: '2026/2027',
  logo_url: '/src/assets/images/school_emblem_default_1796652378644.jpg',
  accent_color: '#1D4ED8',
  theme_mode: 'light',
};

const NAV_ITEMS: Array<{
  id: ActivePage;
  label: string;
  icon: typeof LayoutDashboard;
  group: 'main' | 'sirkulasi' | 'sistem';
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'main' },
  { id: 'books', label: 'Katalog Buku', icon: BookOpen, group: 'main' },
  { id: 'members', label: 'Anggota', icon: Users, group: 'main' },
  { id: 'loans', label: 'Transaksi', icon: ArrowLeftRight, group: 'sirkulasi' },
  { id: 'borrowed', label: 'Sedang Dipinjam', icon: BookMarked, group: 'sirkulasi' },
  { id: 'overdue', label: 'Keterlambatan', icon: ClockAlert, group: 'sirkulasi' },
  { id: 'reports', label: 'Laporan', icon: FileBarChart2, group: 'sistem' },
  { id: 'settings', label: 'Pengaturan', icon: Settings, group: 'sistem' },
];

export default function App() {
  const [booting, setBooting] = useState(true);
  const [branding, setBranding] = useState<PublicBranding>(DEFAULT_BRANDING);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [envAdminEnabled, setEnvAdminEnabled] = useState(false);
  const [user, setUser] = useState<StaffAccount | null>(null);

  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Global modals
  const [newLoanOpen, setNewLoanOpen] = useState(false);
  const [loanInitMember, setLoanInitMember] = useState<Member | null>(null);
  const [loanInitBook, setLoanInitBook] = useState<Book | null>(null);
  const [returnTarget, setReturnTarget] = useState<{
    loan: Loan;
    after?: () => void;
  } | null>(null);
  const [printTarget, setPrintTarget] = useState<PrintTarget>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load initial branding & auth status
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      notify('info', 'Sesi Anda telah berakhir. Silakan masuk kembali.');
    });

    Promise.all([
      apiRequest<PublicBranding>('/api/public/branding', { skipAuth: true }),
      apiRequest<{ needsSetup: boolean; envAdminEnabled: boolean }>('/api/auth/status', {
        skipAuth: true,
      }),
    ])
      .then(([b, authStatus]) => {
        setBranding(b);
        setNeedsSetup(authStatus.needsSetup);
        setEnvAdminEnabled(authStatus.envAdminEnabled);
        applyThemeVariables(b.accent_color, b.theme_mode);
        document.title = `${b.school_name} — PustakaKu`;
      })
      .catch(() => {
        applyThemeVariables(DEFAULT_BRANDING.accent_color, DEFAULT_BRANDING.theme_mode);
      })
      .finally(() => setBooting(false));

    return () => setUnauthorizedHandler(null);
  }, [notify]);

  const loadWorkspaceData = useCallback(async () => {
    setDashLoading(true);
    setDashError(null);
    try {
      const [s, cats, cls, dash] = await Promise.all([
        apiRequest<SchoolSettings>('/api/settings'),
        apiRequest<Category[]>('/api/categories'),
        apiRequest<SchoolClass[]>('/api/classes'),
        apiRequest<DashboardData>('/api/dashboard'),
      ]);
      setSettings(s);
      setBranding({
        school_name: s.school_name,
        academic_year: s.academic_year,
        logo_url: s.logo_url,
        accent_color: s.accent_color,
        theme_mode: s.theme_mode,
      });
      applyThemeVariables(s.accent_color, s.theme_mode);
      document.title = `${s.school_name} — PustakaKu`;
      setCategories(cats);
      setClasses(cls);
      setDashboard(dash);
    } catch (err: any) {
      setDashError(err?.message || 'Gagal memuat data perpustakaan.');
    } finally {
      setDashLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadWorkspaceData();
    }
  }, [user, loadWorkspaceData]);

  function handleAuthenticated(token: string, loggedUser: StaffAccount) {
    setAuthToken(token);
    setNeedsSetup(false);
    setUser(loggedUser);
    setActivePage('dashboard');
    notify('success', `Selamat datang, ${loggedUser.full_name}.`);
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setSettings(null);
    setDashboard(null);
    setMobileNavOpen(false);
  }

  async function toggleDarkMode() {
    if (!settings) return;
    const nextMode = settings.theme_mode === 'dark' ? 'light' : 'dark';
    const nextSettings = { ...settings, theme_mode: nextMode as 'light' | 'dark' };
    setSettings(nextSettings);
    applyThemeVariables(settings.accent_color, nextMode);
    try {
      await apiRequest('/api/settings/theme', {
        method: 'PATCH',
        body: { theme_mode: nextMode },
      });
    } catch {
      // keep local preview if failed
    }
  }

  function refreshAll() {
    loadWorkspaceData();
    setRefreshSignal((n) => n + 1);
  }

  function openNewLoan(opts?: { member?: Member | null; book?: Book | null }) {
    setLoanInitMember(opts?.member ?? null);
    setLoanInitBook(opts?.book ?? null);
    setNewLoanOpen(true);
  }

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-slate-300 dark:border-slate-700 border-t-blue-600 rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-500">Memuat aplikasi...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen
          branding={branding}
          needsSetup={needsSetup}
          envAdminEnabled={envAdminEnabled}
          onAuthenticated={handleAuthenticated}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const effectiveSettings: SchoolSettings = settings ?? {
    id: 1,
    school_name: branding.school_name,
    school_npsn: '',
    school_address: '',
    school_phone: '',
    school_email: '',
    school_website: '',
    headmaster_name: '',
    librarian_name: '',
    academic_year: branding.academic_year,
    logo_url: branding.logo_url,
    accent_color: branding.accent_color,
    theme_mode: branding.theme_mode,
    student_max_books: 3,
    student_loan_days: 7,
    teacher_max_books: 6,
    teacher_loan_days: 14,
    fine_per_day: 1000,
    max_renewals: 1,
    card_note: '',
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];
  const overdueBadge = dashboard?.summary.overdueCount ?? 0;
  const borrowedBadge = dashboard?.summary.activeLoansCount ?? 0;

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand identity */}
      <div className="h-14 px-4 flex items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActivePage('dashboard');
            setMobileNavOpen(false);
          }}
          className="flex items-center gap-2.5 min-w-0 text-left"
        >
          {effectiveSettings.logo_url ? (
            <img
              src={effectiveSettings.logo_url}
              alt="Logo sekolah"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-md object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-md btn-accent flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <p className="font-display font-bold text-sm text-slate-900 dark:text-slate-50 truncate leading-tight">
              {effectiveSettings.school_name}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight">
              Perpustakaan · {effectiveSettings.academic_year}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Menu utama">
        {(
          [
            ['main', 'Utama'],
            ['sirkulasi', 'Sirkulasi'],
            ['sistem', 'Laporan & Sistem'],
          ] as const
        ).map(([groupKey, groupLabel]) => (
          <div key={groupKey}>
            <p className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {groupLabel}
            </p>
            <ul className="space-y-0.5">
              {NAV_ITEMS.filter((item) => item.group === groupKey).map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                const count =
                  item.id === 'overdue'
                    ? overdueBadge
                    : item.id === 'borrowed'
                      ? borrowedBadge
                      : 0;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePage(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2.5 lg:py-2 rounded-lg text-sm font-medium transition-colors ${
                        active
                          ? 'bg-accent-soft text-accent font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate whitespace-nowrap">{item.label}</span>
                      </span>
                      {count > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums shrink-0 ${
                            item.id === 'overdue'
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Account footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {user.full_name}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user.role === 'admin' ? 'Administrator' : 'Petugas'} · @{user.username}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Keluar"
            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 shrink-0"
            aria-label="Keluar dari akun"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div
        id="app-shell-root"
        className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
      >
        {/* Desktop fixed sidebar */}
        <aside className="hidden lg:block w-[252px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
          {sidebarContent}
        </aside>

        {/* Mobile drawer */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/50 backdrop-blur-[1px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMobileNavOpen(false);
            }}
          >
            <aside className="w-72 max-w-[84vw] bg-white dark:bg-slate-900 h-full shadow-2xl border-r border-slate-200 dark:border-slate-800">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main area */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Compact 1-row top bar (56px, well within mobile sticky cap) */}
          <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Buka menu navigasi"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap">
                  PustakaKu
                </span>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
                <span className="font-display font-semibold text-slate-900 dark:text-slate-50 truncate whitespace-nowrap">
                  {currentNav.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleDarkMode}
                title={
                  effectiveSettings.theme_mode === 'dark'
                    ? 'Beralih ke mode terang'
                    : 'Beralih ke mode gelap'
                }
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Ubah mode terang atau gelap"
              >
                {effectiveSettings.theme_mode === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => openNewLoan()}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg btn-accent inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pinjam Buku</span>
                <span className="sm:hidden">Pinjam</span>
              </button>
            </div>
          </header>

          {/* Main page viewport */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
            {activePage === 'dashboard' && (
              <DashboardPage
                data={dashboard}
                loading={dashLoading}
                error={dashError}
                settings={effectiveSettings}
                onNavigate={setActivePage}
                onNewLoan={() => openNewLoan()}
                onQuickReturn={(loan) => setReturnTarget({ loan })}
                onRetry={loadWorkspaceData}
              />
            )}

            {activePage === 'books' && (
              <BooksPage
                categories={categories}
                onRefreshGlobal={refreshAll}
                onBorrowBook={(book) => openNewLoan({ book })}
                onNotify={notify}
              />
            )}

            {activePage === 'members' && (
              <MembersPage
                classes={classes}
                onRefreshGlobal={refreshAll}
                onPrintCard={(member) => setPrintTarget({ type: 'member-card', member })}
                onPrintReceipt={(loans) => setPrintTarget({ type: 'loan-receipt', loans })}
                onNewLoanForMember={(member) => openNewLoan({ member })}
                onQuickReturn={(loan, after) => setReturnTarget({ loan, after })}
                onNotify={notify}
              />
            )}

            {(activePage === 'loans' || activePage === 'borrowed' || activePage === 'overdue') && (
              <LoansPage
                mode={activePage === 'loans' ? 'all' : activePage}
                settings={effectiveSettings}
                userRole={user.role}
                refreshSignal={refreshSignal}
                onNewLoan={() => openNewLoan()}
                onReturnLoan={(loan) => setReturnTarget({ loan })}
                onPrintReceipt={(loans) => setPrintTarget({ type: 'loan-receipt', loans })}
                onRefreshGlobal={refreshAll}
                onNotify={notify}
              />
            )}

            {activePage === 'reports' && (
              <ReportsPage
                settings={effectiveSettings}
                categories={categories}
                onNotify={notify}
              />
            )}

            {activePage === 'settings' && (
              <SettingsPage
                settings={effectiveSettings}
                categories={categories}
                classes={classes}
                currentUser={user}
                onSettingsUpdated={(next) => {
                  setSettings(next);
                  setBranding({
                    school_name: next.school_name,
                    academic_year: next.academic_year,
                    logo_url: next.logo_url,
                    accent_color: next.accent_color,
                    theme_mode: next.theme_mode,
                  });
                  applyThemeVariables(next.accent_color, next.theme_mode);
                  document.title = `${next.school_name} — PustakaKu`;
                }}
                onRefreshGlobal={refreshAll}
                onNotify={notify}
              />
            )}
          </main>
        </div>
      </div>

      {/* Shared interactive modals */}
      <NewLoanModal
        open={newLoanOpen}
        settings={effectiveSettings}
        initialMember={loanInitMember}
        initialBook={loanInitBook}
        onClose={() => setNewLoanOpen(false)}
        onCreated={(createdLoans) => {
          setNewLoanOpen(false);
          refreshAll();
          if (createdLoans.length > 0) {
            setPrintTarget({ type: 'loan-receipt', loans: createdLoans });
          }
        }}
        onNotify={notify}
      />

      <ReturnLoanModal
        loan={returnTarget?.loan ?? null}
        settings={effectiveSettings}
        onClose={() => setReturnTarget(null)}
        onCompleted={() => {
          const cb = returnTarget?.after;
          setReturnTarget(null);
          refreshAll();
          if (cb) cb();
        }}
        onNotify={notify}
      />

      <PrintModal
        target={printTarget}
        settings={effectiveSettings}
        onClose={() => setPrintTarget(null)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
