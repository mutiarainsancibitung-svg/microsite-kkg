import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Zap
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import {
  addAccountHistory,
  addToRecycleBin,
  apiService,
  clone,
  downloadCsv,
  formatBytes,
  formatDate,
  generateTemporaryPassword,
  initials,
  nowIso,
  uid,
  usernameFromName
} from '../../services/apiService';
import {
  normalizeEmail,
  normalizeTeacherRole,
  normalizeUsername,
  TEACHER_ROLE_OPTIONS,
  teacherRoleLabel,
  trimText,
  validateDirectoryTeacher,
  validateTeacher
} from '../../services/validation';
import { downloadXlsxWorkbook, readSpreadsheetRows } from '../../services/xlsxService';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Checkbox, FormField, Input, SearchInput, Select, Textarea } from '../../components/ui/FormControls';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { FileDropzone } from '../../components/ui/FileDropzone';
import { FadeIn } from '../../components/ui/MotionPrimitives';
import { LIMITS } from '../../config/constants';

function normalizeDirHeader(val) {
  const key = String(val || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const aliases = {
    nama: 'nama_guru',
    nama_lengkap: 'nama_guru',
    guru: 'nama_guru',
    asal_sekolah: 'asal_sekolah',
    sekolah: 'asal_sekolah',
    asal: 'asal_sekolah',
    instansi: 'asal_sekolah',
    unit_kerja: 'asal_sekolah',
    peran: 'peran_guru',
    peran_guru: 'peran_guru',
    jenis_guru: 'peran_guru',
    role: 'peran_guru',
    jabatan: 'peran_guru',
    nip_nuptk: 'nip_nuptk',
    nip_nik: 'nip_nuptk',
    nip: 'nip_nuptk',
    nuptk: 'nip_nuptk',
    nik: 'nip_nuptk',
    hp: 'no_hp',
    nomor_hp: 'no_hp',
    telepon: 'no_hp',
    wa: 'no_hp',
    email: 'email',
    e_mail: 'email',
    surel: 'email',
    status: 'status_aktif',
    aktif: 'status_aktif',
    keterangan: 'catatan'
  };
  return aliases[key] || key;
}

export function DirectoryPage({ onNavigateToUsers }) {
  const { session } = useAuth();
  const { adminData, saveAdminData } = useAppData();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [dirModalOpen, setDirModalOpen] = useState(false);
  const [editingDir, setEditingDir] = useState(null);
  const [dirForm, setDirForm] = useState({
    name: '',
    schoolName: '',
    teacherRole: 'mapel',
    nip: '',
    phone: '',
    email: '',
    notes: '',
    isActive: true
  });
  const [dirError, setDirError] = useState('');

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [accountForm, setAccountForm] = useState({ directoryId: '', username: '', password: '', isActive: true });
  const [accountShowPass, setAccountShowPass] = useState(false);
  const [accountError, setAccountError] = useState('');

  const [generatedModal, setGeneratedModal] = useState({ open: false, mode: 'generate', list: [] });
  const [generatedVisible, setGeneratedVisible] = useState(true);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [importError, setImportError] = useState('');

  const [confirmState, setConfirmState] = useState({ open: false });

  const directory = adminData?.teacherDirectory || [];
  const accounts = adminData?.teachers || [];
  const accountHistory = adminData?.accountHistory || [];

  const accountByDirId = useMemo(() => {
    const map = new Map();
    accounts.forEach((acc) => map.set(acc.teacherDirectoryId, acc));
    return map;
  }, [accounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('id-ID');
    return [...directory]
      .sort((a, b) => a.name.localeCompare(b.name, 'id'))
      .filter((t) => {
        const acc = accountByDirId.get(t.id);
        return [
          t.name,
          t.schoolName,
          teacherRoleLabel(t.teacherRole),
          t.nip,
          t.phone,
          t.email,
          t.notes,
          acc?.username || ''
        ]
          .join(' ')
          .toLocaleLowerCase('id-ID')
          .includes(q);
      });
  }, [directory, accountByDirId, search]);

  const stats = {
    total: directory.length,
    active: directory.filter((t) => t.isActive).length,
    noAccount: directory.filter((t) => !accountByDirId.has(t.id)).length
  };

  const openDirForm = (teacher = null) => {
    setEditingDir(teacher);
    setDirForm({
      name: teacher?.name || '',
      schoolName: teacher?.schoolName || '',
      teacherRole: normalizeTeacherRole(teacher?.teacherRole),
      nip: teacher?.nip || '',
      phone: teacher?.phone || '',
      email: teacher?.email || '',
      notes: teacher?.notes || '',
      isActive: teacher ? teacher.isActive !== false : true
    });
    setDirError('');
    setDirModalOpen(true);
  };

  const submitDirForm = async (e) => {
    e.preventDefault();
    const payload = {
      name: trimText(dirForm.name, 100),
      schoolName: trimText(dirForm.schoolName, 120),
      teacherRole: normalizeTeacherRole(dirForm.teacherRole),
      nip: trimText(dirForm.nip, 50),
      phone: trimText(dirForm.phone, 40),
      email: normalizeEmail(dirForm.email),
      notes: trimText(dirForm.notes, 300),
      isActive: Boolean(dirForm.isActive)
    };
    const errors = validateDirectoryTeacher(payload, directory, editingDir?.id);
    if (errors.length) {
      setDirError(errors.join(' '));
      return;
    }

    const next = clone(adminData);
    if (editingDir) {
      const target = next.teacherDirectory.find((t) => t.id === editingDir.id);
      if (!target) return;
      const oldName = target.name;
      Object.assign(target, payload, { updatedAt: nowIso() });
      const acc = next.teachers.find((a) => a.teacherDirectoryId === target.id);
      if (acc) {
        acc.name = target.name;
        acc.email = target.email;
        acc.updatedAt = nowIso();
        next.classes.filter((c) => c.homeroomTeacherId === acc.id).forEach((c) => { c.teacher = target.name; });
        if (oldName !== target.name) {
          addAccountHistory(next, {
            userId: acc.id,
            userName: target.name,
            actorId: session.userId,
            actorType: 'superadmin',
            actorName: adminData.app.superAdmin.name,
            changes: [{ field: 'name', before: oldName, after: target.name }]
          });
        }
      }
      await saveAdminData(next, 'Data guru berhasil diperbarui.');
    } else {
      next.teacherDirectory.push({
        id: uid('directory'),
        ...payload,
        createdAt: nowIso(),
        updatedAt: nowIso()
      });
      await saveAdminData(next, 'Guru ditambahkan ke Daftar Guru.');
    }
    setDirModalOpen(false);
  };

  const handleDeleteDir = (teacher) => {
    if (accountByDirId.has(teacher.id)) {
      toast('Hapus akun pengguna guru ini terlebih dahulu sebelum menghapus dari Daftar Guru.', 'warning');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Hapus dari Daftar Guru?',
      message: `${teacher.name} akan dipindahkan ke Tempat Sampah.`,
      confirmText: 'Ya, Pindahkan',
      onConfirm: async () => {
        const next = clone(adminData);
        addToRecycleBin(next, 'directoryTeacher', teacher.name, teacher, {});
        next.teacherDirectory = next.teacherDirectory.filter((t) => t.id !== teacher.id);
        await saveAdminData(next, 'Data guru dipindahkan ke Tempat Sampah.');
        setConfirmState({ open: false });
      }
    });
  };

  const openAccountForm = (account, isReset = false) => {
    setEditingAccount(account);
    setAccountForm({
      directoryId: account.teacherDirectoryId,
      username: account.username,
      password: isReset ? generateTemporaryPassword() : '',
      isActive: account.isActive !== false
    });
    setAccountShowPass(isReset);
    setAccountError('');
    setAccountModalOpen(true);
  };

  const submitAccountForm = async (e) => {
    e.preventDefault();
    const master = directory.find((d) => d.id === accountForm.directoryId);
    const payload = {
      name: master?.name || editingAccount?.name || '',
      username: normalizeUsername(accountForm.username),
      password: accountForm.password,
      isActive: accountForm.isActive
    };
    const errors = validateTeacher(payload, accounts, editingAccount?.id, !editingAccount);
    if (payload.username === adminData.app.superAdmin.username) {
      errors.push('Username digunakan oleh Super Admin.');
    }
    if (errors.length) {
      setAccountError([...new Set(errors)].join(' '));
      return;
    }

    const next = clone(adminData);
    const target = next.teachers.find((t) => t.id === editingAccount.id);
    if (!target) return;
    const before = clone(target);
    target.username = payload.username;
    target.isActive = payload.isActive;
    target.updatedAt = nowIso();
    if (payload.password) {
      target.passwordHash = await apiService.hashPassword(session.token, payload.password);
    }

    const changes = [];
    if (before.username !== target.username) changes.push({ field: 'username', before: before.username, after: target.username });
    if (before.isActive !== target.isActive) changes.push({ field: 'status', before: before.isActive ? 'Aktif' : 'Nonaktif', after: target.isActive ? 'Aktif' : 'Nonaktif' });
    if (payload.password) changes.push({ field: 'password', before: 'Tersimpan', after: 'Direset' });
    addAccountHistory(next, {
      userId: target.id,
      userName: target.name,
      actorId: session.userId,
      actorType: 'superadmin',
      actorName: adminData.app.superAdmin.name,
      changes
    });

    await saveAdminData(next, payload.password ? 'Password berhasil direset.' : 'Akun diperbarui.');
    setAccountModalOpen(false);
    if (payload.password) {
      setGeneratedVisible(true);
      setGeneratedModal({
        open: true,
        mode: 'reset',
        list: [{ name: target.name, username: target.username, password: payload.password }]
      });
    }
  };

  const handleDeleteAccount = (account) => {
    setConfirmState({
      open: true,
      title: 'Hapus Akun Pengguna?',
      message: `Akun @${account.username} akan dipindahkan ke Tempat Sampah dan akses kelas dilepas. Data induk guru tetap ada.`,
      confirmText: 'Ya, Hapus Akun',
      onConfirm: async () => {
        const next = clone(adminData);
        addToRecycleBin(next, 'teacher', account.name, account, {});
        next.classes.forEach((c) => {
          if (c.homeroomTeacherId === account.id) {
            c.homeroomTeacherId = '';
            c.teacher = '';
          }
        });
        next.teachers = next.teachers.filter((t) => t.id !== account.id);
        await saveAdminData(next, 'Akun pengguna dipindahkan ke Tempat Sampah.');
        setConfirmState({ open: false });
      }
    });
  };

  const handleGenerateBulkAccounts = () => {
    const targets = directory
      .filter((t) => t.isActive && !accountByDirId.has(t.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));

    if (!targets.length) {
      toast('Semua guru aktif sudah memiliki akun, atau belum ada guru aktif.', 'warning');
      return;
    }

    setConfirmState({
      open: true,
      danger: false,
      title: 'Generate Akun Massal?',
      message: `${targets.length} guru aktif yang belum memiliki akun akan dibuatkan username dan password awal secara otomatis.`,
      confirmText: `Generate ${targets.length} Akun`,
      onConfirm: async () => {
        const used = new Set([
          adminData.app.superAdmin.username,
          ...accounts.map((a) => a.username.toLowerCase())
        ]);
        const seeds = targets.map((master) => {
          const base = usernameFromName(master.name);
          let candidate = base;
          let suffix = 2;
          while (used.has(candidate)) candidate = `${base.slice(0, 35)}.${suffix++}`;
          used.add(candidate);
          return { master, username: candidate, password: generateTemporaryPassword() };
        });

        const hashes = await apiService.hashPasswords(session.token, seeds.map((s) => s.password));
        const next = clone(adminData);
        const createdCreds = [];
        seeds.forEach((s, idx) => {
          const acc = {
            id: uid('teacher'),
            teacherDirectoryId: s.master.id,
            name: s.master.name,
            username: s.username,
            email: s.master.email || '',
            passwordHash: hashes[idx],
            isActive: true,
            classIds: [],
            homeroomClassIds: [],
            createdAt: nowIso(),
            updatedAt: nowIso(),
            lastLoginAt: ''
          };
          next.teachers.push(acc);
          createdCreds.push({ name: s.master.name, username: s.username, password: s.password });
          addAccountHistory(next, {
            userId: acc.id,
            userName: s.master.name,
            actorId: session.userId,
            actorType: 'superadmin',
            actorName: adminData.app.superAdmin.name,
            changes: [
              { field: 'name', before: '', after: s.master.name },
              { field: 'username', before: '', after: s.username },
              { field: 'status', before: '', after: 'Aktif' },
              { field: 'password', before: '', after: 'Digenerate massal' }
            ]
          });
        });

        await saveAdminData(next, `${createdCreds.length} akun guru berhasil digenerate.`);
        setConfirmState({ open: false });
        setGeneratedVisible(true);
        setGeneratedModal({ open: true, mode: 'generate', list: createdCreds });
      }
    });
  };

  const handleDownloadDirectoryTemplate = () => {
    const rows = [
      ['TEMPLATE DAFTAR GURU — KELASLINK CORPORATE', '', '', '', '', '', '', ''],
      ['peran_guru: mapel / wali_kelas / keduanya | status_aktif: ya / tidak.', '', '', '', '', '', '', ''],
      [],
      ['nama_guru', 'asal_sekolah', 'peran_guru', 'nip_nuptk', 'no_hp', 'email', 'status_aktif', 'catatan'],
      ['Siti Rahmawati, M.Pd.', 'SDN 1 Magelang', 'keduanya', '198804122014022001', '081234567890', 'siti.rahma@sekolah.sch.id', 'ya', 'Guru Kelas & Mapel']
    ];
    downloadXlsxWorkbook(
      [
        {
          name: 'Daftar Guru',
          rows,
          headerRow: 4,
          titleRows: [1, 2],
          freezeRows: 4,
          merges: ['A1:H1', 'A2:H2'],
          widths: [28, 26, 18, 22, 18, 28, 14, 28]
        }
      ],
      'template-daftar-guru.xlsx'
    );
    toast('Template Excel Daftar Guru berhasil diunduh.', 'success');
  };

  const handleInspectExcel = async (file) => {
    setImportPreview(null);
    setImportError('');
    if (!file) return;
    if (file.size > LIMITS.MAX_EXCEL_BYTES) {
      setImportError('Ukuran file maksimal 3 MB.');
      return;
    }
    try {
      const rows = await readSpreadsheetRows(file, 'Daftar Guru');
      if (rows.length < 2) throw new Error('File tidak memiliki baris data.');
      const headerIdx = rows.findIndex((r, i) => i < 15 && r.map(normalizeDirHeader).includes('nama_guru'));
      if (headerIdx < 0) throw new Error('Kolom nama_guru tidak ditemukan pada template.');
      const headers = rows[headerIdx].map(normalizeDirHeader);
      const seenNips = new Set(directory.map((d) => String(d.nip || '').toLowerCase()).filter(Boolean));
      const seenEmails = new Set(directory.map((d) => String(d.email || '').toLowerCase()).filter(Boolean));
      const valid = [];
      const invalid = [];

      rows.slice(headerIdx + 1).forEach((cells, ri) => {
        const rec = {};
        headers.forEach((h, i) => { if (h) rec[h] = cells[i] == null ? '' : String(cells[i]).trim(); });
        if (!Object.values(rec).some(Boolean)) return;
        const payload = {
          name: trimText(rec.nama_guru, 100),
          schoolName: trimText(rec.asal_sekolah, 120),
          teacherRole: normalizeTeacherRole(rec.peran_guru),
          nip: trimText(rec.nip_nuptk, 50),
          phone: trimText(rec.no_hp, 40),
          email: normalizeEmail(rec.email),
          notes: trimText(rec.catatan, 300),
          isActive: !['tidak', 'no', 'false', '0', 'nonaktif'].includes(String(rec.status_aktif || '').trim().toLowerCase())
        };
        const errs = validateDirectoryTeacher(payload, [], '');
        if (payload.nip && seenNips.has(payload.nip.toLowerCase())) errs.push('NIP / NUPTK sudah digunakan');
        if (payload.email && seenEmails.has(payload.email.toLowerCase())) errs.push('Email sudah digunakan');
        if (errs.length) invalid.push({ row: headerIdx + ri + 2, name: payload.name || '(tanpa nama)', errors: errs });
        else {
          if (payload.nip) seenNips.add(payload.nip.toLowerCase());
          if (payload.email) seenEmails.add(payload.email.toLowerCase());
          valid.push(payload);
        }
      });

      setImportPreview({ fileName: file.name, fileSize: file.size, valid, invalid });
    } catch (err) {
      setImportError(err.message || 'Gagal membaca file Excel/CSV.');
    }
  };

  const applyImportDirectory = async () => {
    if (!importPreview?.valid?.length) return;
    const next = clone(adminData);
    importPreview.valid.forEach((item) => {
      next.teacherDirectory.push({
        id: uid('directory'),
        ...item,
        createdAt: nowIso(),
        updatedAt: nowIso()
      });
    });
    await saveAdminData(next, `${importPreview.valid.length} data guru berhasil diimpor.`);
    setImportModalOpen(false);
    setImportPreview(null);
  };

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        kicker="Data Induk Pengajar"
        title="Daftar Guru & Generator Akun"
        description="Kelola master data guru, impor massal via Excel, dan generate seluruh akun login secara otomatis."
        actions={
          <>
            <Button variant="outline" size="sm" icon={Download} onClick={handleDownloadDirectoryTemplate}>
              Template Excel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={Upload}
              onClick={() => {
                setImportPreview(null);
                setImportError('');
                setImportModalOpen(true);
              }}
            >
              Upload Excel
            </Button>
            <Button variant="secondary" size="sm" icon={Zap} onClick={handleGenerateBulkAccounts}>
              Generate Akun Massal
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => openDirForm()}>
              Input Manual
            </Button>
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate">
          <div>
            <p className="text-xs font-semibold text-slate-500">Total Guru Terdaftar</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#0B3B45] tabular-nums">{stats.total}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E9F7F4] text-[#0E8A8D]">
            <Users className="h-5 w-5" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate">
          <div>
            <p className="text-xs font-semibold text-slate-500">Status Guru Aktif</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600 tabular-nums">{stats.active}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <UserCheck className="h-5 w-5" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate">
          <div>
            <p className="text-xs font-semibold text-slate-500">Belum Punya Akun</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-amber-600 tabular-nums">{stats.noAccount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <UserPlus className="h-5 w-5" />
          </div>
        </div>
      </div>

      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Cari nama guru, asal sekolah, peran, NIP/NUPTK, email, atau nomor HP..."
        className="max-w-lg"
      />

      {/* List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Daftar Guru masih kosong"
          description="Unduh template Excel untuk input massal atau klik Input Manual untuk menambahkan guru pertama."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((teacher) => {
            const account = accountByDirId.get(teacher.id);
            return (
              <div
                key={teacher.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2BB673] to-[#0E8A8D] font-display text-xs font-extrabold text-white">
                    {initials(teacher.name)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-sm font-extrabold text-[#0B3B45]">{teacher.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[
                        teacher.schoolName,
                        teacher.nip ? `NIP/NUPTK: ${teacher.nip}` : '',
                        teacher.phone,
                        teacher.email
                      ]
                        .filter(Boolean)
                        .join(' • ') || 'Data kontak belum dilengkapi'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone={teacher.isActive ? 'success' : 'danger'}>
                        {teacher.isActive ? 'Guru Aktif' : 'Nonaktif'}
                      </Badge>
                      <Badge tone="cyan">{teacherRoleLabel(teacher.teacherRole)}</Badge>
                      <Badge tone={account ? 'primary' : 'warning'}>
                        {account ? `Akun: @${account.username}` : 'Belum punya akun'}
                      </Badge>
                      {teacher.notes && <Badge tone="neutral">{teacher.notes}</Badge>}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {account ? (
                    <>
                      <Button variant="secondary" size="xs" onClick={() => openAccountForm(account, false)}>
                        Kelola Akun
                      </Button>
                      <Button variant="outline" size="xs" icon={RefreshCw} onClick={() => openAccountForm(account, true)}>
                        Reset Password
                      </Button>
                      <Button variant="danger-soft" size="xs" onClick={() => handleDeleteAccount(account)}>
                        Hapus Akun
                      </Button>
                    </>
                  ) : (
                    <Badge tone="neutral">Menunggu Generate Massal</Badge>
                  )}
                  <Button variant="ghost" size="xs" onClick={() => openDirForm(teacher)}>
                    Edit Data
                  </Button>
                  <Button variant="danger-soft" size="xs" icon={Trash2} onClick={() => handleDeleteDir(teacher)} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Riwayat Perubahan Akun */}
      <Card>
        <CardHeader
          title="Riwayat Perubahan Akun"
          subtitle="Mencatat aktivitas generate akun, perubahan username, status, dan reset password secara aman."
          action={<Badge tone="primary">{accountHistory.length} aktivitas</Badge>}
        />
        <CardBody className="space-y-2.5">
          {accountHistory.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">Belum ada aktivitas akun tercatat.</p>
          ) : (
            accountHistory.slice(0, 20).map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-3 rounded-xl border border-[#DCECE8] bg-[#F5FAF8]/70 p-3"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E9F7F4] text-[#0E8A8D]">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0B3B45]">{entry.userName}</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {(entry.changes || [])
                      .map((c) =>
                        c.field === 'password'
                          ? 'Password diperbarui'
                          : `${c.field}: ${c.before || '—'} → ${c.after || '—'}`
                      )
                      .join(' • ')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Oleh {entry.actorName || 'Super Admin'} • {formatDate(entry.createdAt)}
                  </p>
                </div>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      {/* Modal Tambah/Edit Daftar Guru */}
      <Modal
        open={dirModalOpen}
        onClose={() => setDirModalOpen(false)}
        title={editingDir ? 'Edit Data Guru' : 'Tambah ke Daftar Guru'}
        footer={
          <>
            <Button variant="outline" onClick={() => setDirModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="dirForm">
              Simpan Data Guru
            </Button>
          </>
        }
      >
        <form id="dirForm" onSubmit={submitDirForm} className="space-y-4">
          {dirError && <div className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{dirError}</div>}
          <FormField label="Nama Guru" required>
            <Input
              value={dirForm.name}
              onChange={(e) => setDirForm({ ...dirForm, name: e.target.value })}
              placeholder="Contoh: Siti Rahmawati, M.Pd."
              required
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Asal Sekolah">
              <Input
                value={dirForm.schoolName}
                onChange={(e) => setDirForm({ ...dirForm, schoolName: e.target.value })}
                placeholder="Contoh: SDN 1 Magelang"
              />
            </FormField>
            <FormField label="Peran Guru">
              <Select
                value={dirForm.teacherRole}
                onChange={(e) => setDirForm({ ...dirForm, teacherRole: e.target.value })}
              >
                {TEACHER_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="NIP / NUPTK">
              <Input value={dirForm.nip} onChange={(e) => setDirForm({ ...dirForm, nip: e.target.value })} />
            </FormField>
            <FormField label="Nomor HP">
              <Input value={dirForm.phone} onChange={(e) => setDirForm({ ...dirForm, phone: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Email (Notifikasi &amp; Reset Password)">
            <Input
              type="email"
              value={dirForm.email}
              onChange={(e) => setDirForm({ ...dirForm, email: e.target.value })}
              placeholder="nama@email.com"
            />
          </FormField>
          <FormField label="Catatan">
            <Textarea
              value={dirForm.notes}
              onChange={(e) => setDirForm({ ...dirForm, notes: e.target.value })}
              placeholder="Contoh: Guru Matematika, Wali Kelas X-A"
            />
          </FormField>
          <Checkbox
            label="Status guru aktif"
            checked={dirForm.isActive}
            onChange={(e) => setDirForm({ ...dirForm, isActive: e.target.checked })}
          />
        </form>
      </Modal>

      {/* Modal Kelola / Reset Password Akun */}
      <Modal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title="Kelola Akun Pengguna"
        footer={
          <>
            <Button variant="outline" onClick={() => setAccountModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="accForm">
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form id="accForm" onSubmit={submitAccountForm} className="space-y-4">
          {accountError && <div className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{accountError}</div>}
          <FormField label="Username Login" required>
            <Input
              value={accountForm.username}
              onChange={(e) => setAccountForm({ ...accountForm, username: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Reset Password Baru" help="Kosongkan jika tidak ingin mengubah password.">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={accountShowPass ? 'text' : 'password'}
                  value={accountForm.password}
                  onChange={(e) => setAccountForm({ ...accountForm, password: e.target.value })}
                  placeholder="Minimal 6 karakter"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setAccountShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  {accountShowPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  setAccountForm((f) => ({ ...f, password: generateTemporaryPassword() }));
                  setAccountShowPass(true);
                }}
              >
                Acak
              </Button>
            </div>
          </FormField>
          <Checkbox
            label="Akun aktif dan diizinkan login"
            checked={accountForm.isActive}
            onChange={(e) => setAccountForm({ ...accountForm, isActive: e.target.checked })}
          />
        </form>
      </Modal>

      {/* Modal Hasil Generate / Reset Password 1-Kali */}
      <Modal
        open={generatedModal.open}
        onClose={() => setGeneratedModal((m) => ({ ...m, open: false }))}
        title={generatedModal.mode === 'reset' ? 'Password Berhasil Direset' : 'Akun Massal Berhasil Dibuat'}
        subtitle="Simpan daftar kredensial sebelum menutup jendela. Password tidak disimpan secara terbuka di database."
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              icon={Copy}
              onClick={async () => {
                const text = generatedModal.list
                  .map((i, idx) => `${idx + 1}. ${i.name}\nUsername: ${i.username}\nPassword: ${i.password}`)
                  .join('\n\n');
                await navigator.clipboard.writeText(text);
                toast('Seluruh kredensial disalin ke clipboard.', 'success');
              }}
            >
              Salin Semua
            </Button>
            <Button
              variant="secondary"
              icon={Download}
              onClick={() => {
                const rows = [['nama_guru', 'username', 'password']].concat(
                  generatedModal.list.map((i) => [i.name, i.username, i.password])
                );
                downloadCsv(rows, `akun-guru-${new Date().toISOString().slice(0, 10)}.csv`);
              }}
            >
              Unduh CSV
            </Button>
            {generatedModal.mode === 'generate' && (
              <Button
                onClick={() => {
                  setGeneratedModal((m) => ({ ...m, open: false }));
                  onNavigateToUsers?.();
                }}
              >
                Atur Akses Kelas
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EFFAF5] border border-[#CBEAE4] p-3">
            <span className="text-xs font-bold text-[#0B5E61]">
              {generatedModal.list.length} kredensial akun siap dibagikan
            </span>
            <Button
              variant="outline"
              size="xs"
              icon={generatedVisible ? EyeOff : Eye}
              onClick={() => setGeneratedVisible((v) => !v)}
            >
              {generatedVisible ? 'Sembunyikan Password' : 'Tampilkan Password'}
            </Button>
          </div>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {generatedModal.list.map((item, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {idx + 1}. {item.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    Username: <strong className="font-mono text-slate-900">{item.username}</strong>
                  </p>
                </div>
                <input
                  readOnly
                  type={generatedVisible ? 'text' : 'password'}
                  value={item.password}
                  className="w-44 rounded-lg border border-[#DCECE8] bg-[#F5FAF8] px-3 py-1.5 font-mono text-xs font-bold text-[#0B5E61]"
                />
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Modal Upload Excel Daftar Guru */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Upload Daftar Guru (Excel / CSV)"
        subtitle="Kolom wajib: nama_guru. Kolom opsional: asal_sekolah, peran_guru, nip_nuptk, no_hp, email, status_aktif, catatan."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportModalOpen(false)}>
              Batal
            </Button>
            <Button disabled={!importPreview?.valid?.length} onClick={applyImportDirectory}>
              Impor {importPreview?.valid?.length || 0} Guru
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FileDropzone
            icon={FileSpreadsheet}
            accept=".xlsx,.csv"
            title="Pilih atau jatuhkan file Excel (.xlsx) atau CSV"
            subtitle="Maksimal ukuran file 3 MB"
            onFile={handleInspectExcel}
          />
          {importError && <div className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{importError}</div>}
          {importPreview && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {importPreview.fileName} ({formatBytes(importPreview.fileSize)})
                </span>
              </div>
              <p className="text-xs text-emerald-700">
                {importPreview.valid.length} baris valid siap diimpor • {importPreview.invalid.length} baris tidak valid.
              </p>
              {importPreview.invalid.length > 0 && (
                <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">
                  {importPreview.invalid
                    .slice(0, 5)
                    .map((i) => `Baris ${i.row} (${i.name}): ${i.errors.join(', ')}`)
                    .join(' | ')}
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmState.open}
        onClose={() => setConfirmState({ open: false })}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        danger={confirmState.danger !== false}
      />
    </FadeIn>
  );
}
