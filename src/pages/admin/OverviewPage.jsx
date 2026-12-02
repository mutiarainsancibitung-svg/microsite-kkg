import React, { useMemo } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckSquare,
  Clock,
  DatabaseBackup,
  KeyRound,
  Link2,
  MousePointerClick,
  Plus,
  Users
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { countSummary, formatDate, getAccessibleClasses, getHomeroomTeacher } from '../../services/apiService';
import { StatCard } from '../../components/ui/StatCard';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { FadeIn, StaggerGrid, StaggerItem } from '../../components/ui/MotionPrimitives';

export function OverviewPage({ onNavigate, onSelectClass, onQuickAction }) {
  const { session, isSuperAdmin } = useAuth();
  const { adminData } = useAppData();

  const classes = useMemo(() => getAccessibleClasses(adminData, session), [adminData, session]);
  const counts = useMemo(
    () =>
      countSummary({
        classes,
        teacherDirectory: adminData?.teacherDirectory,
        teachers: adminData?.teachers,
        recycleBin: adminData?.recycleBin
      }),
    [classes, adminData]
  );

  const user = useMemo(() => {
    if (isSuperAdmin) return adminData?.app?.superAdmin || { name: 'Super Admin' };
    const t = (adminData?.teachers || []).find((item) => item.id === session?.userId);
    const m = (adminData?.teacherDirectory || []).find((d) => d.id === t?.teacherDirectoryId);
    return t ? { ...t, name: m?.name || t.name } : { name: 'Guru' };
  }, [isSuperAdmin, adminData, session]);

  const topLinks = useMemo(() => {
    const items = [];
    classes.forEach((cls) => {
      (cls.subjects || []).forEach((sub) => {
        (sub.buttons || []).forEach((btn) => {
          if (btn.nodeType === 'content' && Number(btn.clickCount || 0) > 0) {
            items.push({
              id: btn.id,
              name: btn.name,
              className: cls.name,
              subjectName: sub.name,
              clicks: Number(btn.clickCount || 0)
            });
          }
        });
      });
    });
    return items.sort((a, b) => b.clicks - a.clicks).slice(0, 5);
  }, [classes]);

  const maxClicks = topLinks[0]?.clicks || 1;
  const recentClasses = [...classes]
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
    .slice(0, 5);

  return (
    <FadeIn className="space-y-6">
      {/* Edma Mint-to-Teal Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-edma-banner p-6 text-white shadow-corporate-lg sm:p-7">
        <div className="pointer-events-none absolute inset-0 bg-edma-pattern opacity-80" />
        <div className="relative z-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
              {isSuperAdmin ? 'Panel Administrator Utama' : 'Panel Guru Pengampu'}
            </span>
            <h2 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Selamat datang, {user?.name}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-white/90">
              {isSuperAdmin
                ? 'Ikuti alur kerja: buat Daftar Guru, buat Kelas, lalu petakan akses pengguna beserta konten pembelajarannya.'
                : counts.classes > 0
                  ? `Anda memiliki akses pengelolaan penuh untuk ${counts.classes} kelas yang ditugaskan.`
                  : 'Akun Anda belum dipetakan ke kelas. Hubungi Super Admin sekolah.'}
            </p>
          </div>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/20 backdrop-blur-sm">
            <BarChart3 className="h-7 w-7 text-white" />
          </div>
        </div>
      </div>

      {/* Pending Registrations Alert for Super Admin */}
      {isSuperAdmin && Number(adminData?.pendingRegistrationsCount || 0) > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200 bg-[#FFF5EC] px-5 py-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F97316] text-xs font-extrabold text-white">
              {adminData.pendingRegistrationsCount}
            </span>
            <div>
              <p className="text-sm font-extrabold text-[#0B3B45]">
                {adminData.pendingRegistrationsCount} Pendaftar Guru Menunggu Verifikasi
              </p>
              <p className="text-xs text-slate-600">
                Verifikasi pendaftar baru agar otomatis masuk ke Daftar Guru atau kirim pemberitahuan penolakan via email.
              </p>
            </div>
          </div>
          <Button variant="accent" size="sm" onClick={() => onNavigate('registrations')}>
            Verifikasi Sekarang
          </Button>
        </div>
      )}

      {/* 3-Step Setup Flow for Super Admin */}
      {isSuperAdmin && (
        <div className="grid gap-3 md:grid-cols-3">
          {[
            {
              step: '1',
              title: 'Buat Daftar Guru & Akun',
              desc: 'Input manual atau impor Excel, lalu generate akun massal.',
              target: 'directory'
            },
            {
              step: '2',
              title: 'Siapkan Daftar Kelas',
              desc: 'Atur identitas kelas, ikon, dan aksen warna.',
              target: 'classes'
            },
            {
              step: '3',
              title: 'Petakan Akses & Wali',
              desc: 'Checklist akses kelas dan tetapkan wali kelas.',
              target: 'teachers'
            }
          ].map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => onNavigate(item.target)}
              className="group flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-corporate transition-all hover:border-[#0E8A8D] hover:shadow-corporate-lg"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2BB673] to-[#0E8A8D] font-display text-sm font-extrabold text-white">
                {item.step}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#0B3B45]">{item.title}</p>
                <p className="truncate text-xs text-slate-500">{item.desc}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-[#0E8A8D]" />
            </button>
          ))}
        </div>
      )}

      {/* 6 KPI Metric Cards (Edma Pastel Tints) */}
      <StaggerGrid className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StaggerItem>
          <StatCard icon={Building2} label="Kelas Diakses" value={counts.classes} tone="indigo" />
        </StaggerItem>
        <StaggerItem>
          <StatCard icon={BookOpen} label="Mata Pelajaran" value={counts.subjects} tone="cyan" />
        </StaggerItem>
        <StaggerItem>
          <StatCard icon={Link2} label="Total Tombol" value={counts.buttons} tone="emerald" />
        </StaggerItem>
        {isSuperAdmin && (
          <StaggerItem>
            <StatCard icon={Users} label="Daftar Guru" value={counts.directoryTeachers} tone="amber" />
          </StaggerItem>
        )}
        {isSuperAdmin && (
          <StaggerItem>
            <StatCard icon={KeyRound} label="Akun Aktif" value={counts.teachers} tone="violet" />
          </StaggerItem>
        )}
        <StaggerItem>
          <StatCard
            icon={Clock}
            label="Pembaruan Terakhir"
            value={formatDate(adminData?.metadata?.updatedAt)}
            tone="rose"
            compactValue
          />
        </StaggerItem>
      </StaggerGrid>

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Kelas Saya */}
        <Card className="lg:col-span-1">
          <CardHeader
            title="Kelas Saya"
            subtitle="Akses cepat ke mata pelajaran kelas"
            action={
              <Button variant="ghost" size="xs" onClick={() => onNavigate('classes')}>
                Semua
              </Button>
            }
          />
          <CardBody className="space-y-2.5">
            {recentClasses.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">Belum ada kelas tersedia.</p>
            ) : (
              recentClasses.map((cls) => {
                const hr = getHomeroomTeacher(adminData, cls);
                return (
                  <div
                    key={cls.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-[#F9FCFB] p-3 transition-colors hover:bg-white"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F7F4] text-[#0E8A8D]">
                      <DynamicIcon value={cls.icon} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#0B3B45]">{cls.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {(cls.subjects || []).length} mapel • {hr?.name || cls.teacher || 'Belum ada wali'}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        onSelectClass(cls.id);
                        onNavigate('subjects');
                      }}
                    >
                      Kelola
                    </Button>
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>

        {/* Analitik Tautan Populer */}
        <Card className="lg:col-span-1">
          <CardHeader
            title="Interaksi Tautan Tertinggi"
            subtitle={`Total ${counts.totalClicks.toLocaleString('id-ID')} klik tercatat`}
          />
          <CardBody className="space-y-3.5">
            {topLinks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <MousePointerClick className="h-8 w-8 text-slate-300" />
                <p className="mt-2 text-xs text-slate-500">Belum ada data klik siswa pada tautan.</p>
              </div>
            ) : (
              topLinks.map((item, idx) => {
                const pct = Math.max(12, Math.round((item.clicks / maxClicks) * 100));
                return (
                  <div key={item.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-bold text-[#0B3B45]">
                        {idx + 1}. {item.name}
                      </span>
                      <span className="shrink-0 rounded-md bg-[#E9F7F4] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0B6E75] tabular-nums">
                        {item.clicks} klik
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.className} • {item.subjectName}
                    </p>
                    <div className="h-2 w-full overflow-hidden rounded-md bg-slate-100">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.45, delay: idx * 0.05 }}
                        className="h-full rounded-md bg-gradient-to-r from-[#2BB673] to-[#0E8A8D]"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>

        {/* Aksi Cepat */}
        <Card className="lg:col-span-1">
          <CardHeader title="Aksi Cepat" subtitle="Pintasan operasional utama" />
          <CardBody>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
              {[
                isSuperAdmin && { id: 'add-directory', icon: Users, label: 'Tambah ke Daftar Guru', tone: 'text-orange-600 bg-orange-50' },
                isSuperAdmin && { id: 'add-class', icon: Building2, label: 'Buat Kelas Baru', tone: 'text-[#0E8A8D] bg-[#E9F7F4]' },
                isSuperAdmin && { id: 'map-access', icon: CheckSquare, label: 'Petakan Akses Kelas', tone: 'text-violet-600 bg-violet-50' },
                { id: 'add-subject', icon: BookOpen, label: 'Tambah Mata Pelajaran', tone: 'text-cyan-700 bg-cyan-50' },
                { id: 'add-button', icon: Plus, label: 'Tambah Tombol / Rumah', tone: 'text-emerald-600 bg-emerald-50' },
                isSuperAdmin && { id: 'export', icon: DatabaseBackup, label: 'Unduh Backup Lengkap', tone: 'text-rose-600 bg-rose-50' }
              ]
                .filter(Boolean)
                .map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => onQuickAction(act.id)}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs font-bold text-[#0B3B45] transition-all hover:border-[#0E8A8D] hover:bg-[#F5FAF8]"
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${act.tone}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="truncate">{act.label}</span>
                    </button>
                  );
                })}
            </div>
          </CardBody>
        </Card>
      </div>
    </FadeIn>
  );
}
