import React, { useEffect, useState } from 'react';
import { Cloud, Eye, EyeOff, Image as ImageIcon, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { addAccountHistory, apiService, clone, nowIso } from '../../services/apiService';
import { syncAppBranding } from '../../services/faviconService';
import { isValidEmail, isValidUrl, isValidUsername, normalizeEmail, normalizeUrl, normalizeUsername, trimText } from '../../services/validation';
import { LIMITS } from '../../config/constants';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { FormField, Input, Textarea } from '../../components/ui/FormControls';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { FadeIn } from '../../components/ui/MotionPrimitives';

export function SettingsPage() {
  const { session, isSuperAdmin } = useAuth();
  const { adminData, saveAdminData, reloadAdmin, reloadPublic, backendMode, gasUrl, updateGasConnection } = useAppData();
  const { toast } = useToast();

  const [identity, setIdentity] = useState({ name: '', schoolName: '', tagline: '' });
  const [logoSource, setLogoSource] = useState('none');
  const [logoUrl, setLogoUrl] = useState('');
  const [pendingLogoDataUrl, setPendingLogoDataUrl] = useState('');
  const [pendingLogoFileName, setPendingLogoFileName] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [account, setAccount] = useState({ name: '', username: '', email: '', password: '', confirm: '' });
  const [showPwd, setShowPwd] = useState(false);

  const [gasInputUrl, setGasInputUrl] = useState(gasUrl || '');
  const [confirmState, setConfirmState] = useState({ open: false });

  useEffect(() => {
    if (!adminData) return;
    setIdentity({
      name: adminData.app?.name || '',
      schoolName: adminData.app?.schoolName || '',
      tagline: adminData.app?.tagline || ''
    });
    const logo = adminData.app?.logo || {};
    setLogoSource(logo.source || 'none');
    setLogoUrl(logo.url || '');
    setPendingLogoDataUrl(logo.dataUrl || '');
    setPendingLogoFileName(logo.fileName || '');

    const user = isSuperAdmin
      ? adminData.app?.superAdmin
      : (adminData.teachers || []).find((t) => t.id === session?.userId);
    const dirMaster = !isSuperAdmin
      ? (adminData.teacherDirectory || []).find((d) => d.id === user?.teacherDirectoryId)
      : null;
    setAccount({
      name: dirMaster?.name || user?.name || '',
      username: user?.username || '',
      email: dirMaster?.email || user?.email || '',
      password: '',
      confirm: ''
    });
  }, [adminData, isSuperAdmin, session?.userId]);

  const handleSaveIdentity = async (e) => {
    e.preventDefault();
    const name = trimText(identity.name, 40);
    const schoolName = trimText(identity.schoolName, 100);
    if (!name || !schoolName) {
      toast('Nama aplikasi dan nama sekolah wajib diisi.', 'danger');
      return;
    }
    const next = clone(adminData);
    next.app.name = name;
    next.app.schoolName = schoolName;
    next.app.tagline = trimText(identity.tagline, 160);
    await saveAdminData(next, 'Identitas website berhasil diperbarui.');
  };

  const handleLogoFile = (file) => {
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml'];
    if (!allowed.includes(file.type)) {
      toast('Format logo harus JPG, PNG, GIF, WEBP, atau SVG.', 'danger');
      return;
    }
    if (file.size > LIMITS.MAX_LOGO_BYTES) {
      toast('Ukuran file logo maksimal 500 KB.', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPendingLogoDataUrl(String(reader.result || ''));
      setPendingLogoFileName(file.name);
      setLogoSource('upload');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveLogo = async (e) => {
    e.preventDefault();
    if (logoSource === 'upload') {
      if (!pendingLogoDataUrl) {
        toast('Pilih file logo terlebih dahulu.', 'warning');
        return;
      }
      setUploadingLogo(true);
      try {
        await apiService.uploadLogoToDrive(session.token, pendingLogoDataUrl, pendingLogoFileName || 'logo.png');
        syncAppBranding({
          ...(adminData?.app || {}),
          logo: { source: 'upload', dataUrl: pendingLogoDataUrl, url: '', driveFileId: '' }
        });
        await Promise.all([reloadAdmin(), reloadPublic()]);
        toast('Logo berhasil diupload ke Google Drive dan diterapkan.', 'success');
      } catch (err) {
        toast(err.message || 'Gagal mengupload logo.', 'danger');
      } finally {
        setUploadingLogo(false);
      }
      return;
    }

    const next = clone(adminData);
    if (logoSource === 'url') {
      const url = normalizeUrl(logoUrl);
      if (!isValidUrl(url)) {
        toast('Masukkan URL gambar atau link Google Drive yang valid.', 'danger');
        return;
      }
      next.app.logo = { source: 'url', url, driveFileId: '', dataUrl: '', fileName: '', updatedAt: nowIso() };
    } else {
      next.app.logo = { source: 'none', url: '', driveFileId: '', dataUrl: '', fileName: '', updatedAt: nowIso() };
    }
    syncAppBranding(next.app);
    await saveAdminData(next, 'Pengaturan logo sekolah diperbarui.');
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    const username = normalizeUsername(account.username);
    const email = normalizeEmail(account.email);
    if (!isValidUsername(username)) {
      toast('Username minimal 3 karakter (huruf kecil, angka, titik, garis bawah, tanda hubung).', 'danger');
      return;
    }
    if (email && !isValidEmail(email)) {
      toast('Format alamat email tidak valid.', 'danger');
      return;
    }
    if (account.password && account.password.length < 6) {
      toast('Password baru minimal 6 karakter.', 'danger');
      return;
    }
    if (account.password !== account.confirm) {
      toast('Konfirmasi password tidak cocok.', 'danger');
      return;
    }
    if (isSuperAdmin) {
      if ((adminData?.teachers || []).some((t) => t.username === username)) {
        toast('Username sudah digunakan akun guru.', 'danger');
        return;
      }
    } else {
      if (adminData?.app?.superAdmin?.username === username) {
        toast('Username digunakan oleh Super Admin.', 'danger');
        return;
      }
      if ((adminData?.teachers || []).some((t) => t.id !== session?.userId && t.username === username)) {
        toast('Username sudah digunakan akun guru lain.', 'danger');
        return;
      }
    }

    const next = clone(adminData);
    const user = isSuperAdmin
      ? next.app.superAdmin
      : next.teachers.find((t) => t.id === session?.userId);
    if (!user) return;
    const before = clone(user);
    if (isSuperAdmin) {
      user.name = trimText(account.name, 100) || user.name;
      user.email = email;
    } else if (email) {
      user.email = email;
      const dir = (next.teacherDirectory || []).find((d) => d.id === user.teacherDirectoryId);
      if (dir) dir.email = email;
    }
    user.username = username;
    user.updatedAt = nowIso();
    if (account.password) {
      user.passwordHash = await apiService.hashPassword(session.token, account.password);
    }

    const changes = [];
    if (before.name !== user.name) changes.push({ field: 'name', before: before.name, after: user.name });
    if (before.username !== user.username) changes.push({ field: 'username', before: before.username, after: user.username });
    if (account.password) changes.push({ field: 'password', before: 'Tersimpan', after: 'Diperbarui' });
    addAccountHistory(next, {
      userId: user.id,
      userName: user.name,
      actorId: user.id,
      actorType: isSuperAdmin ? 'superadmin' : 'teacher',
      actorName: user.name,
      changes
    });

    await saveAdminData(next, 'Profil akun Anda berhasil diperbarui.');
    setAccount((prev) => ({ ...prev, password: '', confirm: '' }));
  };

  const handleClearClasses = () => {
    setConfirmState({
      open: true,
      title: 'Hapus Seluruh Konten Kelas?',
      message: 'Semua kelas, mata pelajaran, dan tombol akan dihapus. Akun guru tetap ada.',
      confirmText: 'Ya, Hapus Konten Kelas',
      onConfirm: async () => {
        await apiService.createRecoveryPoint(session.token, 'Sebelum menghapus seluruh kelas');
        const next = clone(adminData);
        next.classes = [];
        next.teachers.forEach((t) => {
          t.classIds = [];
          t.homeroomClassIds = [];
        });
        await saveAdminData(next, 'Seluruh konten kelas berhasil dikosongkan.');
        setConfirmState({ open: false });
      }
    });
  };

  const handleResetAll = () => {
    setConfirmState({
      open: true,
      title: 'Pulihkan Data Awal Kosong?',
      message: 'Seluruh Daftar Guru, akun guru, kelas, mapel, dan tombol akan dikosongkan. Snapshot otomatis dibuat terlebih dahulu.',
      confirmText: 'Ya, Reset Semua',
      onConfirm: async () => {
        await apiService.createRecoveryPoint(session.token, 'Sebelum reset data awal');
        const next = clone(adminData);
        next.teacherDirectory = [];
        next.teachers = [];
        next.classes = [];
        next.recycleBin = [];
        next.accountHistory = [];
        await saveAdminData(next, 'Data awal kosong berhasil dipulihkan.');
        setConfirmState({ open: false });
      }
    });
  };

  const previewAppObj = {
    name: identity.name,
    schoolName: identity.schoolName,
    logo: {
      source: logoSource,
      url: logoUrl,
      dataUrl: pendingLogoDataUrl,
      driveFileId: adminData?.app?.logo?.driveFileId || ''
    }
  };

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        kicker="Konfigurasi Sistem"
        title="Pengaturan Aplikasi & Akun"
        description="Sesuaikan identitas sekolah, logo Google Drive, koneksi backend Google Apps Script, dan kredensial akun Anda."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {isSuperAdmin && (
          <Card>
            <CardHeader title="Identitas Website" subtitle="Tampil pada beranda publik dan microsite kelas." />
            <CardBody>
              <form onSubmit={handleSaveIdentity} className="space-y-4">
                <FormField label="Nama Aplikasi" required>
                  <Input
                    value={identity.name}
                    onChange={(e) => setIdentity({ ...identity, name: e.target.value })}
                    maxLength={40}
                    required
                  />
                </FormField>
                <FormField label="Nama Sekolah / Institusi" required>
                  <Input
                    value={identity.schoolName}
                    onChange={(e) => setIdentity({ ...identity, schoolName: e.target.value })}
                    maxLength={100}
                    required
                  />
                </FormField>
                <FormField label="Tagline">
                  <Textarea
                    value={identity.tagline}
                    onChange={(e) => setIdentity({ ...identity, tagline: e.target.value })}
                    maxLength={160}
                  />
                </FormField>
                <Button type="submit" icon={Save}>
                  Simpan Identitas
                </Button>
              </form>
            </CardBody>
          </Card>
        )}

        {isSuperAdmin && (
          <Card>
            <CardHeader title="Logo Sekolah (Google Drive / URL)" subtitle="Upload file maks. 500 KB ke Google Drive atau tautkan URL publik." />
            <CardBody>
              <form onSubmit={handleSaveLogo} className="space-y-4">
                <div className="flex items-center gap-4 rounded-xl border border-dashed border-[#CBEAE4] bg-[#F5FAF8] p-4">
                  <BrandLogo app={previewAppObj} size="lg" />
                  <div className="text-xs text-slate-600">
                    <p className="font-bold text-[#0B3B45]">Pratinjau Logo Aktif</p>
                    <p>
                      {logoSource === 'upload'
                        ? pendingLogoFileName || 'Logo tersimpan di Drive'
                        : logoSource === 'url'
                          ? 'Menggunakan Link Eksternal / Drive'
                          : 'Menggunakan inisial brand'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-xs font-bold text-slate-700">
                  {[
                    { id: 'url', label: 'Link Google Drive / URL' },
                    { id: 'upload', label: 'Upload ke Google Drive' },
                    { id: 'none', label: 'Tanpa Logo' }
                  ].map((opt) => (
                    <label key={opt.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCECE8] px-3 py-2">
                      <input
                        type="radio"
                        name="logoSource"
                        checked={logoSource === opt.id}
                        onChange={() => setLogoSource(opt.id)}
                        className="accent-[#0E8A8D]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>

                {logoSource === 'url' && (
                  <FormField label="URL Gambar / Google Drive" help="Pastikan file Drive diset aksesnya ke 'Siapa saja yang memiliki link'.">
                    <Input
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/ID_FILE/view"
                    />
                  </FormField>
                )}

                {logoSource === 'upload' && (
                  <FormField label="Pilih File Gambar (PNG, JPG, SVG, WEBP ≤ 500 KB)">
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#DCECE8] bg-[#F5FAF8] px-4 py-3 text-xs font-bold text-[#0B3B45] hover:bg-[#E9F7F4]">
                      <ImageIcon className="h-4 w-4 text-[#0E8A8D]" />
                      <span>Pilih File Gambar...</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={(e) => handleLogoFile(e.target.files?.[0])}
                      />
                    </label>
                  </FormField>
                )}

                <Button type="submit" loading={uploadingLogo} icon={Save}>
                  Simpan Pengaturan Logo
                </Button>
              </form>
            </CardBody>
          </Card>
        )}

        {/* Akun Saya */}
        <Card>
          <CardHeader
            title="Akun Saya"
            subtitle={
              isSuperAdmin
                ? 'Perbarui nama, username, dan password Super Admin.'
                : 'Perbarui username dan password Anda. Nama mengikuti Daftar Guru.'
            }
          />
          <CardBody>
            <form onSubmit={handleSaveAccount} className="space-y-4">
              <FormField label="Nama Lengkap">
                <Input
                  value={account.name}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setAccount({ ...account, name: e.target.value })}
                />
              </FormField>
              <FormField label="Username Login" required>
                <Input
                  value={account.username}
                  onChange={(e) => setAccount({ ...account, username: e.target.value })}
                  required
                />
              </FormField>
              <FormField
                label="Email Pemulihan &amp; Notifikasi"
                help={
                  isSuperAdmin
                    ? 'Digunakan untuk menerima notifikasi pendaftar guru baru dan reset password.'
                    : 'Digunakan untuk fitur Lupa Password / Reset Password via email.'
                }
              >
                <Input
                  type="email"
                  value={account.email}
                  onChange={(e) => setAccount({ ...account, email: e.target.value })}
                  placeholder="nama@email.com"
                />
              </FormField>
              <FormField label="Password Baru" help="Kosongkan bila tidak ingin mengganti password.">
                <div className="relative">
                  <Input
                    type={showPwd ? 'text' : 'password'}
                    value={account.password}
                    onChange={(e) => setAccount({ ...account, password: e.target.value })}
                    placeholder="Minimal 6 karakter"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormField>
              <FormField label="Ulangi Password Baru">
                <Input
                  type={showPwd ? 'text' : 'password'}
                  value={account.confirm}
                  onChange={(e) => setAccount({ ...account, confirm: e.target.value })}
                />
              </FormField>
              <Button type="submit" icon={Save}>
                Simpan Akun
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* Koneksi Backend Google Apps Script */}
        {isSuperAdmin && (
          <Card>
            <CardHeader
              title="Koneksi Google Apps Script"
              subtitle="Endpoint Web App Google Apps Script untuk penyimpanan Google Sheets & Drive."
              action={
                <Badge tone={backendMode === 'unconfigured' ? 'warning' : 'success'} icon={Cloud}>
                  {backendMode === 'gas-iframe'
                    ? 'Apps Script Native'
                    : backendMode === 'gas-webapp'
                      ? 'Terhubung GAS'
                      : 'Belum Terhubung'}
                </Badge>
              }
            />
            <CardBody className="space-y-4">
              <FormField
                label="URL Web App Apps Script"
                help="Masukkan URL hasil Deploy Web App Google Apps Script (https://script.google.com/macros/s/.../exec)."
              >
                <Input
                  value={gasInputUrl}
                  onChange={(e) => setGasInputUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  disabled={backendMode === 'gas-iframe'}
                />
              </FormField>
              {backendMode !== 'gas-iframe' && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const trimmed = gasInputUrl.trim();
                      if (!trimmed || !isValidUrl(normalizeUrl(trimmed))) {
                        toast('Masukkan URL Web App Google Apps Script yang valid.', 'danger');
                        return;
                      }
                      const normalized = normalizeUrl(trimmed);
                      setGasInputUrl(normalized);
                      updateGasConnection(normalized);
                      toast('Endpoint Google Apps Script disimpan. Silakan login kembali.', 'info');
                    }}
                  >
                    Simpan Koneksi GAS
                  </Button>
                </div>
              )}
            </CardBody>
          </Card>
        )}
      </div>

      {/* Danger Zone */}
      {isSuperAdmin && (
        <Card className="border-rose-200">
          <CardHeader
            title="Zona Berisiko (Danger Zone)"
            subtitle="Tindakan di bawah ini membuat titik pemulihan otomatis di Drive sebelum mengosongkan data."
          />
          <CardBody className="flex flex-wrap gap-3">
            <Button variant="outline" icon={RotateCcw} onClick={handleClearClasses}>
              Hapus Seluruh Konten Kelas
            </Button>
            <Button variant="danger" icon={Trash2} onClick={handleResetAll}>
              Pulihkan Data Awal Kosong
            </Button>
          </CardBody>
        </Card>
      )}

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
