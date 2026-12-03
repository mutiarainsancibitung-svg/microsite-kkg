import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronDown,
  Cloud,
  FolderKanban,
  Layers,
  Link2,
  School,
  Search,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Zap
} from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { colorGradient, colorSoft, normalizeHexColor } from '../../services/colorUtils';
import { countSummary } from '../../services/apiService';
import { PublicLayout } from '../../layouts/PublicLayout';
import { Button } from '../../components/ui/Button';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { EmptyState } from '../../components/ui/EmptyState';
import { InteractiveCard, StaggerGrid, StaggerItem } from '../../components/ui/MotionPrimitives';

const FAQS = [
  {
    q: 'Bagaimana siswa membuka materi atau tautan pelajaran?',
    a: 'Pilih kelas Anda pada Direktori Microsite Kelas, lalu klik mata pelajaran yang ingin dibuka. Seluruh tautan Google Drive, video, kuis, dan modul interaktif langsung dapat diakses tanpa perlu login.'
  },
  {
    q: 'Apa fungsi struktur "Rumah" dan "Isi Konten"?',
    a: 'Rumah berfungsi sebagai folder atau kategori bertingkat (misalnya E-Modul Semester 1 → Bab 1), sedangkan Isi Konten adalah tautan URL eksternal maupun halaman kode HTML interaktif di dalamnya.'
  },
  {
    q: 'Bagaimana data disimpan di Google Sheets dan Google Drive?',
    a: 'Struktur kelas, daftar guru, mata pelajaran, dan tombol tersimpan rapi pada 13 tab Google Sheets, sedangkan kode HTML interaktif, logo sekolah, dan snapshot backup disimpan di Google Drive.'
  },
  {
    q: 'Apakah guru hanya bisa mengelola kelasnya sendiri?',
    a: 'Ya. Super Admin memetakan akses kelas dan wali kelas per akun guru sehingga setiap guru hanya melihat dan mengelola kelas yang ditugaskan kepadanya.'
  }
];

export function HomePage() {
  const { publicData, loadingPublic, backendMode } = useAppData();
  const [query, setQuery] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [openFaq, setOpenFaq] = useState(0);

  const app = publicData?.app || {};
  const classes = publicData?.classes || [];
  const stats = useMemo(() => countSummary(publicData), [publicData]);

  const academicYears = useMemo(() => {
    return [...new Set(classes.map((c) => c.academicYear).filter(Boolean))];
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('id-ID');
    return [...classes]
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
      .filter((item) => {
        if (selectedYear && item.academicYear !== selectedYear) return false;
        if (!q) return true;
        return [item.name, item.teacher, item.academicYear, item.description]
          .join(' ')
          .toLocaleLowerCase('id-ID')
          .includes(q);
      });
  }, [classes, query, selectedYear]);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    document.getElementById('classes-directory')?.scrollIntoView({ behavior: 'smooth' });
  };

  const quickTags = useMemo(() => {
    const labels = [];
    classes.forEach((c) => {
      if (c.name && !labels.includes(c.name)) labels.push(c.name);
    });
    return labels.slice(0, 4);
  }, [classes]);

  return (
    <PublicLayout headerQuery={query} onHeaderSearch={setQuery}>
      {/* Edma Signature Mint-to-Teal Hero Section */}
      <section className="relative overflow-hidden bg-edma-hero py-12 text-white lg:py-16">
        <div className="pointer-events-none absolute inset-0 bg-edma-pattern" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-64 w-64 rounded-2xl bg-white/10 rotate-12" />
        <div className="pointer-events-none absolute right-10 -top-20 h-72 w-72 rounded-2xl bg-teal-950/10 -rotate-12" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.12fr_0.88fr] lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span className="inline-flex items-center gap-2 rounded-lg bg-white/20 px-3 py-1 text-xs font-bold text-white backdrop-blur-sm">
              <BookOpen className="h-3.5 w-3.5" />
              Portal Pembelajaran Resmi • {app.schoolName || 'Sekolah'}
            </span>

            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.15]">
              Tingkatkan Pengalaman Belajar Lebih Terstruktur
            </h1>

            <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-white/90 sm:text-base">
              {app.tagline || 'Satu pintu untuk seluruh tautan belajar, modul interaktif, dan direktori mata pelajaran per kelas.'}
            </p>

            {/* Signature Edma Hero Inline Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="mt-6 flex flex-col gap-2 rounded-2xl bg-white p-2 shadow-corporate-lg sm:flex-row sm:items-center max-w-xl"
            >
              <div className="flex flex-1 items-center gap-2.5 px-2.5">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama kelas, wali kelas, atau tahun ajaran..."
                  className="h-10 w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <Button type="submit" variant="accent" size="md" rightIcon={ArrowRight} className="shrink-0">
                Temukan Kelas
              </Button>
            </form>

            {quickTags.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-white/90">
                <span className="font-semibold">Akses Cepat:</span>
                {quickTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setQuery(tag);
                      document.getElementById('classes-directory')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="rounded-lg bg-white/15 px-2.5 py-1 font-semibold hover:bg-white/25 transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
          </motion.div>

          {/* Edma Editorial Workspace Vector Card */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="hidden lg:block"
          >
            <div className="rounded-2xl border border-white/30 bg-white/95 p-6 text-slate-900 shadow-corporate-lg">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#0E8A8D]">
                    Ringkasan Direktori Aktif
                  </span>
                  <h2 className="font-display text-lg font-extrabold text-[#0B3B45]">
                    {app.schoolName || 'Sekolah Unggulan'}
                  </h2>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E9F7F4] text-[#0E8A8D]">
                  <School className="h-6 w-6" />
                </div>
              </div>

              {/* Clean SVG Desk Learning Graphic + Metrics */}
              <div className="my-4 grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-[#CBECE3] bg-[#F0FAF7] p-3.5 text-center">
                  <p className="font-display text-2xl font-extrabold text-[#0B3B45] tabular-nums">{stats.classes}</p>
                  <p className="mt-0.5 text-[11px] font-bold text-[#0E8A8D]">Kelas Aktif</p>
                </div>
                <div className="rounded-xl border border-[#C5E8F0] bg-[#EEF8FA] p-3.5 text-center">
                  <p className="font-display text-2xl font-extrabold text-[#0B3B45] tabular-nums">{stats.subjects}</p>
                  <p className="mt-0.5 text-[11px] font-bold text-cyan-700">Mata Pelajaran</p>
                </div>
                <div className="rounded-xl border border-[#FFE0C2] bg-[#FFF5EC] p-3.5 text-center">
                  <p className="font-display text-2xl font-extrabold text-[#0B3B45] tabular-nums">{stats.buttons}</p>
                  <p className="mt-0.5 text-[11px] font-bold text-orange-600">Tautan Belajar</p>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="inline-flex items-center gap-2">
                    <FolderKanban className="h-4 w-4 text-[#2BB673]" />
                    Struktur Rumah &amp; Isi Konten
                  </span>
                  <span className="text-[#0E8A8D]">Siap Pakai</span>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="inline-flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-[#0E8A8D]" />
                    Sinkronisasi Google Sheets &amp; Drive
                  </span>
                  <span className={backendMode === 'unconfigured' ? 'text-amber-600' : 'text-emerald-600'}>
                    {backendMode === 'unconfigured' ? 'Menunggu Koneksi' : 'Terhubung'}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Edma 4-Column Pastel Feature Strip ("Why Choose") */}
      <section className="border-b border-slate-200/80 bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <span className="text-xs font-bold uppercase tracking-wider text-[#0E8A8D]">
              Keunggulan Sistem
            </span>
            <h2 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-[#0B3B45] sm:text-3xl">
              Mengapa Menggunakan {app.name || 'KelasLink'}?
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Zap,
                bg: 'bg-[#EFFAF5] border-[#CBECE3]',
                iconBg: 'bg-[#2BB673] text-white',
                title: 'Akses Sekali Klik',
                desc: 'Seluruh link belajar & tugas terkumpul per mapel tanpa perlu mencari ulang di grup chat.'
              },
              {
                icon: FolderKanban,
                bg: 'bg-[#EEF8FA] border-[#C5E8F0]',
                iconBg: 'bg-[#0E8A8D] text-white',
                title: 'Hierarki Rumah Rapi',
                desc: 'Kelompokkan bab, modul, dan latihan secara bertingkat agar siswa belajar terarah.'
              },
              {
                icon: Smartphone,
                bg: 'bg-[#FFF5EC] border-[#FFE0C2]',
                iconBg: 'bg-[#F97316] text-white',
                title: 'Nyaman di Semua Layar',
                desc: 'Tampilan bersih dan responsif saat dibuka lewat smartphone, tablet, maupun laptop.'
              },
              {
                icon: ShieldCheck,
                bg: 'bg-[#F4F2FF] border-[#DDD6FE]',
                iconBg: 'bg-[#7C3AED] text-white',
                title: 'Cloud Google Workspace',
                desc: 'Database Google Sheets dan Google Drive menjamin data sekolah aman & mudah dicadangkan.'
              }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className={`rounded-2xl border p-5 transition-shadow hover:shadow-corporate ${item.bg}`}>
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl shadow-sm ${item.iconBg}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-extrabold text-[#0B3B45]">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Edma Courses / Class Directory Grid */}
      <section id="classes-directory" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#0E8A8D]">
              Direktori Kelas
            </span>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0B3B45] sm:text-3xl">
              Jelajahi Microsite Kelas
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Pilih kelas Anda untuk mengakses mata pelajaran, modul HTML, dan tautan pembelajaran aktif.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {academicYears.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedYear('')}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    selectedYear === ''
                      ? 'bg-[#0B3B45] text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Semua ({classes.length})
                </button>
                {academicYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                      selectedYear === yr
                        ? 'bg-[#0E8A8D] text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        {loadingPublic ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
            ))}
          </div>
        ) : backendMode === 'unconfigured' ? (
          <div className="mt-8">
            <EmptyState
              icon={Cloud}
              title="Backend Google Apps Script Belum Terhubung"
              description="Hubungkan URL Web App Google Apps Script di pengaturan atau halaman Admin untuk menampilkan direktori kelas sekolah Anda."
              action={
                <Link to="/admin">
                  <Button>Hubungkan di Panel Admin</Button>
                </Link>
              }
            />
          </div>
        ) : filteredClasses.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={Layers}
              title={classes.length === 0 ? 'Belum ada kelas aktif' : 'Kelas tidak ditemukan'}
              description={
                classes.length === 0
                  ? 'Tambahkan kelas pertama dan mata pelajaran melalui Dashboard Admin.'
                  : 'Coba gunakan kata kunci pencarian lain atau reset filter tahun ajaran.'
              }
            />
          </div>
        ) : (
          <StaggerGrid className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredClasses.map((cls) => {
              const color = normalizeHexColor(cls.color, '#0E8A8D');
              const subjectCount = (cls.subjects || []).length;
              const linkCount = (cls.subjects || []).reduce((sum, s) => sum + (s.buttons || []).length, 0);

              return (
                <StaggerItem key={cls.id}>
                  <InteractiveCard className="flex h-full flex-col overflow-hidden border-slate-200/90">
                    {/* Edma Course Card Header */}
                    <div
                      className="relative flex h-32 items-end justify-between p-5 text-white overflow-hidden"
                      style={{ background: colorGradient(color) }}
                    >
                      <div className="pointer-events-none absolute inset-0 bg-edma-pattern opacity-80" />
                      <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-xl border border-white/30 bg-white/20 backdrop-blur-sm">
                        <DynamicIcon value={cls.icon} className="h-6 w-6 text-white" />
                      </div>
                      <span className="relative z-10 rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-[#0B3B45] shadow-sm">
                        {subjectCount} Mapel
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                          style={{ backgroundColor: colorSoft(color, 0.14), color }}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">{cls.teacher || 'Wali kelas belum diisi'}</span>
                      </div>

                      <h3 className="mt-3 font-display text-lg font-extrabold text-[#0B3B45]">{cls.name}</h3>

                      <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-500">
                        {cls.description || 'Microsite pembelajaran kelas terpusat.'}
                      </p>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
                        <div className="flex items-center gap-3 font-semibold text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Link2 className="h-3.5 w-3.5 text-[#0E8A8D]" />
                            {linkCount} Tautan
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-[#F97316]" />
                            {cls.academicYear || '-'}
                          </span>
                        </div>

                        <Link
                          to={`/class/${encodeURIComponent(cls.slug || cls.id)}`}
                          className="inline-flex items-center gap-1 font-bold text-[#0E8A8D] hover:text-[#0B3B45] transition-colors"
                        >
                          <span>Buka</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </InteractiveCard>
                </StaggerItem>
              );
            })}
          </StaggerGrid>
        )}
      </section>

      {/* Edma FAQ Section */}
      <section id="faq-section" className="border-t border-slate-200/80 bg-white py-14">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-8">
            <span className="text-xs font-bold uppercase tracking-wider text-[#0E8A8D]">Pusat Bantuan</span>
            <h2 className="mt-1.5 font-display text-2xl font-extrabold text-[#0B3B45] sm:text-3xl">
              Pertanyaan yang Sering Diajukan
            </h2>
          </div>

          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F9FCFB]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-display text-sm font-bold text-[#0B3B45] hover:bg-[#EFF8F5] transition-colors"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#0E8A8D] transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden border-t border-slate-200/70 bg-white px-5 py-3.5 text-xs leading-relaxed text-slate-600"
                      >
                        {item.a}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
