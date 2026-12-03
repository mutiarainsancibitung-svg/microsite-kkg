import React from 'react';
import { AlertTriangle, Home, RotateCw } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan saat menampilkan halaman.'
    };
  }

  componentDidCatch(error, info) {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5FAF8] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="font-display text-lg font-extrabold text-[#0B3B45]">Tampilan Gagal Dimuat</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Terjadi gangguan tak terduga saat merender halaman. Silakan muat ulang atau kembali ke beranda.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E8A8D] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0B6F72]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.hash = '#/';
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <Home className="h-3.5 w-3.5" />
              Beranda
            </button>
          </div>
        </div>
      </div>
    );
  }
}
