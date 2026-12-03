import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Cloud,
  Code2,
  DatabaseBackup,
  Eye,
  KeyRound,
  LayoutGrid,
  Link2,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';
import { countSummary, getAccessibleClasses, initials } from '../services/apiService';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';

export const ADMIN_SECTIONS = [
  { id: 'overview', label: 'Ringkasan', icon: LayoutGrid, superOnly: false },
  { id: 'registrations', label: 'Verifikasi Guru', icon: UserCheck, superOnly: true },
  { id: 'directory', label: 'Daftar Guru', icon: Users, superOnly: true },
  { id: 'classes', label: 'Kelola Kelas', icon: Building2, superOnly: false },
  { id: 'teachers', label: 'Pengguna & Akses', icon: KeyRound, superOnly: true },
  { id: 'subjects', label: 'Mata Pelajaran', icon: BookOpen, superOnly: false },
  { id: 'buttons', label: 'Tombol Pelajaran', icon: Link2, superOnly: false },
  { id: 'html', label: 'HTML Studio', icon: Code2, superOnly: false },
  { id: 'data', label: 'Backup & Pemulihan', icon: DatabaseBackup, superOnly: true },
  { id: 'settings', label: 'Pengaturan', icon: Settings, superOnly: false }
];

export function AdminLayout({
  activeSection,
  onSelectSection,
  selectedClassId,
  onQuickAdd,
  quickAddLabel,
  quickAddDisabled,
  children
}) {
  const { session, isSuperAdmin, logout } = useAuth();
  const { adminData, backendMode } = useAppData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const app = adminData?.app || {};
  const visibleClasses = getAccessibleClasses(adminData, session);
  const counts = countSummary({ classes: visibleClasses });

  const currentUser = (() => {
    if (isSuperAdmin) return app.superAdmin || { name: 'Super Admin', username: 'superadmin' };
    const teacher = (adminData?.teachers || []).find((t) => t.id === session?.userId);
    const master = (adminData?.teacherDirectory || []).find((d) => d.id === teacher?.teacherDirectoryId);
    return teacher ? { ...teacher, name: master?.name || teacher.name } : { name: 'Guru' };
  })();

  const navItems = ADMIN_SECTIONS.filter((item) => !item.superOnly || isSuperAdmin);
  const activeMeta = ADMIN_SECTIONS.find((item) => item.id === activeSection) || ADMIN_SECTIONS[0];
  const accessLabel = isSuperAdmin ? 'Super Admin • Akses Penuh' : `${counts.classes} Kelas Ditugaskan`;

  const previewClass =
    (selectedClassId && visibleClasses.find((c) => c.id === selectedClassId)) ||
    visibleClasses[0] ||
    null;
  const previewClassTarget = previewClass ? (previewClass.slug || previewClass.id) : '';

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#0B3B45] px-3.5 py-5 text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-2 pb-5">
        <div className="flex min-w-0 items-center gap-3">
          <BrandLogo app={app} size="md" darkShell />
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-extrabold tracking-tight text-white">
              {app.name || 'KelasLink'}
            </p>
            <p className="truncate text-[11px] font-medium text-teal-200/80">
              {app.schoolName || 'Portal Sekolah'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-xl p-1.5 text-teal-200 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Tutup menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="mt-5 flex-1 space-y-1 overflow-y-auto pr-0.5" aria-label="Navigasi dashboard">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeSection;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                active ? 'text-white' : 'text-teal-100/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="admin-active-nav"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#2BB673] to-[#0E8A8D] shadow-sm"
                />
              )}
              <Icon className={`relative z-10 h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-teal-200/80'}`} />
              <span className="relative z-10 flex-1 truncate">{item.label}</span>
              {item.id === 'registrations' && Number(adminData?.pendingRegistrationsCount || 0) > 0 && (
                <span className="relative z-10 rounded-md bg-[#F97316] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {adminData.pendingRegistrationsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-4 space-y-2.5 border-t border-white/10 pt-4">
        <div className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/10 p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2BB673] to-[#0E8A8D] font-display text-xs font-extrabold text-white">
            {initials(currentUser?.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-white">{currentUser?.name}</p>
            <p className="truncate text-[10px] font-medium text-[#54D182]">{accessLabel}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Link to="/" className="block">
            <Button
              variant="outline"
              size="sm"
              icon={ArrowLeft}
              className="w-full border-white/20 bg-white/5 text-white hover:bg-white/15 hover:text-white"
            >
              Beranda
            </Button>
          </Link>
          <Button
            variant="danger-soft"
            size="sm"
            icon={LogOut}
            onClick={logout}
            className="w-full border-rose-400/30 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30"
          >
            Keluar
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5FAF8] text-[#1E293B]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="relative z-10 h-full w-72 shadow-corporate-lg"
            >
              {SidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-extrabold tracking-tight text-[#0B3B45]">
                {activeMeta.label}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {app.schoolName || 'Sekolah'} • {counts.classes} kelas • {counts.subjects} mapel • {counts.buttons} tautan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 xl:inline-flex">
              <Cloud className={`h-3.5 w-3.5 ${backendMode === 'unconfigured' ? 'text-amber-500' : 'text-[#2BB673]'}`} />
              <span>{backendMode === 'unconfigured' ? 'GAS Belum Terhubung' : 'GAS Sheets/Drive'}</span>
            </span>

            <span className="hidden items-center gap-1.5 rounded-lg bg-[#E9F7F4] px-2.5 py-1 text-xs font-bold text-[#0B6E75] md:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{accessLabel}</span>
            </span>

            <Button
              variant="outline"
              size="sm"
              icon={Eye}
              disabled={!previewClassTarget}
              onClick={() => setPreviewOpen(true)}
            >
              <span className="hidden sm:inline">Pratinjau</span>
            </Button>

            {quickAddLabel && (
              <Button
                variant="accent"
                size="sm"
                icon={Plus}
                disabled={quickAddDisabled}
                onClick={onQuickAdd}
              >
                <span className="hidden sm:inline">{quickAddLabel}</span>
              </Button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Pratinjau Live Microsite Kelas"
        subtitle="Tampilan aktual yang dilihat oleh siswa."
        size="xl"
        footer={
          previewClassTarget && (
            <a
              href={`#/class/${encodeURIComponent(previewClassTarget)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button size="sm">Buka di Tab Baru</Button>
            </a>
          )
        }
      >
        {previewClassTarget ? (
          <iframe
            title="Pratinjau Microsite"
            src={`${window.location.pathname}#/class/${encodeURIComponent(previewClassTarget)}`}
            className="h-[70vh] w-full rounded-xl border border-slate-200 bg-white"
          />
        ) : (
          <p className="text-sm text-slate-500">Belum ada kelas untuk dipratinjau.</p>
        )}
      </Modal>
    </div>
  );
}
