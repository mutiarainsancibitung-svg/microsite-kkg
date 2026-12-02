import React, { useMemo, useState } from 'react';
import { CheckSquare, Download, KeyRound, ShieldCheck, Upload, UserCheck, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import {
  addAccountHistory,
  apiService,
  clone,
  formatBytes,
  getHomeroomTeacher,
  initials,
  nowIso,
  uid
} from '../../services/apiService';
import { downloadXlsxWorkbook, readSpreadsheetRows } from '../../services/xlsxService';
import { isValidUsername, normalizeUsername, teacherRoleLabel } from '../../services/validation';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Checkbox, SearchInput } from '../../components/ui/FormControls';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { FileDropzone } from '../../components/ui/FileDropzone';
import { FadeIn } from '../../components/ui/MotionPrimitives';
import { DynamicIcon } from '../../components/ui/DynamicIcon';

function normalizeAccessHeader(val) {
  const key = String(val || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const aliases = {
    id: 'id_guru', guru_id: 'id_guru', nama: 'nama_guru', guru: 'nama_guru',
    nip_nuptk: 'nip_nik', nip: 'nip_nik', nuptk: 'nip_nik', nik: 'nip_nik',
    proses: 'proses_akun', buat_akun: 'proses_akun',
    user: 'username', password: 'password_awal_atau_baru', status: 'status_akun',
    kelas: 'akses_kelas', akses: 'akses_kelas', wali: 'wali_kelas', homeroom: 'wali_kelas'
  };
  return aliases[key] || key;
}

export function UsersAccessPage() {
  const { session } = useAuth();
  const { adminData, saveAdminData } = useAppData();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [accessSet, setAccessSet] = useState(new Set());
  const [homeroomSet, setHomeroomSet] = useState(new Set());

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [importError, setImportError] = useState('');

  const teachers = adminData?.teachers || [];
  const directory = adminData?.teacherDirectory || [];
  const classes = useMemo(
    () => [...(adminData?.classes || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0)),
    [adminData]
  );

  const dirMap = useMemo(() => new Map(directory.map((d) => [d.id, d])), [directory]);
  const classNameMap = useMemo(() => new Map(classes.map((c) => [c.id, c.name])), [classes]);

  const classNamesOf = (ids) => (ids || []).map((id) => classNameMap.get(id)).filter(Boolean);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('id-ID');
    return teachers.filter((t) => {
      const master = dirMap.get(t.teacherDirectoryId);
      const cNames = classNamesOf([...(t.classIds || []), ...(t.homeroomClassIds || [])]).join(' ');
      return [master?.name || t.name, master?.nip || '', t.username, cNames]
        .join(' ')
        .toLocaleLowerCase('id-ID')
        .includes(q);
    });
  }, [teachers, dirMap, classNameMap, search]);

  const openChecklist = (teacher) => {
    setEditingTeacher(teacher);
    const acc = new Set([...(teacher.classIds || []), ...(teacher.homeroomClassIds || [])]);
    const hr = new Set(teacher.homeroomClassIds || []);
    classes.forEach((c) => {
      if (c.homeroomTeacherId === teacher.id) {
        acc.add(c.id);
        hr.add(c.id);
      }
    });
    setAccessSet(acc);
    setHomeroomSet(hr);
    setAccessModalOpen(true);
  };

  const toggleAccess = (classId, checked) => {
    setAccessSet((prev) => {
      const next = new Set(prev);
      if (checked) next.add(classId);
      else next.delete(classId);
      return next;
    });
    if (!checked) {
      setHomeroomSet((prev) => {
        const next = new Set(prev);
        next.delete(classId);
        return next;
      });
    }
  };

  const toggleHomeroom = (classId, checked) => {
    setHomeroomSet((prev) => {
      const next = new Set(prev);
      if (checked) next.add(classId);
      else next.delete(classId);
      return next;
    });
    if (checked) {
      setAccessSet((prev) => new Set(prev).add(classId));
    }
  };

  const handleSaveChecklist = async (e) => {
    e.preventDefault();
    if (!editingTeacher) return;
    const next = clone(adminData);
    const target = next.teachers.find((t) => t.id === editingTeacher.id);
    if (!target) return;

    const beforeAccess = classNamesOf(target.classIds).join(', ');
    const beforeHomeroom = classNamesOf(target.homeroomClassIds).join(', ');

    const classIds = [...new Set([...accessSet, ...homeroomSet])];
    const homeroomIds = [...homeroomSet];

    next.classes.forEach((cls) => {
      if (cls.homeroomTeacherId === target.id && !homeroomIds.includes(cls.id)) {
        cls.homeroomTeacherId = '';
        cls.teacher = '';
      }
    });
    homeroomIds.forEach((cid) => {
      const cls = next.classes.find((c) => c.id === cid);
      if (!cls) return;
      const prevOwner = next.teachers.find((t) => t.id === cls.homeroomTeacherId);
      if (prevOwner && prevOwner.id !== target.id) {
        prevOwner.homeroomClassIds = (prevOwner.homeroomClassIds || []).filter((id) => id !== cid);
      }
      cls.homeroomTeacherId = target.id;
      const master = next.teacherDirectory.find((d) => d.id === target.teacherDirectoryId);
      cls.teacher = master ? master.name : target.name;
    });

    target.classIds = classIds;
    target.homeroomClassIds = homeroomIds;
    target.updatedAt = nowIso();

    const afterAccess = classNamesOf(classIds).join(', ');
    const afterHomeroom = classNamesOf(homeroomIds).join(', ');
    const changes = [];
    if (beforeAccess !== afterAccess) changes.push({ field: 'access', before: beforeAccess, after: afterAccess });
    if (beforeHomeroom !== afterHomeroom) changes.push({ field: 'homeroom', before: beforeHomeroom, after: afterHomeroom });
    addAccountHistory(next, {
      userId: target.id,
      userName: target.name,
      actorId: session.userId,
      actorType: 'superadmin',
      actorName: adminData.app.superAdmin.name,
      changes
    });

    await saveAdminData(next, 'Pemetaan akses kelas berhasil disimpan.');
    setAccessModalOpen(false);
  };

  const handleDownloadTemplate = () => {
    const headers = ['id_guru', 'nama_guru', 'nip_nuptk', 'proses_akun', 'username', 'password_awal_atau_baru', 'status_akun', 'akses_kelas', 'wali_kelas', 'catatan'];
    const rows = [
      ['TEMPLATE PENGGUNA & AKSES — KELASLINK CORPORATE', '', '', '', '', '', '', '', '', ''],
      ['Ubah proses_akun = ya untuk memproses baris. Pisahkan banyak kelas dengan titik koma (;).', '', '', '', '', '', '', '', '', ''],
      [],
      headers
    ];
    directory.forEach((master) => {
      const acc = teachers.find((t) => t.teacherDirectoryId === master.id);
      rows.push([
        master.id,
        master.name,
        master.nip || '',
        acc ? 'ya' : 'tidak',
        acc ? acc.username : '',
        '',
        acc ? (acc.isActive ? 'ya' : 'tidak') : 'ya',
        acc ? classNamesOf(acc.classIds).join('; ') : '',
        acc ? classNamesOf(acc.homeroomClassIds).join('; ') : '',
        master.notes || ''
      ]);
    });

    const classRows = [
      ['DAFTAR KELAS TERSEDIA', '', ''],
      ['Salin nama kelas persis ke kolom akses_kelas atau wali_kelas.', '', ''],
      [],
      ['nama_kelas', 'tahun_ajaran', 'wali_kelas_saat_ini'],
      ...classes.map((c) => [c.name, c.academicYear || '', getHomeroomTeacher(adminData, c)?.name || c.teacher || ''])
    ];

    downloadXlsxWorkbook(
      [
        { name: 'Pengguna & Akses', rows, headerRow: 4, titleRows: [1, 2], freezeRows: 4, merges: ['A1:J1', 'A2:J2'], widths: [24, 28, 22, 14, 20, 24, 14, 40, 34, 28] },
        { name: 'Daftar Kelas', rows: classRows, headerRow: 4, titleRows: [1, 2], freezeRows: 4, merges: ['A1:C1', 'A2:C2'], widths: [30, 18, 30] }
      ],
      `template-pengguna-akses-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    toast('Template Pengguna & Akses berhasil diunduh.', 'success');
  };

  const handleInspectImport = async (file) => {
    setImportPreview(null);
    setImportError('');
    if (!file) return;
    try {
      const rows = await readSpreadsheetRows(file, 'Pengguna & Akses');
      const headerIdx = rows.findIndex((r, i) => i < 20 && r.map(normalizeAccessHeader).includes('nama_guru') && r.map(normalizeAccessHeader).includes('proses_akun'));
      if (headerIdx < 0) throw new Error('Kolom nama_guru dan proses_akun tidak ditemukan.');
      const headers = rows[headerIdx].map(normalizeAccessHeader);
      const classByName = new Map(classes.map((c) => [c.name.trim().toLocaleLowerCase('id-ID'), c.id]));
      const valid = [];
      const invalid = [];
      let skipped = 0;

      rows.slice(headerIdx + 1).forEach((cells, ri) => {
        const rec = {};
        headers.forEach((h, i) => { if (h) rec[h] = cells[i] == null ? '' : String(cells[i]).trim(); });
        if (!Object.values(rec).some(Boolean)) return;
        const doProcess = ['ya', 'yes', 'true', '1', 'aktif'].includes(String(rec.proses_akun || '').toLowerCase());
        if (!doProcess) { skipped += 1; return; }

        const errs = [];
        const master = directory.find((d) => d.id === rec.id_guru || (rec.nip_nik && d.nip === rec.nip_nik) || d.name.toLowerCase() === String(rec.nama_guru || '').toLowerCase());
        if (!master) errs.push('Guru tidak ada di Daftar Guru');
        const acc = master ? teachers.find((t) => t.teacherDirectoryId === master.id) : null;
        const username = normalizeUsername(rec.username);
        const pwd = String(rec.password_awal_atau_baru || '');
        if (!isValidUsername(username)) errs.push('Username tidak valid');
        if (!acc && pwd.length < 6) errs.push('Password awal minimal 6 karakter');

        const parseClasses = (raw) =>
          String(raw || '')
            .split(/[;|,\n]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .map((name) => {
              const found = classByName.get(name.toLocaleLowerCase('id-ID'));
              if (!found) errs.push(`Kelas "${name}" tidak ditemukan`);
              return found;
            })
            .filter(Boolean);

        const accessIds = parseClasses(rec.akses_kelas);
        const hrIds = parseClasses(rec.wali_kelas);
        if (errs.length) invalid.push({ row: headerIdx + ri + 2, name: rec.nama_guru, errors: [...new Set(errs)] });
        else {
          valid.push({
            masterId: master.id,
            accountId: acc?.id || '',
            username,
            password: pwd,
            isActive: !['tidak', 'no', 'false', '0', 'nonaktif'].includes(String(rec.status_akun || 'ya').toLowerCase()),
            classIds: [...new Set([...accessIds, ...hrIds])],
            homeroomClassIds: [...new Set(hrIds)]
          });
        }
      });

      setImportPreview({ fileName: file.name, fileSize: file.size, valid, invalid, skipped });
    } catch (err) {
      setImportError(err.message || 'Gagal memproses file template.');
    }
  };

  const applyImport = async () => {
    if (!importPreview?.valid?.length) return;
    const records = importPreview.valid;
    const pwdRecords = records.filter((r) => !r.accountId || r.password);
    const hashes = pwdRecords.length ? await apiService.hashPasswords(session.token, pwdRecords.map((r) => r.password)) : [];
    const hashMap = new Map(pwdRecords.map((r, i) => [r, hashes[i]]));

    const next = clone(adminData);
    records.forEach((r) => {
      const master = next.teacherDirectory.find((d) => d.id === r.masterId);
      if (!master) return;
      let t = r.accountId ? next.teachers.find((item) => item.id === r.accountId) : null;
      if (!t) {
        t = {
          id: uid('teacher'),
          teacherDirectoryId: master.id,
          name: master.name,
          username: r.username,
          passwordHash: hashMap.get(r),
          isActive: r.isActive,
          classIds: r.classIds,
          homeroomClassIds: r.homeroomClassIds,
          createdAt: nowIso(),
          updatedAt: nowIso(),
          lastLoginAt: ''
        };
        next.teachers.push(t);
      } else {
        t.username = r.username;
        t.isActive = r.isActive;
        t.classIds = r.classIds;
        t.homeroomClassIds = r.homeroomClassIds;
        if (r.password) t.passwordHash = hashMap.get(r);
        t.updatedAt = nowIso();
      }
      next.classes.forEach((cls) => {
        if (cls.homeroomTeacherId === t.id && !r.homeroomClassIds.includes(cls.id)) {
          cls.homeroomTeacherId = '';
          cls.teacher = '';
        }
        if (r.homeroomClassIds.includes(cls.id)) {
          cls.homeroomTeacherId = t.id;
          cls.teacher = master.name;
        }
      });
    });

    await saveAdminData(next, `${records.length} akun & pemetaan kelas berhasil diterapkan.`);
    setImportModalOpen(false);
    setImportPreview(null);
  };

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        kicker="Otorisasi & Peran"
        title="Pengguna & Akses Kelas"
        description="Petakan kelas yang dapat dikelola guru dan tentukan wali kelas. Akun baru digenerate dari menu Daftar Guru."
        actions={
          <>
            <Button variant="outline" size="sm" icon={Download} onClick={handleDownloadTemplate}>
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
              Upload Template
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate">
          <div>
            <p className="text-xs font-semibold text-slate-500">Total Akun Pengguna</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#0B3B45] tabular-nums">{teachers.length}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E9F7F4] text-[#0E8A8D]">
            <Users className="h-5 w-5" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate">
          <div>
            <p className="text-xs font-semibold text-slate-500">Akun Aktif</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600 tabular-nums">
              {teachers.filter((t) => t.isActive).length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <UserCheck className="h-5 w-5" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate">
          <div>
            <p className="text-xs font-semibold text-slate-500">Belum Dipetakan</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-amber-600 tabular-nums">
              {teachers.filter((t) => !(t.classIds || []).length).length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <KeyRound className="h-5 w-5" />
          </div>
        </div>
      </div>

      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Cari nama guru, username, atau nama kelas..."
        className="max-w-lg"
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="Belum ada akun pengguna"
          description="Buka menu Daftar Guru dan klik Generate Akun Massal terlebih dahulu."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((teacher) => {
            const master = dirMap.get(teacher.teacherDirectoryId);
            const displayName = master?.name || teacher.name;
            const cNames = classNamesOf([...new Set([...(teacher.classIds || []), ...(teacher.homeroomClassIds || [])])]);
            const hrCount = (teacher.homeroomClassIds || []).length;

            return (
              <div
                key={teacher.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2BB673] to-[#0E8A8D] font-display text-xs font-extrabold text-white">
                    {initials(displayName)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-sm font-extrabold text-[#0B3B45]">{displayName}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[
                        master?.schoolName,
                        master?.nip ? `NIP/NUPTK: ${master.nip}` : '',
                        master?.email,
                        `@${teacher.username}`
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone={teacher.isActive ? 'success' : 'danger'}>
                        {teacher.isActive ? 'Akun Aktif' : 'Nonaktif'}
                      </Badge>
                      {master?.teacherRole && (
                        <Badge tone="cyan">{teacherRoleLabel(master.teacherRole)}</Badge>
                      )}
                      <Badge tone={cNames.length ? 'primary' : 'warning'}>
                        {cNames.length ? `${cNames.length} kelas diakses` : 'Belum dipetakan'}
                      </Badge>
                      {hrCount > 0 && <Badge tone="violet">Wali Kelas • {hrCount}</Badge>}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      {cNames.length ? `Akses: ${cNames.join(', ')}` : 'Belum memiliki penugasan kelas.'}
                    </p>
                  </div>
                </div>

                <Button variant="secondary" size="sm" icon={CheckSquare} onClick={() => openChecklist(teacher)}>
                  Checklist Kelas
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {/* Checklist Modal */}
      <Modal
        open={accessModalOpen}
        onClose={() => setAccessModalOpen(false)}
        title="Checklist Akses Kelas & Wali Kelas"
        subtitle={editingTeacher ? `${dirMap.get(editingTeacher.teacherDirectoryId)?.name || editingTeacher.name} • @${editingTeacher.username}` : ''}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setAccessModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="accessForm">
              Simpan Pemetaan
            </Button>
          </>
        }
      >
        <form id="accessForm" onSubmit={handleSaveChecklist} className="space-y-4">
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <strong className="text-slate-900">Akses Kelas</strong>
                <span className="ml-2 text-slate-500">{accessSet.size} dipilih</span>
              </div>
              <div className="flex gap-2">
                <Button size="xs" variant="secondary" onClick={() => setAccessSet(new Set(classes.map((c) => c.id)))}>
                  Pilih Semua
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setAccessSet(new Set());
                    setHomeroomSet(new Set());
                  }}
                >
                  Kosongkan
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
              <div className="text-xs">
                <strong className="text-slate-900">Wali Kelas</strong>
                <span className="ml-2 text-slate-500">{homeroomSet.size} dipilih</span>
              </div>
              <div className="flex gap-2">
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    const all = new Set(classes.map((c) => c.id));
                    setHomeroomSet(all);
                    setAccessSet(new Set(all));
                  }}
                >
                  Semua Wali
                </Button>
                <Button size="xs" variant="outline" onClick={() => setHomeroomSet(new Set())}>
                  Lepas Wali
                </Button>
              </div>
            </div>
          </div>

          <div className="max-h-80 space-y-2 overflow-y-auto">
            {classes.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">Belum ada kelas tersedia.</p>
            ) : (
              classes.map((cls) => (
                <div
                  key={cls.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <label className="flex flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={accessSet.has(cls.id)}
                      onChange={(e) => toggleAccess(cls.id, e.target.checked)}
                      className="h-4 w-4 rounded-md accent-[#0E8A8D]"
                    />
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E9F7F4] text-[#0E8A8D]">
                      <DynamicIcon value={cls.icon} className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0B3B45]">{cls.name}</p>
                      <p className="text-[11px] text-slate-500">{cls.academicYear || 'Tahun ajaran belum diisi'}</p>
                    </div>
                  </label>
                  <Checkbox
                    label="Wali Kelas"
                    checked={homeroomSet.has(cls.id)}
                    onChange={(e) => toggleHomeroom(cls.id, e.target.checked)}
                  />
                </div>
              ))
            )}
          </div>
        </form>
      </Modal>

      {/* Upload Template Modal */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Upload Template Pengguna & Akses"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportModalOpen(false)}>
              Batal
            </Button>
            <Button disabled={!importPreview?.valid?.length} onClick={applyImport}>
              Terapkan {importPreview?.valid?.length || 0} Baris
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FileDropzone
            accept=".xlsx,.csv"
            title="Pilih atau jatuhkan file template pengguna (.xlsx / .csv)"
            subtitle="Baris dengan proses_akun = tidak akan dilewati otomatis"
            onFile={handleInspectImport}
          />
          {importError && <div className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{importError}</div>}
          {importPreview && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 space-y-1">
              <p className="font-bold">
                {importPreview.fileName} ({formatBytes(importPreview.fileSize)})
              </p>
              <p>
                {importPreview.valid.length} akun valid siap diproses • {importPreview.skipped} dilewati •{' '}
                {importPreview.invalid.length} error
              </p>
            </div>
          )}
        </div>
      </Modal>
    </FadeIn>
  );
}
