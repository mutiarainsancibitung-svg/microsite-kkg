import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Loader2, Maximize2, Minimize2, X } from 'lucide-react';
import { apiService } from '../../services/apiService';

function typeLabel(type) {
  if (type === 'module') return 'Modul Pembelajaran';
  if (type === 'media') return 'Media Pembelajaran';
  if (type === 'other') return 'Konten Interaktif';
  return 'Halaman Website';
}

export function ResourceViewerModal({ page, onClose }) {
  const panelRef = useRef(null);
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!page) return;
    let active = true;
    setLoading(true);
    setError('');
    setHtml('');

    apiService
      .getSitePagePublic(page.slug)
      .then((res) => {
        if (active) setHtml(res?.page?.html || '');
      })
      .catch((err) => {
        if (active) setError(err.message || 'Konten HTML gagal dimuat.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(document.fullscreenElement === panelRef.current);
    const onKey = (e) => {
      if (e.key === 'Escape' && page) onClose?.();
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('keydown', onKey);
    };
  }, [page, onClose]);

  const toggleFullscreen = async () => {
    if (!panelRef.current) return;
    try {
      if (document.fullscreenElement === panelRef.current) {
        await document.exitFullscreen?.();
      } else {
        await panelRef.current.requestFullscreen?.();
      }
    } catch {
      // Fullscreen opsional
    }
  };

  return (
    <AnimatePresence>
      {page && (
        <div className="fixed inset-0 z-[9000] flex items-stretch justify-center bg-slate-950/80 backdrop-blur-sm">
          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            className="flex h-full w-full flex-col bg-white"
          >
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCECE8] bg-white px-4 py-3 shadow-sm sm:px-6">
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-[#E9F7F4] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0B5E61]">
                  {typeLabel(page.contentType)}
                </span>
                <h2 className="mt-0.5 truncate font-display text-base font-extrabold text-[#0B3B45]">
                  {page.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`#/site/${encodeURIComponent(page.slug)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCECE8] bg-[#F5FAF8] px-3 text-xs font-bold text-[#0B3B45] transition-colors hover:bg-[#E9F7F4] hover:text-[#0E8A8D]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Tab Baru</span>
                </a>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCECE8] bg-[#F5FAF8] px-3 text-xs font-bold text-[#0B3B45] transition-colors hover:bg-[#E9F7F4] hover:text-[#0E8A8D]"
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Tutup</span>
                </button>
              </div>
            </header>

            <div className="relative flex-1 bg-[#F5FAF8]">
              {loading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/90">
                  <Loader2 className="h-7 w-7 animate-spin text-[#0E8A8D]" />
                  <p className="text-xs font-semibold text-slate-500">Memuat konten interaktif dari Google Drive...</p>
                </div>
              )}
              {error && (
                <div className="flex h-full items-center justify-center p-6">
                  <div className="max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center text-sm font-semibold text-rose-700">
                    {error}
                  </div>
                </div>
              )}
              {!loading && !error && (
                <iframe
                  title={page.title}
                  srcDoc={html}
                  sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
                  referrerPolicy="no-referrer"
                  allowFullScreen
                  className="h-full w-full border-0 bg-white"
                />
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
