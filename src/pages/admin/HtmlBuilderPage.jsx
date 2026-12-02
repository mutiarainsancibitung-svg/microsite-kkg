import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Code2, Copy, ExternalLink, Plus, RefreshCw, Save, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { apiService, formatBytes, getAccessibleClasses } from '../../services/apiService';
import { slugify } from '../../services/validation';
import { DEFAULT_HTML_TEMPLATE, LIMITS } from '../../config/constants';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { FormField, Input, Select } from '../../components/ui/FormControls';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { HtmlStudioEditor } from '../../components/viewer/HtmlStudioEditor';
import { FadeIn } from '../../components/ui/MotionPrimitives';

export function HtmlBuilderPage() {
  const { session, isSuperAdmin } = useAuth();
  const { adminData } = useAppData();
  const { toast } = useToast();

  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currentId, setCurrentId] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const classes = useMemo(() => getAccessibleClasses(adminData, session), [adminData, session]);

  const [form, setForm] = useState({
    title: '',
    classId: '',
    subjectId: '',
    contentType: 'module',
    slug: '',
    html: DEFAULT_HTML_TEMPLATE,
    status: 'draft'
  });

  const selectedClassObj = classes.find((c) => c.id === form.classId) || null;
  const subjects = selectedClassObj?.subjects || [];

  const loadPages = useCallback(async () => {
    if (!session?.token) return;
    setLoading(true);
    try {
      const res = await apiService.sitePageList(session.token);
      setPages(res?.pages || []);
    } catch (err) {
      toast(err.message || 'Gagal memuat daftar konten HTML.', 'danger');
    } finally {
      setLoading(false);
    }
  }, [session?.token, toast]);

  useEffect(() => {
    loadPages();
  }, [loadPages]);

  const resetEditor = () => {
    setCurrentId('');
    setSlugTouched(false);
    const defaultClassId = isSuperAdmin ? '' : classes[0]?.id || '';
    setForm({
      title: '',
      classId: defaultClassId,
      subjectId: '',
      contentType: isSuperAdmin && !defaultClassId ? 'website' : 'module',
      slug: '',
      html: DEFAULT_HTML_TEMPLATE,
      status: 'draft'
    });
  };

  const openPage = async (id) => {
    setLoading(true);
    try {
      const res = await apiService.sitePageGet(session.token, id);
      const p = res.page;
      setCurrentId(p.id);
      setSlugTouched(true);
      setForm({
        title: p.title || '',
        classId: p.classId || '',
        subjectId: p.subjectId || '',
        contentType: p.contentType || 'module',
        slug: p.slug || '',
        html: p.html || '',
        status: p.status || 'draft'
      });
    } catch (err) {
      toast(err.message || 'Gagal membuka halaman HTML.', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (targetStatus) => {
    const title = form.title.trim();
    const slug = slugify(form.slug || title);
    const bytes = new Blob([form.html || '']).size;
    if (!title) {
      toast('Nama konten wajib diisi.', 'warning');
      return;
    }
    if (!isSuperAdmin && !form.classId) {
      toast('Pilih kelas tujuan terlebih dahulu.', 'warning');
      return;
    }
    if (!form.html.trim()) {
      toast('Kode HTML tidak boleh kosong.', 'warning');
      return;
    }
    if (bytes > LIMITS.MAX_HTML_BYTES) {
      toast('Ukuran kode HTML melebihi batas 1 MB.', 'danger');
      return;
    }

    setSaving(true);
    try {
      const res = await apiService.sitePageSave(session.token, {
        id: currentId,
        title,
        slug,
        html: form.html,
        status: targetStatus,
        classId: form.classId,
        subjectId: form.subjectId,
        contentType: form.contentType
      });
      const saved = res.page;
      setCurrentId(saved.id);
      setForm((prev) => ({ ...prev, slug: saved.slug, status: saved.status }));
      setPages((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
      toast(
        targetStatus === 'published'
          ? 'Konten HTML dipublikasikan dan tersimpan di Google Drive.'
          : 'Draft berhasil disimpan ke Google Drive.',
        'success'
      );
    } catch (err) {
      toast(err.message || 'Gagal menyimpan konten HTML.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!currentId) return;
    try {
      await apiService.sitePageDelete(session.token, currentId);
      setPages((prev) => prev.filter((p) => p.id !== currentId));
      resetEditor();
      setConfirmOpen(false);
      toast('Konten HTML berhasil dihapus.', 'success');
    } catch (err) {
      toast(err.message || 'Gagal menghapus konten.', 'danger');
    }
  };

  const publicUrl = form.status === 'published' && form.slug
    ? `${window.location.origin}${window.location.pathname}#/site/${encodeURIComponent(form.slug)}`
    : '';

  return (
    <FadeIn className="space-y-6">
      <PageHeader
        kicker="Google Drive HTML Studio"
        title="Sematkan Code HTML"
        description="Buat modul pembelajaran interaktif, simulasi lab, media, atau halaman website HTML tersimpan aman di Google Drive."
        actions={
          <Button size="sm" icon={Plus} onClick={resetEditor}>
            Konten HTML Baru
          </Button>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[290px_1fr]">
        {/* Daftar Halaman HTML */}
        <Card>
          <CardHeader
            title="Konten Saya"
            action={
              <Button variant="ghost" size="xs" icon={RefreshCw} loading={loading} onClick={loadPages} />
            }
          />
          <CardBody className="max-h-[620px] space-y-2 overflow-y-auto p-3">
            {pages.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">Belum ada konten HTML.</p>
            ) : (
              pages.map((p) => {
                const cls = (adminData?.classes || []).find((c) => c.id === p.classId);
                const active = p.id === currentId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => openPage(p.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-all ${
                      active
                        ? 'border-[#0E8A8D] bg-[#EFFAF5] ring-2 ring-[#0E8A8D]/20'
                        : 'border-[#DCECE8] bg-white hover:border-[#24B48C] hover:bg-[#F5FAF8]'
                    }`}
                  >
                    <p className="truncate text-xs font-extrabold text-[#0B3B45]">{p.title}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {cls ? cls.name : 'Website Umum'} • {p.contentType}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <Badge tone={p.status === 'published' ? 'success' : 'warning'}>
                        {p.status === 'published' ? 'Published' : 'Draft'}
                      </Badge>
                      <span className="font-mono text-[10px] text-slate-400">{formatBytes(p.htmlBytes)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </CardBody>
        </Card>

        {/* Editor Workspace */}
        <Card>
          <CardHeader
            title={currentId ? 'Edit Konten HTML' : 'Buat Konten HTML Baru'}
            subtitle="Kode berjalan dalam iframe sandbox terisolasi."
            action={
              <Badge tone={form.status === 'published' ? 'success' : 'warning'}>
                {form.status === 'published' ? 'Dipublikasikan' : 'Draft'}
              </Badge>
            }
          />
          <CardBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <FormField label="Nama Konten" className="xl:col-span-2" required>
                <Input
                  value={form.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      title,
                      slug: !slugTouched ? slugify(title) : prev.slug
                    }));
                  }}
                  placeholder="Contoh: Simulasi Hukum Ohm"
                />
              </FormField>

              <FormField label="Kelas Tujuan">
                <Select
                  value={form.classId}
                  onChange={(e) => setForm({ ...form, classId: e.target.value, subjectId: '' })}
                >
                  {isSuperAdmin && <option value="">Website Umum</option>}
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Mata Pelajaran">
                <Select
                  value={form.subjectId}
                  disabled={!form.classId || subjects.length === 0}
                  onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                >
                  <option value="">Materi Umum Kelas</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Jenis Konten">
                <Select
                  value={form.contentType}
                  onChange={(e) => setForm({ ...form, contentType: e.target.value })}
                >
                  <option value="module">Modul Pembelajaran</option>
                  <option value="media">Media Pembelajaran</option>
                  <option value="other">Lainnya</option>
                  {isSuperAdmin && <option value="website">Website Umum</option>}
                </Select>
              </FormField>
            </div>

            <FormField label="Alamat Slug Halaman" help="Huruf kecil, angka, dan tanda hubung (-).">
              <Input
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm({ ...form, slug: e.target.value });
                }}
                placeholder="simulasi-hukum-ohm"
              />
            </FormField>

            <HtmlStudioEditor
              html={form.html}
              onChange={(html) => setForm((prev) => ({ ...prev, html }))}
              onFileLoaded={(filename) => {
                if (!form.title.trim()) {
                  const inferred = filename.replace(/\.(html|htm)$/i, '').replace(/[-_]+/g, ' ');
                  setForm((prev) => ({
                    ...prev,
                    title: inferred,
                    slug: !slugTouched ? slugify(inferred) : prev.slug
                  }));
                }
              }}
            />

            {publicUrl && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <Input value={publicUrl} readOnly className="h-9 flex-1 bg-white font-mono text-xs" />
                <Button
                  variant="secondary"
                  size="xs"
                  icon={Copy}
                  onClick={async () => {
                    await navigator.clipboard.writeText(publicUrl);
                    toast('Link publik halaman disalin.', 'success');
                  }}
                >
                  Salin Link
                </Button>
                <a href={`#/site/${encodeURIComponent(form.slug)}`} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="xs" icon={ExternalLink}>
                    Buka
                  </Button>
                </a>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={Save} loading={saving} onClick={() => handleSave('draft')}>
                  Simpan Draft
                </Button>
                <Button icon={Send} loading={saving} onClick={() => handleSave('published')}>
                  Publikasikan
                </Button>
              </div>
              {currentId && (
                <Button variant="danger-soft" icon={Trash2} onClick={() => setConfirmOpen(true)}>
                  Hapus Konten
                </Button>
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Hapus Konten HTML?"
        message="Konten akan dihapus dari Google Drive dan tautan publiknya tidak dapat dibuka lagi."
        confirmText="Ya, Hapus Permanen"
      />
    </FadeIn>
  );
}
