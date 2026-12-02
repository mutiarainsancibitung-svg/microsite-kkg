import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ICON_GROUPS } from '../../config/iconRegistry';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { DynamicIcon } from '../ui/DynamicIcon';
import { SearchInput, Select } from '../ui/FormControls';

export function IconPickerModal({ open, onClose, value, onSelect }) {
  const [pending, setPending] = useState(value || 'lucide:BookOpen');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  React.useEffect(() => {
    if (open) {
      setPending(value || 'lucide:BookOpen');
      setSearch('');
      setCategory('');
    }
  }, [open, value]);

  const groups = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('id-ID');
    return Object.entries(ICON_GROUPS)
      .filter(([groupName]) => !category || groupName === category)
      .map(([groupName, icons]) => ({
        groupName,
        icons: icons.filter(
          (item) =>
            !q ||
            groupName.toLocaleLowerCase('id-ID').includes(q) ||
            item.label.toLocaleLowerCase('id-ID').includes(q) ||
            item.id.toLocaleLowerCase('id-ID').includes(q)
        )
      }))
      .filter((g) => g.icons.length > 0);
  }, [search, category]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pilih Ikon Corporate (Lucide)"
      subtitle="Koleksi ikon vektor terkurasi berdasarkan kategori pembelajaran."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button
            onClick={() => {
              onSelect?.(pending);
              onClose?.();
            }}
          >
            Gunakan Ikon
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari nama ikon atau kategori..." />
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Kategori ikon">
            <option value="">Semua Kategori</option>
            {Object.keys(ICON_GROUPS).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-center gap-3.5 rounded-xl border border-[#CBEAE4] bg-[#EFFAF5] p-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#0E8A8D] shadow-sm border border-[#DCECE8]">
            <DynamicIcon value={pending} className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#0B5E61]">Ikon Terpilih</p>
            <p className="text-sm font-semibold text-[#0B3B45]">{pending.replace(/^lucide:/, '')}</p>
          </div>
        </div>

        <div className="max-h-80 space-y-5 overflow-y-auto pr-1">
          {groups.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Ikon tidak ditemukan untuk kata kunci tersebut.</p>
          ) : (
            groups.map(({ groupName, icons }) => (
              <div key={groupName}>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{groupName}</h4>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                  {icons.map((item) => {
                    const selected = item.id === pending;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        onClick={() => setPending(item.id)}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 text-center transition-all ${
                          selected
                            ? 'border-[#0E8A8D] bg-[#E9F7F4] text-[#0B5E61] ring-2 ring-[#0E8A8D]/25'
                            : 'border-[#DCECE8] bg-white text-slate-700 hover:border-[#24B48C] hover:bg-[#F5FAF8]'
                        }`}
                      >
                        <DynamicIcon value={item.id} className="h-5 w-5" />
                        <span className="w-full truncate text-[10px] font-medium text-slate-500">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}

export function IconPickerField({ label = 'Ikon', value, onChange, compact = false }) {
  const [open, setOpen] = useState(false);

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
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E9F7F4] text-[#0E8A8D]">
          <DynamicIcon value={value} className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold text-slate-800">
            {compact ? 'Ikon' : 'Pilih Ikon'}
          </span>
          {!compact && (
            <span className="block truncate text-[11px] text-slate-500">
              {String(value || 'BookOpen').replace(/^lucide:/, '')}
            </span>
          )}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>
      <IconPickerModal open={open} onClose={() => setOpen(false)} value={value} onSelect={onChange} />
    </div>
  );
}
