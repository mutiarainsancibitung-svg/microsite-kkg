/**
 * SheetRepo.gs — Abstraksi baca/tulis 13 tab Google Sheets & normalisasi data KelasLink
 */

function readSheetObjects_(sheet, headers) {
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const result = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const hasValue = row.some((cell) => cell !== '' && cell !== null && cell !== undefined);
    if (!hasValue) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = row[idx];
    });
    result.push(obj);
  }
  return result;
}

function writeSheetRows_(sheet, headers, rows) {
  if (!sheet) return;
  const maxRows = sheet.getMaxRows();
  if (maxRows > 1) {
    sheet.getRange(2, 1, maxRows - 1, headers.length).clearContent();
  }
  if (rows && rows.length > 0) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

function parseJsonSafe_(str, fallback) {
  if (typeof str === 'object' && str !== null) return str;
  try {
    return str ? JSON.parse(String(str)) : fallback;
  } catch (e) {
    return fallback;
  }
}

function boolFromSheet_(val, defaultVal) {
  if (typeof val === 'boolean') return val;
  const s = String(val === null || val === undefined ? '' : val).trim().toLowerCase();
  if (s === '') return Boolean(defaultVal);
  return !['false', '0', 'tidak', 'no', 'nonaktif'].includes(s);
}

function normalizeColor_(value, fallback) {
  const raw = String(value || '').trim();
  const legacy = {
    purple: '#7357FF', blue: '#2563EB', green: '#059669', orange: '#D97706',
    pink: '#E11D48', navy: '#0F172A', red: '#E11D48', yellow: '#D97706',
    cyan: '#0891B2', teal: '#0D9488'
  };
  if (legacy[raw.toLowerCase()]) return legacy[raw.toLowerCase()];
  const stripped = raw.replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(stripped)) {
    return ('#' + stripped.split('').map((c) => c + c).join('')).toUpperCase();
  }
  if (/^[0-9a-f]{6}$/i.test(stripped)) {
    return ('#' + stripped).toUpperCase();
  }
  return fallback || '#4F46E5';
}

function uniqueStrings_(arr) {
  const seen = {};
  const out = [];
  (Array.isArray(arr) ? arr : []).forEach((item) => {
    const val = String(item || '').trim();
    if (val && !seen[val]) {
      seen[val] = true;
      out.push(val);
    }
  });
  return out;
}

function isSafeUrl_(url) {
  return /^https?:\/\//i.test(String(url || '').trim());
}

function slugify_(value, fallback) {
  const cleaned = String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return cleaned || String(fallback || 'item');
}

function uniqueSlug_(desired, usedMap, fallback) {
  const base = slugify_(desired, fallback);
  let candidate = base;
  let suffix = 2;
  while (usedMap[candidate]) {
    candidate = base.slice(0, 65) + '-' + suffix++;
  }
  usedMap[candidate] = true;
  return candidate;
}

function normalizeTeacherRole_(val) {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return 'mapel';
  if (['keduanya', 'dua-duanya', 'dua duanya', 'both', 'semua'].indexOf(s) !== -1 || (s.indexOf('mapel') !== -1 && s.indexOf('wali') !== -1)) {
    return 'keduanya';
  }
  if (s.indexOf('wali') !== -1 || s === 'homeroom') return 'wali_kelas';
  return 'mapel';
}

function readFullDb_() {
  const ss = getSpreadsheet_();
  const cfgRows = readSheetObjects_(ss.getSheetByName('AppConfig'), KL_SHEETS.AppConfig);
  const cfg = {};
  cfgRows.forEach((r) => { cfg[String(r.key)] = String(r.value || ''); });

  const directory = readSheetObjects_(ss.getSheetByName('TeacherDirectory'), KL_SHEETS.TeacherDirectory).map((r) => ({
    id: String(r.id),
    name: String(r.name || ''),
    schoolName: String(r.schoolName || ''),
    teacherRole: normalizeTeacherRole_(r.teacherRole),
    nip: String(r.nip || ''),
    phone: String(r.phone || ''),
    email: String(r.email || '').trim().toLowerCase(),
    notes: String(r.notes || ''),
    isActive: boolFromSheet_(r.isActive, true),
    createdAt: String(r.createdAt || nowIso_()),
    updatedAt: String(r.updatedAt || nowIso_())
  }));

  const teachers = readSheetObjects_(ss.getSheetByName('Teachers'), KL_SHEETS.Teachers).map((r) => ({
    id: String(r.id),
    teacherDirectoryId: String(r.teacherDirectoryId || ''),
    name: String(r.name || ''),
    username: String(r.username || '').toLowerCase(),
    email: String(r.email || '').trim().toLowerCase(),
    passwordHash: String(r.passwordHash || ''),
    isActive: boolFromSheet_(r.isActive, true),
    classIds: uniqueStrings_(parseJsonSafe_(r.classIdsJson, [])),
    homeroomClassIds: uniqueStrings_(parseJsonSafe_(r.homeroomClassIdsJson, [])),
    createdAt: String(r.createdAt || nowIso_()),
    updatedAt: String(r.updatedAt || nowIso_()),
    lastLoginAt: String(r.lastLoginAt || '')
  }));

  const rawClasses = readSheetObjects_(ss.getSheetByName('Classes'), KL_SHEETS.Classes);
  const rawSubjects = readSheetObjects_(ss.getSheetByName('Subjects'), KL_SHEETS.Subjects);
  const rawButtons = readSheetObjects_(ss.getSheetByName('Buttons'), KL_SHEETS.Buttons);

  const buttonsBySubject = {};
  rawButtons.forEach((b, idx) => {
    const sid = String(b.subjectId || '');
    if (!buttonsBySubject[sid]) buttonsBySubject[sid] = [];
    buttonsBySubject[sid].push({
      id: String(b.id),
      name: String(b.name || 'Buka Tautan'),
      url: String(b.url || ''),
      icon: String(b.icon || 'lucide:Link2'),
      color: normalizeColor_(b.color, '#2563EB'),
      isActive: boolFromSheet_(b.isActive, true),
      openNewTab: boolFromSheet_(b.openNewTab, true),
      parentId: String(b.parentId || ''),
      nodeType: ['home', 'content'].includes(String(b.nodeType)) ? String(b.nodeType) : 'content',
      contentMode: ['link', 'html'].includes(String(b.contentMode)) ? String(b.contentMode) : 'link',
      slug: String(b.slug || ''),
      sitePageId: String(b.sitePageId || ''),
      siteSlug: String(b.siteSlug || ''),
      order: Number(b.order || idx + 1),
      clickCount: Math.max(0, Number(b.clickCount || 0))
    });
  });

  const subjectsByClass = {};
  rawSubjects.forEach((s, idx) => {
    const cid = String(s.classId || '');
    if (!subjectsByClass[cid]) subjectsByClass[cid] = [];
    const subButtons = buttonsBySubject[String(s.id)] || [];
    subButtons.sort((a, b) => a.order - b.order);
    subjectsByClass[cid].push({
      id: String(s.id),
      name: String(s.name || 'Mata Pelajaran'),
      slug: String(s.slug || '').trim().toLowerCase(),
      description: String(s.description || ''),
      icon: String(s.icon || 'lucide:BookOpen'),
      color: normalizeColor_(s.color, '#0891B2'),
      order: Number(s.order || idx + 1),
      buttons: subButtons
    });
  });

  const classes = rawClasses.map((c, idx) => {
    const subs = subjectsByClass[String(c.id)] || [];
    subs.sort((a, b) => a.order - b.order);
    return {
      id: String(c.id),
      name: String(c.name || 'Kelas'),
      slug: String(c.slug || '').trim().toLowerCase(),
      homeroomTeacherId: String(c.homeroomTeacherId || ''),
      teacher: String(c.teacherName || ''),
      academicYear: String(c.academicYear || ''),
      description: String(c.description || ''),
      theme: 'custom',
      color: normalizeColor_(c.color, '#4F46E5'),
      icon: String(c.icon || 'lucide:GraduationCap'),
      order: Number(c.order || idx + 1),
      updatedAt: String(c.updatedAt || nowIso_()),
      subjects: subs
    };
  });
  classes.sort((a, b) => a.order - b.order);

  const recycleBin = readSheetObjects_(ss.getSheetByName('RecycleBin'), KL_SHEETS.RecycleBin).map((r) => ({
    id: String(r.id),
    type: String(r.type || 'item'),
    label: String(r.label || ''),
    deletedAt: String(r.deletedAt || ''),
    payload: parseJsonSafe_(r.payloadJson, {}),
    context: parseJsonSafe_(r.contextJson, {})
  }));

  const auditLog = readSheetObjects_(ss.getSheetByName('AuditLog'), KL_SHEETS.AuditLog).map((r) => ({
    id: String(r.id),
    createdAt: String(r.createdAt || ''),
    action: String(r.action || ''),
    detail: String(r.detail || ''),
    userId: String(r.userId || ''),
    userType: String(r.userType || ''),
    userName: String(r.userName || '')
  }));

  const accountHistory = readSheetObjects_(ss.getSheetByName('AccountHistory'), KL_SHEETS.AccountHistory).map((r) => ({
    id: String(r.id),
    createdAt: String(r.createdAt || ''),
    userId: String(r.userId || ''),
    userName: String(r.userName || ''),
    actorId: String(r.actorId || ''),
    actorType: String(r.actorType || ''),
    actorName: String(r.actorName || ''),
    changes: parseJsonSafe_(r.changesJson, [])
  }));

  const recoveryPoints = readSheetObjects_(ss.getSheetByName('RecoveryPoints'), KL_SHEETS.RecoveryPoints).map((r) => ({
    id: String(r.id),
    createdAt: String(r.createdAt || ''),
    reason: String(r.reason || ''),
    summary: parseJsonSafe_(r.summaryJson, {}),
    driveFileId: String(r.driveFileId || '')
  }));

  const db = {
    app: {
      name: cfg.appName || KL_CONFIG.APP_NAME,
      schoolName: cfg.schoolName || 'Sekolah Unggulan Terpadu',
      version: cfg.version || '11.0',
      tagline: cfg.tagline || 'Satu portal terpusat untuk seluruh sumber belajar digital.',
      logo: {
        source: ['none', 'url', 'upload'].includes(cfg.logoSource) ? cfg.logoSource : 'none',
        url: cfg.logoUrl || '',
        driveFileId: cfg.logoDriveFileId || '',
        dataUrl: '',
        fileName: cfg.logoFileName || '',
        updatedAt: cfg.logoUpdatedAt || ''
      },
      superAdmin: {
        id: cfg.superAdminId || 'super-admin',
        name: cfg.superAdminName || 'Super Admin Sekolah',
        username: (cfg.superAdminUsername || 'superadmin').toLowerCase(),
        email: String(cfg.superAdminEmail || '').trim().toLowerCase(),
        passwordHash: cfg.superAdminPasswordHash || '',
        updatedAt: cfg.superAdminUpdatedAt || nowIso_()
      }
    },
    teacherDirectory: directory,
    teachers: teachers,
    classes: classes,
    recycleBin: recycleBin,
    auditLog: auditLog,
    accountHistory: accountHistory,
    recoveryPoints: recoveryPoints,
    metadata: {
      schemaVersion: Number(cfg.schemaVersion || KL_CONFIG.SCHEMA_VERSION),
      createdAt: cfg.createdAt || nowIso_(),
      updatedAt: cfg.updatedAt || nowIso_()
    }
  };

  return normalizeData_(db);
}

function normalizeData_(source) {
  const data = source && typeof source === 'object' ? JSON.parse(JSON.stringify(source)) : {};
  const now = nowIso_();

  data.app = data.app && typeof data.app === 'object' ? data.app : {};
  data.app.name = String(data.app.name || KL_CONFIG.APP_NAME);
  data.app.schoolName = String(data.app.schoolName || 'Sekolah Unggulan Terpadu');
  data.app.version = '11.0';
  data.app.tagline = String(data.app.tagline || 'Satu portal terpusat untuk seluruh sumber belajar digital.');
  data.app.logo = data.app.logo && typeof data.app.logo === 'object' ? data.app.logo : {};
  data.app.logo = {
    source: ['none', 'url', 'upload'].includes(data.app.logo.source) ? data.app.logo.source : 'none',
    url: String(data.app.logo.url || ''),
    driveFileId: String(data.app.logo.driveFileId || ''),
    dataUrl: String(data.app.logo.dataUrl || ''),
    fileName: String(data.app.logo.fileName || ''),
    updatedAt: String(data.app.logo.updatedAt || '')
  };

  data.app.superAdmin = data.app.superAdmin && typeof data.app.superAdmin === 'object' ? data.app.superAdmin : {};
  data.app.superAdmin.id = String(data.app.superAdmin.id || 'super-admin');
  data.app.superAdmin.name = String(data.app.superAdmin.name || 'Super Admin Sekolah');
  data.app.superAdmin.username = String(data.app.superAdmin.username || 'superadmin').toLowerCase().trim();
  data.app.superAdmin.email = String(data.app.superAdmin.email || '').trim().toLowerCase();
  data.app.superAdmin.passwordHash = String(data.app.superAdmin.passwordHash || '');
  data.app.superAdmin.updatedAt = String(data.app.superAdmin.updatedAt || now);

  const rawDir = data.teacherDirectory || data.daftarGuru || data.daftar_guru || [];
  data.teacherDirectory = (Array.isArray(rawDir) ? rawDir : []).map((t, i) => ({
    id: String(t.id || t.id_guru || uid_('directory')),
    name: String(t.name || t.nama || t.nama_guru || 'Guru ' + (i + 1)).trim(),
    schoolName: String(t.schoolName || t.asal_sekolah || '').trim(),
    teacherRole: normalizeTeacherRole_(t.teacherRole || t.peran_guru),
    nip: String(t.nip || t.nip_nuptk || t.nipNik || t.nip_nik || '').trim(),
    phone: String(t.phone || t.noHp || t.no_hp || '').trim(),
    email: String(t.email || '').trim().toLowerCase(),
    notes: String(t.notes || t.catatan || '').trim(),
    isActive: t.isActive !== false && !['tidak', 'nonaktif'].includes(String(t.status_aktif || '').toLowerCase()),
    createdAt: String(t.createdAt || now),
    updatedAt: String(t.updatedAt || now)
  }));

  const rawTeachers = data.teachers || data.users || [];
  data.teachers = (Array.isArray(rawTeachers) ? rawTeachers : []).map((t, i) => ({
    id: String(t.id || uid_('teacher')),
    teacherDirectoryId: String(t.teacherDirectoryId || t.directoryTeacherId || ''),
    name: String(t.name || 'Guru'),
    username: String(t.username || ('guru' + (i + 1))).toLowerCase().trim(),
    email: String(t.email || '').trim().toLowerCase(),
    passwordHash: String(t.passwordHash || ''),
    isActive: t.isActive !== false,
    classIds: uniqueStrings_(t.classIds),
    homeroomClassIds: uniqueStrings_(t.homeroomClassIds || (t.homeroomClassId ? [t.homeroomClassId] : [])),
    createdAt: String(t.createdAt || now),
    updatedAt: String(t.updatedAt || now),
    lastLoginAt: String(t.lastLoginAt || '')
  }));

  const dirMap = {};
  data.teacherDirectory.forEach((d) => { dirMap[d.id] = d; });
  data.teachers.forEach((t) => {
    if (!dirMap[t.teacherDirectoryId]) {
      const migratedDir = {
        id: t.teacherDirectoryId || uid_('directory'),
        name: t.name,
        schoolName: '',
        teacherRole: 'mapel',
        nip: '',
        phone: '',
        email: t.email || '',
        notes: 'Migrasi akun',
        isActive: true,
        createdAt: t.createdAt,
        updatedAt: now
      };
      data.teacherDirectory.push(migratedDir);
      dirMap[migratedDir.id] = migratedDir;
      t.teacherDirectoryId = migratedDir.id;
    } else {
      t.name = dirMap[t.teacherDirectoryId].name;
      if (dirMap[t.teacherDirectoryId].email) {
        t.email = dirMap[t.teacherDirectoryId].email;
      }
    }
  });

  const validClassIds = {};
  const usedClassSlugs = {};
  data.classes = (Array.isArray(data.classes) ? data.classes : []).map((c, ci) => {
    const cid = String(c.id || uid_('class'));
    validClassIds[cid] = true;
    const className = String(c.name || 'Kelas');
    const classSlug = uniqueSlug_(c.slug || className, usedClassSlugs, 'kelas-' + (ci + 1));
    const usedSubSlugs = {};
    const subjects = (Array.isArray(c.subjects) ? c.subjects : []).map((s, si) => {
      const buttons = (Array.isArray(s.buttons) ? s.buttons : []).map((b, bi) => ({
        id: String(b.id || uid_('btn')),
        name: String(b.name || 'Tautan'),
        url: String(b.url || ''),
        icon: String(b.icon || (b.nodeType === 'home' ? 'lucide:FolderKanban' : 'lucide:Link2')),
        color: normalizeColor_(b.color, '#2563EB'),
        isActive: b.isActive !== false,
        openNewTab: b.openNewTab !== false,
        parentId: String(b.parentId || ''),
        nodeType: ['home', 'content'].includes(b.nodeType) ? b.nodeType : 'content',
        contentMode: ['link', 'html'].includes(b.contentMode) ? b.contentMode : 'link',
        slug: String(b.slug || ''),
        sitePageId: String(b.sitePageId || ''),
        siteSlug: String(b.siteSlug || ''),
        order: Number(b.order || bi + 1),
        clickCount: Math.max(0, Number(b.clickCount || 0))
      }));
      const subName = String(s.name || 'Mata Pelajaran');
      return {
        id: String(s.id || uid_('subject')),
        name: subName,
        slug: uniqueSlug_(s.slug || subName, usedSubSlugs, 'mapel-' + (si + 1)),
        description: String(s.description || ''),
        icon: String(s.icon || 'lucide:BookOpen'),
        color: normalizeColor_(s.color, '#0891B2'),
        order: Number(s.order || si + 1),
        buttons: buttons
      };
    });
    return {
      id: cid,
      name: className,
      slug: classSlug,
      homeroomTeacherId: String(c.homeroomTeacherId || ''),
      teacher: String(c.teacher || ''),
      academicYear: String(c.academicYear || ''),
      description: String(c.description || ''),
      theme: 'custom',
      color: normalizeColor_(c.color || c.theme, '#4F46E5'),
      icon: String(c.icon || 'lucide:GraduationCap'),
      order: Number(c.order || ci + 1),
      updatedAt: String(c.updatedAt || now),
      subjects: subjects
    };
  });

  const teacherMap = {};
  data.teachers.forEach((t) => {
    t.classIds = t.classIds.filter((id) => validClassIds[id]);
    t.homeroomClassIds = t.homeroomClassIds.filter((id) => validClassIds[id]);
    t.homeroomClassIds.forEach((id) => {
      if (t.classIds.indexOf(id) === -1) t.classIds.push(id);
    });
    teacherMap[t.id] = t;
  });

  data.classes.forEach((c) => {
    if (!teacherMap[c.homeroomTeacherId]) {
      c.homeroomTeacherId = '';
      c.teacher = '';
    } else {
      const hr = teacherMap[c.homeroomTeacherId];
      c.teacher = hr.name;
      if (hr.classIds.indexOf(c.id) === -1) hr.classIds.push(c.id);
      if (hr.homeroomClassIds.indexOf(c.id) === -1) hr.homeroomClassIds.push(c.id);
    }
  });

  data.recycleBin = (Array.isArray(data.recycleBin) ? data.recycleBin : []).slice(0, KL_CONFIG.MAX_TRASH_ITEMS);
  data.auditLog = (Array.isArray(data.auditLog) ? data.auditLog : []).slice(0, KL_CONFIG.MAX_AUDIT_LOG);
  data.accountHistory = (Array.isArray(data.accountHistory) ? data.accountHistory : []).slice(0, KL_CONFIG.MAX_ACCOUNT_HISTORY);
  data.recoveryPoints = (Array.isArray(data.recoveryPoints) ? data.recoveryPoints : []).slice(0, KL_CONFIG.MAX_RECOVERY_POINTS);
  data.metadata = data.metadata && typeof data.metadata === 'object' ? data.metadata : {};
  data.metadata.schemaVersion = KL_CONFIG.SCHEMA_VERSION;
  data.metadata.createdAt = String(data.metadata.createdAt || now);
  data.metadata.updatedAt = String(data.metadata.updatedAt || now);

  return data;
}

function writeFullDb_(db, sections) {
  const ss = getSpreadsheet_();
  const normalized = normalizeData_(db);
  const writeSet = sections ? sections : {
    AppConfig: true, TeacherDirectory: true, Teachers: true, Classes: true,
    Subjects: true, Buttons: true, RecycleBin: true, AuditLog: true, AccountHistory: true
  };
  const now = nowIso_();

  if (writeSet.AppConfig) {
    const cfgPairs = [
      ['appName', normalized.app.name],
      ['schoolName', normalized.app.schoolName],
      ['version', normalized.app.version],
      ['tagline', normalized.app.tagline],
      ['logoSource', normalized.app.logo.source],
      ['logoUrl', normalized.app.logo.url],
      ['logoDriveFileId', normalized.app.logo.driveFileId || ''],
      ['logoFileName', normalized.app.logo.fileName || ''],
      ['logoUpdatedAt', normalized.app.logo.updatedAt || ''],
      ['superAdminId', normalized.app.superAdmin.id],
      ['superAdminName', normalized.app.superAdmin.name],
      ['superAdminUsername', normalized.app.superAdmin.username],
      ['superAdminEmail', normalized.app.superAdmin.email || ''],
      ['superAdminPasswordHash', normalized.app.superAdmin.passwordHash],
      ['superAdminUpdatedAt', normalized.app.superAdmin.updatedAt],
      ['schemaVersion', String(normalized.metadata.schemaVersion)],
      ['createdAt', normalized.metadata.createdAt],
      ['updatedAt', normalized.metadata.updatedAt]
    ].map((pair) => [pair[0], pair[1], now]);
    writeSheetRows_(ss.getSheetByName('AppConfig'), KL_SHEETS.AppConfig, cfgPairs);
  }

  if (writeSet.TeacherDirectory) {
    const dirRows = normalized.teacherDirectory.map((t) => [
      t.id, t.name, t.nip, t.phone, t.notes, t.isActive, t.createdAt, t.updatedAt,
      t.schoolName || '', t.teacherRole || 'mapel', t.email || ''
    ]);
    writeSheetRows_(ss.getSheetByName('TeacherDirectory'), KL_SHEETS.TeacherDirectory, dirRows);
  }

  if (writeSet.Teachers) {
    const tRows = normalized.teachers.map((t) => [
      t.id, t.teacherDirectoryId, t.name, t.username, t.passwordHash, t.isActive,
      JSON.stringify(t.classIds), JSON.stringify(t.homeroomClassIds), t.createdAt, t.updatedAt, t.lastLoginAt || '',
      t.email || ''
    ]);
    writeSheetRows_(ss.getSheetByName('Teachers'), KL_SHEETS.Teachers, tRows);
  }

  if (writeSet.Classes) {
    const cRows = normalized.classes.map((c) => [
      c.id, c.name, c.homeroomTeacherId, c.teacher, c.academicYear, c.description, c.color, c.icon, c.order, c.updatedAt, c.slug || ''
    ]);
    writeSheetRows_(ss.getSheetByName('Classes'), KL_SHEETS.Classes, cRows);
  }

  if (writeSet.Subjects) {
    const sRows = [];
    normalized.classes.forEach((c) => {
      (c.subjects || []).forEach((s) => {
        sRows.push([s.id, c.id, s.name, s.description, s.icon, s.color, s.order, c.updatedAt, s.slug || '']);
      });
    });
    writeSheetRows_(ss.getSheetByName('Subjects'), KL_SHEETS.Subjects, sRows);
  }

  if (writeSet.Buttons) {
    const bRows = [];
    normalized.classes.forEach((c) => {
      (c.subjects || []).forEach((s) => {
        (s.buttons || []).forEach((b) => {
          bRows.push([
            b.id, c.id, s.id, b.parentId || '', b.nodeType, b.contentMode, b.name,
            b.url || '', b.slug || '', b.sitePageId || '', b.siteSlug || '',
            b.icon, b.color, b.isActive, b.openNewTab, b.order, b.clickCount || 0, now
          ]);
        });
      });
    });
    writeSheetRows_(ss.getSheetByName('Buttons'), KL_SHEETS.Buttons, bRows);
  }

  if (writeSet.RecycleBin) {
    const rRows = normalized.recycleBin.map((r) => [
      r.id, r.type, r.label, r.deletedAt, JSON.stringify(r.payload || {}), JSON.stringify(r.context || {})
    ]);
    writeSheetRows_(ss.getSheetByName('RecycleBin'), KL_SHEETS.RecycleBin, rRows);
  }

  if (writeSet.AuditLog) {
    const aRows = normalized.auditLog.map((a) => [
      a.id, a.createdAt, a.action, a.detail, a.userId || '', a.userType || '', a.userName || ''
    ]);
    writeSheetRows_(ss.getSheetByName('AuditLog'), KL_SHEETS.AuditLog, aRows);
  }

  if (writeSet.AccountHistory) {
    const hRows = normalized.accountHistory.map((h) => [
      h.id, h.createdAt, h.userId, h.userName, h.actorId, h.actorType, h.actorName, JSON.stringify(h.changes || [])
    ]);
    writeSheetRows_(ss.getSheetByName('AccountHistory'), KL_SHEETS.AccountHistory, hRows);
  }

  invalidatePublicCache_();
  return normalized;
}

function invalidatePublicCache_() {
  try {
    CacheService.getScriptCache().remove('kl_public_snapshot_v1');
  } catch (e) {}
}

function addAudit_(db, action, detail, session) {
  db.auditLog = Array.isArray(db.auditLog) ? db.auditLog : [];
  db.auditLog.unshift({
    id: uid_('audit'),
    createdAt: nowIso_(),
    action: String(action || 'update'),
    detail: String(detail || ''),
    userId: session ? session.userId : '',
    userType: session ? session.type : '',
    userName: session ? session.userName : ''
  });
  db.auditLog = db.auditLog.slice(0, KL_CONFIG.MAX_AUDIT_LOG);
}

function validateButtonHierarchy_(db) {
  const homeSlugs = {};
  (db.classes || []).forEach((cls) => {
    (cls.subjects || []).forEach((sub) => {
      const buttons = Array.isArray(sub.buttons) ? sub.buttons : [];
      const byId = {};
      buttons.forEach((b) => { byId[b.id] = b; });
      buttons.forEach((b) => {
        if (b.nodeType === 'home') {
          const slug = String(b.slug || '').toLowerCase().trim();
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
            throw new Error('Setiap Rumah harus memiliki slug yang valid.');
          }
          if (homeSlugs[slug]) {
            throw new Error('Slug Rumah sudah digunakan: ' + slug);
          }
          homeSlugs[slug] = true;
        }
        const visited = {};
        visited[b.id] = true;
        let cursor = String(b.parentId || '');
        while (cursor) {
          if (!byId[cursor]) throw new Error('Ada tombol yang merujuk ke Rumah induk yang tidak ditemukan.');
          if (visited[cursor]) throw new Error('Susunan Rumah dan Isi Konten tidak boleh membentuk lingkaran.');
          visited[cursor] = true;
          cursor = String(byId[cursor].parentId || '');
        }
      });
    });
  });
}

function buildPublicData_(db) {
  const app = {
    name: db.app.name,
    schoolName: db.app.schoolName,
    tagline: db.app.tagline,
    logo: {
      source: db.app.logo.source,
      url: db.app.logo.url,
      driveFileId: db.app.logo.driveFileId || '',
      fileName: db.app.logo.fileName || '',
      updatedAt: db.app.logo.updatedAt || ''
    }
  };
  const classes = (db.classes || []).map((c) => {
    const subjects = (c.subjects || []).map((s) => {
      const activeButtons = (s.buttons || []).filter((b) => {
        if (!b.isActive) return false;
        if (b.nodeType === 'home') return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.slug || '');
        if (b.contentMode === 'html') return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.siteSlug || '');
        return isSafeUrl_(b.url);
      });
      return {
        id: s.id,
        name: s.name,
        slug: s.slug || slugify_(s.name, 'mapel'),
        description: s.description,
        icon: s.icon,
        color: s.color,
        order: s.order,
        buttons: activeButtons
      };
    });
    return {
      id: c.id,
      name: c.name,
      slug: c.slug || slugify_(c.name, 'kelas'),
      teacher: c.teacher || 'Wali kelas belum diisi',
      academicYear: c.academicYear,
      description: c.description,
      color: c.color,
      icon: c.icon,
      order: c.order,
      subjects: subjects
    };
  });
  return { app: app, classes: classes };
}

function sanitizeForClient_(db, session) {
  const safe = JSON.parse(JSON.stringify(db));
  if (safe.app && safe.app.superAdmin) {
    delete safe.app.superAdmin.passwordHash;
  }
  (safe.teachers || []).forEach((t) => {
    delete t.passwordHash;
  });

  if (session && session.type === 'teacher') {
    let actor = null;
    for (let i = 0; i < (db.teachers || []).length; i++) {
      if (db.teachers[i].id === session.userId) {
        actor = db.teachers[i];
        break;
      }
    }
    const allowedMap = {};
    if (actor) {
      (actor.classIds || []).concat(actor.homeroomClassIds || []).forEach((cid) => {
        allowedMap[cid] = true;
      });
    }
    safe.classes = (safe.classes || []).filter((c) => Boolean(allowedMap[c.id]));
    safe.teacherDirectory = actor
      ? (safe.teacherDirectory || []).filter((d) => d.id === actor.teacherDirectoryId)
      : [];
    safe.teachers = actor ? [JSON.parse(JSON.stringify(actor))] : [];
    safe.teachers.forEach((t) => delete t.passwordHash);
    safe.recycleBin = [];
    safe.auditLog = [];
    safe.accountHistory = [];
    safe.recoveryPoints = [];
    safe.app.superAdmin = { id: 'super-admin', name: 'Administrator', username: '', email: '' };
    safe.registrations = [];
    safe.pendingRegistrationsCount = 0;
  } else {
    const regs = readRegistrations_();
    safe.registrations = regs;
    safe.pendingRegistrationsCount = regs.filter((r) => r.status === 'pending').length;
  }

  return safe;
}

function readRegistrations_() {
  const ss = getSpreadsheet_();
  const rows = readSheetObjects_(ss.getSheetByName('TeacherRegistrations'), KL_SHEETS.TeacherRegistrations);
  return rows
    .map((r) => ({
      id: String(r.id || ''),
      name: String(r.name || ''),
      schoolName: String(r.schoolName || ''),
      teacherRole: normalizeTeacherRole_(r.teacherRole),
      phone: String(r.phone || ''),
      nip: String(r.nip || ''),
      email: String(r.email || '').trim().toLowerCase(),
      status: ['pending', 'approved', 'rejected'].includes(String(r.status)) ? String(r.status) : 'pending',
      rejectionReason: String(r.rejectionReason || ''),
      notes: String(r.notes || ''),
      createdAt: String(r.createdAt || ''),
      reviewedAt: String(r.reviewedAt || ''),
      reviewedBy: String(r.reviewedBy || ''),
      directoryTeacherId: String(r.directoryTeacherId || ''),
      teacherAccountId: String(r.teacherAccountId || '')
    }))
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

function writeRegistrations_(list) {
  const ss = getSpreadsheet_();
  const rows = (list || []).map((r) => [
    r.id, r.name, r.schoolName || '', normalizeTeacherRole_(r.teacherRole),
    r.phone || '', r.nip || '', r.email || '', r.status || 'pending',
    r.rejectionReason || '', r.notes || '', r.createdAt || nowIso_(),
    r.reviewedAt || '', r.reviewedBy || '', r.directoryTeacherId || '', r.teacherAccountId || ''
  ]);
  writeSheetRows_(ss.getSheetByName('TeacherRegistrations'), KL_SHEETS.TeacherRegistrations, rows);
}

function readPasswordResets_() {
  const ss = getSpreadsheet_();
  const rows = readSheetObjects_(ss.getSheetByName('PasswordResets'), KL_SHEETS.PasswordResets);
  return rows.map((r) => ({
    id: String(r.id || ''),
    userId: String(r.userId || ''),
    userType: String(r.userType || 'teacher'),
    email: String(r.email || '').trim().toLowerCase(),
    otpHash: String(r.otpHash || ''),
    expiresAt: String(r.expiresAt || ''),
    usedAt: String(r.usedAt || ''),
    attempts: Number(r.attempts || 0),
    createdAt: String(r.createdAt || '')
  }));
}

function writePasswordResets_(list) {
  const ss = getSpreadsheet_();
  const nowMs = Date.now();
  const recent = (list || []).filter((item) => {
    const exp = new Date(item.expiresAt || 0).getTime();
    return exp > nowMs - 86400000; // simpan maksimal 24 jam ke belakang
  });
  const rows = recent.map((r) => [
    r.id, r.userId, r.userType, r.email, r.otpHash,
    r.expiresAt, r.usedAt || '', Number(r.attempts || 0), r.createdAt || nowIso_()
  ]);
  writeSheetRows_(ss.getSheetByName('PasswordResets'), KL_SHEETS.PasswordResets, rows);
}
