import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
  UserPlus
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { apiService } from '../../services/apiService';
import {
  isValidUrl,
  normalizeEmail,
  normalizeUrl,
  TEACHER_ROLE_OPTIONS,
  trimText,
  validateTeacherRegistration
} from '../../services/validation';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { Button } from '../../components/ui/Button';
import { FormField, Input } from '../../components/ui/FormControls';

export function LoginPage({ initialMode = 'login' }) {
  const { login } = useAuth();
  const { publicData, backendMode, gasUrl, updateGasConnection } = useAppData();
  const { toast } = useToast();

  const [mode, setMode] = useState(initialMode === 'register' ? 'register' : 'login');
  const [error, setError] = useState('');
  const [gasInput, setGasInput] = useState(gasUrl || '');

  // State Login + Inline Lupa Password
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetMaskedEmail, setResetMaskedEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPwd, setResetNewPwd] = useState('');
  const [resetConfirmPwd, setResetConfirmPwd] = useState('');
  const [showResetPwd, setShowResetPwd] = useState(false);

  // State Register Guru
  const [regForm, setRegForm] = useState({
    name: '',
    schoolName: '',
    teacherRole: 'mapel',
    phone: '',
    nip: '',
    email: ''
  });
  const [regSuccess, setRegSuccess] = useState(null);

  useEffect(() => {
    setMode(initialMode === 'register' ? 'register' : 'login');
    setError('');
  }, [initialMode]);

  const app = publicData?.app || {};
  const needsGasConfig = backendMode === 'unconfigured';

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    if (nextMode === 'register') {
      setRegSuccess(null);
      setForgotOpen(false);
    }
  };

  const toggleForgotPanel = () => {
    const nextOpen = !forgotOpen;
    setForgotOpen(nextOpen);
    setError('');
    if (nextOpen) {
      setResetStep(1);
      setResetOtp('');
      setResetNewPwd('');
      setResetConfirmPwd('');
    }
  };

  const handleSaveGasUrl = async (e) => {
    e.preventDefault();
    const cleaned = normalizeUrl(gasInput);
    if (!cleaned || !isValidUrl(cleaned)) {
      setError('Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/macros/s/.../exec).');
      return;
    }
    setError('');
    await updateGasConnection(cleaned);
    toast('Koneksi Google Apps Script berhasil disimpan. Silakan lanjutkan.', 'success');
  };

  const handleSubmitLogin = async (e) => {
    e.preventDefault();
    setError('');
    if (needsGasConfig) {
      setError('Hubungkan URL Web App Google Apps Script terlebih dahulu.');
      return;
    }
    if (!username.trim() || !password) {
      setError('Username dan password wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await login(username.trim(), password);
      toast(`Berhasil masuk sebagai ${result.user?.name || 'Pengguna'}.`, 'success');
    } catch (err) {
      setError(err.message || 'Login gagal. Periksa kembali kredensial Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRegister = async (e) => {
    e.preventDefault();
    setError('');
    if (needsGasConfig) {
      setError('Backend Google Apps Script belum terhubung.');
      return;
    }
    const payload = {
      name: trimText(regForm.name, 100),
      schoolName: trimText(regForm.schoolName, 120),
      teacherRole: regForm.teacherRole,
      phone: trimText(regForm.phone, 40),
      nip: trimText(regForm.nip, 50),
      email: normalizeEmail(regForm.email)
    };
    const errs = validateTeacherRegistration(payload);
    if (errs.length) {
      setError(errs.join(' '));
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiService.registerTeacher(payload);
      setRegSuccess({
        name: payload.name,
        email: payload.email,
        mailSent: res?.mailSent
      });
      setRegForm({ name: '', schoolName: '', teacherRole: 'mapel', phone: '', nip: '', email: '' });
      toast('Pendaftaran guru berhasil dikirim dan menunggu verifikasi Super Admin.', 'success');
    } catch (err) {
      setError(err.message || 'Pendaftaran gagal dikirim.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setError('');
    if (needsGasConfig) {
      setError('Backend Google Apps Script belum terhubung.');
      return;
    }
    if (!resetIdentifier.trim()) {
      setError('Masukkan Email akun Anda.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiService.requestPasswordReset(resetIdentifier.trim());
      setResetMaskedEmail(res?.maskedEmail || resetIdentifier.trim());
      setResetStep(2);
      toast('Kode OTP reset password telah dikirim ke email Anda.', 'success');
    } catch (err) {
      setError(err.message || 'Gagal mengirim kode reset ke email.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(resetOtp.trim())) {
      setError('Masukkan 6 digit kode verifikasi yang dikirim ke email Anda.');
      return;
    }
    if (resetNewPwd.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    if (resetNewPwd !== resetConfirmPwd) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiService.confirmPasswordReset(resetIdentifier.trim(), resetOtp.trim(), resetNewPwd);
      toast('Password berhasil direset. Silakan masuk dengan password baru Anda.', 'success');
      if (res?.username) setUsername(res.username);
      setPassword('');
      setForgotOpen(false);
      setResetStep(1);
    } catch (err) {
      setError(err.message || 'Gagal mereset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const panelMeta = mode === 'register'
    ? {
        badgeIcon: UserPlus,
        badge: 'Pendaftaran Mandiri Guru',
        title: 'Register Akun Guru',
        subtitle: 'Lengkapi data di bawah ini untuk diverifikasi oleh Super Admin.'
      }
    : {
        badgeIcon: KeyRound,
        badge: 'Portal Login Pengelola',
        title: 'Masuk Dashboard',
        subtitle: 'Masukkan username dan password akun Anda.'
      };

  const BadgeIcon = panelMeta.badgeIcon;

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#F5FAF8] p-4">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-edma-hero" />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-corporate-lg lg:grid-cols-[0.9fr_1.1fr]"
      >
        {/* Left Edma Brand Panel */}
        <div className="hidden flex-col justify-center bg-[#0B3B45] p-8 text-white lg:flex lg:p-10">
          <div>
            <div className="flex items-center gap-3">
              <BrandLogo app={app} size="lg" darkShell />
              <div>
                <p className="font-display text-lg font-extrabold tracking-tight">{app.name || 'KelasLink'}</p>
                <p className="text-xs font-medium text-[#54D182]">{app.schoolName || 'Sekolah'}</p>
              </div>
            </div>

            <h2 className="mt-8 font-display text-2xl font-extrabold leading-tight">
              Portal Pengelola Pembelajaran Digital
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-teal-100/80">
              Kelola daftar guru, kelas, mata pelajaran, struktur tautan Rumah, dan modul HTML interaktif secara terpusat.
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-6 sm:p-8 lg:p-9">
          <div className="mb-5 flex items-center gap-2.5 lg:hidden">
            <BrandLogo app={app} size="md" />
            <div>
              <p className="font-display text-sm font-extrabold text-[#0B3B45]">{app.name || 'KelasLink'}</p>
              <p className="text-[11px] text-slate-500">{app.schoolName}</p>
            </div>
          </div>

          {/* Auth Mode Switcher: Hanya Login & Register */}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-[#DCECE8] bg-[#F5FAF8] p-1">
            {[
              { id: 'login', label: 'Login' },
              { id: 'register', label: 'Register' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchMode(tab.id)}
                className={`rounded-lg py-2 text-xs font-bold transition-all ${
                  mode === tab.id ? 'bg-white text-[#0B5E61] shadow-sm' : 'text-slate-600 hover:text-[#0B3B45]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9F7F4] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B6E75]">
            <BadgeIcon className="h-3.5 w-3.5" />
            {panelMeta.badge}
          </span>
          <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0B3B45]">
            {panelMeta.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{panelMeta.subtitle}</p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
              {error}
            </div>
          )}

          {/* MODE: LOGIN */}
          {mode === 'login' && (
            <div className="mt-5 space-y-4">
              <form onSubmit={handleSubmitLogin} className="space-y-4">
                <FormField label="Username" htmlFor="loginUsername" required>
                  <Input
                    id="loginUsername"
                    type="text"
                    autoComplete="username"
                    placeholder="Masukkan username akun Anda"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </FormField>

                <FormField label="Password" htmlFor="loginPassword" required>
                  <div className="relative">
                    <Input
                      id="loginPassword"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-11"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </FormField>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-semibold text-[#0E8A8D] hover:underline"
                  >
                    Belum punya akun? Register
                  </button>
                  <button
                    type="button"
                    onClick={toggleForgotPanel}
                    className="font-semibold text-slate-600 hover:text-[#0B3B45] hover:underline"
                  >
                    {forgotOpen ? 'Tutup Lupa Password' : 'Lupa password?'}
                  </button>
                </div>

                <Button type="submit" variant="primary" loading={submitting} disabled={needsGasConfig} className="w-full" size="lg">
                  Masuk Dashboard
                </Button>
              </form>

              {/* Inline Panel Lupa Password (Muncul saat tulisan "Lupa password?" diklik) */}
              <AnimatePresence initial={false}>
                {forgotOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2 rounded-2xl border border-[#CBEAE4] bg-[#F5FAF8] p-4 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-[#0B5E61]">
                        <Mail className="h-4 w-4" />
                        <span>Reset Password via Email</span>
                      </div>

                      {resetStep === 1 ? (
                        <form onSubmit={handleRequestReset} className="space-y-3">
                          <FormField label="Email Terdaftar" required>
                            <Input
                              type="email"
                              value={resetIdentifier}
                              onChange={(e) => setResetIdentifier(e.target.value)}
                              placeholder="Masukkan email akun Anda"
                              className="bg-white"
                              required
                            />
                          </FormField>
                          <Button
                            type="submit"
                            variant="secondary"
                            size="sm"
                            icon={Mail}
                            loading={submitting}
                            disabled={needsGasConfig}
                            className="w-full"
                          >
                            Kirim Kode Reset ke Email
                          </Button>
                        </form>
                      ) : (
                        <form onSubmit={handleConfirmReset} className="space-y-3">
                          <div className="rounded-xl border border-[#CBEAE4] bg-white px-3 py-2 text-xs text-[#0B5E61]">
                            Kode OTP 6 digit telah dikirim ke <strong>{resetMaskedEmail}</strong> (berlaku 15 menit).
                          </div>
                          <FormField label="Kode OTP dari Email (6 Digit)" required>
                            <Input
                              value={resetOtp}
                              onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="123456"
                              className="bg-white font-mono tracking-widest"
                              maxLength={6}
                              required
                            />
                          </FormField>
                          <FormField label="Password Baru" required>
                            <div className="relative">
                              <Input
                                type={showResetPwd ? 'text' : 'password'}
                                value={resetNewPwd}
                                onChange={(e) => setResetNewPwd(e.target.value)}
                                placeholder="Minimal 6 karakter"
                                className="bg-white pr-11"
                                required
                              />
                              <button
                                type="button"
                                onClick={() => setShowResetPwd((v) => !v)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                              >
                                {showResetPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>
                          </FormField>
                          <FormField label="Ulangi Password Baru" required>
                            <Input
                              type={showResetPwd ? 'text' : 'password'}
                              value={resetConfirmPwd}
                              onChange={(e) => setResetConfirmPwd(e.target.value)}
                              placeholder="Ketik ulang password baru"
                              className="bg-white"
                              required
                            />
                          </FormField>
                          <div className="flex flex-wrap gap-2">
                            <Button type="submit" variant="primary" size="sm" loading={submitting} className="flex-1">
                              Simpan Password Baru
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              icon={RefreshCw}
                              onClick={() => {
                                setResetStep(1);
                                setError('');
                              }}
                            >
                              Ulangi
                            </Button>
                          </div>
                        </form>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* MODE: REGISTER */}
          {mode === 'register' && (
            regSuccess ? (
              <div className="mt-5 space-y-4 rounded-2xl border border-[#CBEAE4] bg-[#EFFAF5] p-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-[#2BB673]" />
                  <div className="space-y-1 text-xs leading-relaxed text-[#0B3B45]">
                    <p className="font-display text-sm font-extrabold">Pendaftaran Berhasil Dikirim!</p>
                    <p>
                      Terima kasih <strong>{regSuccess.name}</strong>. Data Anda masuk ke antrean verifikasi Super Admin.
                    </p>
                    <p>
                      Hasil verifikasi (diterima beserta username/password awal, atau ditolak beserta alasannya) akan dikirim ke email{' '}
                      <strong>{regSuccess.email}</strong>.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" size="sm" onClick={() => switchMode('login')}>
                    Kembali ke Login
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setRegSuccess(null)}>
                    Daftarkan Guru Lain
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitRegister} className="mt-5 space-y-3.5">
                <FormField label="Nama Lengkap" required>
                  <Input
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    placeholder="Contoh: Siti Rahmawati, M.Pd."
                    required
                  />
                </FormField>

                <FormField label="Asal Sekolah" required>
                  <Input
                    value={regForm.schoolName}
                    onChange={(e) => setRegForm({ ...regForm, schoolName: e.target.value })}
                    placeholder="Contoh: SDN 1 Magelang / SMPN 2 ..."
                    required
                  />
                </FormField>

                <FormField label="Peran Guru" required>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {TEACHER_ROLE_OPTIONS.map((opt) => {
                      const active = regForm.teacherRole === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setRegForm({ ...regForm, teacherRole: opt.value })}
                          className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all ${
                            active
                              ? 'border-[#0E8A8D] bg-[#EFFAF5] text-[#0B5E61] ring-2 ring-[#0E8A8D]/20'
                              : 'border-[#DCECE8] bg-white text-slate-700 hover:bg-[#F5FAF8]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </FormField>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <FormField label="Nomor HP" required>
                    <Input
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                      placeholder="081234567890"
                      required
                    />
                  </FormField>
                  <FormField label="NIP atau NUPTK" required>
                    <Input
                      value={regForm.nip}
                      onChange={(e) => setRegForm({ ...regForm, nip: e.target.value })}
                      placeholder="Masukkan NIP atau NUPTK"
                      required
                    />
                  </FormField>
                </div>

                <FormField label="Email" required>
                  <Input
                    type="email"
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="nama@email.com"
                    required
                  />
                </FormField>

                <Button type="submit" variant="primary" loading={submitting} disabled={needsGasConfig} className="w-full" size="lg">
                  Register
                </Button>
              </form>
            )
          )}

          {needsGasConfig && (
            <form onSubmit={handleSaveGasUrl} className="mt-5 space-y-3 rounded-xl border border-[#CBEAE4] bg-[#F0FAF7] p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B5E61]">
                <Cloud className="h-4 w-4 shrink-0" />
                <span>Hubungkan Backend Google Apps Script</span>
              </div>
              <p className="text-[11px] text-slate-600">
                Tempel URL Web App hasil deploy dari folder <code className="font-mono font-semibold">backend-gas/</code>.
              </p>
              <Input
                type="url"
                value={gasInput}
                onChange={(e) => setGasInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="bg-white text-xs"
              />
              <Button type="submit" variant="secondary" size="sm">
                Simpan &amp; Hubungkan
              </Button>
            </form>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4">
            <Link to="/">
              <Button variant="ghost" size="sm" icon={ArrowLeft} className="w-full">
                Kembali ke Beranda Portal
              </Button>
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
