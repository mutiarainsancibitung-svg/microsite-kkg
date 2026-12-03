import { LIMITS, SCHEMA_VERSION } from '../config/constants';
import { normalizeHexColor } from './colorUtils';
import { gasClient } from './gasClient';
import { normalizeTeacherRole, slugify } from './validation';

function resolveUniqueSlug(rawOrName, usedSet, fallback) {
  const base = slugify(rawOrName || fallback, fallback).slice(0, 72);
  let candidate = base;
  let suffix = 2;
  while (usedSet.has(candidate)) {
    candidate = `${base.slice(0, 65)}-${suffix++}`;
  }
  usedSet.add(candidate);
  return candidate;
}

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function nowIso() {
  return new Date().toISOString();
}

export function uid(prefix = 'id') {
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().split('-')[0]
    : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function formatDate(iso) {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return '-';
  }
}

export function formatBytes(bytes) {
  const size = Number(bytes || 0);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

export function initials(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('') || '?';
}

export function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCsv(rows, filename) {
  const escapeCsv = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
  const csv = `\ufeff${rows.map((r) => r.map(escapeCsv).join(',')).join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function usernameFromName(name) {
  const words = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean)
    .slice(0, 2);
  return words.join('.').slice(0, 40) || 'guru';
}

export function generateTemporaryPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint32Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i += 1) bytes[i] = Math.floor(Math.random() * 0xffffffff);
  }
  return `Kl${Array.from(bytes, (v) => chars[v % chars.length]).join('')}`;
}

export function normalizeAppData(data) {
  const safe = data && typeof data === 'object' ? clone(data) : {};
  const now = nowIso();
  safe.app = safe.app && typeof safe.app === 'object' ? safe.app : {};
  safe.app.name = String(safe.app.name || 'KelasLink Corporate');
  safe.app.schoolName = String(safe.app.schoolName || 'Portal Sekolah');
  safe.app.version = '11.0';
  safe.app.tagline = String(safe.app.tagline || 'Satu portal terpusat untuk seluruh sumber belajar digital.');
  const logo = safe.app.logo && typeof safe.app.logo === 'object' ? safe.app.logo : {};
  safe.app.logo = {
    source: ['none', 'url', 'upload'].includes(logo.source) ? logo.source : 'none',
    url: String(logo.url || ''),
    driveFileId: String(logo.driveFileId || ''),
    dataUrl: String(logo.dataUrl || ''),
    fileName: String(logo.fileName || ''),
    updatedAt: String(logo.updatedAt || '')
  };
  safe.app.superAdmin = safe.app.superAdmin && typeof safe.app.superAdmin === 'object' ? safe.app.superAdmin : {};
  safe.app.superAdmin.id = String(safe.app.superAdmin.id || 'super-admin');
  safe.app.superAdmin.name = String(safe.app.superAdmin.name || 'Super Admin Sekolah');
  safe.app.superAdmin.username = String(safe.app.superAdmin.username || 'superadmin').toLowerCase();
  safe.app.superAdmin.email = String(safe.app.superAdmin.email || '').trim().toLowerCase();
  safe.app.superAdmin.passwordHash = String(safe.app.superAdmin.passwordHash || '');
  safe.app.superAdmin.updatedAt = String(safe.app.superAdmin.updatedAt || now);

  safe.teacherDirectory = (Array.isArray(safe.teacherDirectory) ? safe.teacherDirectory : []).map((d) => ({
    ...d,
    schoolName: String(d.schoolName || ''),
    teacherRole: normalizeTeacherRole(d.teacherRole),
    email: String(d.email || '').trim().toLowerCase()
  }));
  safe.teachers = (Array.isArray(safe.teachers) ? safe.teachers : []).map((t) => ({
    ...t,
    email: String(t.email || '').trim().toLowerCase()
  }));
  safe.registrations = Array.isArray(safe.registrations) ? safe.registrations : [];
  safe.pendingRegistrationsCount = Number(
    safe.pendingRegistrationsCount ?? safe.registrations.filter((r) => r.status === 'pending').length
  );
  safe.classes = Array.isArray(safe.classes) ? safe.classes : [];
  const usedClassSlugs = new Set();
  safe.classes.forEach((cls, ci) => {
    cls.id = String(cls.id || uid('class'));
    cls.name = String(cls.name || 'Kelas');
    cls.slug = resolveUniqueSlug(cls.slug || cls.name, usedClassSlugs, `kelas-${ci + 1}`);
    cls.homeroomTeacherId = String(cls.homeroomTeacherId || '');
    cls.teacher = String(cls.teacher || '');
    cls.academicYear = String(cls.academicYear || '');
    cls.description = String(cls.description || '');
    cls.color = normalizeHexColor(cls.color || cls.theme, '#0E8A8D');
    cls.icon = String(cls.icon || 'lucide:GraduationCap');
    cls.order = Number(cls.order || ci + 1);
    cls.updatedAt = String(cls.updatedAt || now);
    cls.subjects = Array.isArray(cls.subjects) ? cls.subjects : [];
    const usedSubSlugs = new Set();
    cls.subjects.forEach((sub, si) => {
      sub.id = String(sub.id || uid('subject'));
      sub.name = String(sub.name || 'Mata Pelajaran');
      sub.slug = resolveUniqueSlug(sub.slug || sub.name, usedSubSlugs, `mapel-${si + 1}`);
      sub.description = String(sub.description || '');
      sub.icon = String(sub.icon || 'lucide:BookOpen');
      sub.color = normalizeHexColor(sub.color, '#2BB673');
      sub.order = Number(sub.order || si + 1);
      sub.buttons = Array.isArray(sub.buttons) ? sub.buttons : [];
      sub.buttons.forEach((btn, bi) => {
        btn.id = String(btn.id || uid('btn'));
        btn.name = String(btn.name || 'Tautan');
        btn.url = String(btn.url || '');
        btn.icon = String(btn.icon || (btn.nodeType === 'home' ? 'lucide:FolderKanban' : 'lucide:Link2'));
        btn.color = normalizeHexColor(btn.color, '#0E8A8D');
        btn.isActive = btn.isActive !== false;
        btn.openNewTab = btn.openNewTab !== false;
        btn.parentId = String(btn.parentId || '');
        btn.nodeType = ['home', 'content'].includes(btn.nodeType) ? btn.nodeType : 'content';
        btn.contentMode = ['link', 'html'].includes(btn.contentMode) ? btn.contentMode : 'link';
        btn.slug = String(btn.slug || '');
        btn.sitePageId = String(btn.sitePageId || '');
        btn.siteSlug = String(btn.siteSlug || '');
        btn.order = Number(btn.order || bi + 1);
        btn.clickCount = Math.max(0, Number(btn.clickCount || 0));
      });
    });
  });

  safe.recycleBin = Array.isArray(safe.recycleBin) ? safe.recycleBin.slice(0, LIMITS.MAX_TRASH_ITEMS) : [];
  safe.auditLog = Array.isArray(safe.auditLog) ? safe.auditLog.slice(0, LIMITS.MAX_AUDIT_LOG) : [];
  safe.accountHistory = Array.isArray(safe.accountHistory) ? safe.accountHistory.slice(0, LIMITS.MAX_ACCOUNT_HISTORY) : [];
  safe.recoveryPoints = Array.isArray(safe.recoveryPoints) ? safe.recoveryPoints : [];
  safe.metadata = safe.metadata && typeof safe.metadata === 'object' ? safe.metadata : {};
  safe.metadata.schemaVersion = SCHEMA_VERSION;
  safe.metadata.createdAt = String(safe.metadata.createdAt || now);
  safe.metadata.updatedAt = String(safe.metadata.updatedAt || now);
  return safe;
}

export function countSummary(data) {
  const classes = data?.classes || [];
  const subjects = classes.reduce((s, c) => s + (c.subjects || []).length, 0);
  const buttons = classes.reduce(
    (s, c) => s + (c.subjects || []).reduce((acc, sub) => acc + (sub.buttons || []).length, 0),
    0
  );
  const totalClicks = classes.reduce(
    (s, c) =>
      s +
      (c.subjects || []).reduce(
        (acc, sub) => acc + (sub.buttons || []).reduce((k, b) => k + Number(b.clickCount || 0), 0),
        0
      ),
    0
  );
  return {
    classes: classes.length,
    subjects,
    buttons,
    totalClicks,
    directoryTeachers: (data?.teacherDirectory || []).length,
    teachers: (data?.teachers || []).length,
    trash: (data?.recycleBin || []).length
  };
}

export function getAccessibleClasses(data, session) {
  if (!data) return [];
  const sorted = [...(data.classes || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  if (session?.type === 'superadmin') return sorted;
  const teacher = (data.teachers || []).find((t) => t.id === session?.userId);
  if (!teacher || !teacher.isActive) return [];
  const allowed = new Set([...(teacher.classIds || []), ...(teacher.homeroomClassIds || [])]);
  return sorted.filter((c) => allowed.has(c.id));
}

export function getHomeroomTeacher(data, classItem) {
  if (!classItem) return null;
  const account = (data?.teachers || []).find((t) => t.id === classItem.homeroomTeacherId);
  if (!account) return null;
  const master = (data?.teacherDirectory || []).find((d) => d.id === account.teacherDirectoryId);
  return master ? { ...account, name: master.name } : account;
}

export function addToRecycleBin(data, type, label, payload, context = {}) {
  data.recycleBin = Array.isArray(data.recycleBin) ? data.recycleBin : [];
  data.recycleBin.unshift({
    id: uid('trash'),
    type: String(type || 'item'),
    label: String(label || 'Item terhapus'),
    deletedAt: nowIso(),
    payload: clone(payload),
    context: clone(context)
  });
  data.recycleBin = data.recycleBin.slice(0, LIMITS.MAX_TRASH_ITEMS);
}

export function addAccountHistory(data, entry) {
  if (!entry || !Array.isArray(entry.changes) || !entry.changes.length) return;
  data.accountHistory = Array.isArray(data.accountHistory) ? data.accountHistory : [];
  data.accountHistory.unshift({
    id: uid('acchist'),
    createdAt: nowIso(),
    userId: String(entry.userId || ''),
    userName: String(entry.userName || 'Pengguna'),
    actorId: String(entry.actorId || ''),
    actorType: String(entry.actorType || ''),
    actorName: String(entry.actorName || ''),
    changes: entry.changes
  });
  data.accountHistory = data.accountHistory.slice(0, LIMITS.MAX_ACCOUNT_HISTORY);
}

export const apiService = {
  getPublicData: () => gasClient.call('apiGetPublicData', []),
  getPublishedClassPages: (classId) => gasClient.call('apiGetPublishedClassPages', [classId]),
  getSitePagePublic: (slug) => gasClient.call('apiGetSitePagePublic', [slug]),
  trackClick: (classId, subjectId, buttonId) => gasClient.call('apiTrackClick', [classId, subjectId, buttonId]),
  registerTeacher: (payload) => gasClient.call('apiRegisterTeacher', [payload]),
  requestPasswordReset: (identifier) => gasClient.call('apiRequestPasswordReset', [identifier]),
  confirmPasswordReset: (identifier, otpCode, newPassword) => gasClient.call('apiConfirmPasswordReset', [identifier, otpCode, newPassword]),
  login: (username, password) => gasClient.call('apiLogin', [username, password]),
  logout: (token) => gasClient.call('apiLogout', [token]),
  getRegistrations: (token) => gasClient.call('apiGetRegistrations', [token]),
  verifyRegistration: (token, id, decision, options = {}) => gasClient.call('apiVerifyRegistration', [token, id, decision, options]),
  getAdminData: (token) => gasClient.call('apiGetAdminData', [token]),
  saveData: (token, payload) => gasClient.call('apiSaveData', [token, payload]),
  hashPassword: async (token, pwd) => (await gasClient.call('apiHashPassword', [token, pwd])).passwordHash,
  hashPasswords: async (token, pwds) => (await gasClient.call('apiHashPasswords', [token, pwds])).passwordHashes,
  generateBulkAccounts: (token) => gasClient.call('apiGenerateTeacherAccounts', [token]),
  sitePageList: (token) => gasClient.call('apiSitePageList', [token]),
  sitePageGet: (token, id) => gasClient.call('apiSitePageGet', [token, id]),
  sitePageSave: (token, payload) => gasClient.call('apiSitePageSave', [token, payload]),
  sitePageDelete: (token, id) => gasClient.call('apiSitePageDelete', [token, id]),
  buttonSave: (token, classId, subjectId, button, html) => gasClient.call('apiButtonSave', [token, classId, subjectId, button, html || '']),
  buttonDelete: (token, classId, subjectId, buttonId) => gasClient.call('apiButtonDelete', [token, classId, subjectId, buttonId]),
  uploadLogoToDrive: (token, dataUrl, fileName) => gasClient.call('apiUploadLogoToDrive', [token, dataUrl, fileName]),
  exportBackup: (token, saveToDrive = false) => gasClient.call('apiExportBackup', [token, saveToDrive]),
  importBackup: (token, rawJson, mode = 'replace') => gasClient.call('apiImportBackup', [token, rawJson, mode]),
  createRecoveryPoint: (token, reason) => gasClient.call('apiCreateRecoveryPoint', [token, reason]),
  restoreRecoveryPoint: (token, id) => gasClient.call('apiRestoreRecoveryPoint', [token, id]),
  deleteRecoveryPoint: (token, id) => gasClient.call('apiDeleteRecoveryPoint', [token, id])
};
