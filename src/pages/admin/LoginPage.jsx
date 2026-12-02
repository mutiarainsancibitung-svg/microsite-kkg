import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Cloud, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { isValidUrl, normalizeUrl } from '../../services/validation';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { Button } from '../../components/ui/Button';
import { FormField, Input } from '../../components/ui/FormControls';

export function LoginPage() {
  const { login } = useAuth();
  const { publicData, backendMode, gasUrl, updateGasConnection } = useAppData();
  const { toast } = useToast();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [gasInput, setGasInput] = useState(gasUrl || '');

  const app = publicData?.app || {};
  const needsGasConfig = backendMode === 'unconfigured';

  const handleSaveGasUrl = async (e) => {
    e.preventDefault();
    const cleaned = normalizeUrl(gasInput);
    if (!cleaned || !isValidUrl(cleaned)) {
      setError('Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/macros/s/.../exec).');
      return;
    }
    setError('');
    await updateGasConnection(cleaned);
    toast('Koneksi Google Apps Script berhasil disimpan. Silakan login.', 'success');
  };

  const handleSubmit = async (e) => {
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

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#F5FAF8] p-4">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-edma-hero" />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-corporate-lg lg:grid-cols-[0.95fr_1.05fr]"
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
        <div className="p-6 sm:p-8 lg:p-10">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <BrandLogo app={app} size="md" />
            <div>
              <p className="font-display text-sm font-extrabold text-[#0B3B45]">{app.name || 'KelasLink'}</p>
              <p className="text-[11px] text-slate-500">{app.schoolName}</p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9F7F4] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B6E75]">
            <KeyRound className="h-3.5 w-3.5" />
            Portal Login Pengelola
          </span>
          <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0B3B45]">
            Masuk Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Masukkan username dan password akun Anda.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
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

            <Button type="submit" variant="primary" loading={submitting} disabled={needsGasConfig} className="w-full" size="lg">
              Masuk Dashboard
            </Button>
          </form>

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
