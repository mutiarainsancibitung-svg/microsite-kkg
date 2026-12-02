/**
 * BackupService.gs — Export/Import JSON Backup, Google Drive Recovery Points & Recycle Bin
 */

function countDbSummary_(db) {
  const classes = db.classes || [];
  let subjects = 0;
  let buttons = 0;
  classes.forEach((c) => {
    subjects += (c.subjects || []).length;
    (c.subjects || []).forEach((s) => {
      buttons += (s.buttons || []).length;
    });
  });
  return {
    classes: classes.length,
    subjects: subjects,
    buttons: buttons,
    directoryTeachers: (db.teacherDirectory || []).length,
    teachers: (db.teachers || []).length,
    trash: (db.recycleBin || []).length
  };
}

function buildFullBackupPayload_(db) {
  const pagesMeta = readSitePagesMeta_();
  const sitePages = pagesMeta.map((meta) => {
    let html = '';
    try {
      html = readHtmlPageFile_(meta.driveFileId);
    } catch (e) {
      html = '';
    }
    return {
      id: meta.id,
      title: meta.title,
      slug: meta.slug,
      html: html,
      status: meta.status,
      createdBy: meta.createdBy,
      classId: meta.classId,
      subjectId: meta.subjectId,
      contentType: meta.contentType,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt,
      publishedAt: meta.publishedAt
    };
  });

  return {
    format: 'kelaslink-full-backup',
    product: 'KelasLink Corporate',
    schemaVersion: 11,
    appVersion: '11.0',
    exportedAt: nowIso_(),
    summary: countDbSummary_(db),
    data: db,
    sitePages: sitePages
  };
}

function apiExportBackup_(token, saveToDrive) {
  const session = requireSuperAdmin_(token);
  const db = readFullDb_();
  const backup = buildFullBackupPayload_(db);
  let driveFileId = '';
  if (saveToDrive) {
    const datePart = nowIso_().slice(0, 10);
    driveFileId = saveJsonSnapshotToDrive_('kelaslink-backup-' + datePart + '.json', backup);
    addAudit_(db, 'export-backup-drive', 'Backup lengkap disimpan ke Google Drive', session);
    writeFullDb_(db, { AuditLog: true });
  }
  return { backup: backup, driveFileId: driveFileId };
}

function createRecoveryPointInternal_(db, reason) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('RecoveryPoints');
  const id = uid_('recovery');
  const createdAt = nowIso_();
  const snapshot = buildFullBackupPayload_(db);
  const fileName = 'recovery-' + createdAt.slice(0, 10) + '-' + id + '.json';
  const driveFileId = saveJsonSnapshotToDrive_(fileName, snapshot);

  const list = (db.recoveryPoints || []).slice();
  list.unshift({
    id: id,
    createdAt: createdAt,
    reason: String(reason || 'Titik pemulihan manual'),
    summary: countDbSummary_(db),
    driveFileId: driveFileId
  });

  const removed = list.slice(KL_CONFIG.MAX_RECOVERY_POINTS);
  removed.forEach((item) => {
    if (item.driveFileId) trashDriveFile_(item.driveFileId);
  });

  const kept = list.slice(0, KL_CONFIG.MAX_RECOVERY_POINTS);
  db.recoveryPoints = kept;
  writeSheetRows_(
    sheet,
    KL_SHEETS.RecoveryPoints,
    kept.map((r) => [r.id, r.createdAt, r.reason, JSON.stringify(r.summary || {}), r.driveFileId || ''])
  );
  return kept[0];
}

function apiCreateRecoveryPoint_(token, reason) {
  const session = requireSuperAdmin_(token);
  const db = readFullDb_();
  const point = createRecoveryPointInternal_(db, reason || 'Titik pemulihan manual');
  addAudit_(db, 'create-recovery', point.reason, session);
  writeFullDb_(db, { AuditLog: true });
  return { point: point, data: sanitizeForClient_(db, session) };
}

function apiRestoreRecoveryPoint_(token, id) {
  const session = requireSuperAdmin_(token);
  const db = readFullDb_();
  const point = (db.recoveryPoints || []).find((p) => p.id === id);
  if (!point || !point.driveFileId) throw new Error('Titik pemulihan tidak ditemukan.');

  createRecoveryPointInternal_(db, 'Otomatis sebelum memulihkan snapshot');
  const snapshot = readJsonSnapshotFromDrive_(point.driveFileId);
  const incoming = snapshot.data ? snapshot.data : snapshot;
  const restored = normalizeData_(incoming);
  if (!restored.app.superAdmin.passwordHash) {
    restored.app.superAdmin.passwordHash = db.app.superAdmin.passwordHash;
  }
  restored.recoveryPoints = db.recoveryPoints;
  restored.metadata.updatedAt = nowIso_();
  addAudit_(restored, 'restore-recovery', 'Memulihkan snapshot: ' + point.reason, session);
  writeFullDb_(restored);

  if (Array.isArray(snapshot.sitePages)) {
    restoreSitePagesInternal_(snapshot.sitePages, 'replace');
  }

  return { data: sanitizeForClient_(restored, session) };
}

function apiDeleteRecoveryPoint_(token, id) {
  const session = requireSuperAdmin_(token);
  const db = readFullDb_();
  const target = (db.recoveryPoints || []).find((p) => p.id === id);
  if (!target) throw new Error('Titik pemulihan tidak ditemukan.');
  if (target.driveFileId) trashDriveFile_(target.driveFileId);
  db.recoveryPoints = (db.recoveryPoints || []).filter((p) => p.id !== id);
  const ss = getSpreadsheet_();
  writeSheetRows_(
    ss.getSheetByName('RecoveryPoints'),
    KL_SHEETS.RecoveryPoints,
    db.recoveryPoints.map((r) => [r.id, r.createdAt, r.reason, JSON.stringify(r.summary || {}), r.driveFileId || ''])
  );
  addAudit_(db, 'delete-recovery', 'Menghapus snapshot: ' + target.reason, session);
  writeFullDb_(db, { AuditLog: true });
  return { data: sanitizeForClient_(db, session) };
}

function restoreSitePagesInternal_(sitePages, mode) {
  const existing = readSitePagesMeta_();
  if (mode === 'replace') {
    existing.forEach((p) => {
      if (p.driveFileId) trashDriveFile_(p.driveFileId);
    });
  }
  const activeList = mode === 'replace' ? [] : existing.slice();
  const slugMap = {};
  activeList.forEach((p) => { slugMap[p.slug] = true; });
  let imported = 0;
  let skipped = 0;

  (sitePages || []).forEach((item) => {
    if (!item || !item.title || !item.slug || !item.html) return;
    const slug = String(item.slug).toLowerCase().trim();
    if (slugMap[slug]) {
      skipped++;
      return;
    }
    const id = String(item.id || uid_('page'));
    const driveInfo = saveHtmlPageFile_(id, slug, String(item.html), '');
    activeList.push({
      id: id,
      title: String(item.title),
      slug: slug,
      status: item.status === 'published' ? 'published' : 'draft',
      createdBy: String(item.createdBy || ''),
      classId: String(item.classId || ''),
      subjectId: String(item.subjectId || ''),
      contentType: String(item.contentType || 'website'),
      driveFileId: driveInfo.driveFileId,
      htmlBytes: driveInfo.htmlBytes,
      createdAt: String(item.createdAt || nowIso_()),
      updatedAt: String(item.updatedAt || nowIso_()),
      publishedAt: String(item.publishedAt || '')
    });
    slugMap[slug] = true;
    imported++;
  });

  writeSitePagesMeta_(activeList);
  invalidatePublicCache_();
  return { imported: imported, skipped: skipped };
}

function apiImportBackup_(token, rawPayload, mode) {
  const session = requireSuperAdmin_(token);
  const parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
  if (!parsed || typeof parsed !== 'object') throw new Error('Format JSON backup tidak valid.');
  const incoming = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  const current = readFullDb_();
  createRecoveryPointInternal_(current, 'Otomatis sebelum impor backup (' + (mode || 'replace') + ')');

  const next = normalizeData_(incoming);
  if (!next.app.superAdmin.passwordHash) {
    next.app.superAdmin.passwordHash = current.app.superAdmin.passwordHash;
  }
  next.recoveryPoints = current.recoveryPoints;
  next.metadata.updatedAt = nowIso_();
  addAudit_(next, 'import-backup', 'Impor data JSON (' + (mode || 'replace') + ')', session);
  writeFullDb_(next);

  let pageStats = { imported: 0, skipped: 0 };
  if (Array.isArray(parsed.sitePages)) {
    pageStats = restoreSitePagesInternal_(parsed.sitePages, mode === 'merge' ? 'merge' : 'replace');
  }

  return { ok: true, data: sanitizeForClient_(next, session), sitePages: pageStats };
}
