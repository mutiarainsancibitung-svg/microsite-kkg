import React, { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';

export function FileDropzone({ accept, title, subtitle, onFile, icon: Icon = UploadCloud }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files) => {
    const file = files && files[0];
    if (file && onFile) onFile(file);
  };

  return (
    <div
      onClick={() => inputRef.current?.click()}
      onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={(e) => { e.preventDefault(); setDragging(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-7 text-center transition-all ${
        dragging
          ? 'border-[#0E8A8D] bg-[#E9F7F4]/80 scale-[1.01]'
          : 'border-[#DCECE8] bg-[#F5FAF8]/70 hover:border-[#0E8A8D]/60 hover:bg-[#E9F7F4]/40'
      }`}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0E8A8D] shadow-sm border border-[#DCECE8]">
        <Icon className="h-6 w-6" />
      </div>
      <p className="mt-3 text-sm font-bold text-[#0B3B45]">{title}</p>
      {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
