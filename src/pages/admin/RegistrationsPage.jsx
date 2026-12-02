import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  XCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { apiService, formatDate } from '../../services/apiService';
import { teacherRoleLabel } from '../../services/validation';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Checkbox, FormField, SearchInput, Textarea } from '../../components/ui/FormControls';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { FadeIn } from '../../components/ui/MotionPrimitives';

export function RegistrationsPage({ onNavigate }) {
  const { session } = useAuth();
  const { adminData, reloadAdmin, reloadPublic } = useAppData();
  const { toast } = useToast();

  const [registrations, setRegistrations] = useState(() => adminData?.registrations || []);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [search, setSearch] = useState('');

  const [approveModal, setApproveModal] = useState(null);
  const [approveOpts, setApproveOpts] = useState({
    isActive: true,
    createAccount: true,
    classIds: [],
    homeroomClassIds: [],
    notes: '',
    emailNote: ''
  });
  const [submitting, setSubmitting] = useState(false);

  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [resultModal, setResultModal] = useState(null);
  const [showResultPass, setShowResultPass] = useState(true);

  const classes = useMemo(
    () => [...(adminData?.classes || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0)),
    [adminData]
  );

  const loadRegistrations = useCallback(async () => {
    if (!session?.token) return;
    setLoading(true);
    try {
      const res = await apiService.getRegistrations(session.token);
      setRegistrations(res?.registrations || []);
    } catch (err) {
      toast(err.message || 'Gagal memuat daftar pendaftar guru.', 'danger');
    } finally {
      setLoading(false);
    }
  }, [session?.token, toast]);

  useEffect(() => {
    loadRegistrations();
  }, [loadRegistrations]);

  useEffect(() => {
    if (Array.isArray(adminData?.registrations) && adminData.registrations.length && registrations.length === 0) {
      setRegistrations(adminData.registrations);
    }
  }, [adminData?.registrations, registrations.length]);

  const counts = useMemo(() => ({
    pending: registrations.filter((r) => r.status === 'pending').length,
    approved: registrations.filter((r) => r.status === 'approved').length,
    rejected: registrations.filter((r) => r.status === 'rejected').length,
    all: registrations.length
  }), [registrations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('id-ID');
    return registrations.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return [r.name, r.schoolName, r.nip, r.phone, r.email, teacherRoleLabel(r.teacherRole)]
        .join(' ')
        .toLocaleLowerCase('id-ID')
        .includes(q);
    });
  }, [registrations, statusFilter, search]);

  const openApprove = (reg) => {
    setApproveModal(reg);
    setApproveOpts({
      isActive: true,
      createAccount: true,
      classIds: [],
      homeroomClassIds: [],
      notes: `Terdaftar mandiri (${teacherRoleLabel(reg.teacherRole)})`,
      emailNote: ''
    });
  };

  const toggleClassAccess = (cid, checked) => {
    setApproveOpts((prev) => {
      const classIds = checked
        ? [...new Set([...prev.classIds, cid])]
        : prev.classIds.filter((id) => id !== cid);
      const homeroomClassIds = checked
        ? prev.homeroomClassIds
        : prev.homeroomClassIds.filter((id) => id !== cid);
      return { ...prev, classIds, homeroomClassIds };
    });
  };

  const toggleHomeroom = (cid, checked) => {
    setApproveOpts((prev) => {
      const homeroomClassIds = checked
        ? [...new Set([...prev.homeroomClassIds, cid])]
        : prev.homeroomClassIds.filter((id) => id !== cid);
      const classIds = checked
        ? [...new Set([...prev.classIds, cid])]
        : prev.classIds;
      return { ...prev, classIds, homeroomClassIds };
    });
  };

  const submitApprove = async (e) => {
    e.preventDefault();
    if (!approveModal) return;
    setSubmitting(true);
    try {
      const res = await apiService.verifyRegistration(session.token, approveModal.id, 'approve', approveOpts);
      setRegistrations(res?.registrations || []);
      await Promise.all([reloadAdmin(), reloadPublic()]);
      setApproveModal(null);
      if (res?.credentials) {
        setShowResultPass(true);
        setResultModal({
          name: approveModal.name,
          email: approveModal.email,
          credentials: res.credentials,
          mailSent: res.mailSent,
          mailError: res.mailError
        });
      }
      toast(
        res?.mailSent
          ? `${approveModal.name} diterima ke Daftar Guru & notifikasi terkirim ke email.`
          : `${approveModal.name} diterima ke Daftar Guru (${res?.mailError || 'cek izin email GAS'}).`,
        res?.mailSent ? 'success' : 'warning'
      );
    } catch (err) {
      toast(err.message || 'Gagal memverifikasi pendaftar.', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const submitReject = async (e) => {
    e.preventDefault();
    if (!rejectModal) return;
    if (!rejectReason.trim()) {
      toast('Masukkan alasan penolakan agar dapat dikirim ke email pendaftar.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiService.verifyRegistration(session.token, rejectModal.id, 'reject', {
        rejectionReason: rejectReason.trim()
      });
      setRegistrations(res?.registrations || []);
      await reloadAdmin();
      toast(
        res?.mailSent
          ? `Pendaftaran ${rejectModal.name} ditolak & pemberitahuan dikirim ke email.`
          : `Pendaftaran ${rejectModal.name} ditolak (${res?.mailError || 'cek izin email GAS'}).`,
        res?.mailSent ? 'info' : 'warning'
      );
      setRejectModal(null);
      setRejectReason('');
    } catch (err) {
      toast(err.message || 'Gagal menolak pendaftaran.', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        kicker="Otorisasi Pendaftaran Mandiri"
        title="Verifikasi Pendaftar Guru"
        description="Terima atau tolak guru yang mendaftar mandiri. Guru yang diterima otomatis masuk ke Daftar Guru dan menerima email notifikasi."
        actions={
          <Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={loadRegistrations}>
            Muat Ulang
          </Button>
        }
      />

      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate">
          <div>
            <p className="text-xs font-semibold text-slate-500">Menunggu Verifikasi</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#F97316] tabular-nums">{counts.pending}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF5EC] text-[#F97316]">
            <Clock className="h-5 w-5" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate">
          <div>
            <p className="text-xs font-semibold text-slate-500">Diterima &amp; Masuk Daftar Guru</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600 tabular-nums">{counts.approved}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate">
          <div>
            <p className="text-xs font-semibold text-slate-500">Ditolak</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-rose-600 tabular-nums">{counts.rejected}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <XCircle className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#DCECE8] bg-white p-1">
          {[
            { id: 'pending', label: `Menunggu (${counts.pending})` },
            { id: 'approved', label: `Diterima (${counts.approved})` },
            { id: 'rejected', label: `Ditolak (${counts.rejected})` },
            { id: 'all', label: `Semua (${counts.all})` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                statusFilter === tab.id ? 'bg-[#0E8A8D] text-white' : 'text-slate-600 hover:bg-[#F5FAF8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Cari nama, asal sekolah, NIP/NUPTK, atau email..."
          className="sm:max-w-xs"
        />
      </div>

      {/* Registration List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="Tidak ada data pendaftar"
          description={
            statusFilter === 'pending'
              ? 'Semua pendaftaran mandiri sudah diverifikasi.'
              : 'Belum ada pendaftaran pada filter yang dipilih.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((reg) => (
            <div
              key={reg.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate lg:flex-row lg:items-center"
            >
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-extrabold text-[#0B3B45]">{reg.name}</h3>
                  <Badge tone="primary">{teacherRoleLabel(reg.teacherRole)}</Badge>
                  <Badge
                    tone={reg.status === 'approved' ? 'success' : reg.status === 'rejected' ? 'danger' : 'warning'}
                  >
                    {reg.status === 'approved' ? 'Diterima' : reg.status === 'rejected' ? 'Ditolak' : 'Menunggu Verifikasi'}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-[#0E8A8D]" />
                    {reg.schoolName}
                  </span>
                  <span>NIP/NUPTK: <strong className="font-mono text-[#0B3B45]">{reg.nip}</strong></span>
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-[#0E8A8D]" />
                    {reg.phone}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-[#0E8A8D]" />
                    {reg.email}
                  </span>
                </div>

                <p className="text-[11px] text-slate-400">
                  Mendaftar pada {formatDate(reg.createdAt)}
                  {reg.reviewedAt ? ` • Diverifikasi ${formatDate(reg.reviewedAt)} oleh ${reg.reviewedBy}` : ''}
                </p>

                {reg.status === 'rejected' && reg.rejectionReason && (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
                    <strong>Alasan ditolak:</strong> {reg.rejectionReason}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {reg.status === 'pending' ? (
                  <>
                    <Button variant="danger-soft" size="sm" icon={XCircle} onClick={() => { setRejectModal(reg); setRejectReason(''); }}>
                      Tolak
                    </Button>
                    <Button variant="primary" size="sm" icon={CheckCircle2} onClick={() => openApprove(reg)}>
                      Verifikasi &amp; Terima
                    </Button>
                  </>
                ) : reg.status === 'approved' ? (
                  <Button variant="secondary" size="xs" onClick={() => onNavigate?.('directory')}>
                    Lihat di Daftar Guru
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Approve & Konfigurasi */}
      <Modal
        open={Boolean(approveModal)}
        onClose={() => setApproveModal(null)}
        title="Verifikasi &amp; Terima Pendaftar Guru"
        subtitle="Guru yang diterima otomatis masuk ke Daftar Guru dan notifikasi akan dikirim ke emailnya."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setApproveModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="approveRegForm" loading={submitting} icon={CheckCircle2}>
              Terima &amp; Kirim Email
            </Button>
          </>
        }
      >
        {approveModal && (
          <form id="approveRegForm" onSubmit={submitApprove} className="space-y-4">
            <div className="rounded-xl border border-[#CBEAE4] bg-[#EFFAF5] p-3.5 text-xs space-y-1">
              <p className="font-extrabold text-[#0B3B45] text-sm">{approveModal.name}</p>
              <p className="text-[#0B5E61]">{approveModal.schoolName} • {teacherRoleLabel(approveModal.teacherRole)}</p>
              <p className="text-slate-600">NIP/NUPTK: {approveModal.nip} • Email: {approveModal.email}</p>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#DCECE8] bg-white p-3.5">
              <Checkbox
                label="Aktifkan status guru di Daftar Guru"
                checked={approveOpts.isActive}
                onChange={(e) => setApproveOpts({ ...approveOpts, isActive: e.target.checked })}
              />
              <Checkbox
                label="Buat akun login otomatis &amp; kirim Username + Password Awal ke email guru"
                description="Jika dinonaktifkan, guru tetap masuk ke Daftar Guru dan akun bisa digenerate nanti."
                checked={approveOpts.createAccount}
                onChange={(e) => setApproveOpts({ ...approveOpts, createAccount: e.target.checked })}
              />
            </div>

            {approveOpts.createAccount && classes.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Akses Kelas Langsung (Opsional — dapat diatur ulang di Pengguna &amp; Akses)
                </p>
                <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-[#DCECE8] bg-[#F5FAF8] p-2.5">
                  {classes.map((cls) => (
                    <div key={cls.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 border border-[#DCECE8]">
                      <Checkbox
                        label={cls.name}
                        checked={approveOpts.classIds.includes(cls.id)}
                        onChange={(e) => toggleClassAccess(cls.id, e.target.checked)}
                      />
                      <Checkbox
                        label="Wali Kelas"
                        checked={approveOpts.homeroomClassIds.includes(cls.id)}
                        onChange={(e) => toggleHomeroom(cls.id, e.target.checked)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <FormField label="Pesan Tambahan ke Email (Opsional)">
              <Textarea
                value={approveOpts.emailNote}
                onChange={(e) => setApproveOpts({ ...approveOpts, emailNote: e.target.value })}
                placeholder="Contoh: Silakan lengkapi materi kelas sebelum hari Senin."
                rows={2}
              />
            </FormField>
          </form>
        )}
      </Modal>

      {/* Modal Tolak + Alasan */}
      <Modal
        open={Boolean(rejectModal)}
        onClose={() => setRejectModal(null)}
        title="Tolak Pendaftaran Guru"
        subtitle={rejectModal ? `Notifikasi penolakan beserta alasannya akan dikirim ke ${rejectModal.email}.` : ''}
        footer={
          <>
            <Button variant="outline" onClick={() => setRejectModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="rejectRegForm" variant="danger" loading={submitting}>
              Tolak &amp; Kirim Email
            </Button>
          </>
        }
      >
        <form id="rejectRegForm" onSubmit={submitReject} className="space-y-4">
          <FormField label="Alasan Penolakan (Dikirim ke Email Pendaftar)" required>
            <Textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: NIP/NUPTK tidak sesuai dengan data sekolah atau belum memenuhi syarat."
              rows={3}
              required
            />
          </FormField>
        </form>
      </Modal>

      {/* Modal Kredensial Guru Baru Disetujui */}
      <Modal
        open={Boolean(resultModal)}
        onClose={() => setResultModal(null)}
        title="Akun Guru Berhasil Dibuat"
        subtitle={
          resultModal?.mailSent
            ? `Username dan password awal sudah dikirim ke ${resultModal.email}.`
            : `Email gagal dikirim (${resultModal?.mailError || 'izin email GAS'}). Salin kredensial di bawah secara manual.`
        }
        footer={
          <>
            <Button
              variant="outline"
              icon={Copy}
              onClick={async () => {
                if (!resultModal?.credentials) return;
                const text = `Nama: ${resultModal.credentials.name}\nUsername: ${resultModal.credentials.username}\nPassword Awal: ${resultModal.credentials.password}`;
                await navigator.clipboard.writeText(text);
                toast('Kredensial disalin.', 'success');
              }}
            >
              Salin Kredensial
            </Button>
            <Button onClick={() => { setResultModal(null); onNavigate?.('teachers'); }}>
              Atur Akses Kelas
            </Button>
          </>
        }
      >
        {resultModal?.credentials && (
          <div className="space-y-3 rounded-xl border border-[#CBEAE4] bg-[#EFFAF5] p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-extrabold text-[#0B3B45]">{resultModal.credentials.name}</p>
                <p className="text-xs text-slate-600">
                  Username: <strong className="font-mono text-[#0B3B45]">{resultModal.credentials.username}</strong>
                </p>
              </div>
              <ShieldCheck className="h-5 w-5 text-[#0E8A8D]" />
            </div>
            <div className="flex items-center gap-2">
              <input
                readOnly
                type={showResultPass ? 'text' : 'password'}
                value={resultModal.credentials.password}
                className="flex-1 rounded-lg border border-[#DCECE8] bg-white px-3 py-2 font-mono text-xs font-bold text-[#0B5E61]"
              />
              <Button variant="outline" size="xs" icon={showResultPass ? EyeOff : Eye} onClick={() => setShowResultPass((v) => !v)} />
            </div>
          </div>
        )}
      </Modal>
    </FadeIn>
  );
}
