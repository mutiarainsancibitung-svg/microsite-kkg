import React, { useState } from 'react';
import {
  Activity,
  CloudUpload,
  DatabaseBackup,
  Download,
  History,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import {
  apiService,
  clone,
  countSummary,
  downloadJson,
  formatBytes,
  formatDate,
  nowIso,
  uid
} from '../../services/apiService';
import { validateImport } from '../../services/validation';
import { LIMITS } from '../../config/constants';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Select } from '../../components/ui/FormControls';
import { FileDropzone } from '../../components/ui/FileDropzone';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { FadeIn } from '../../components/ui/MotionPrimitives';

export function BackupRecoveryPage() {
  const { session } = useAuth();
  const { adminData, saveAdminData, reloadAdmin, reloadPublic } = useAppData();
  const { toast } = useToast();

  const [exporting, setExporting] = useState(false);
  const [importMode, setImportMode] = useState('replace');
  const [pendingImport, setPendingImport] = useState(null);
  const [importError, setImportError] = useState('');
  const [confirmState, setConfirmState] = useState({ open: false });

  const summary = countSummary(adminData);
  const recoveryPoints = adminData?.recoveryPoints || [];
  const trash = adminData?.recycleBin || [];
  const auditLog = adminData?.auditLog || [];

  const handleExport = async (saveToDrive = false) => {
    setExporting(true);
    try {
      const res = await apiService.exportBackup(session.token, saveToDrive);
      const backup = res.backup || res;
      if (!saveToDrive) {
        downloadJson(backup, `kelaslink-backup-lengkap-${new Date().toISOString().slice(0, 10)}.json`);
        toast('File backup JSON lengkap berhasil diunduh.', 'success');
      } else {
        await reloadAdmin();
        toast('Backup lengkap berhasil disimpan ke folder Backups_Recovery di Google Drive.', 'success');
      }
    } catch (err) {
      toast(err.message || 'Gagal mengekspor backup.', 'danger');
    } finally {
      setExporting(false);
    }
  };

  const handleInspectJson = async (file) => {
    setPendingImport(null);
    setImportError('');
    if (!file) return;
    if (file.size > LIMITS.MAX_BACKUP_BYTES) {
      setImportError('File backup maksimal 20 MB.');
      return;
    }
    try {
      const raw = JSON.parse(await file.text());
      const res = validateImport(raw);
      if (!res.valid) throw new Error(res.message);
      setPendingImport({
        fileName: file.name,
        fileSize: file.size,
        raw,
        summary: countSummary(res.data),
        sitePagesCount: Array.isArray(raw.sitePages) ? raw.sitePages.length : 0
      });
    } catch (err) {
      setImportError(err.message || 'Struktur file JSON tidak valid.');
    }
  };

  const handleApplyImport = () => {
    if (!pendingImport) return;
    setConfirmState({
      open: true,
      title: importMode === 'replace' ? 'Pulihkan Seluruh Data?' : 'Gabungkan Data?',
      message:
        importMode === 'replace'
          ? `Seluruh data saat ini akan diganti dengan isi ${pendingImport.fileName}. Titik pemulihan otomatis akan dibuat terlebih dahulu.`
          : `Data dari ${pendingImport.fileName} akan digabungkan ke workspace aktif.`,
      confirmText: importMode === 'replace' ? 'Ya, Pulihkan Penuh' : 'Ya, Gabungkan',
      onConfirm: async () => {
        await apiService.importBackup(session.token, pendingImport.raw, importMode);
        await Promise.all([reloadAdmin(), reloadPublic()]);
        setPendingImport(null);
        setConfirmState({ open: false });
        toast('Data backup berhasil diterapkan.', 'success');
      }
    });
  };

  const handleCreateRecovery = async () => {
    try {
      await apiService.createRecoveryPoint(session.token, 'Titik pemulihan manual');
      await reloadAdmin();
      toast('Snapshot pemulihan berhasil disimpan ke Google Drive.', 'success');
    } catch (err) {
      toast(err.message || 'Gagal membuat titik pemulihan.', 'danger');
    }
  };

  const handleRestoreRecovery = (point) => {
    setConfirmState({
      open: true,
      title: 'Pulihkan Snapshot Ini?',
      message: `Data akan dikembalikan ke kondisi ${formatDate(point.createdAt)}. Snapshot kondisi saat ini akan dibuat terlebih dahulu.`,
      confirmText: 'Ya, Pulihkan',
      onConfirm: async () => {
        await apiService.restoreRecoveryPoint(session.token, point.id);
        await Promise.all([reloadAdmin(), reloadPublic()]);
        setConfirmState({ open: false });
        toast('Titik pemulihan berhasil diterapkan.', 'success');
      }
    });
  };

  const handleDeleteRecovery = async (point) => {
    await apiService.deleteRecoveryPoint(session.token, point.id);
    await reloadAdmin();
    toast('Titik pemulihan dihapus.', 'success');
  };

  const handleRestoreTrash = async (item) => {
    const next = clone(adminData);
    const payload = clone(item.payload);
    if (item.type === 'class') {
      if (next.classes.some((c) => c.id === payload.id)) payload.id = uid('class');
      payload.order = next.classes.length + 1;
      (item.context?.assignments || []).forEach((assign) => {
        const teacher = next.teachers.find((t) => t.id === assign.teacherId);
        if (!teacher) return;
        if (assign.hadAccess && !teacher.classIds.includes(payload.id)) teacher.classIds.push(payload.id);
        if (assign.wasHomeroom) {
          if (!teacher.homeroomClassIds.includes(payload.id)) teacher.homeroomClassIds.push(payload.id);
          payload.homeroomTeacherId = teacher.id;
          payload.teacher = teacher.name;
        }
      });
      next.classes.push(payload);
    } else if (item.type === 'subject') {
      const cls = next.classes.find((c) => c.id === item.context?.classId);
      if (!cls) {
        toast('Kelas asal tidak ditemukan. Pulihkan kelasnya terlebih dahulu.', 'warning');
        return;
      }
      if (cls.subjects.some((s) => s.id === payload.id)) payload.id = uid('subject');
      payload.order = cls.subjects.length + 1;
      cls.subjects.push(payload);
    } else if (item.type === 'button') {
      const cls = next.classes.find((c) => c.id === item.context?.classId);
      const sub = cls?.subjects?.find((s) => s.id === item.context?.subjectId);
      if (!cls || !sub) {
        toast('Kelas atau mapel asal tidak ditemukan.', 'warning');
        return;
      }
      if (sub.buttons.some((b) => b.id === payload.id)) payload.id = uid('btn');
      payload.parentId = '';
      payload.order = sub.buttons.length + 1;
      sub.buttons.push(payload);
    } else if (item.type === 'directoryTeacher') {
      if (next.teacherDirectory.some((d) => d.id === payload.id)) payload.id = uid('directory');
      next.teacherDirectory.push(payload);
    } else if (item.type === 'teacher') {
      if (next.teachers.some((t) => t.username === payload.username)) {
        toast('Username sudah digunakan akun lain.', 'warning');
        return;
      }
      payload.classIds = [];
      payload.homeroomClassIds = [];
      next.teachers.push(payload);
    }

    next.recycleBin = next.recycleBin.filter((r) => r.id !== item.id);
    next.metadata.updatedAt = nowIso();
    await saveAdminData(next, `${item.label} berhasil dikembalikan dari Tempat Sampah.`);
  };

  const handlePurgeTrash = async (item) => {
    const next = clone(adminData);
    next.recycleBin = next.recycleBin.filter((r) => r.id !== item.id);
    await saveAdminData(next, 'Item dihapus permanen.');
  };

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        kicker="Keamanan Data & Google Drive"
        title="Backup, Impor & Pemulihan"
        description="Cadangkan seluruh data sekolah ke JSON lokal atau Google Drive, pulihkan snapshot, dan kelola Tempat Sampah."
      />

      <div className="flex items-start gap-3.5 rounded-2xl border border-[#CBEAE4] bg-gradient-to-r from-[#EFFAF5] to-[#EEF8FA] p-4">
        <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-[#0E8A8D]" />
        <div>
          <h3 className="text-sm font-extrabold text-[#0B3B45]">Perlindungan Data Ganda (Sheets + Drive)</h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Titik pemulihan disimpan langsung di Google Drive folder <code className="font-mono font-semibold">/Backups_Recovery/</code> dan kompatibel dengan file JSON backup KelasLink versi v9/v10.
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Export */}
        <Card>
          <CardHeader title="Ekspor Backup Lengkap" subtitle="Mencakup kelas, mapel, tautan, akun guru, HTML Drive, dan log." />
          <CardBody className="space-y-4">
            <div className="rounded-xl bg-slate-100 p-3 text-xs font-bold text-slate-700">
              {summary.directoryTeachers} guru • {summary.teachers} akun • {summary.classes} kelas • {summary.subjects} mapel • {summary.buttons} tautan • {summary.trash} tempat sampah
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button icon={Download} loading={exporting} onClick={() => handleExport(false)}>
                Unduh File JSON
              </Button>
              <Button variant="secondary" icon={CloudUpload} loading={exporting} onClick={() => handleExport(true)}>
                Arsipkan ke Google Drive
              </Button>
            </div>
          </CardBody>
        </Card>

        {/* Import */}
        <Card>
          <CardHeader title="Impor / Pulihkan dari JSON" subtitle="Kompatibel dengan backup KelasLink PHP maupun Google Apps Script." />
          <CardBody className="space-y-3">
            <FileDropzone
              icon={DatabaseBackup}
              accept=".json,application/json"
              title="Pilih atau jatuhkan file backup (.json)"
              subtitle="Maksimal 20 MB"
              onFile={handleInspectJson}
            />
            <Select value={importMode} onChange={(e) => setImportMode(e.target.value)} aria-label="Mode impor">
              <option value="replace">Pulihkan Penuh — Ganti seluruh data saat ini</option>
              <option value="merge">Gabungkan — Tambahkan ke data saat ini</option>
            </Select>
            {importError && <div className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{importError}</div>}
            {pendingImport && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 space-y-1">
                <p className="font-bold">✓ {pendingImport.fileName} ({formatBytes(pendingImport.fileSize)})</p>
                <p>
                  {pendingImport.summary.classes} kelas • {pendingImport.summary.teachers} akun •{' '}
                  {pendingImport.sitePagesCount} halaman HTML
                </p>
              </div>
            )}
            <Button disabled={!pendingImport} onClick={handleApplyImport} className="w-full">
              Terapkan Backup
            </Button>
          </CardBody>
        </Card>
      </div>

      {/* Recovery Points */}
      <Card>
        <CardHeader
          title="Titik Pemulihan Cloud (Google Drive)"
          subtitle="Snapshot otomatis sebelum penghapusan/impor besar atau dibuat manual."
          action={
            <Button variant="secondary" size="sm" icon={Plus} onClick={handleCreateRecovery}>
              Buat Snapshot Sekarang
            </Button>
          }
        />
        <CardBody className="space-y-2.5">
          {recoveryPoints.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">Belum ada snapshot titik pemulihan.</p>
          ) : (
            recoveryPoints.map((pt) => (
              <div
                key={pt.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCECE8] bg-[#F5FAF8]/70 p-3"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E9F7F4] text-[#0E8A8D]">
                    <History className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0B3B45]">{pt.reason}</p>
                    <p className="text-xs text-slate-500">
                      {formatDate(pt.createdAt)} • {pt.summary?.classes || 0} kelas • {pt.summary?.teachers || 0} akun
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="xs" icon={RotateCcw} onClick={() => handleRestoreRecovery(pt)}>
                    Pulihkan
                  </Button>
                  <Button variant="danger-soft" size="xs" icon={Trash2} onClick={() => handleDeleteRecovery(pt)} />
                </div>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      {/* Recycle Bin */}
      <Card>
        <CardHeader
          title="Tempat Sampah"
          subtitle="Item yang dihapus dapat dikembalikan atau dihapus permanen."
          action={<Badge tone="neutral">{trash.length} item</Badge>}
        />
        <CardBody className="space-y-2.5">
          {trash.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">Tempat sampah kosong.</p>
          ) : (
            trash.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">{item.label}</p>
                  <p className="text-xs text-slate-500">
                    Tipe: {item.type} • Dihapus {formatDate(item.deletedAt)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="xs" icon={RotateCcw} onClick={() => handleRestoreTrash(item)}>
                    Kembalikan
                  </Button>
                  <Button variant="danger-soft" size="xs" icon={Trash2} onClick={() => handlePurgeTrash(item)}>
                    Hapus Permanen
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      {/* Audit Log */}
      <Card>
        <CardHeader title="Log Aktivitas Sistem" subtitle="Riwayat mutasi terbaru di workspace." />
        <CardBody className="max-h-72 space-y-2 overflow-y-auto">
          {auditLog.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">Belum ada aktivitas tercatat.</p>
          ) : (
            auditLog.slice(0, 40).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#DCECE8]/80 bg-[#F5FAF8]/70 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Activity className="h-3.5 w-3.5 shrink-0 text-[#0E8A8D]" />
                  <span className="truncate font-semibold text-[#0B3B45]">{log.detail || log.action}</span>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500">{formatDate(log.createdAt)}</span>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmState.open}
        onClose={() => setConfirmState({ open: false })}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
      />
    </FadeIn>
  );
}
