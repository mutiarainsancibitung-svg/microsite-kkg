/**
 * KelasLink Corporate v11.0 — Google Apps Script Configuration & Auto-Provisioner
 * Menyiapkan database Google Sheets (13 tab) dan folder Google Drive secara otomatis.
 */

const KL_CONFIG = {
  APP_NAME: 'KelasLink Corporate',
  SCHEMA_VERSION: 11,
  DEFAULT_SPREADSHEET_NAME: 'KelasLink_DB',
  DEFAULT_DRIVE_FOLDER_NAME: 'KelasLink_Storage',
  SUBFOLDERS: {
    HTML_PAGES: 'HTML_Pages',
    SCHOOL_ASSETS: 'School_Assets',
    BACKUPS_RECOVERY: 'Backups_Recovery'
  },
  SESSION_TTL_SECONDS: 21600, // 6 jam
  PUBLIC_CACHE_TTL_SECONDS: 600, // 10 menit
  MAX_LOGIN_ATTEMPTS: 6,
  LOGIN_LOCK_MINUTES: 15,
  MAX_HTML_BYTES: 1048576, // 1 MB
  MAX_LOGO_BYTES: 512000, // 500 KB
  MAX_TRASH_ITEMS: 50,
  MAX_AUDIT_LOG: 200,
  MAX_ACCOUNT_HISTORY: 250,
  MAX_RECOVERY_POINTS: 15,
  OTP_TTL_MINUTES: 15,
  // Opsional: isi ID manual jika ingin mengikat ke Spreadsheet/Folder tertentu.
  // Jika dikosongkan, sistem menyimpan ID otomatis ke ScriptProperties saat setupDatabase().
  MANUAL_SPREADSHEET_ID: '',
  MANUAL_DRIVE_ROOT_ID: ''
};

let KL_SCHEMA_READY_ = false;

const KL_SHEETS = {
  AppConfig: ['key', 'value', 'updatedAt'],
  TeacherDirectory: ['id', 'name', 'nip', 'phone', 'notes', 'isActive', 'createdAt', 'updatedAt', 'schoolName', 'teacherRole', 'email'],
  Teachers: ['id', 'teacherDirectoryId', 'name', 'username', 'passwordHash', 'isActive', 'classIdsJson', 'homeroomClassIdsJson', 'createdAt', 'updatedAt', 'lastLoginAt', 'email'],
  TeacherRegistrations: ['id', 'name', 'schoolName', 'teacherRole', 'phone', 'nip', 'email', 'status', 'rejectionReason', 'notes', 'createdAt', 'reviewedAt', 'reviewedBy', 'directoryTeacherId', 'teacherAccountId'],
  PasswordResets: ['id', 'userId', 'userType', 'email', 'otpHash', 'expiresAt', 'usedAt', 'attempts', 'createdAt'],
  Classes: ['id', 'name', 'homeroomTeacherId', 'teacherName', 'academicYear', 'description', 'color', 'icon', 'order', 'updatedAt', 'slug'],
  Subjects: ['id', 'classId', 'name', 'description', 'icon', 'color', 'order', 'updatedAt', 'slug'],
  Buttons: ['id', 'classId', 'subjectId', 'parentId', 'nodeType', 'contentMode', 'name', 'url', 'slug', 'sitePageId', 'siteSlug', 'icon', 'color', 'isActive', 'openNewTab', 'order', 'clickCount', 'updatedAt'],
  SitePagesMeta: ['id', 'title', 'slug', 'status', 'createdBy', 'classId', 'subjectId', 'contentType', 'driveFileId', 'htmlBytes', 'createdAt', 'updatedAt', 'publishedAt'],
  Sessions: ['tokenHash', 'userId', 'userType', 'userName', 'expiresAt', 'createdAt'],
  LoginAttempts: ['usernameHash', 'attempts', 'lockedUntil', 'updatedAt'],
  RecycleBin: ['id', 'type', 'label', 'deletedAt', 'payloadJson', 'contextJson'],
  AuditLog: ['id', 'createdAt', 'action', 'detail', 'userId', 'userType', 'userName'],
  AccountHistory: ['id', 'createdAt', 'userId', 'userName', 'actorId', 'actorType', 'actorName', 'changesJson'],
  RecoveryPoints: ['id', 'createdAt', 'reason', 'summaryJson', 'driveFileId']
};

/**
 * Jalankan fungsi ini satu kali dari Editor Apps Script untuk membuat
 * Google Spreadsheet (15 sheet), folder Google Drive, dan akun awal Super Admin.
 */
function setupDatabase() {
  const ss = getOrCreateSpreadsheet_();
  const folders = getOrCreateStorageFolders_();
  ensureDefaultConfig_(ss);
  KL_SCHEMA_READY_ = true;
  return {
    ok: true,
    spreadsheetId: ss.getId(),
    spreadsheetUrl: ss.getUrl(),
    driveRootFolderId: folders.root.getId(),
    driveRootFolderUrl: folders.root.getUrl(),
    defaultLogin: { username: 'superadmin', note: 'Default password awal: admin123 (segera ganti setelah login).' }
  };
}

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = KL_CONFIG.MANUAL_SPREADSHEET_ID || props.getProperty('KL_SPREADSHEET_ID');
  if (id) {
    try {
      const ss = SpreadsheetApp.openById(id);
      if (!KL_SCHEMA_READY_) {
        ensureAllSheets_(ss);
        KL_SCHEMA_READY_ = true;
      }
      return ss;
    } catch (err) {
      Logger.log('Spreadsheet ID tersimpan tidak dapat dibuka: ' + err.message);
    }
  }
  return getOrCreateSpreadsheet_();
}

function getOrCreateSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const existingId = KL_CONFIG.MANUAL_SPREADSHEET_ID || props.getProperty('KL_SPREADSHEET_ID');
  let ss = null;

  if (existingId) {
    try {
      ss = SpreadsheetApp.openById(existingId);
    } catch (e) {
      ss = null;
    }
  }

  if (!ss) {
    const files = DriveApp.getFilesByName(KL_CONFIG.DEFAULT_SPREADSHEET_NAME);
    if (files.hasNext()) {
      ss = SpreadsheetApp.open(files.next());
    } else {
      ss = SpreadsheetApp.create(KL_CONFIG.DEFAULT_SPREADSHEET_NAME);
    }
    props.setProperty('KL_SPREADSHEET_ID', ss.getId());
  }

  ensureAllSheets_(ss);
  ensureDefaultConfig_(ss);
  return ss;
}

function ensureAllSheets_(ss) {
  const names = Object.keys(KL_SHEETS);
  names.forEach((name) => {
    const headers = KL_SHEETS[name];
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground('#0F172A')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
    } else if (sheet.getLastColumn() < headers.length) {
      // Tambah kolom baru di sebelah kanan secara non-destruktif untuk spreadsheet versi sebelumnya
      const startCol = sheet.getLastColumn() + 1;
      const missingHeaders = headers.slice(startCol - 1);
      sheet.getRange(1, startCol, 1, missingHeaders.length)
        .setValues([missingHeaders])
        .setBackground('#0F172A')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
    }
  });

  // Hapus sheet default "Sheet1" jika sudah ada sheet aplikasi
  const sheet1 = ss.getSheetByName('Sheet1');
  if (sheet1 && ss.getSheets().length > 1) {
    try {
      ss.deleteSheet(sheet1);
    } catch (e) {
      // Abaikan jika gagal menghapus Sheet1
    }
  }
}

function ensureDefaultConfig_(ss) {
  const sheet = ss.getSheetByName('AppConfig');
  if (!sheet) return;
  const rows = readSheetObjects_(sheet, KL_SHEETS.AppConfig);
  const existingMap = {};
  rows.forEach((row) => {
    existingMap[row.key] = row.value;
  });

  if (existingMap.superAdminUsername && existingMap.superAdminPasswordHash) {
    return;
  }

  const now = nowIso_();
  const defaults = {
    appName: existingMap.appName || 'KelasLink Corporate',
    schoolName: existingMap.schoolName || 'Sekolah Unggulan Terpadu',
    version: '11.0',
    tagline: existingMap.tagline || 'Satu portal terpusat untuk seluruh sumber belajar digital.',
    logoSource: existingMap.logoSource || 'none',
    logoUrl: existingMap.logoUrl || '',
    logoDriveFileId: existingMap.logoDriveFileId || '',
    logoFileName: existingMap.logoFileName || '',
    logoUpdatedAt: existingMap.logoUpdatedAt || '',
    superAdminId: existingMap.superAdminId || 'super-admin',
    superAdminName: existingMap.superAdminName || 'Super Admin Sekolah',
    superAdminUsername: existingMap.superAdminUsername || 'superadmin',
    superAdminEmail: existingMap.superAdminEmail || '',
    superAdminPasswordHash: existingMap.superAdminPasswordHash || hashPassword_('admin123'),
    superAdminUpdatedAt: existingMap.superAdminUpdatedAt || now,
    schemaVersion: String(KL_CONFIG.SCHEMA_VERSION),
    createdAt: existingMap.createdAt || now,
    updatedAt: now
  };

  const values = Object.keys(defaults).map((k) => [k, defaults[k], now]);
  writeSheetRows_(sheet, KL_SHEETS.AppConfig, values);
}

function nowIso_() {
  return new Date().toISOString();
}

function uid_(prefix) {
  return (prefix || 'id') + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}

/**
 * Jalankan fungsi ini 1x di editor Apps Script agar Google memunculkan
 * popup "Review permissions" untuk izin kirim email (MailApp).
 */
function authorizeEmailScope() {
  const quota = MailApp.getRemainingDailyQuota();
  Logger.log('Izin MailApp aktif. Sisa kuota email hari ini: ' + quota);
  return { ok: true, remainingDailyQuota: quota };
}
