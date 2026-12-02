import React, { useEffect, useState } from 'react';
import { ChevronDown, Sliders } from 'lucide-react';
import { CORPORATE_PALETTE } from '../../config/palette';
import { cmykToRgb, colorSoft, hexToRgb, normalizeHexColor, rgbToCmyk, rgbToHex } from '../../services/colorUtils';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export function ColorPickerModal({ open, onClose, value, onSelect }) {
  const [hex, setHex] = useState(normalizeHexColor(value, '#0E8A8D'));
  const [mode, setMode] = useState('rgb');
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (open) {
      setHex(normalizeHexColor(value, '#0E8A8D'));
    }
  }, [open, value]);

  const rgb = hexToRgb(hex);
  const cmyk = rgbToCmyk(rgb.r, rgb.g, rgb.b);

  const updateRgb = (channel, val) => {
    const next = { ...rgb, [channel]: Math.min(255, Math.max(0, Number(val) || 0)) };
    setHex(rgbToHex(next.r, next.g, next.b));
  };

  const updateCmyk = (channel, val) => {
    const next = { ...cmyk, [channel]: Math.min(100, Math.max(0, Number(val) || 0)) };
    const converted = cmykToRgb(next.c, next.m, next.y, next.k);
    setHex(rgbToHex(converted.r, converted.g, converted.b));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Color Studio Corporate"
      subtitle="Pilih warna preset (klik atau drag-and-drop), atau atur presisi RGB, CMYK, dan kode HEX."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button
            onClick={() => {
              onSelect?.(hex);
              onClose?.();
            }}
          >
            Terapkan Warna ({hex})
          </Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-[0.95fr_1.05fr]">
        {/* Panel Kiri: Dropzone Preview + Preset */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div
            onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const dropped = e.dataTransfer.getData('text/plain');
              if (dropped) setHex(normalizeHexColor(dropped, hex));
            }}
            style={{ backgroundColor: colorSoft(hex, 0.14), borderColor: dragging ? hex : undefined }}
            className={`flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center transition-all ${
              dragging ? 'scale-[1.02]' : 'border-slate-300'
            }`}
          >
            <span
              className="h-16 w-16 rounded-2xl border-4 border-white shadow-corporate-lg transition-colors"
              style={{ backgroundColor: hex }}
            />
            <strong className="font-mono text-base font-extrabold text-slate-900">{hex}</strong>
            <span className="text-xs text-slate-500">Jatuhkan swatch preset di area ini</span>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700">
            <span>Pemilih Warna Native</span>
            <input
              type="color"
              value={hex}
              onChange={(e) => setHex(normalizeHexColor(e.target.value, hex))}
              className="h-8 w-14 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
            />
          </label>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Palet Corporate — Klik atau Seret
            </p>
            <div className="grid grid-cols-8 gap-2">
              {CORPORATE_PALETTE.map((swatch) => {
                const active = normalizeHexColor(swatch) === hex;
                return (
                  <button
                    key={swatch}
                    type="button"
                    draggable
                    title={swatch}
                    onClick={() => setHex(normalizeHexColor(swatch))}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', swatch);
                    }}
                    style={{ backgroundColor: swatch }}
                    className={`aspect-square rounded-lg border-2 border-white shadow-sm transition-transform hover:scale-110 ${
                      active ? 'ring-2 ring-[#0E8A8D] scale-105' : ''
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Panel Kanan: RGB / CMYK / HEX */}
        <div className="space-y-4 rounded-2xl border border-[#DCECE8] bg-white p-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F5FAF8] p-1">
            {['rgb', 'cmyk'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg py-2 text-xs font-bold uppercase transition-all ${
                  mode === m ? 'bg-white text-[#0B5E61] shadow-sm' : 'text-slate-600 hover:text-[#0B3B45]'
                }`}
              >
                Mode {m}
              </button>
            ))}
          </div>

          {mode === 'rgb' ? (
            <div className="space-y-3.5">
              {[
                { key: 'r', label: 'Red (R)', color: 'accent-rose-600' },
                { key: 'g', label: 'Green (G)', color: 'accent-emerald-600' },
                { key: 'b', label: 'Blue (B)', color: 'accent-blue-600' }
              ].map((ch) => (
                <div key={ch.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>{ch.label}</span>
                    <span className="font-mono text-[#0B5E61]">{rgb[ch.key]}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min="0"
                      max="255"
                      value={rgb[ch.key]}
                      onChange={(e) => updateRgb(ch.key, e.target.value)}
                      className={`w-full cursor-pointer ${ch.color}`}
                    />
                    <input
                      type="number"
                      min="0"
                      max="255"
                      value={rgb[ch.key]}
                      onChange={(e) => updateRgb(ch.key, e.target.value)}
                      className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center font-mono text-xs font-semibold"
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {[
                { key: 'c', label: 'Cyan (C)' },
                { key: 'm', label: 'Magenta (M)' },
                { key: 'y', label: 'Yellow (Y)' },
                { key: 'k', label: 'Key / Black (K)' }
              ].map((ch) => (
                <div key={ch.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>{ch.label}</span>
                    <span className="font-mono text-[#0B5E61]">{cmyk[ch.key]}%</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={cmyk[ch.key]}
                      onChange={(e) => updateCmyk(ch.key, e.target.value)}
                      className="w-full cursor-pointer accent-[#0E8A8D]"
                    />
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={cmyk[ch.key]}
                      onChange={(e) => updateCmyk(ch.key, e.target.value)}
                      className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center font-mono text-xs font-semibold"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5 pt-2">
            <label className="text-xs font-bold uppercase tracking-wide text-slate-700">Kode HEX</label>
            <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              <span className="px-3 font-mono text-sm font-bold text-slate-500">#</span>
              <input
                type="text"
                maxLength={6}
                value={hex.slice(1)}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase();
                  if (cleaned.length === 6) setHex(`#${cleaned}`);
                }}
                placeholder="0E8A8D"
                className="h-10 w-full bg-white px-2 font-mono text-sm font-bold uppercase text-[#0B3B45] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-[#EEF8FA] p-3 text-xs text-[#0B3B45] border border-[#CBEAE4]">
            <Sliders className="mt-0.5 h-4 w-4 shrink-0 text-[#0E8A8D]" />
            <p>Slider RGB, CMYK, preset drag-and-drop, dan kode HEX tersinkronisasi secara real-time.</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function ColorPickerField({ label = 'Warna Aksen', value, onChange, compact = false }) {
  const [open, setOpen] = useState(false);
  const normalized = normalizeHexColor(value, '#0E8A8D');

  return (
    <div className="flex flex-col gap-1.5">
      {!compact && label && (
        <span className="text-xs font-bold uppercase tracking-wide text-slate-700">{label}</span>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex w-full items-center gap-3 rounded-xl border border-[#DCECE8] bg-white text-left transition-all hover:border-[#0E8A8D] focus:outline-none focus:ring-4 focus:ring-[#0E8A8D]/15 ${
          compact ? 'h-11 px-2.5' : 'px-3.5 py-2.5'
        }`}
      >
        <span
          className="h-7 w-7 shrink-0 rounded-lg border-2 border-white shadow-sm"
          style={{ backgroundColor: normalized, boxShadow: `0 0 0 3px ${colorSoft(normalized, 0.2)}` }}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold text-slate-800">
            {compact ? 'Warna' : 'Atur RGB / CMYK'}
          </span>
          {!compact && <span className="block truncate font-mono text-[11px] text-slate-500">{normalized}</span>}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>
      <ColorPickerModal open={open} onClose={() => setOpen(false)} value={normalized} onSelect={onChange} />
    </div>
  );
}
