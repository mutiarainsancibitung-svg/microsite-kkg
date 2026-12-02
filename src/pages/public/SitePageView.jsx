import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { apiService } from '../../services/apiService';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';

export function SitePageView() {
  const { slug } = useParams();
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiService
      .getSitePagePublic(slug)
      .then((res) => {
        if (active) setPage(res.page);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Halaman tidak ditemukan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F5FAF8]">
        <Loader2 className="h-8 w-8 animate-spin text-[#0E8A8D]" />
        <p className="text-sm font-semibold text-slate-600">Memuat halaman publik...</p>
      </div>
    );
  }

  if (error || !page) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20">
        <EmptyState
          title="Halaman Tidak Ditemukan"
          description={error || 'Halaman mungkin belum dipublikasikan atau alamat slug berubah.'}
          action={
            <Link to="/">
              <Button icon={ArrowLeft}>Kembali ke Beranda</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-white">
      <header className="flex items-center justify-between border-b border-[#DCECE8] bg-white px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/">
            <Button variant="outline" size="xs" icon={ArrowLeft}>
              Beranda
            </Button>
          </Link>
          <h1 className="truncate font-display text-sm font-extrabold text-[#0B3B45]">{page.title}</h1>
        </div>
        <span className="rounded-lg bg-[#E9F7F4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B5E61]">
          /{page.slug}
        </span>
      </header>
      <iframe
        title={page.title}
        srcDoc={page.html}
        sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
        referrerPolicy="no-referrer"
        className="flex-1 border-0 bg-white"
      />
    </div>
  );
}
