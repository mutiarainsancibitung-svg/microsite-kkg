import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  CopyPlus,
  ExternalLink,
  FolderKanban,
  GripVertical,
  Link2,
  Pencil,
  Plus,
  Power,
  Trash2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { apiService, clone, getAccessibleClasses, nowIso, uid } from '../../services/apiService';
import { colorSoft, normalizeHexColor } from '../../services/colorUtils';
import { isValidSlug, normalizeUrl, slugify, trimText, validateButton } from '../../services/validation';
import { BUTTON_ICON_PRESETS, CORPORATE_PALETTE } from '../../config/palette';
import { DEFAULT_HTML_TEMPLATE, LIMITS } from '../../config/constants';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Checkbox, FormField, Input, Select } from '../../components/ui/FormControls';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconPickerField } from '../../components/pickers/IconPickerModal';
import { ColorPickerField } from '../../components/pickers/ColorPickerModal';
import { HtmlStudioEditor } from '../../components/viewer/HtmlStudioEditor';
import { FadeIn } from '../../components/ui/MotionPrimitives';

export function ButtonsPage({ selectedClassId, selectedSubjectId, onSelectClass, onSelectSubject, triggerNewButtonRef }) {
  const { session } = useAuth();
  const { adminData, saveAdminData, reloadAdmin, reloadPublic } = useAppData();
  const { toast } = useToast();

  const [dragId, setDragId] = useState('');
  const [dropTargetId, setDropTargetId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [savingBtn, setSavingBtn] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmState, setConfirmState] = useState({ open: false });

  const [form, setForm] = useState({
    nodeType: 'content',
    parentId: '',
    name: '',
    slug: '',
    siteSlug: '',
    contentMode: 'link',
    url: '',
    html: DEFAULT_HTML_TEMPLATE,
    icon: 'lucide:Link2',
    color: '#0E8A8D',
    isActive: true,
    openNewTab: true
  });
  const [slugTouched, setSlugTouched] = useState(false);
  const [siteSlugTouched, setSiteSlugTouched] = useState(false);

  const classes = useMemo(() => getAccessibleClasses(adminData, session), [adminData, session]);
  const currentClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;
  const subjects = useMemo(
    () => [...(currentClass?.subjects || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0)),
    [currentClass]
  );
  const currentSubject = subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;

  const siblingsOf = (parentId) =>
    [...(currentSubject?.buttons || [])]
      .filter((b) => (b.parentId || '') === (parentId || ''))
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  const descendantIdsOf = (rootId) => {
    const found = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      (currentSubject?.buttons || []).forEach((item) => {
        if (item.parentId === rootId || found.has(item.parentId)) {
          if (!found.has(item.id)) {
            found.add(item.id);
            changed = true;
          }
        }
      });
    }
    return found;
  };

  const openForm = async (button = null, presetParentId = '') => {
    if (!currentClass || !currentSubject) {
      toast('Pilih kelas dan mata pelajaran terlebih dahulu.', 'warning');
      return;
    }
    setEditing(button);
    setFormError('');
    const len = (currentSubject.buttons || []).length;
    const isHome = button ? button.nodeType === 'home' : false;
    setForm({
      nodeType: button ? button.nodeType : 'content',
      parentId: button ? button.parentId || '' : presetParentId || '',
      name: button?.name || '',
      slug: button?.slug || '',
      siteSlug: button?.siteSlug || '',
      contentMode: button?.contentMode || 'link',
      url: button?.url || '',
      html: button?.contentMode === 'html' ? 'Memuat kode HTML...' : DEFAULT_HTML_TEMPLATE,
      icon: button?.icon || (isHome ? 'lucide:FolderKanban' : BUTTON_ICON_PRESETS[len % BUTTON_ICON_PRESETS.length]),
      color: normalizeHexColor(button?.color || currentSubject.color, CORPORATE_PALETTE[(len + 1) % CORPORATE_PALETTE.length]),
      isActive: button ? button.isActive !== false : true,
      openNewTab: button ? button.openNewTab !== false : true
    });
    setSlugTouched(Boolean(button?.slug));
    setSiteSlugTouched(Boolean(button?.siteSlug));
    setModalOpen(true);

    if (button && button.contentMode === 'html' && button.sitePageId) {
      try {
        const res = await apiService.sitePageGet(session.token, button.sitePageId);
        setForm((prev) => ({
          ...prev,
          html: res?.page?.html || DEFAULT_HTML_TEMPLATE
        }));
      } catch (err) {
        setFormError(err.message || 'Gagal memuat kode HTML dari server.');
      }
    }
  };

  React.useEffect(() => {
    if (triggerNewButtonRef) triggerNewButtonRef.current = () => openForm(null, '');
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentClass || !currentSubject) return;
    const name = trimText(form.name, 120);
    const nodeType = form.nodeType;
    const contentMode = form.contentMode === 'html' ? 'html' : 'link';
    const rawHomeSlug = trimText(form.slug, 80).toLowerCase();
    const slug = rawHomeSlug || slugify(name, 'rumah');
    const rawSiteSlug = trimText(form.siteSlug, 80).toLowerCase();
    const htmlSlug = rawSiteSlug || slugify(name, 'halaman');
    const errs = [];

    if (!name) errs.push('Nama tombol wajib diisi.');
    if (nodeType === 'home') {
      if (!isValidSlug(slug)) errs.push('Slug Rumah hanya boleh berisi huruf kecil, angka, dan tanda hubung.');
      const clash = (adminData?.classes || []).some((c) =>
        (c.subjects || []).some((s) =>
          (s.buttons || []).some(
            (b) => b.id !== editing?.id && b.nodeType === 'home' && String(b.slug || '').toLowerCase() === slug
          )
        )
      );
      if (clash) errs.push('Slug Rumah sudah digunakan. Gunakan slug lain.');
    } else if (contentMode === 'link') {
      errs.push(...validateButton({ name, url: normalizeUrl(form.url) }));
    } else {
      if (!isValidSlug(htmlSlug)) errs.push('Slug Halaman HTML hanya boleh berisi huruf kecil, angka, dan tanda hubung.');
      const siteClash =
        (adminData?.pages || []).some((p) => {
          const pSlug = String(p.slug || '').toLowerCase();
          if (pSlug !== htmlSlug) return false;
          if (
            editing &&
            (p.buttonId === editing.id ||
              p.id === editing.id ||
              pSlug === String(editing.siteSlug || '').toLowerCase())
          ) {
            return false;
          }
          return true;
        }) ||
        (adminData?.classes || []).some((c) =>
          (c.subjects || []).some((s) =>
            (s.buttons || []).some(
              (b) =>
                b.id !== editing?.id &&
                b.contentMode === 'html' &&
                String(b.siteSlug || '').toLowerCase() === htmlSlug
            )
          )
        );
      if (siteClash) errs.push('Slug Halaman HTML sudah digunakan. Gunakan slug lain.');
      if (!form.html.trim() || form.html === 'Memuat kode HTML...') errs.push('Kode HTML wajib diisi.');
      if (new Blob([form.html]).size > LIMITS.MAX_HTML_BYTES) errs.push('Kode HTML maksimal 1 MB.');
    }

    if (errs.length) {
      setFormError([...new Set(errs)].join(' '));
      return;
    }

    const buttonId = editing?.id || uid(nodeType === 'home' ? 'home' : 'btn');
    const payload = {
      id: buttonId,
      name,
      url: nodeType === 'content' && contentMode === 'link' ? normalizeUrl(form.url) : '',
      icon: form.icon || (nodeType === 'home' ? 'lucide:FolderKanban' : 'lucide:Link2'),
      color: normalizeHexColor(form.color, currentSubject.color || '#0E8A8D'),
      isActive: form.isActive,
      openNewTab: form.openNewTab,
      parentId: form.parentId || '',
      nodeType,
      contentMode: nodeType === 'content' ? contentMode : 'link',
      slug: nodeType === 'home' ? slug : '',
      siteSlug: nodeType === 'content' && contentMode === 'html' ? htmlSlug : ''
    };

    setSavingBtn(true);
    try {
      await apiService.buttonSave(
        session.token,
        currentClass.id,
        currentSubject.id,
        payload,
        nodeType === 'content' && contentMode === 'html' ? form.html : ''
      );
      await Promise.all([reloadAdmin(), reloadPublic()]);
      setModalOpen(false);
      toast(nodeType === 'home' ? 'Rumah berhasil disimpan.' : 'Isi Konten berhasil disimpan.', 'success');
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan tombol.');
    } finally {
      setSavingBtn(false);
    }
  };

  const handleMove = async (button, dir) => {
    const next = clone(adminData);
    const cls = next.classes.find((c) => c.id === currentClass.id);
    const sub = cls?.subjects?.find((s) => s.id === currentSubject.id);
    const sibs = [...(sub?.buttons || [])]
      .filter((b) => (b.parentId || '') === (button.parentId || ''))
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    const idx = sibs.findIndex((b) => b.id === button.id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sibs.length) return;
    [sibs[idx].order, sibs[targetIdx].order] = [sibs[targetIdx].order, sibs[idx].order];
    cls.updatedAt = nowIso();
    await saveAdminData(next, 'Urutan tombol diperbarui.');
  };

  const handleDropReorder = async (sourceId, targetButton) => {
    if (!sourceId || sourceId === targetButton.id) return;
    const source = (currentSubject?.buttons || []).find((b) => b.id === sourceId);
    if (!source) return;
    if ((source.parentId || '') !== (targetButton.parentId || '')) {
      toast('Drag & drop hanya berlaku pada tingkat induk yang sama.', 'warning');
      return;
    }
    const next = clone(adminData);
    const cls = next.classes.find((c) => c.id === currentClass.id);
    const sub = cls?.subjects?.find((s) => s.id === currentSubject.id);
    const sibs = [...sub.buttons]
      .filter((b) => (b.parentId || '') === (source.parentId || '') && b.id !== sourceId)
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    const draggedObj = sub.buttons.find((b) => b.id === sourceId);
    const targetIdx = sibs.findIndex((b) => b.id === targetButton.id);
    sibs.splice(Math.max(0, targetIdx), 0, draggedObj);
    sibs.forEach((b, i) => { b.order = i + 1; });
    cls.updatedAt = nowIso();
    await saveAdminData(next, 'Urutan tombol diubah via drag & drop.');
  };

  const handleToggle = async (button) => {
    const next = clone(adminData);
    const cls = next.classes.find((c) => c.id === currentClass.id);
    const sub = cls?.subjects?.find((s) => s.id === currentSubject.id);
    const target = sub?.buttons?.find((b) => b.id === button.id);
    if (!target) return;
    target.isActive = !target.isActive;
    cls.updatedAt = nowIso();
    await saveAdminData(next, target.isActive ? 'Tombol diaktifkan.' : 'Tombol dinonaktifkan.');
  };

  const handleDuplicate = async (button) => {
    const next = clone(adminData);
    const cls = next.classes.find((c) => c.id === currentClass.id);
    const sub = cls?.subjects?.find((s) => s.id === currentSubject.id);
    const copy = clone(button);
    copy.id = uid('btn');
    copy.name = `${button.name} — Salinan`;
    copy.order = siblingsOf(button.parentId).length + 1;
    copy.clickCount = 0;
    sub.buttons.push(copy);
    cls.updatedAt = nowIso();
    await saveAdminData(next, 'Tombol berhasil digandakan.');
  };

  const handleDelete = (button) => {
    const childCount = siblingsOf(button.id).length;
    setConfirmState({
      open: true,
      title: button.nodeType === 'home' ? 'Hapus Rumah?' : 'Hapus Isi Konten?',
      message: `${button.name} akan dipindahkan ke Tempat Sampah.${
        childCount ? ` ${childCount} tombol turunannya akan dinaikkan ke induk sebelumnya.` : ''
      }`,
      confirmText: 'Ya, Hapus',
      onConfirm: async () => {
        await apiService.buttonDelete(session.token, currentClass.id, currentSubject.id, button.id);
        await Promise.all([reloadAdmin(), reloadPublic()]);
        setConfirmState({ open: false });
        toast('Tombol berhasil dipindahkan ke Tempat Sampah.', 'success');
      }
    });
  };

  const availableParentHomes = useMemo(() => {
    if (!currentSubject) return [];
    const excluded = editing ? descendantIdsOf(editing.id) : new Set();
    return (currentSubject.buttons || []).filter(
      (b) => b.nodeType === 'home' && (!editing || (b.id !== editing.id && !excluded.has(b.id)))
    );
  }, [currentSubject, editing]);

  const renderTree = (parentId = '', depth = 0) => {
    const nodes = siblingsOf(parentId);
    if (!nodes.length) return null;

    return (
      <div className={depth > 0 ? 'ml-5 space-y-2 border-l-2 border-[#CBEAE4] pl-4 sm:ml-8' : 'space-y-3'}>
        {nodes.map((btn, idx) => {
          const isHome = btn.nodeType === 'home';
          const isHtml = !isHome && btn.contentMode === 'html';
          const color = normalizeHexColor(btn.color, currentSubject?.color || '#0E8A8D');
          const childCount = siblingsOf(btn.id).length;

          return (
            <div key={btn.id} className="space-y-2">
              <div
                draggable
                onDragStart={(e) => {
                  setDragId(btn.id);
                  e.dataTransfer.setData('text/plain', btn.id);
                }}
                onDragEnd={() => {
                  setDragId('');
                  setDropTargetId('');
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragId && dragId !== btn.id) setDropTargetId(btn.id);
                }}
                onDragLeave={() => setDropTargetId('')}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropTargetId('');
                  handleDropReorder(dragId || e.dataTransfer.getData('text/plain'), btn);
                }}
                style={{ borderLeftColor: color, borderLeftWidth: '4px' }}
                className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-3.5 shadow-corporate transition-all sm:flex-row sm:items-center ${
                  dropTargetId === btn.id ? 'border-[#0E8A8D] ring-2 ring-[#0E8A8D]/20' : 'border-[#DCECE8]'
                } ${dragId === btn.id ? 'opacity-50' : ''}`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className="mt-1 hidden cursor-grab text-slate-400 hover:text-slate-600 sm:block"
                    title="Seret untuk mengubah urutan"
                  >
                    <GripVertical className="h-4 w-4" />
                  </span>
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: colorSoft(color, 0.14), color }}
                  >
                    <DynamicIcon value={btn.icon} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="truncate font-display text-sm font-extrabold text-[#0B3B45]">{btn.name}</h4>
                    <p className="truncate text-xs text-slate-500">
                      {isHome
                        ? `Slug Rumah: ${btn.slug}`
                        : isHtml
                          ? `HTML Interaktif: /site/${btn.siteSlug || 'draft'}`
                          : btn.url}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge tone={btn.isActive ? 'success' : 'danger'}>
                        {btn.isActive ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                      <Badge tone={isHome ? 'primary' : isHtml ? 'violet' : 'cyan'}>
                        {isHome ? 'Rumah' : isHtml ? 'Isi Konten • HTML' : 'Isi Konten • Tautan'}
                      </Badge>
                      {childCount > 0 && <Badge tone="neutral">{childCount} sub-tombol</Badge>}
                      {!isHome && <Badge tone="neutral">{btn.clickCount || 0} klik</Badge>}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Button
                    variant="outline"
                    size="xs"
                    icon={ArrowUp}
                    disabled={idx === 0}
                    onClick={() => handleMove(btn, -1)}
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    icon={ArrowDown}
                    disabled={idx === nodes.length - 1}
                    onClick={() => handleMove(btn, 1)}
                  />
                  {isHome && (
                    <Button
                      variant="secondary"
                      size="xs"
                      icon={Plus}
                      onClick={() => openForm(null, btn.id)}
                    >
                      Subtombol
                    </Button>
                  )}
                  <a
                    href={
                      isHome
                        ? `#/home/${encodeURIComponent(btn.slug)}`
                        : isHtml
                          ? `#/site/${encodeURIComponent(btn.siteSlug)}`
                          : btn.url
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button variant="outline" size="xs" icon={ExternalLink} />
                  </a>
                  <Button
                    variant="ghost"
                    size="xs"
                    icon={Power}
                    onClick={() => handleToggle(btn)}
                    title={btn.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                  />
                  <Button variant="ghost" size="xs" icon={Pencil} onClick={() => openForm(btn)}>
                    Edit
                  </Button>
                  {!isHtml && !isHome && (
                    <Button variant="ghost" size="xs" icon={CopyPlus} onClick={() => handleDuplicate(btn)} />
                  )}
                  <Button variant="danger-soft" size="xs" icon={Trash2} onClick={() => handleDelete(btn)} />
                </div>
              </div>

              {renderTree(btn.id, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        kicker="Hierarki Pembelajaran"
        title="Tombol Pelajaran (Rumah & Isi Konten)"
        description="Buat struktur Rumah bertingkat untuk kategori materi serta Isi Konten berupa tautan URL atau sematan kode HTML."
        actions={
          <Button size="sm" icon={Plus} disabled={!currentSubject} onClick={() => openForm(null, '')}>
            Tambahkan Tombol
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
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
        <Select
          value={currentSubject?.id || ''}
          onChange={(e) => onSelectSubject(e.target.value)}
          disabled={subjects.length === 0}
          aria-label="Pilih mata pelajaran"
        >
          {subjects.length === 0 ? (
            <option value="">Belum ada mata pelajaran</option>
          ) : (
            subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))
          )}
        </Select>
      </div>

      {!currentSubject || !(currentSubject.buttons || []).length ? (
        <EmptyState
          icon={FolderKanban}
          title="Belum ada tombol pelajaran"
          description="Klik Tambahkan Tombol untuk membuat Rumah kategori atau Isi Konten pembelajaran."
        />
      ) : (
        renderTree('', 0)
      )}

      {/* Modal Tambah/Edit Tombol */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Tombol Pelajaran' : 'Tambahkan Tombol Pelajaran'}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="btnForm" loading={savingBtn}>
              {form.nodeType === 'home' ? 'Simpan Rumah' : 'Simpan Isi Konten'}
            </Button>
          </>
        }
      >
        <form id="btnForm" onSubmit={handleSubmit} className="space-y-4">
          {formError && <div className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{formError}</div>}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Jenis Tombol" required>
              <Select
                value={form.nodeType}
                onChange={(e) => {
                  const nt = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    nodeType: nt,
                    icon: nt === 'home' ? 'lucide:FolderKanban' : 'lucide:Link2',
                    slug: nt === 'home' && !prev.slug && !slugTouched && prev.name ? slugify(prev.name, '') : prev.slug,
                    siteSlug:
                      nt === 'content' && prev.contentMode === 'html' && !prev.siteSlug && !siteSlugTouched && prev.name
                        ? slugify(prev.name, '')
                        : prev.siteSlug
                  }));
                }}
              >
                <option value="content">Isi Konten — Tautan atau HTML</option>
                <option value="home">Rumah — Halaman Induk / Kategori</option>
              </Select>
            </FormField>

            <FormField label="Rumah Induk (Opsional)">
              <Select
                value={form.parentId}
                onChange={(e) => setForm({ ...form, parentId: e.target.value })}
              >
                <option value="">Tanpa induk — Tampil di halaman Mapel</option>
                {availableParentHomes.map((h) => (
                  <option key={h.id} value={h.id}>
                    Rumah: {h.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <FormField label="Nama Tombol" required>
            <Input
              value={form.name}
              onChange={(e) => {
                const name = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  name,
                  slug: prev.nodeType === 'home' && !editing && !slugTouched ? slugify(name, '') : prev.slug,
                  siteSlug:
                    prev.nodeType === 'content' && prev.contentMode === 'html' && !editing && !siteSlugTouched
                      ? slugify(name, '')
                      : prev.siteSlug
                }));
              }}
              placeholder="Contoh: E-Modul Bab 1 atau Kuis Interaktif"
              maxLength={120}
              required
            />
          </FormField>

          {form.nodeType === 'home' ? (
            <FormField
              label="Alamat Slug Rumah"
              help={`Tautan: #/home/${trimText(form.slug, 80).toLowerCase() || slugify(form.name, 'rumah')}`}
              required
            >
              <Input
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm((prev) => ({ ...prev, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') }));
                }}
                placeholder="contoh: modul-bab-1"
                maxLength={80}
              />
            </FormField>
          ) : (
            <>
              <FormField label="Mode Isi Konten" required>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F5FAF8] p-1">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, contentMode: 'link' })}
                    className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all ${
                      form.contentMode === 'link' ? 'bg-white text-[#0B5E61] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Tambahkan Tautan URL
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        contentMode: 'html',
                        siteSlug:
                          prev.siteSlug || (!editing && !siteSlugTouched && prev.name ? slugify(prev.name, '') : '')
                      }))
                    }
                    className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all ${
                      form.contentMode === 'html' ? 'bg-white text-[#0B5E61] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    Sematkan Code HTML
                  </button>
                </div>
              </FormField>

              {form.contentMode === 'link' ? (
                <FormField label="Alamat URL Tautan" help="Otomatis menambahkan https:// bila belum ditulis." required>
                  <Input
                    value={form.url}
                    onChange={(e) => setForm({ ...form, url: e.target.value })}
                    placeholder="https://drive.google.com/..."
                  />
                </FormField>
              ) : (
                <div className="space-y-4">
                  <FormField
                    label="Alamat Slug Halaman HTML"
                    help={`Tautan: #/site/${trimText(form.siteSlug, 80).toLowerCase() || slugify(form.name, 'halaman')}`}
                  >
                    <Input
                      value={form.siteSlug}
                      onChange={(e) => {
                        setSiteSlugTouched(true);
                        setForm((prev) => ({
                          ...prev,
                          siteSlug: e.target.value.toLowerCase().replace(/\s+/g, '-')
                        }));
                      }}
                      placeholder="contoh: modul-bab-1 atau kuis-pjok"
                      maxLength={80}
                    />
                  </FormField>
                  <HtmlStudioEditor
                    compactHeight
                    html={form.html}
                    onChange={(html) => setForm((prev) => ({ ...prev, html }))}
                  />
                </div>
              )}
            </>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <IconPickerField label="Ikon Tombol" value={form.icon} onChange={(icon) => setForm({ ...form, icon })} />
            <ColorPickerField label="Warna Tombol" value={form.color} onChange={(color) => setForm({ ...form, color })} />
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <Checkbox
              label="Aktif dan tampil ke siswa"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            {form.nodeType === 'content' && form.contentMode === 'link' && (
              <Checkbox
                label="Buka tautan di tab baru"
                checked={form.openNewTab}
                onChange={(e) => setForm({ ...form, openNewTab: e.target.checked })}
              />
            )}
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
