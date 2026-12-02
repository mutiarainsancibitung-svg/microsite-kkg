/**
 * ButtonSiteService.gs — Transactional Rumah, Isi Konten & Google Drive HTML Pages
 */

function readSitePagesMeta_() {
  const ss = getSpreadsheet_();
  return readSheetObjects_(ss.getSheetByName('SitePagesMeta'), KL_SHEETS.SitePagesMeta).map((r) => ({
    id: String(r.id),
    title: String(r.title || ''),
    slug: String(r.slug || ''),
    status: String(r.status || 'draft'),
    createdBy: String(r.createdBy || ''),
    classId: String(r.classId || ''),
    subjectId: String(r.subjectId || ''),
    contentType: String(r.contentType || 'website'),
    driveFileId: String(r.driveFileId || ''),
    htmlBytes: Number(r.htmlBytes || 0),
    createdAt: String(r.createdAt || ''),
    updatedAt: String(r.updatedAt || ''),
    publishedAt: String(r.publishedAt || '')
  }));
}

function writeSitePagesMeta_(pages) {
  const ss = getSpreadsheet_();
  const rows = (pages || []).map((p) => [
    p.id, p.title, p.slug, p.status, p.createdBy || '', p.classId || '',
    p.subjectId || '', p.contentType || 'website', p.driveFileId || '',
    Number(p.htmlBytes || 0), p.createdAt || nowIso_(), p.updatedAt || nowIso_(), p.publishedAt || ''
  ]);
  writeSheetRows_(ss.getSheetByName('SitePagesMeta'), KL_SHEETS.SitePagesMeta, rows);
}

function teacherCanAccessClass_(db, session, classId) {
  if (session.type === 'superadmin') return true;
  if (session.type !== 'teacher' || !classId) return false;
  const teacher = (db.teachers || []).find((t) => t.id === session.userId);
  if (!teacher || !teacher.isActive) return false;
  const allowed = (teacher.classIds || []).concat(teacher.homeroomClassIds || []);
  return allowed.indexOf(classId) !== -1;
}

function siteClassSubjectValid_(db, classId, subjectId) {
  if (!classId) return !subjectId;
  const cls = (db.classes || []).find((c) => c.id === classId);
  if (!cls) return false;
  if (!subjectId) return true;
  return (cls.subjects || []).some((s) => s.id === subjectId);
}

function canManageSitePage_(db, page, session) {
  if (session.type === 'superadmin') return true;
  return session.type === 'teacher' && teacherCanAccessClass_(db, session, page.classId);
}

function apiGetPublishedClassPages_(classId) {
  if (!classId) return { pages: [] };
  const pages = readSitePagesMeta_()
    .filter((p) => p.classId === classId && p.status === 'published')
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      subjectId: p.subjectId,
      contentType: p.contentType
    }));
  return { pages: pages };
}

function apiGetSitePagePublic_(slug) {
  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
    throw new Error('Halaman tidak ditemukan.');
  }
  const page = readSitePagesMeta_().find((p) => p.slug === cleanSlug && p.status === 'published');
  if (!page) throw new Error('Halaman tidak ditemukan atau belum dipublikasikan.');
  const html = readHtmlPageFile_(page.driveFileId);
  return {
    page: {
      id: page.id,
      title: page.title,
      slug: page.slug,
      contentType: page.contentType,
      updatedAt: page.updatedAt,
      html: html
    }
  };
}

function apiSitePageList_(token) {
  const session = requireSession_(token);
  const db = readFullDb_();
  let pages = readSitePagesMeta_();
  if (session.type !== 'superadmin') {
    pages = pages.filter((p) => canManageSitePage_(db, p, session));
  }
  pages.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return { pages: pages };
}

function apiSitePageGet_(token, id) {
  const session = requireSession_(token);
  const db = readFullDb_();
  const page = readSitePagesMeta_().find((p) => p.id === id);
  if (!page || !canManageSitePage_(db, page, session)) {
    throw new Error('Halaman tidak ditemukan atau Anda tidak memiliki akses.');
  }
  const copy = Object.assign({}, page);
  copy.html = readHtmlPageFile_(page.driveFileId);
  return { page: copy };
}

function apiSitePageSave_(token, payload) {
  const session = requireSession_(token);
  if (!payload || typeof payload !== 'object') throw new Error('Data halaman tidak valid.');

  const db = readFullDb_();
  let id = String(payload.id || '').trim();
  const title = String(payload.title || '').trim();
  const slug = String(payload.slug || '').trim().toLowerCase();
  const html = String(payload.html || '');
  const status = payload.status === 'published' ? 'published' : 'draft';
  const classId = String(payload.classId || '').trim();
  const subjectId = String(payload.subjectId || '').trim();
  let contentType = ['website', 'module', 'media', 'other'].includes(payload.contentType) ? payload.contentType : 'module';

  if (!title || title.length > 120) throw new Error('Judul wajib diisi dan maksimal 120 karakter.');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    throw new Error('Slug halaman hanya boleh berisi huruf kecil, angka, dan tanda hubung.');
  }
  if (!html.trim()) throw new Error('Kode HTML wajib diisi.');

  if (session.type === 'teacher') {
    if (contentType === 'website') throw new Error('Guru hanya dapat membuat Modul, Media, atau konten Lainnya.');
    if (!classId || !teacherCanAccessClass_(db, session, classId)) {
      throw new Error('Pilih kelas yang ditugaskan kepada akun Anda.');
    }
  }
  if (!siteClassSubjectValid_(db, classId, subjectId)) {
    throw new Error('Kelas atau mata pelajaran tidak valid.');
  }

  const pages = readSitePagesMeta_();
  const existing = id ? pages.find((p) => p.id === id) : null;
  if (id && (!existing || !canManageSitePage_(db, existing, session))) {
    throw new Error('Halaman yang akan diperbarui tidak ditemukan atau bukan milik akses Anda.');
  }
  if (!id) id = uid_('page');

  const slugOwner = pages.find((p) => p.slug === slug && p.id !== id);
  if (slugOwner) throw new Error('Alamat halaman (slug) sudah digunakan.');

  const driveInfo = saveHtmlPageFile_(id, slug, html, existing ? existing.driveFileId : '');
  const now = nowIso_();
  const publishedAt = status === 'published' ? ((existing && existing.publishedAt) || now) : '';

  const record = {
    id: id,
    title: title,
    slug: slug,
    status: status,
    createdBy: existing ? existing.createdBy : session.userId,
    classId: classId,
    subjectId: subjectId,
    contentType: contentType,
    driveFileId: driveInfo.driveFileId,
    htmlBytes: driveInfo.htmlBytes,
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
    publishedAt: publishedAt
  };

  const nextPages = pages.filter((p) => p.id !== id);
  nextPages.unshift(record);
  writeSitePagesMeta_(nextPages);
  invalidatePublicCache_();

  return { page: record };
}

function apiSitePageDelete_(token, id) {
  const session = requireSession_(token);
  const db = readFullDb_();
  const pages = readSitePagesMeta_();
  const target = pages.find((p) => p.id === id);
  if (!target || !canManageSitePage_(db, target, session)) {
    throw new Error('Halaman tidak ditemukan atau Anda tidak memiliki akses.');
  }
  if (target.driveFileId) trashDriveFile_(target.driveFileId);
  writeSitePagesMeta_(pages.filter((p) => p.id !== id));
  invalidatePublicCache_();
  return { ok: true };
}

function apiButtonSave_(token, classId, subjectId, inputButton, html) {
  const session = requireSession_(token);
  if (!inputButton || typeof inputButton !== 'object') throw new Error('Data tombol tidak valid.');
  if (!classId || !subjectId) throw new Error('Pilih kelas dan mata pelajaran terlebih dahulu.');

  const db = readFullDb_();
  if (session.type === 'teacher' && !teacherCanAccessClass_(db, session, classId)) {
    throw new Error('Anda hanya dapat mengelola tombol pada kelas yang ditugaskan.');
  }

  const cls = db.classes.find((c) => c.id === classId);
  if (!cls) throw new Error('Kelas tidak ditemukan.');
  const sub = (cls.subjects || []).find((s) => s.id === subjectId);
  if (!sub) throw new Error('Mata pelajaran tidak ditemukan.');
  sub.buttons = Array.isArray(sub.buttons) ? sub.buttons : [];

  const buttonId = String(inputButton.id || '').trim() || uid_('btn');
  const existingIdx = sub.buttons.findIndex((b) => b.id === buttonId);
  const old = existingIdx >= 0 ? sub.buttons[existingIdx] : null;

  const name = String(inputButton.name || '').trim();
  if (!name || name.length > 120) throw new Error('Nama tombol wajib diisi (maks 120 karakter).');
  const nodeType = inputButton.nodeType === 'home' ? 'home' : 'content';
  const parentId = String(inputButton.parentId || '').trim();

  if (parentId) {
    const parent = sub.buttons.find((b) => b.id === parentId && b.nodeType === 'home');
    if (!parent || parentId === buttonId) {
      throw new Error('Rumah induk tidak valid atau tidak ditemukan.');
    }
  }

  const isActive = inputButton.isActive !== false;
  const contentMode = nodeType === 'content' && inputButton.contentMode === 'html' ? 'html' : 'link';
  let url = '';
  let slug = '';
  let sitePageId = old ? (old.sitePageId || '') : '';
  let siteSlug = old ? (old.siteSlug || '') : '';

  const pages = readSitePagesMeta_();
  let pagesDirty = false;

  if (nodeType === 'home') {
    slug = String(inputButton.slug || '').trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
      throw new Error('Slug Rumah hanya boleh berisi huruf kecil, angka, dan tanda hubung.');
    }
    db.classes.forEach((c) => {
      (c.subjects || []).forEach((s) => {
        (s.buttons || []).forEach((other) => {
          if (other.id !== buttonId && other.nodeType === 'home' && String(other.slug || '').toLowerCase() === slug) {
            throw new Error('Slug Rumah sudah digunakan: ' + slug);
          }
        });
      });
    });
  } else if (contentMode === 'link') {
    url = String(inputButton.url || '').trim();
    if (!isSafeUrl_(url)) throw new Error('Alamat tautan harus URL http:// atau https:// yang valid.');
  } else {
    const htmlStr = String(html || '');
    if (!htmlStr.trim()) throw new Error('Kode HTML wajib diisi.');
    let pageSlug = String(inputButton.siteSlug || '').trim().toLowerCase();
    if (!pageSlug) {
      pageSlug = (cls.name + '-' + sub.name + '-' + name)
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72) || 'materi';
    }
    const slugConflict = pages.find((p) => p.slug === pageSlug && p.id !== sitePageId);
    if (slugConflict) {
      pageSlug = pageSlug.slice(0, 62) + '-' + Utilities.getUuid().slice(0, 6);
    }

    const existingPage = sitePageId ? pages.find((p) => p.id === sitePageId) : null;
    if (!existingPage) sitePageId = uid_('page');
    const driveInfo = saveHtmlPageFile_(sitePageId, pageSlug, htmlStr, existingPage ? existingPage.driveFileId : '');
    const now = nowIso_();
    const pageStatus = isActive ? 'published' : 'draft';
    const nextPage = {
      id: sitePageId,
      title: name,
      slug: pageSlug,
      status: pageStatus,
      createdBy: existingPage ? existingPage.createdBy : session.userId,
      classId: classId,
      subjectId: subjectId,
      contentType: 'other',
      driveFileId: driveInfo.driveFileId,
      htmlBytes: driveInfo.htmlBytes,
      createdAt: existingPage ? existingPage.createdAt : now,
      updatedAt: now,
      publishedAt: pageStatus === 'published' ? ((existingPage && existingPage.publishedAt) || now) : ''
    };
    const filteredPages = pages.filter((p) => p.id !== sitePageId);
    filteredPages.unshift(nextPage);
    writeSitePagesMeta_(filteredPages);
    siteSlug = pageSlug;
    pagesDirty = true;
  }

  if (old && !(nodeType === 'content' && contentMode === 'html') && old.sitePageId) {
    const oldPage = pages.find((p) => p.id === old.sitePageId);
    if (oldPage) {
      if (oldPage.driveFileId) trashDriveFile_(oldPage.driveFileId);
      if (!pagesDirty) writeSitePagesMeta_(pages.filter((p) => p.id !== old.sitePageId));
    }
    sitePageId = '';
    siteSlug = '';
  }

  const siblingsCount = sub.buttons.filter((b) => b.id !== buttonId && (b.parentId || '') === parentId).length;
  const savedButton = {
    id: buttonId,
    name: name,
    url: url,
    icon: String(inputButton.icon || (nodeType === 'home' ? 'lucide:FolderKanban' : 'lucide:Link2')),
    color: normalizeColor_(inputButton.color, sub.color || '#2563EB'),
    isActive: isActive,
    openNewTab: inputButton.openNewTab !== false,
    parentId: parentId,
    nodeType: nodeType,
    contentMode: contentMode,
    slug: slug,
    sitePageId: sitePageId,
    siteSlug: siteSlug,
    order: (old && (old.parentId || '') === parentId) ? old.order : siblingsCount + 1,
    clickCount: old ? Number(old.clickCount || 0) : 0
  };

  if (existingIdx >= 0) sub.buttons[existingIdx] = savedButton;
  else sub.buttons.push(savedButton);

  validateButtonHierarchy_(db);
  cls.updatedAt = nowIso_();
  db.metadata.updatedAt = nowIso_();
  addAudit_(db, old ? 'update-button' : 'create-button', (session.userName || 'Pengguna') + ' menyimpan tombol ' + name, session);
  writeFullDb_(db, { AppConfig: true, Classes: true, Buttons: true, AuditLog: true });

  return { ok: true, button: savedButton };
}

function apiButtonDelete_(token, classId, subjectId, buttonId) {
  const session = requireSession_(token);
  const db = readFullDb_();
  if (session.type === 'teacher' && !teacherCanAccessClass_(db, session, classId)) {
    throw new Error('Anda tidak memiliki akses ke kelas ini.');
  }
  const cls = db.classes.find((c) => c.id === classId);
  if (!cls) throw new Error('Kelas tidak ditemukan.');
  const sub = (cls.subjects || []).find((s) => s.id === subjectId);
  if (!sub) throw new Error('Mata pelajaran tidak ditemukan.');
  const target = (sub.buttons || []).find((b) => b.id === buttonId);
  if (!target) throw new Error('Tombol tidak ditemukan.');

  sub.buttons.forEach((b) => {
    if (b.parentId === buttonId) b.parentId = target.parentId || '';
  });
  sub.buttons = sub.buttons.filter((b) => b.id !== buttonId);

  db.recycleBin.unshift({
    id: uid_('trash'),
    type: 'button',
    label: target.name,
    deletedAt: nowIso_(),
    payload: target,
    context: { classId: classId, className: cls.name, subjectId: subjectId, subjectName: sub.name }
  });
  db.recycleBin = db.recycleBin.slice(0, KL_CONFIG.MAX_TRASH_ITEMS);

  if (target.sitePageId) {
    const pages = readSitePagesMeta_();
    const page = pages.find((p) => p.id === target.sitePageId);
    if (page) {
      if (page.driveFileId) trashDriveFile_(page.driveFileId);
      writeSitePagesMeta_(pages.filter((p) => p.id !== target.sitePageId));
    }
  }

  validateButtonHierarchy_(db);
  cls.updatedAt = nowIso_();
  db.metadata.updatedAt = nowIso_();
  addAudit_(db, 'delete-button', (session.userName || 'Pengguna') + ' menghapus tombol ' + target.name, session);
  writeFullDb_(db, { AppConfig: true, Classes: true, Buttons: true, RecycleBin: true, AuditLog: true });
  return { ok: true };
}
