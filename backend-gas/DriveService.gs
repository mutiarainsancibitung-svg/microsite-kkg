/**
 * DriveService.gs — Pengelola Google Drive (HTML_Pages, School_Assets, Backups_Recovery)
 */

function getOrCreateStorageFolders_() {
  const props = PropertiesService.getScriptProperties();
  let rootId = KL_CONFIG.MANUAL_DRIVE_ROOT_ID || props.getProperty('KL_DRIVE_ROOT_ID');
  let root = null;

  if (rootId) {
    try {
      const candidate = DriveApp.getFolderById(rootId);
      if (!candidate.isTrashed()) root = candidate;
    } catch (e) {
      root = null;
    }
  }

  if (!root) {
    const existing = DriveApp.getFoldersByName(KL_CONFIG.DEFAULT_DRIVE_FOLDER_NAME);
    while (existing.hasNext()) {
      const f = existing.next();
      if (!f.isTrashed()) {
        root = f;
        break;
      }
    }
    if (!root) {
      root = DriveApp.createFolder(KL_CONFIG.DEFAULT_DRIVE_FOLDER_NAME);
    }
    props.setProperty('KL_DRIVE_ROOT_ID', root.getId());
  }

  const ensureSub = (propKey, folderName) => {
    const subId = props.getProperty(propKey);
    if (subId) {
      try {
        const sub = DriveApp.getFolderById(subId);
        if (!sub.isTrashed()) return sub;
      } catch (e) {
        // lanjut cari/buat baru
      }
    }
    const it = root.getFoldersByName(folderName);
    let folder = null;
    while (it.hasNext()) {
      const candidate = it.next();
      if (!candidate.isTrashed()) {
        folder = candidate;
        break;
      }
    }
    if (!folder) {
      folder = root.createFolder(folderName);
    }
    props.setProperty(propKey, folder.getId());
    return folder;
  };

  return {
    root: root,
    htmlPages: ensureSub('KL_FOLDER_HTML_ID', KL_CONFIG.SUBFOLDERS.HTML_PAGES),
    schoolAssets: ensureSub('KL_FOLDER_ASSETS_ID', KL_CONFIG.SUBFOLDERS.SCHOOL_ASSETS),
    backupsRecovery: ensureSub('KL_FOLDER_BACKUPS_ID', KL_CONFIG.SUBFOLDERS.BACKUPS_RECOVERY)
  };
}

function saveHtmlPageFile_(pageId, slug, htmlContent, existingDriveFileId) {
  const folders = getOrCreateStorageFolders_();
  const safeName = (pageId || 'page') + '_' + (slug || 'content') + '.html';
  const bytes = Utilities.newBlob(htmlContent, 'text/html; charset=utf-8').getBytes().length;

  if (bytes > KL_CONFIG.MAX_HTML_BYTES) {
    throw new Error('Ukuran kode HTML melebihi batas 1 MB.');
  }

  let file = null;
  if (existingDriveFileId) {
    try {
      const existing = DriveApp.getFileById(existingDriveFileId);
      if (!existing.isTrashed()) {
        existing.setName(safeName);
        existing.setContent(htmlContent);
        file = existing;
      }
    } catch (e) {
      file = null;
    }
  }

  if (!file) {
    file = folders.htmlPages.createFile(safeName, htmlContent, MimeType.HTML);
  }

  // Simpan cache cepat untuk HTML <= 90 KB
  if (bytes <= 90000) {
    try {
      CacheService.getScriptCache().put('kl_html_' + file.getId(), htmlContent, 3600);
    } catch (e) {
      // Cache optional
    }
  }

  return { driveFileId: file.getId(), htmlBytes: bytes };
}

function readHtmlPageFile_(driveFileId) {
  if (!driveFileId) return '';
  const cacheKey = 'kl_html_' + driveFileId;
  const cached = CacheService.getScriptCache().get(cacheKey);
  if (cached !== null) return cached;

  const file = DriveApp.getFileById(driveFileId);
  if (file.isTrashed()) throw new Error('File HTML di Google Drive telah dihapus.');
  const content = file.getBlob().getDataAsString('UTF-8');

  if (content.length <= 90000) {
    try {
      CacheService.getScriptCache().put(cacheKey, content, 3600);
    } catch (e) {
      // Cache optional
    }
  }
  return content;
}

function trashDriveFile_(driveFileId) {
  if (!driveFileId) return;
  try {
    CacheService.getScriptCache().remove('kl_html_' + driveFileId);
  } catch (e) {}
  try {
    const file = DriveApp.getFileById(driveFileId);
    if (!file.isTrashed()) file.setTrashed(true);
  } catch (e) {
    Logger.log('Gagal memindahkan file Drive ke trash: ' + e.message);
  }
}

function uploadSchoolLogoToDrive_(dataUrl, fileName) {
  const match = String(dataUrl || '').match(/^data:(image\/(?:png|jpeg|jpg|gif|webp|svg\+xml));base64,(.+)$/i);
  if (!match) {
    throw new Error('Format file logo tidak valid. Gunakan PNG, JPG, GIF, WEBP, atau SVG.');
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Body = match[2];
  const bytes = Utilities.base64Decode(base64Body);
  if (bytes.length > KL_CONFIG.MAX_LOGO_BYTES) {
    throw new Error('Ukuran logo maksimal 500 KB.');
  }

  const folders = getOrCreateStorageFolders_();
  const safeFileName = 'school-logo-' + Date.now() + '-' + String(fileName || 'logo').replace(/[^a-zA-Z0-9._-]/g, '_');
  const blob = Utilities.newBlob(bytes, mimeType, safeFileName);
  const file = folders.schoolAssets.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    Logger.log('Catatan permission sharing logo: ' + e.message);
  }

  const fileId = file.getId();
  return {
    driveFileId: fileId,
    fileName: safeFileName,
    url: 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fileId) + '&sz=w1200'
  };
}

function saveJsonSnapshotToDrive_(fileName, payloadObj) {
  const folders = getOrCreateStorageFolders_();
  const jsonText = JSON.stringify(payloadObj, null, 2);
  const file = folders.backupsRecovery.createFile(fileName, jsonText, MimeType.PLAIN_TEXT);
  return file.getId();
}

function readJsonSnapshotFromDrive_(driveFileId) {
  if (!driveFileId) throw new Error('ID file snapshot Drive tidak ditemukan.');
  const file = DriveApp.getFileById(driveFileId);
  if (file.isTrashed()) throw new Error('File snapshot Drive sudah dihapus.');
  return JSON.parse(file.getBlob().getDataAsString('UTF-8'));
}
