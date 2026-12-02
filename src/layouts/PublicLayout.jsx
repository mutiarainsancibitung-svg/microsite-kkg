import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Cloud, LogIn, Search, ShieldCheck, UserCheck } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';

export function PublicLayout({ children, headerQuery = '', onHeaderSearch }) {
  const { publicData, adminData, backendMode } = useAppData();
  const { session, isAuthenticated, isSuperAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const app = publicData?.app || {};
  const isHome = location.pathname === '/';

  const connectedAccountName = (() => {
    if (!isAuthenticated) return '';
    if (isSuperAdmin) return adminData?.app?.superAdmin?.name || session?.name || 'Super Admin';
    const t = (adminData?.teachers || []).find((item) => item.id === session?.userId);
    const m = (adminData?.teacherDirectory || []).find((d) => d.id === t?.teacherDirectoryId);
    return m?.name || t?.name || session?.name || session?.username || 'Akun Terhubung';
  })();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!isHome) {
      navigate('/');
      setTimeout(() => {
        document.getElementById('classes-directory')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      document.getElementById('classes-directory')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const scrollToSection = (id) => {
    if (!isHome) {
      navigate('/');
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    } else {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5FAF8] text-[#1E293B]">
      {/* Edma Top Utility Bar */}
      <div className="bg-[#0B3B45] text-teal-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 truncate">
            <ShieldCheck className="h-3.5 w-3.5 text-[#54D182] shrink-0" />
            <span className="truncate font-medium">
              {app.schoolName || 'Portal Pembelajaran Digital'} — Terstruktur per Kelas &amp; Mata Pelajaran
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <Cloud className={`h-3.5 w-3.5 ${backendMode === 'unconfigured' ? 'text-amber-300' : 'text-[#54D182]'}`} />
              <span>{backendMode === 'unconfigured' ? 'Menunggu Koneksi GAS' : 'Google Sheets & Drive Aktif'}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main White Edma Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-5">
            <Link to="/" className="flex min-w-0 items-center gap-2.5 group">
              <BrandLogo app={app} size="md" />
              <div className="min-w-0">
                <span className="block truncate font-display text-base font-extrabold tracking-tight text-[#0B3B45] group-hover:text-[#0E8A8D] transition-colors">
                  {app.name || 'KelasLink'}
                </span>
                <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                  Learning Portal
                </span>
              </div>
            </Link>

            {onHeaderSearch && (
              <form onSubmit={handleSearchSubmit} className="relative hidden md:block w-64 lg:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={headerQuery}
                  onChange={(e) => onHeaderSearch(e.target.value)}
                  placeholder="Cari kelas atau wali kelas..."
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0E8A8D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/15"
                />
              </form>
            )}
          </div>

          <nav className="flex items-center gap-2 sm:gap-5" aria-label="Navigasi utama">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="hidden text-sm font-semibold text-slate-600 hover:text-[#0E8A8D] lg:inline-block"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('classes-directory')}
              className="hidden text-sm font-semibold text-slate-600 hover:text-[#0E8A8D] sm:inline-block"
            >
              Daftar Kelas
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq-section')}
              className="hidden text-sm font-semibold text-slate-600 hover:text-[#0E8A8D] md:inline-block"
            >
              Panduan
            </button>

            <Link to="/admin">
              <Button
                variant="primary"
                size="sm"
                icon={isAuthenticated ? UserCheck : LogIn}
                title={isAuthenticated ? `Masuk Dashboard sebagai ${connectedAccountName}` : 'Masuk atau daftar akun guru'}
              >
                <span className="max-w-[160px] truncate">
                  {isAuthenticated ? connectedAccountName : 'Login / Register'}
                </span>
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      {/* Edma Deep Teal Footer */}
      <footer className="bg-[#0B3B45] text-slate-300">
        <div className="py-4 px-4 text-center text-xs text-teal-200/80">
          © {new Date().getFullYear()} {app.name || 'KelasLink'} — {app.schoolName || 'Institusi Pendidikan'}
        </div>
      </footer>
    </div>
  );
}
