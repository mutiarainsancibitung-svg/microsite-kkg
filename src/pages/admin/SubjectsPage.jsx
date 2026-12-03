import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Copy, Layers, Link2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { addToRecycleBin, clone, getAccessibleClasses, nowIso, uid } from '../../services/apiService';
import { colorSoft, normalizeHexColor } from '../../services/colorUtils';
import { duplicateName, slugify, trimText, validateSubject } from '../../services/validation';
import { CORPORATE_PALETTE, SUBJECT_ICON_PRESETS } from '../../config/palette';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { FormField, Input, SearchInput, Select, Textarea } from '../../components/ui/FormControls';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconPickerField } from '../../components/pickers/IconPickerModal';
import { ColorPickerField } from '../../components/pickers/ColorPickerModal';
import { FadeIn } from '../../components/ui/MotionPrimitives';

export function SubjectsPage({ selectedClassId, onSelectClass, onManageButtons, triggerNewSubjectRef }) {
  const { session } = useAuth();
  const { adminData, saveAdminData } = useAppData();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', slug: '', icon: 'lucide:BookOpen', color: '#0E8A8D', description: '' });
  const [slugTouched, setSlugTouched] = useState(false);
  const [formError, setFormError] = useState('');

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCount, setBulkCount] = useState(5);
  const [bulkRows, setBulkRows] = useState([]);
  const [bulkError, setBulkError] = useState('');

  const [confirmState, setConfirmState] = useState({ open: false });

  const classes = useMemo(() => getAccessibleClasses(adminData, session), [adminData, session]);
  const currentClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;

  const subjects = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('id-ID');
    return [...(currentClass?.subjects || [])]
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
      .filter((s) => [s.name, s.slug, s.description].join(' ').toLocaleLowerCase('id-ID').includes(q));
  }, [currentClass, search]);

  const handleCopySubjectLink = async (sub) => {
    if (!currentClass) return;
    const classSlug = currentClass.slug || slugify(currentClass.name, '') || currentClass.id;
    const subSlug = sub.slug || slugify(sub.name, '') || sub.id;
    const url = `${window.location.origin}${window.location.pathname}#/class/${encodeURIComponent(
      classSlug
    )}/${encodeURIComponent(subSlug)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast(`Tautan mapel "${sub.name}" berhasil disalin.`, 'success');
    } catch {
      toast('Gagal menyalin tautan.', 'danger');
    }
  };

  const openSingleForm = (sub = null) => {
    if (!currentClass) {
      toast('Pilih atau buat kelas terlebih dahulu.', 'warning');
      return;
    }
    setEditing(sub);
    const len = (currentClass.subjects || []).length;
    setForm({
      name: sub?.name || '',
      slug: sub?.slug || (sub?.name ? slugify(sub.name, '') : ''),
      icon: sub?.icon || SUBJECT_ICON_PRESETS[len % SUBJECT_ICON_PRESETS.length],
      color: normalizeHexColor(sub?.color, CORPORATE_PALETTE[(len + 4) % CORPORATE_PALETTE.length]),
      description: sub?.description || ''
    });
    setSlugTouched(Boolean(sub));
    setFormError('');
    setModalOpen(true);
  };

  React.useEffect(() => {
    if (triggerNewSubjectRef) triggerNewSubjectRef.current = () => openSingleForm(null);
  });

  const handleSubmitSingle = async (e) => {
    e.preventDefault();
    if (!currentClass) return;
    const name = trimText(form.name, 60);
    const rawSlug = trimText(form.slug, 80).toLowerCase();
    const payload = {
      name,
      slug: rawSlug || slugify(name, 'mapel'),
      icon: form.icon || 'lucide:BookOpen',
      color: normalizeHexColor(form.color, '#0891B2'),
      description: trimText(form.description, 200)
    };
    const errs = validateSubject(payload, currentClass.subjects || [], editing?.id);
    if (errs.length) {
      setFormError(errs.join(' '));
      return;
    }

    const next = clone(adminData);
    const cls = next.classes.find((c) => c.id === currentClass.id);
    if (editing) {
      const sub = cls.subjects.find((s) => s.id === editing.id);
      Object.assign(sub, payload);
      cls.updatedAt = nowIso();
      await saveAdminData(next, 'Mata pelajaran berhasil diperbarui.');
    } else {
      cls.subjects.push({
        id: uid('subject'),
        ...payload,
        order: cls.subjects.length + 1,
        buttons: []
      });
      cls.updatedAt = nowIso();
      await saveAdminData(next, 'Mata pelajaran ditambahkan.');
    }
    setModalOpen(false);
  };

  const generateBulkRows = (count) => {
    const n = Math.min(30, Math.max(1, Number(count) || 5));
    setBulkRows(
      Array.from({ length: n }, (_, i) => ({
        name: '',
        icon: SUBJECT_ICON_PRESETS[i % SUBJECT_ICON_PRESETS.length],
        color: CORPORATE_PALETTE[(i + 2) % CORPORATE_PALETTE.length]
      }))
    );
    setBulkError('');
  };

  const openBulkModal = () => {
    if (!currentClass) {
      toast('Pilih kelas terlebih dahulu.', 'warning');
      return;
    }
    setBulkCount(5);
    generateBulkRows(5);
    setBulkOpen(true);
  };

  const submitBulk = async (e) => {
    e.preventDefault();
    const entries = bulkRows.map((r) => ({ ...r, name: trimText(r.name, 60) })).filter((r) => r.name);
    if (!entries.length) {
      setBulkError('Isi minimal satu nama mata pelajaran.');
      return;
    }
    const seen = new Set();
    const errs = [];
    entries.forEach((entry) => {
      const low = entry.name.toLocaleLowerCase('id-ID');
      if (seen.has(low)) errs.push(`Nama "${entry.name}" ditulis ganda.`);
      seen.add(low);
      if (duplicateName(currentClass.subjects || [], entry.name)) {
        errs.push(`"${entry.name}" sudah ada di kelas ini.`);
      }
    });
    if (errs.length) {
      setBulkError([...new Set(errs)].join(' '));
      return;
    }

    const next = clone(adminData);
    const cls = next.classes.find((c) => c.id === currentClass.id);
    const usedSlugs = new Set(
      (cls.subjects || []).map((s) => String(s.slug || slugify(s.name, '')).toLowerCase()).filter(Boolean)
    );
    entries.forEach((entry) => {
      const baseSlug = slugify(entry.name, 'mapel');
      let uniqueSubSlug = baseSlug;
      let suffix = 2;
      while (usedSlugs.has(uniqueSubSlug)) {
        uniqueSubSlug = `${baseSlug}-${suffix++}`;
      }
      usedSlugs.add(uniqueSubSlug);
      cls.subjects.push({
        id: uid('subject'),
        name: entry.name,
        slug: uniqueSubSlug,
        icon: entry.icon,
        color: normalizeHexColor(entry.color, '#0891B2'),
        description: '',
        order: cls.subjects.length + 1,
        buttons: []
      });
    });
    cls.updatedAt = nowIso();
    await saveAdminData(next, `${entries.length} mata pelajaran berhasil ditambahkan.`);
    setBulkOpen(false);
  };

  const handleMove = async (subjectId, dir) => {
    const next = clone(adminData);
    const cls = next.classes.find((c) => c.id === currentClass.id);
    const ordered = [...cls.subjects].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    const idx = ordered.findIndex((s) => s.id === subjectId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ordered.length) return;
    [ordered[idx].order, ordered[targetIdx].order] = [ordered[targetIdx].order, ordered[idx].order];
    await saveAdminData(next, 'Urutan mata pelajaran diperbarui.');
  };

  const handleDelete = (sub) => {
    setConfirmState({
      open: true,
      title: 'Pindahkan Mata Pelajaran ke Tempat Sampah?',
      message: `${sub.name} beserta seluruh tombol di dalamnya akan dipindahkan ke Tempat Sampah.`,
      confirmText: 'Ya, Pindahkan',
      onConfirm: async () => {
        const next = clone(adminData);
        const cls = next.classes.find((c) => c.id === currentClass.id);
        addToRecycleBin(next, 'subject', sub.name, sub, { classId: cls.id, className: cls.name });
        cls.subjects = cls.subjects.filter((s) => s.id !== sub.id);
        cls.subjects.forEach((s, i) => { s.order = i + 1; });
        cls.updatedAt = nowIso();
        await saveAdminData(next, 'Mata pelajaran dipindahkan ke Tempat Sampah.');
        setConfirmState({ open: false });
      }
    });
  };

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        kicker="Kurikulum & Kategori"
        title="Kelola Mata Pelajaran"
        description="Atur mata pelajaran pada kelas yang dipilih secara satuan atau tambah banyak sekaligus."
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Layers} onClick={openBulkModal}>
              Tambah Banyak (1–30)
            </Button>
            <Button size="sm" icon={Plus} onClick={() => openSingleForm()}>
              Tambah Satu
            </Button>
          </>
        }
      />

      <div className="grid gap-3 md:grid-cols-[280px_1fr]">
        <Select
          value={currentClass?.id || ''}
          onChange={(e) => onSelectClass(e.target.value)}
          disabled={classes.length <= 1}
          aria-label="Pilih kelas"
        >
          {classes.length === 0 ? (
            <option value="">Belum ada kelas</option>
          ) : (
            classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))
          )}
        </Select>
        <SearchInput value={search} onChange={setSearch} placeholder="Cari mata pelajaran di kelas ini..." />
      </div>

      {subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Belum ada mata pelajaran"
          description="Pilih kelas dan klik Tambah Satu atau Tambah Banyak untuk mengisi mata pelajaran."
        />
      ) : (
        <div className="space-y-3">
          {subjects.map((sub, idx) => {
            const color = normalizeHexColor(sub.color, '#0E8A8D');
            return (
              <div
                key={sub.id}
                style={{ borderLeftColor: color, borderLeftWidth: '4px' }}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: colorSoft(color, 0.14), color }}
                  >
                    <DynamicIcon value={sub.icon} className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-extrabold text-[#0B3B45]">{sub.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{sub.description || 'Tanpa deskripsi'}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone="primary">{(sub.buttons || []).length} tombol</Badge>
                      <Badge tone="neutral" className="font-mono">
                        #/class/{currentClass?.slug || slugify(currentClass?.name || '', '') || currentClass?.id}/
                        {sub.slug || slugify(sub.name, '') || sub.id}
                      </Badge>
                      <Badge tone="neutral" className="font-mono">
                        {color}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Button
                    variant="outline"
                    size="xs"
                    icon={ArrowUp}
                    disabled={idx === 0}
                    onClick={() => handleMove(sub.id, -1)}
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    icon={ArrowDown}
                    disabled={idx === subjects.length - 1}
                    onClick={() => handleMove(sub.id, 1)}
                  />
                  <Button variant="outline" size="xs" icon={Copy} onClick={() => handleCopySubjectLink(sub)}>
                    Salin Link
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    icon={Link2}
                    onClick={() => onManageButtons(currentClass.id, sub.id)}
                  >
                    Kelola Tautan
                  </Button>
                  <Button variant="ghost" size="xs" icon={Pencil} onClick={() => openSingleForm(sub)}>
                    Edit
                  </Button>
                  <Button variant="danger-soft" size="xs" icon={Trash2} onClick={() => handleDelete(sub)} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah/Edit Mapel */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="subForm">
              Simpan Mapel
            </Button>
          </>
        }
      >
        <form id="subForm" onSubmit={handleSubmitSingle} className="space-y-4">
          {formError && <div className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{formError}</div>}
          <FormField label="Nama Mata Pelajaran" required>
            <Input
              value={form.name}
              onChange={(e) => {
                const nextName = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  name: nextName,
                  slug: !editing && !slugTouched ? slugify(nextName, '') : prev.slug
                }));
              }}
              maxLength={60}
              required
            />
          </FormField>
          <FormField
            label="Slug URL Mata Pelajaran"
            help={`Tautan: #/class/${currentClass?.slug || slugify(currentClass?.name || '', 'kelas')}/${
              trimText(form.slug, 80).toLowerCase() || slugify(form.name, 'mapel')
            }`}
          >
            <Input
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setForm((prev) => ({
                  ...prev,
                  slug: e.target.value.toLowerCase().replace(/\s+/g, '-')
                }));
              }}
              placeholder="contoh: modul-atletik atau matematika"
              maxLength={80}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <IconPickerField label="Ikon Mapel" value={form.icon} onChange={(icon) => setForm({ ...form, icon })} />
            <ColorPickerField label="Warna Kartu" value={form.color} onChange={(color) => setForm({ ...form, color })} />
          </div>
          <FormField label="Deskripsi Singkat">
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              maxLength={200}
            />
          </FormField>
        </form>
      </Modal>

      {/* Modal Bulk Subject */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Tambah Banyak Mata Pelajaran"
        subtitle={`Kelas: ${currentClass?.name || ''}`}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setBulkOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="bulkSubForm">
              Simpan Semua
            </Button>
          </>
        }
      >
        <form id="bulkSubForm" onSubmit={submitBulk} className="space-y-4">
          {bulkError && <div className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{bulkError}</div>}
          <div className="flex items-end gap-2">
            <FormField label="Jumlah Baris (1–30)" className="w-44">
              <Input
                type="number"
                min={1}
                max={30}
                value={bulkCount}
                onChange={(e) => setBulkCount(e.target.value)}
              />
            </FormField>
            <Button variant="secondary" onClick={() => generateBulkRows(bulkCount)}>
              Buat Kolom
            </Button>
          </div>

          <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {bulkRows.map((row, idx) => (
              <div
                key={idx}
                className="grid items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-[36px_1fr_115px_115px]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E9F7F4] text-xs font-extrabold text-[#0B5E61]">
                  {idx + 1}
                </span>
                <Input
                  placeholder={`Nama mapel ${idx + 1}`}
                  value={row.name}
                  onChange={(e) => {
                    const copy = [...bulkRows];
                    copy[idx].name = e.target.value;
                    setBulkRows(copy);
                  }}
                />
                <IconPickerField
                  compact
                  value={row.icon}
                  onChange={(icon) => {
                    const copy = [...bulkRows];
                    copy[idx].icon = icon;
                    setBulkRows(copy);
                  }}
                />
                <ColorPickerField
                  compact
                  value={row.color}
                  onChange={(color) => {
                    const copy = [...bulkRows];
                    copy[idx].color = color;
                    setBulkRows(copy);
                  }}
                />
              </div>
            ))}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmState.open}
        onClose={() => setConfirmState({ open: false })}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
      />
    </FadeIn>
  );
}
