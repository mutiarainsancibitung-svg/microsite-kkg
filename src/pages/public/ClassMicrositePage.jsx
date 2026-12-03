import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  FolderKanban,
  Layers,
  Link2,
  Loader2,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { apiService } from '../../services/apiService';
import { colorGradient, colorSoft, normalizeHexColor } from '../../services/colorUtils';
import { isValidUrl, slugify } from '../../services/validation';
import { PublicLayout } from '../../layouts/PublicLayout';
import { Button } from '../../components/ui/Button';
import { SearchInput } from '../../components/ui/FormControls';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { EmptyState } from '../../components/ui/EmptyState';
import { Breadcrumbs } from '../../components/ui/PageHeader';
import { ResourceViewerModal } from '../../components/viewer/ResourceViewerModal';

function typeLabel(type) {
  if (type === 'module') return 'Modul Pembelajaran';
  if (type === 'media') return 'Media Pembelajaran';
  if (type === 'other') return 'Konten Interaktif';
  return 'Website Umum';
}

export function ClassMicrositePage() {
  const { classId: paramClassId, subjectSlug: paramSubjectSlug, homeSlug: paramHomeSlug } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { publicData, loadingPublic } = useAppData();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState('curriculum');
  const [openSubjects, setOpenSubjects] = useState({});
  const [classPages, setClassPages] = useState([]);
  const [viewerPage, setViewerPage] = useState(null);

  const homeSlug = paramHomeSlug || searchParams.get('home_slug') || '';
  const classId = paramClassId || searchParams.get('id') || '';
  const subjectSlug = paramSubjectSlug || searchParams.get('subject') || '';

  const context = useMemo(() => {
    const classes = publicData?.classes || [];
    const matchBySlugOrId = (list, rawIdentifier, extraTextFn) => {
      const raw = String(rawIdentifier || '').trim();
      if (!raw) return null;
      const lower = raw.toLowerCase();
      const normalized = slugify(raw, '');
      return (
        list.find((item) => item.slug === raw || item.id === raw) ||
        list.find(
          (item) =>
            String(item.slug || '').toLowerCase() === lower ||
            String(item.id || '').toLowerCase() === lower
        ) ||
        (normalized
          ? list.find(
              (item) =>
                slugify(item.slug || '', '') === normalized ||
                (extraTextFn ? slugify(extraTextFn(item), '') === normalized : false)
            )
          : null) ||
        null
      );
    };

    if (homeSlug) {
      const normalizedHome = slugify(homeSlug, '');
      for (const cls of classes) {
        for (const sub of cls.subjects || []) {
          const activeHomes = (sub.buttons || []).filter((b) => b.nodeType === 'home' && b.isActive);
          const home =
            activeHomes.find((b) => b.slug === homeSlug) ||
            activeHomes.find(
              (b) =>
                String(b.slug || '').toLowerCase() === homeSlug.toLowerCase() ||
                (normalizedHome && slugify(b.slug || '', '') === normalizedHome)
            );
          if (home) return { classItem: cls, subject: sub, home, matchedSubject: sub };
        }
      }
      return { classItem: null, subject: null, home: null, matchedSubject: null };
    }

    const foundClass = matchBySlugOrId(classes, classId, (cls) => cls.name);
    const matchedSubject =
      foundClass && subjectSlug
        ? matchBySlugOrId(foundClass.subjects || [], subjectSlug, (sub) => sub.name)
        : null;
    return { classItem: foundClass, subject: null, home: null, matchedSubject };
  }, [publicData, classId, subjectSlug, homeSlug]);

  const { classItem, subject: activeSubject, home: activeHome, matchedSubject } = context;
  const canonicalClassSlug = classItem ? classItem.slug || slugify(classItem.name, '') || classItem.id : '';
  const canonicalSubjectSlug = matchedSubject
    ? matchedSubject.slug || slugify(matchedSubject.name, '') || matchedSubject.id
    : '';
  const classBasePath = canonicalClassSlug ? `/class/${encodeURIComponent(canonicalClassSlug)}` : '/';

  useEffect(() => {
    if (!classItem?.id) {
      setClassPages([]);
      return;
    }
    let alive = true;
    apiService
      .getPublishedClassPages(classItem.id)
      .then((res) => {
        if (!alive) return;
        const attachedSlugs = new Set();
        (classItem.subjects || []).forEach((s) =>
          (s.buttons || []).forEach((b) => {
            if (b.siteSlug) attachedSlugs.add(b.siteSlug);
          })
        );
        const list = (res?.pages || []).filter((p) => !attachedSlugs.has(p.slug));
        setClassPages(list);
      })
      .catch(() => {
        if (alive) setClassPages([]);
      });
    return () => {
      alive = false;
    };
  }, [classItem]);

  useEffect(() => {
    if (homeSlug && activeHome?.slug && homeSlug !== activeHome.slug) {
      navigate(`/home/${encodeURIComponent(activeHome.slug)}`, { replace: true });
      return;
    }
    if (!classItem || homeSlug || !canonicalClassSlug) return;
    const expectedPath = canonicalSubjectSlug
      ? `/class/${encodeURIComponent(canonicalClassSlug)}/${encodeURIComponent(canonicalSubjectSlug)}`
      : `/class/${encodeURIComponent(canonicalClassSlug)}`;
    const needsClassRedirect = paramClassId && paramClassId !== canonicalClassSlug;
    const needsSubjectRedirect =
      Boolean(canonicalSubjectSlug) && paramSubjectSlug !== canonicalSubjectSlug;
    const isQueryOnly = !paramClassId && Boolean(searchParams.get('id'));
    if (needsClassRedirect || needsSubjectRedirect || isQueryOnly) {
      navigate(expectedPath, { replace: true });
    }
  }, [
    homeSlug,
    activeHome,
    classItem,
    canonicalClassSlug,
    canonicalSubjectSlug,
    paramClassId,
    paramSubjectSlug,
    searchParams,
    navigate
  ]);

  useEffect(() => {
    // Buka mapel sesuai URL slug atau mapel pertama secara default
    if (!classItem?.subjects?.length) return;
    if (matchedSubject) {
      setOpenSubjects((prev) => (prev[matchedSubject.id] ? prev : { ...prev, [matchedSubject.id]: true }));
      return;
    }
    setOpenSubjects((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      const first = [...classItem.subjects].sort((a, b) => Number(a.order || 0) - Number(b.order || 0))[0];
      return first ? { [first.id]: true } : prev;
    });
  }, [classItem, matchedSubject]);

  const canonicalUrl = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    if (activeHome?.slug) {
      return `${base}#/home/${encodeURIComponent(activeHome.slug)}`;
    }
    if (canonicalClassSlug && canonicalSubjectSlug) {
      return `${base}#/class/${encodeURIComponent(canonicalClassSlug)}/${encodeURIComponent(canonicalSubjectSlug)}`;
    }
    if (canonicalClassSlug) {
      return `${base}#/class/${encodeURIComponent(canonicalClassSlug)}`;
    }
    return window.location.href;
  }, [activeHome, canonicalClassSlug, canonicalSubjectSlug]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      toast('Tautan microsite berhasil disalin.', 'success');
    } catch {
      toast('Gagal menyalin tautan.', 'danger');
    }
  };

  const handleCopySubjectUrl = async (sub) => {
    if (!canonicalClassSlug || !sub) return;
    const subSlug = sub.slug || slugify(sub.name, '') || sub.id;
    const url = `${window.location.origin}${window.location.pathname}#/class/${encodeURIComponent(
      canonicalClassSlug
    )}/${encodeURIComponent(subSlug)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast(`Tautan mapel "${sub.name}" berhasil disalin.`, 'success');
    } catch {
      toast('Gagal menyalin tautan.', 'danger');
    }
  };

  const handleTrackClick = (subjectId, buttonId) => {
    if (!classItem?.id) return;
    apiService.trackClick(classItem.id, subjectId, buttonId).catch(() => {});
  };

  const homeBreadcrumbs = useMemo(() => {
    if (!activeHome || !activeSubject || !classItem) return [];
    const chain = [];
    let cursor = activeHome;
    let guard = 0;
    while (cursor && guard++ < 20) {
      chain.unshift(cursor);
      cursor = cursor.parentId
        ? (activeSubject.buttons || []).find((b) => b.id === cursor.parentId && b.nodeType === 'home' && b.isActive)
        : null;
    }
    return [
      { label: 'Beranda', to: '/' },
      { label: classItem.name, to: classBasePath },
      {
        label: activeSubject.name,
        to: `${classBasePath}/${encodeURIComponent(
          activeSubject.slug || slugify(activeSubject.name, '') || activeSubject.id
        )}`
      },
      ...chain.map((node) => ({ label: node.name, to: `/home/${encodeURIComponent(node.slug)}` }))
    ];
  }, [activeHome, activeSubject, classItem, classBasePath]);

  if (!classItem && loadingPublic) {
    return (
      <PublicLayout>
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-center gap-3 px-4 py-24">
          <Loader2 className="h-8 w-8 animate-spin text-[#0E8A8D]" />
          <p className="text-sm font-semibold text-slate-600">Memuat microsite kelas...</p>
        </div>
      </PublicLayout>
    );
  }

  if (!classItem) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-4xl px-4 py-16">
          <EmptyState
            icon={Layers}
            title="Microsite Kelas Tidak Ditemukan"
            description="Kelas atau halaman Rumah yang Anda cari tidak tersedia atau telah dinonaktifkan."
            action={
              <Link to="/">
                <Button icon={ArrowLeft}>Kembali ke Beranda</Button>
              </Link>
            }
          />
        </div>
      </PublicLayout>
    );
  }

  const classColor = normalizeHexColor(classItem.color, '#0E8A8D');
  const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');
  const totalSubjects = (classItem.subjects || []).length;
  const totalActiveLinks = (classItem.subjects || []).reduce(
    (sum, s) => sum + (s.buttons || []).filter((b) => b.isActive).length,
    0
  );

  const getChildren = (subject, parentId) =>
    [...(subject?.buttons || [])]
      .filter((b) => (b.parentId || '') === (parentId || '') && b.isActive)
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  const renderNodeButton = (button, subject, depth = 0) => {
    const isHome = button.nodeType === 'home';
    const isHtml = !isHome && button.contentMode === 'html' && button.siteSlug;
    const linkColor = normalizeHexColor(button.color, subject.color || '#0E8A8D');

    const cardContent = (
      <>
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: colorSoft(linkColor, 0.14), color: linkColor }}
        >
          <DynamicIcon value={button.icon || (isHome ? 'lucide:FolderKanban' : 'lucide:Link2')} className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-[#0B3B45]">{button.name}</p>
          <p className="text-[11px] font-medium text-slate-500">
            {isHome ? 'Folder Rumah Materi' : isHtml ? 'Modul HTML Interaktif' : 'Tautan Sumber Belajar'}
          </p>
        </div>
        <span
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors"
          style={{ backgroundColor: colorSoft(linkColor, 0.1), color: linkColor }}
        >
          {isHome ? 'Buka' : isHtml ? 'Jalankan' : 'Buka'}
          {isHome ? <ChevronRight className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
        </span>
      </>
    );

    let control = null;
    if (isHome) {
      control = (
        <Link
          to={`/home/${encodeURIComponent(button.slug)}`}
          className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-all hover:border-[#0E8A8D] hover:shadow-sm"
        >
          {cardContent}
        </Link>
      );
    } else if (isHtml) {
      control = (
        <button
          type="button"
          onClick={() => {
            handleTrackClick(subject.id, button.id);
            setViewerPage({ title: button.name, slug: button.siteSlug, contentType: 'other' });
          }}
          className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition-all hover:border-[#0E8A8D] hover:shadow-sm"
        >
          {cardContent}
        </button>
      );
    } else if (isValidUrl(button.url)) {
      control = (
        <a
          href={button.url}
          target={button.openNewTab ? '_blank' : undefined}
          rel={button.openNewTab ? 'noopener noreferrer' : undefined}
          onClick={() => handleTrackClick(subject.id, button.id)}
          className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-all hover:border-[#0E8A8D] hover:shadow-sm"
        >
          {cardContent}
        </a>
      );
    }

    if (!control) return null;

    const children = !isHome ? getChildren(subject, button.id) : [];
    return (
      <div key={button.id} className="space-y-2">
        {control}
        {children.length > 0 && (
          <div className="ml-5 space-y-2 border-l-2 border-teal-200 pl-3.5">
            {children.map((child) => renderNodeButton(child, subject, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const homeChildren = activeHome && activeSubject
    ? getChildren(activeSubject, activeHome.id).filter(
        (b) => !normalizedQuery || b.name.toLocaleLowerCase('id-ID').includes(normalizedQuery)
      )
    : [];

  const filteredSubjects = [...(classItem.subjects || [])]
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    .map((subject) => {
      const roots = getChildren(subject, '').filter(
        (b) => !normalizedQuery || b.name.toLocaleLowerCase('id-ID').includes(normalizedQuery)
      );
      const subjectMatch = [subject.name, subject.description].join(' ').toLocaleLowerCase('id-ID').includes(normalizedQuery);
      const subResources = classPages.filter(
        (p) => p.subjectId === subject.id && (!normalizedQuery || p.title.toLocaleLowerCase('id-ID').includes(normalizedQuery))
      );
      if (normalizedQuery && !subjectMatch && !roots.length && !subResources.length) return null;
      return { subject, roots, subResources };
    })
    .filter(Boolean);

  const extraClassPages = classPages.filter((p) => {
    const subIds = new Set((classItem.subjects || []).map((s) => s.id));
    return (!p.subjectId || !subIds.has(p.subjectId)) && (!normalizedQuery || p.title.toLocaleLowerCase('id-ID').includes(normalizedQuery));
  });

  return (
    <PublicLayout>
      {/* Edma Page Header Banner */}
      <section className="relative overflow-hidden bg-edma-banner py-10 text-white lg:py-12">
        <div className="pointer-events-none absolute inset-0 bg-edma-pattern opacity-80" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/85">
            <Link to="/" className="hover:text-white underline-offset-2 hover:underline">
              Beranda
            </Link>
            <span>/</span>
            <span className="text-white font-bold">{classItem.name}</span>
          </div>

          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-4xl">{classItem.name}</h1>
              <p className="mt-2 max-w-2xl text-sm text-white/90">
                {classItem.description || 'Portal mata pelajaran dan sumber belajar digital terstruktur.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold backdrop-blur-sm">
                <UserCheck className="h-3.5 w-3.5" />
                {classItem.teacher || 'Wali kelas belum diisi'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold backdrop-blur-sm">
                <Calendar className="h-3.5 w-3.5" />
                {classItem.academicYear || '2026/2027'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Edma Single Course 2-Column Editorial Layout */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_330px]">
          {/* Main Left Column */}
          <div className="min-w-0 space-y-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder={activeHome ? 'Cari sub-Rumah atau isi konten...' : 'Cari mata pelajaran atau tautan...'}
                className="sm:max-w-md"
              />
              {!activeHome && (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('curriculum')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      activeTab === 'curriculum' ? 'bg-[#0E8A8D] text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Mata Pelajaran ({filteredSubjects.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('resources')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      activeTab === 'resources' ? 'bg-[#0E8A8D] text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Modul Ekstra ({extraClassPages.length})
                  </button>
                </div>
              )}
            </div>

            {activeHome ? (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-corporate">
                  <Breadcrumbs items={homeBreadcrumbs} />
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E9F7F4] text-[#0E8A8D]">
                        <DynamicIcon value={activeHome.icon || 'lucide:FolderKanban'} className="h-6 w-6" />
                      </div>
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-[#0E8A8D]">
                          {activeSubject?.name}
                        </span>
                        <h2 className="font-display text-xl font-extrabold text-[#0B3B45]">{activeHome.name}</h2>
                      </div>
                    </div>
                    <Link
                      to={
                        activeHome.parentId
                          ? `/home/${encodeURIComponent(
                              (activeSubject?.buttons || []).find((b) => b.id === activeHome.parentId)?.slug || ''
                            )}`
                          : classBasePath
                      }
                    >
                      <Button variant="outline" size="sm" icon={ArrowLeft}>
                        Kembali
                      </Button>
                    </Link>
                  </div>
                </div>

                {homeChildren.length === 0 ? (
                  <EmptyState
                    icon={FolderKanban}
                    title="Rumah ini masih kosong"
                    description="Belum ada sub-Rumah atau Isi Konten aktif yang ditambahkan di folder ini."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {homeChildren.map((child) => renderNodeButton(child, activeSubject, 0))}
                  </div>
                )}
              </div>
            ) : activeTab === 'resources' ? (
              extraClassPages.length === 0 ? (
                <EmptyState
                  icon={FileCode2}
                  title="Belum ada modul ekstra kelas"
                  description="Seluruh materi HTML yang tertaut langsung ke tombol tersedia di tab Mata Pelajaran."
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {extraClassPages.map((page) => (
                    <button
                      key={page.slug}
                      type="button"
                      onClick={() => setViewerPage(page)}
                      className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-corporate transition-all hover:border-[#0E8A8D]"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F7F4] text-[#0E8A8D]">
                        <FileCode2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#0B3B45]">{page.title}</p>
                        <p className="text-[11px] font-medium text-slate-500">{typeLabel(page.contentType)}</p>
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-[#0E8A8D] shrink-0" />
                    </button>
                  ))}
                </div>
              )
            ) : filteredSubjects.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Tidak ada mata pelajaran atau tautan cocok"
                description="Coba kata kunci lain atau hubungi guru pengampu kelas."
              />
            ) : (
              <div className="space-y-4">
                {filteredSubjects.map(({ subject, roots, subResources }) => {
                  const subColor = normalizeHexColor(subject.color, '#0E8A8D');
                  const isOpen = normalizedQuery ? true : Boolean(openSubjects[subject.id]);
                  const activeButtons = (subject.buttons || []).filter((b) => b.isActive);
                  const homeCount = activeButtons.filter((b) => b.nodeType === 'home').length;

                  return (
                    <div
                      key={subject.id}
                      className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-corporate"
                    >
                      <div className="flex items-center transition-colors hover:bg-slate-50/80">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenSubjects((prev) => ({ ...prev, [subject.id]: !prev[subject.id] }))}
                          className="flex min-w-0 flex-1 items-center gap-3.5 p-5 text-left"
                        >
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                            style={{ backgroundColor: colorSoft(subColor, 0.14), color: subColor }}
                          >
                            <DynamicIcon value={subject.icon} className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate font-display text-base font-extrabold text-[#0B3B45]">
                              {subject.name}
                            </h3>
                            <p className="mt-0.5 text-xs font-medium text-slate-500">
                              {homeCount} Rumah • {activeButtons.length - homeCount} Isi Konten
                            </p>
                          </div>
                          <ChevronDown
                            className={`h-5 w-5 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                            style={{ color: subColor }}
                          />
                        </button>
                        {canonicalClassSlug && (subject.slug || subject.id) && (
                          <button
                            type="button"
                            onClick={() => handleCopySubjectUrl(subject)}
                            title={`Salin tautan ${subject.name}`}
                            aria-label={`Salin tautan ${subject.name}`}
                            className="mr-4 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-[#0E8A8D]/40 hover:bg-[#F2FAF9] hover:text-[#0E8A8D]"
                          >
                            <Link2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden border-t border-slate-100"
                          >
                            <div className="space-y-3 bg-[#F9FCFB] p-5">
                              {subject.description && (
                                <p className="text-xs leading-relaxed text-slate-600">{subject.description}</p>
                              )}
                              {roots.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                                  Belum ada Rumah atau Isi Konten aktif pada mata pelajaran ini.
                                </p>
                              ) : (
                                <div className="space-y-2.5">
                                  {roots.map((btn) => renderNodeButton(btn, subject, 0))}
                                </div>
                              )}
                              {subResources.length > 0 && (
                                <div className="border-t border-slate-200 pt-3">
                                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    Modul &amp; Media Interaktif
                                  </p>
                                  <div className="grid gap-2">
                                    {subResources.map((page) => (
                                      <button
                                        key={page.slug}
                                        type="button"
                                        onClick={() => setViewerPage(page)}
                                        className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition-all hover:border-[#0E8A8D]"
                                      >
                                        <FileCode2 className="h-4 w-4 text-[#0E8A8D] shrink-0" />
                                        <div className="min-w-0 flex-1">
                                          <p className="truncate text-xs font-bold text-[#0B3B45]">{page.title}</p>
                                          <p className="text-[10px] text-slate-500">{typeLabel(page.contentType)}</p>
                                        </div>
                                        <span className="text-xs font-bold text-[#0E8A8D]">Buka</span>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Edma Sticky Right Class Metadata Sidebar */}
          <aside className="lg:sticky lg:top-24">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-corporate">
              <div
                className="flex h-28 items-center justify-center text-white"
                style={{ background: colorGradient(classColor) }}
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/30 bg-white/20 backdrop-blur-sm">
                  <DynamicIcon value={classItem.icon} className="h-8 w-8 text-white" />
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0E8A8D]">Ringkasan Kelas</p>
                  <h3 className="mt-1 font-display text-lg font-extrabold text-[#0B3B45]">{classItem.name}</h3>
                </div>

                <dl className="divide-y divide-slate-100 text-xs">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500 font-medium">Wali Kelas</dt>
                    <dd className="font-bold text-[#0B3B45] text-right">{classItem.teacher || '-'}</dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500 font-medium">Tahun Ajaran</dt>
                    <dd className="font-bold text-[#0B3B45]">{classItem.academicYear || '-'}</dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500 font-medium">Mata Pelajaran</dt>
                    <dd className="font-bold text-[#0B3B45] tabular-nums">{totalSubjects} Mapel</dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500 font-medium">Tautan Aktif</dt>
                    <dd className="font-bold text-[#0B3B45] tabular-nums">{totalActiveLinks} Item</dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500 font-medium">Status Akses</dt>
                    <dd className="inline-flex items-center gap-1 font-bold text-emerald-600">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Terbuka
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2.5 pt-2">
                  <Button variant="accent" className="w-full" icon={Copy} onClick={handleCopyUrl}>
                    Salin Tautan Microsite
                  </Button>
                  <Link to="/" className="block">
                    <Button variant="outline" className="w-full" icon={ArrowLeft}>
                      Semua Daftar Kelas
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <ResourceViewerModal page={viewerPage} onClose={() => setViewerPage(null)} />
    </PublicLayout>
  );
}
