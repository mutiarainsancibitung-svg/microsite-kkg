import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Building2,
  Copy,
  CopyPlus,
  Eye,
  Pencil,
  Plus,
  Trash2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import {
  addToRecycleBin,
  clone,
  getAccessibleClasses,
  getHomeroomTeacher,
  nowIso,
  uid
} from '../../services/apiService';
import { colorSoft, normalizeHexColor } from '../../services/colorUtils';
import { slugify, trimText, validateClass } from '../../services/validation';
import { CLASS_ICON_PRESETS, CORPORATE_PALETTE } from '../../config/palette';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { FormField, Input, SearchInput, Textarea } from '../../components/ui/FormControls';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconPickerField } from '../../components/pickers/IconPickerModal';
import { ColorPickerField } from '../../components/pickers/ColorPickerModal';
import { FadeIn } from '../../components/ui/MotionPrimitives';

export function ClassesPage({ onSelectClassAndGo, triggerNewClassRef }) {
  const { session, isSuperAdmin } = useAuth();
  const { adminData, saveAdminData } = useAppData();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    academicYear: '',
    icon: 'lucide:GraduationCap',
    color: '#0E8A8D',
    description: ''
  });
  const [slugTouched, setSlugTouched] = useState(false);
  const [formError, setFormError] = useState('');
  const [previewClass, setPreviewClass] = useState(null);
  const [confirmState, setConfirmState] = useState({ open: false });

  const accessible = useMemo(() => getAccessibleClasses(adminData, session), [adminData, session]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('id-ID');
    return accessible.filter((c) => {
      const hr = getHomeroomTeacher(adminData, c);
      return [c.name, c.slug, hr?.name || c.teacher, c.academicYear, c.description]
        .join(' ')
        .toLocaleLowerCase('id-ID')
        .includes(q);
    });
  }, [accessible, adminData, search]);

  const handleCopyClassLink = async (cls) => {
    const classSlug = cls.slug || slugify(cls.name, '') || cls.id;
    const url = `${window.location.origin}${window.location.pathname}#/class/${encodeURIComponent(classSlug)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast(`Tautan kelas "${cls.name}" berhasil disalin.`, 'success');
    } catch {
      toast('Gagal menyalin tautan.', 'danger');
    }
  };

  const openForm = (cls = null) => {
    if (!cls && !isSuperAdmin) {
      toast('Hanya Super Admin yang dapat menambah kelas.', 'warning');
      return;
    }
    setEditing(cls);
    const count = (adminData?.classes || []).length;
    setForm({
      name: cls?.name || '',
      slug: cls?.slug || (cls?.name ? slugify(cls.name, '') : ''),
      academicYear: cls?.academicYear || '2026/2027',
      icon: cls?.icon || CLASS_ICON_PRESETS[count % CLASS_ICON_PRESETS.length],
      color: normalizeHexColor(cls?.color, CORPORATE_PALETTE[count % CORPORATE_PALETTE.length]),
      description: cls?.description || ''
    });
    setSlugTouched(Boolean(cls));
    setFormError('');
    setModalOpen(true);
  };

  React.useEffect(() => {
    if (triggerNewClassRef) triggerNewClassRef.current = () => openForm(null);
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = trimText(form.name, 50);
    const rawSlug = trimText(form.slug, 80).toLowerCase();
    const payload = {
      name,
      slug: rawSlug || slugify(name, 'kelas'),
      academicYear: trimText(form.academicYear, 20),
      icon: form.icon || 'lucide:GraduationCap',
      color: normalizeHexColor(form.color, '#0E8A8D'),
      description: trimText(form.description, 300)
    };
    const errs = validateClass(payload, adminData?.classes || [], editing?.id);
    if (errs.length) {
      setFormError(errs.join(' '));
      return;
    }

    const next = clone(adminData);
    if (editing) {
      const target = next.classes.find((c) => c.id === editing.id);
      if (!target) return;
      Object.assign(target, payload, { updatedAt: nowIso() });
      await saveAdminData(next, 'Kelas berhasil diperbarui.');
    } else {
      next.classes.push({
        id: uid('class'),
        ...payload,
        teacher: '',
        homeroomTeacherId: '',
        order: next.classes.length + 1,
        subjects: [],
        updatedAt: nowIso()
      });
      await saveAdminData(next, 'Kelas baru berhasil dibuat.');
    }
    setModalOpen(false);
  };

  const handleMove = async (classId, direction) => {
    const next = clone(adminData);
    const ordered = [...next.classes].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    const idx = ordered.findIndex((c) => c.id === classId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ordered.length) return;
    [ordered[idx].order, ordered[targetIdx].order] = [ordered[targetIdx].order, ordered[idx].order];
    await saveAdminData(next, 'Urutan kelas diperbarui.');
  };

  const handleDuplicate = async (cls) => {
    const next = clone(adminData);
    const copy = clone(cls);
    copy.id = uid('class');
    copy.name = `${cls.name} — Salinan`;
    const usedClassSlugs = new Set(
      (next.classes || []).map((c) => String(c.slug || slugify(c.name, '')).toLowerCase()).filter(Boolean)
    );
    const baseClassSlug = slugify(copy.name, 'kelas');
    let nextClassSlug = baseClassSlug;
    let suffix = 2;
    while (usedClassSlugs.has(nextClassSlug)) {
      nextClassSlug = `${baseClassSlug}-${suffix++}`;
    }
    copy.slug = nextClassSlug;
    copy.teacher = '';
    copy.homeroomTeacherId = '';
    copy.order = next.classes.length + 1;
    copy.updatedAt = nowIso();
    const usedHomeSlugs = new Set();
    (next.classes || []).forEach((c) =>
      (c.subjects || []).forEach((s) =>
        (s.buttons || []).forEach((b) => {
          if (b.nodeType === 'home' && b.slug) usedHomeSlugs.add(String(b.slug).toLowerCase());
        })
      )
    );
    (copy.subjects || []).forEach((sub) => {
      sub.id = uid('subject');
      sub.slug = sub.slug || slugify(sub.name, 'mapel');
      const idMap = new Map();
      (sub.buttons || []).forEach((b) => {
        const nid = uid(b.nodeType === 'home' ? 'home' : 'btn');
        idMap.set(b.id, nid);
        b.id = nid;
        if (b.nodeType === 'home') {
          const baseHomeSlug = slugify(b.slug ? `${b.slug}-salinan` : `${copy.slug}-${b.name}`, 'rumah');
          let nextHomeSlug = baseHomeSlug;
          let hIdx = 2;
          while (usedHomeSlugs.has(nextHomeSlug)) {
            nextHomeSlug = `${baseHomeSlug}-${hIdx++}`;
          }
          usedHomeSlugs.add(nextHomeSlug);
          b.slug = nextHomeSlug;
        }
      });
      (sub.buttons || []).forEach((b) => {
        b.parentId = b.parentId && idMap.has(b.parentId) ? idMap.get(b.parentId) : '';
      });
    });
    next.classes.push(copy);
    await saveAdminData(next, 'Kelas berhasil digandakan.');
  };

  const handleDelete = (cls) => {
    setConfirmState({
      open: true,
      title: 'Pindahkan Kelas ke Tempat Sampah?',
      message: `${cls.name} beserta seluruh mapel dan tombol akan dipindahkan ke Tempat Sampah.`,
      confirmText: 'Ya, Pindahkan',
      onConfirm: async () => {
        const next = clone(adminData);
        const assignments = (next.teachers || [])
          .filter((t) => (t.classIds || []).includes(cls.id) || (t.homeroomClassIds || []).includes(cls.id))
          .map((t) => ({
            teacherId: t.id,
            hadAccess: (t.classIds || []).includes(cls.id),
            wasHomeroom: (t.homeroomClassIds || []).includes(cls.id)
          }));
        addToRecycleBin(next, 'class', cls.name, cls, { assignments });
        next.classes = next.classes.filter((c) => c.id !== cls.id);
        next.teachers.forEach((t) => {
          t.classIds = (t.classIds || []).filter((id) => id !== cls.id);
          t.homeroomClassIds = (t.homeroomClassIds || []).filter((id) => id !== cls.id);
        });
        next.classes.forEach((c, i) => { c.order = i + 1; });
        await saveAdminData(next, 'Kelas dipindahkan ke Tempat Sampah.');
        setConfirmState({ open: false });
      }
    });
  };

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        kicker="Manajemen Kelas"
        title="Kelola Kelas"
        description={
          isSuperAdmin
            ? 'Buat kelas terlebih dahulu. Wali kelas dan akses guru ditetapkan dari menu Pengguna & Akses.'
            : 'Anda mengelola kelas yang telah ditugaskan oleh Super Admin.'
        }
        actions={
          isSuperAdmin && (
            <Button icon={Plus} size="sm" onClick={() => openForm()}>
              Tambah Kelas
            </Button>
          )
        }
      />

      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Cari nama kelas, wali kelas, atau tahun ajaran..."
        className="max-w-lg"
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Belum ada kelas yang dapat diakses"
          description={
            isSuperAdmin
              ? 'Klik tombol Tambah Kelas untuk membuat kelas pertama.'
              : 'Hubungi Super Admin untuk pemetaan akses kelas.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((cls, idx) => {
            const color = normalizeHexColor(cls.color, '#0E8A8D');
            const hr = getHomeroomTeacher(adminData, cls);
            const subCount = (cls.subjects || []).length;
            const linkCount = (cls.subjects || []).reduce((s, sub) => s + (sub.buttons || []).length, 0);
            const assignedCount = (adminData?.teachers || []).filter((t) => (t.classIds || []).includes(cls.id)).length;

            return (
              <div
                key={cls.id}
                style={{ borderLeftColor: color, borderLeftWidth: '4px' }}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCECE8] bg-white p-4 shadow-corporate sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: colorSoft(color, 0.14), color }}
                  >
                    <DynamicIcon value={cls.icon} className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-extrabold text-[#0B3B45]">{cls.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {hr?.name || cls.teacher || 'Wali kelas belum dipilih'} • {cls.academicYear || 'Tahun ajaran belum diisi'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone="primary">{subCount} mapel</Badge>
                      <Badge tone="cyan">{linkCount} tautan</Badge>
                      <Badge tone="neutral" className="font-mono">
                        #/class/{cls.slug || slugify(cls.name, '') || cls.id}
                      </Badge>
                      {isSuperAdmin && <Badge tone="neutral">{assignedCount} guru mengakses</Badge>}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {isSuperAdmin && (
                    <div className="mr-1 flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="xs"
                        icon={ArrowUp}
                        disabled={idx === 0}
                        onClick={() => handleMove(cls.id, -1)}
                        title="Naikkan urutan"
                      />
                      <Button
                        variant="outline"
                        size="xs"
                        icon={ArrowDown}
                        disabled={idx === filtered.length - 1}
                        onClick={() => handleMove(cls.id, 1)}
                        title="Turunkan urutan"
                      />
                    </div>
                  )}
                  <Button
                    variant="secondary"
                    size="xs"
                    icon={BookOpen}
                    onClick={() => onSelectClassAndGo(cls.id, 'subjects')}
                  >
                    Mapel
                  </Button>
                  <Button variant="outline" size="xs" icon={Eye} onClick={() => setPreviewClass(cls)}>
                    Pratinjau
                  </Button>
                  <Button variant="outline" size="xs" icon={Copy} onClick={() => handleCopyClassLink(cls)}>
                    Salin Link
                  </Button>
                  <Button variant="ghost" size="xs" icon={Pencil} onClick={() => openForm(cls)}>
                    Edit
                  </Button>
                  {isSuperAdmin && (
                    <>
                      <Button variant="ghost" size="xs" icon={CopyPlus} onClick={() => handleDuplicate(cls)}>
                        Gandakan
                      </Button>
                      <Button variant="danger-soft" size="xs" icon={Trash2} onClick={() => handleDelete(cls)} />
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah/Edit Kelas */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Kelas' : 'Tambah Kelas Baru'}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="classForm">
              Simpan Kelas
            </Button>
          </>
        }
      >
        <form id="classForm" onSubmit={handleSubmit} className="space-y-4">
          {formError && <div className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{formError}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nama Kelas" required>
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
                placeholder="Contoh: Kelas X-A Unggulan"
                maxLength={50}
                required
              />
            </FormField>
            <FormField label="Tahun Ajaran">
              <Input
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                placeholder="2026/2027"
                maxLength={20}
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField
                label="Slug URL Microsite"
                help={`Tautan: #/class/${trimText(form.slug, 80).toLowerCase() || slugify(form.name, 'kelas')}`}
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
                  placeholder="contoh: pjok atau x-a-unggulan"
                  maxLength={80}
                />
              </FormField>
            </div>
            <IconPickerField label="Ikon Kelas" value={form.icon} onChange={(icon) => setForm({ ...form, icon })} />
            <ColorPickerField label="Warna Aksen" value={form.color} onChange={(color) => setForm({ ...form, color })} />
          </div>
          <FormField label="Pesan Sambutan / Deskripsi">
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              maxLength={300}
              placeholder="Deskripsi singkat microsite kelas..."
            />
          </FormField>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewClass)}
        onClose={() => setPreviewClass(null)}
        title={`Pratinjau: ${previewClass?.name || ''}`}
        size="xl"
      >
        {previewClass && (
          <iframe
            title="Pratinjau Kelas"
            src={`#/class/${encodeURIComponent(previewClass.slug || slugify(previewClass.name, '') || previewClass.id)}`}
            className="h-[70vh] w-full rounded-xl border border-slate-200 bg-white"
          />
        )}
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
