import React, { useRef, useState } from 'react';
import { Code2, Monitor, Smartphone, Upload } from 'lucide-react';
import { LIMITS } from '../../config/constants';
import { Button } from '../ui/Button';
import { formatBytes } from '../../services/apiService';
import { useToast } from '../../context/ToastContext';

export function HtmlStudioEditor({ html, onChange, onFileLoaded, compactHeight = false }) {
  const { toast } = useToast();
  const fileRef = useRef(null);
  const [device, setDevice] = useState('desktop');

  const byteSize = new Blob([html || '']).size;
  const overLimit = byteSize > LIMITS.MAX_HTML_BYTES;

  const handleUpload = async (file) => {
    if (!file) return;
    if (!/\.(html|htm)$/i.test(file.name)) {
      toast('Pilih file berformat .html atau .htm.', 'danger');
      return;
    }
    if (file.size > LIMITS.MAX_HTML_BYTES) {
      toast('Ukuran file HTML maksimal 1 MB.', 'danger');
      return;
    }
    try {
      const text = await file.text();
      if (!text.trim()) {
        toast('File HTML kosong.', 'warning');
        return;
      }
      onChange?.(text);
      onFileLoaded?.(file.name);
      toast('File HTML berhasil dimuat ke editor.', 'success');
    } catch {
      toast('File tidak dapat dibaca. Pastikan encoding UTF-8.', 'danger');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="sm" icon={Upload} onClick={() => fileRef.current?.click()}>
            Upload .HTML
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".html,.htm,text/html"
            className="hidden"
            onChange={(e) => {
              handleUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <span className="text-xs text-slate-500">File .html / .htm, maksimal 1 MB</span>
        </div>

        <span className={`font-mono text-xs font-bold ${overLimit ? 'text-rose-600' : 'text-slate-600'}`}>
          {formatBytes(byteSize)} / 1 MB
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {/* Editor Pane */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-[#0B3B45]/20 bg-[#07262D] shadow-sm">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0B3B45] px-3.5 py-2.5 text-xs font-bold text-white">
            <span className="inline-flex items-center gap-2">
              <Code2 className="h-4 w-4 text-[#54D182]" />
              Kode HTML, CSS &amp; JavaScript
            </span>
            <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] text-teal-100">UTF-8</span>
          </div>
          <textarea
            value={html}
            onChange={(e) => onChange?.(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            placeholder="Tempel kode HTML lengkap di sini..."
            className={`w-full resize-y bg-[#07262D] p-4 font-mono text-xs leading-relaxed text-teal-50 focus:outline-none ${
              compactHeight ? 'min-h-[300px]' : 'min-h-[460px]'
            }`}
          />
        </div>

        {/* Live Preview Pane */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-[#DCECE8] bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-[#DCECE8] bg-[#F5FAF8] px-3.5 py-2">
            <span className="text-xs font-bold text-[#0B3B45]">Live Preview Sandbox</span>
            <div className="flex items-center gap-1 rounded-xl border border-[#DCECE8] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setDevice('desktop')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  device === 'desktop' ? 'bg-[#E9F7F4] text-[#0B5E61]' : 'text-slate-500 hover:text-[#0B3B45]'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setDevice('mobile')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  device === 'mobile' ? 'bg-[#E9F7F4] text-[#0B5E61]' : 'text-slate-500 hover:text-[#0B3B45]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Ponsel
              </button>
            </div>
          </div>

          <div
            className={`flex flex-1 items-stretch justify-center overflow-auto bg-grid-slate bg-slate-100 p-3 ${
              compactHeight ? 'min-h-[300px]' : 'min-h-[460px]'
            }`}
          >
            <iframe
              title="Pratinjau HTML"
              srcDoc={html || '<!doctype html><html><body></body></html>'}
              sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
              referrerPolicy="no-referrer"
              className={`rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-200 ${
                device === 'mobile' ? 'w-[375px] max-w-full' : 'w-full'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
