/**
 * Code.gs — HTTP Router (doGet / doPost), Dispatcher API & Concurrency Lock
 */

function doGet(e) {
  const params = (e && e.parameter) || {};

  // Opsional: jika user ingin menyajikan singlefile build langsung via Apps Script HtmlService
  if (params.mode === 'app') {
    try {
      return HtmlService.createHtmlOutputFromFile('App')
        .setTitle('KelasLink Corporate')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
        .addMetaTag('viewport', 'width=device-width, initial-scale=1');
    } catch (err) {
      return jsonOutput_({ ok: false, error: 'File App.html belum ditambahkan untuk mode HtmlService.' });
    }
  }

  if (params.action === 'getPublicData') {
    return jsonOutput_(apiGetPublicData_());
  }

  return jsonOutput_({
    ok: true,
    product: KL_CONFIG.APP_NAME,
    version: '11.0',
    backend: 'Google Apps Script + Google Sheets + Google Drive',
    timestamp: nowIso_()
  });
}

function doPost(e) {
  let body = {};
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    body = JSON.parse(raw);
  } catch (parseError) {
    return jsonOutput_({ error: 'Format request JSON tidak valid.' });
  }

  const action = String(body.action || '');
  const args = Array.isArray(body.args) ? body.args : [];

  const readOnlyActions = [
    'apiGetPublicData',
    'apiGetPublishedClassPages',
    'apiGetSitePagePublic',
    'apiGetAdminData',
    'apiGetRegistrations',
    'apiSitePageList',
    'apiSitePageGet'
  ];

  const needsLock = readOnlyActions.indexOf(action) === -1;
  const lock = needsLock ? LockService.getScriptLock() : null;

  try {
    if (lock) {
      lock.waitLock(15000);
    }
    const result = dispatchApi_(action, args);
    return jsonOutput_(result);
  } catch (err) {
    return jsonOutput_({ error: err && err.message ? err.message : 'Terjadi kesalahan pada server Apps Script.' });
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {}
    }
  }
}

function jsonOutput_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function apiGetPublicData_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('kl_public_snapshot_v1');
  if (cached) {
    const parsed = parseJsonSafe_(cached, null);
    if (parsed) return parsed;
  }
  const db = readFullDb_();
  const pub = buildPublicData_(db);
  try {
    cache.put('kl_public_snapshot_v1', JSON.stringify(pub), KL_CONFIG.PUBLIC_CACHE_TTL_SECONDS);
  } catch (e) {}
  return pub;
}

function apiTrackClick_(classId, subjectId, buttonId) {
  if (!classId || !subjectId || !buttonId) return { ok: false };
  const db = readFullDb_();
  let updated = false;
  const cls = (db.classes || []).find((c) => c.id === classId);
  if (cls) {
    const sub = (cls.subjects || []).find((s) => s.id === subjectId);
    if (sub) {
      const btn = (sub.buttons || []).find((b) => b.id === buttonId && b.isActive);
      if (btn) {
        btn.clickCount = Math.max(0, Number(btn.clickCount || 0)) + 1;
        updated = true;
      }
    }
  }
  if (updated) {
    writeFullDb_(db, { Buttons: true });
  }
  return { ok: updated };
}

function apiGetAdminData_(token) {
  const session = requireSession_(token);
  const db = readFullDb_();
  const user = safeUserFromDb_(db, session);
  if (!user) throw new Error('Akun tidak ditemukan. Silakan login kembali.');
  return { data: sanitizeForClient_(db, session), user: user };
}

function apiSaveData_(token, payload) {
  const session = requireSession_(token);
  if (!payload || typeof payload !== 'object') throw new Error('Data yang dikirim tidak valid.');

  const current = readFullDb_();
  const currentVersion = String((current.metadata && current.metadata.updatedAt) || '');
  const clientVersion = String((payload.metadata && payload.metadata.updatedAt) || '');
  const isStale = clientVersion && currentVersion && clientVersion !== currentVersion;

  if (isStale && session.type !== 'teacher') {
    throw new Error('Data baru saja diubah oleh sesi lain. Muat ulang dashboard sebelum menyimpan.');
  }

  let next;
  if (session.type === 'superadmin') {
    const incomingAdminHash = String((payload.app && payload.app.superAdmin && payload.app.superAdmin.passwordHash) || '').trim();
    next = normalizeData_(payload);
    next.app.superAdmin.id = current.app.superAdmin.id;
    next.app.superAdmin.passwordHash = current.app.superAdmin.passwordHash;
    if (incomingAdminHash) {
      if (!isValidPasswordHash_(incomingAdminHash)) throw new Error('Format hash password Super Admin tidak valid.');
      next.app.superAdmin.passwordHash = incomingAdminHash;
      if (incomingAdminHash !== current.app.superAdmin.passwordHash) {
        revokeUserSessionsExcept_(current.app.superAdmin.id, token);
      }
    }

    const oldMap = {};
    (current.teachers || []).forEach((t) => { oldMap[t.id] = t; });
    next.teachers.forEach((t) => {
      const old = oldMap[t.id];
      const incomingHash = String(t.passwordHash || '').trim();
      if (incomingHash) {
        if (!isValidPasswordHash_(incomingHash)) throw new Error('Format hash password akun guru tidak valid.');
        t.passwordHash = incomingHash;
      } else if (old) {
        t.passwordHash = old.passwordHash;
      } else {
        throw new Error('Akun guru baru harus memiliki password awal.');
      }

      if (old) {
        const permChanged =
          JSON.stringify(t.classIds) !== JSON.stringify(old.classIds) ||
          JSON.stringify(t.homeroomClassIds) !== JSON.stringify(old.homeroomClassIds);
        if (!t.isActive || permChanged || t.passwordHash !== old.passwordHash) {
          revokeUserSessions_(old.id);
        }
      }
    });
    next.recoveryPoints = current.recoveryPoints;
  } else {
    const actor = (current.teachers || []).find((t) => t.id === session.userId);
    if (!actor || !actor.isActive) throw new Error('Akun guru tidak aktif.');
    const allowed = {};
    (actor.classIds || []).concat(actor.homeroomClassIds || []).forEach((id) => { allowed[id] = true; });
    const submittedById = {};
    (payload.classes || []).forEach((c) => {
      if (c && c.id) submittedById[c.id] = c;
    });
    next = JSON.parse(JSON.stringify(current));
    next.classes.forEach((cls) => {
      if (allowed[cls.id] && submittedById[cls.id]) {
        cls.subjects = submittedById[cls.id].subjects || [];
        cls.updatedAt = nowIso_();
      }
    });

    const submittedActor = (payload.teachers || []).find((t) => t && t.id === actor.id);
    if (submittedActor) {
      const newUsername = String(submittedActor.username || actor.username).trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,40}$/.test(newUsername)) throw new Error('Username tidak valid.');
      if (newUsername === current.app.superAdmin.username) throw new Error('Username sudah digunakan Super Admin.');
      const clash = current.teachers.find((o) => o.id !== actor.id && o.username === newUsername);
      if (clash) throw new Error('Username sudah digunakan akun guru lain.');
      const targetActor = next.teachers.find((t) => t.id === actor.id);
      if (targetActor) {
        targetActor.username = newUsername;
        const incomingHash = String(submittedActor.passwordHash || '').trim();
        if (incomingHash) {
          if (!isValidPasswordHash_(incomingHash)) throw new Error('Format hash password tidak valid.');
          if (incomingHash !== actor.passwordHash) revokeUserSessionsExcept_(actor.id, token);
          targetActor.passwordHash = incomingHash;
        }
        targetActor.updatedAt = nowIso_();
      }
    }
    next = normalizeData_(next);
  }

  validateButtonHierarchy_(next);
  next.metadata.updatedAt = nowIso_();
  addAudit_(next, 'save-data', (session.userName || 'Pengguna') + ' menyimpan pembaruan data', session);
  const saved = writeFullDb_(next);
  return {
    data: sanitizeForClient_(saved, session),
    user: safeUserFromDb_(saved, session)
  };
}

function apiGenerateTeacherAccounts_(token) {
  const session = requireSuperAdmin_(token);
  const db = readFullDb_();
  const hasAccount = {};
  (db.teachers || []).forEach((t) => { hasAccount[t.teacherDirectoryId] = true; });
  const usedUsernames = {};
  usedUsernames[db.app.superAdmin.username] = true;
  (db.teachers || []).forEach((t) => { usedUsernames[t.username] = true; });

  const generated = [];
  (db.teacherDirectory || []).forEach((master) => {
    if (!master.isActive || hasAccount[master.id]) return;
    const base = usernameFromName_(master.name);
    let candidate = base;
    let suffix = 2;
    while (usedUsernames[candidate]) {
      candidate = base.slice(0, 35) + '.' + suffix++;
    }
    usedUsernames[candidate] = true;
    const password = randomTemporaryPassword_();
    const account = {
      id: uid_('teacher'),
      teacherDirectoryId: master.id,
      name: master.name,
      username: candidate,
      passwordHash: hashPassword_(password),
      isActive: true,
      classIds: [],
      homeroomClassIds: [],
      createdAt: nowIso_(),
      updatedAt: nowIso_(),
      lastLoginAt: ''
    };
    db.teachers.push(account);
    db.accountHistory.unshift({
      id: uid_('acchist'),
      createdAt: nowIso_(),
      userId: account.id,
      userName: master.name,
      actorId: session.userId,
      actorType: 'superadmin',
      actorName: session.userName,
      changes: [
        { field: 'name', before: '', after: master.name },
        { field: 'username', before: '', after: candidate },
        { field: 'status', before: '', after: 'Aktif' },
        { field: 'password', before: '', after: 'Digenerate massal' }
      ]
    });
    generated.push({ name: master.name, username: candidate, password: password });
  });

  if (!generated.length) {
    return { accounts: [], message: 'Tidak ada guru aktif tanpa akun.', data: sanitizeForClient_(db, session) };
  }

  db.metadata.updatedAt = nowIso_();
  addAudit_(db, 'generate-bulk-teacher-accounts', generated.length + ' akun dibuat massal', session);
  const saved = writeFullDb_(db, { AppConfig: true, Teachers: true, AccountHistory: true, AuditLog: true });
  return { accounts: generated, data: sanitizeForClient_(saved, session) };
}

function apiUploadLogoToDrive_(token, dataUrl, fileName) {
  const session = requireSuperAdmin_(token);
  const uploaded = uploadSchoolLogoToDrive_(dataUrl, fileName);
  const db = readFullDb_();
  if (db.app.logo && db.app.logo.driveFileId) {
    trashDriveFile_(db.app.logo.driveFileId);
  }
  db.app.logo = {
    source: 'upload',
    url: uploaded.url,
    driveFileId: uploaded.driveFileId,
    dataUrl: '',
    fileName: uploaded.fileName,
    updatedAt: nowIso_()
  };
  db.metadata.updatedAt = nowIso_();
  addAudit_(db, 'update-logo-drive', 'Mengupload logo sekolah ke Google Drive: ' + uploaded.fileName, session);
  const saved = writeFullDb_(db, { AppConfig: true, AuditLog: true });
  return { logo: saved.app.logo, data: sanitizeForClient_(saved, session) };
}

function dispatchApi_(action, args) {
  const a = (i, def) => (args[i] !== undefined ? args[i] : def);
  switch (action) {
    case 'apiGetPublicData': return apiGetPublicData_();
    case 'apiGetPublishedClassPages': return apiGetPublishedClassPages_(String(a(0, '')));
    case 'apiGetSitePagePublic': return apiGetSitePagePublic_(String(a(0, '')));
    case 'apiTrackClick': return apiTrackClick_(String(a(0, '')), String(a(1, '')), String(a(2, '')));
    case 'apiLogin': return apiLogin_(a(0, ''), a(1, ''));
    case 'apiLogout': return apiLogout_(String(a(0, '')));
    case 'apiRegisterTeacher': return apiRegisterTeacher_(a(0, {}));
    case 'apiGetRegistrations': return apiGetRegistrations_(String(a(0, '')));
    case 'apiVerifyRegistration': return apiVerifyRegistration_(String(a(0, '')), String(a(1, '')), String(a(2, '')), a(3, {}));
    case 'apiRequestPasswordReset': return apiRequestPasswordReset_(String(a(0, '')));
    case 'apiConfirmPasswordReset': return apiConfirmPasswordReset_(String(a(0, '')), String(a(1, '')), String(a(2, '')));
    case 'apiGetAdminData': return apiGetAdminData_(String(a(0, '')));
    case 'apiSaveData': return apiSaveData_(String(a(0, '')), a(1, {}));
    case 'apiHashPassword': return apiHashPassword_(String(a(0, '')), String(a(1, '')));
    case 'apiHashPasswords': return apiHashPasswords_(String(a(0, '')), a(1, []));
    case 'apiGenerateTeacherAccounts': return apiGenerateTeacherAccounts_(String(a(0, '')));
    case 'apiSitePageList': return apiSitePageList_(String(a(0, '')));
    case 'apiSitePageGet': return apiSitePageGet_(String(a(0, '')), String(a(1, '')));
    case 'apiSitePageSave': return apiSitePageSave_(String(a(0, '')), a(1, {}));
    case 'apiSitePageDelete': return apiSitePageDelete_(String(a(0, '')), String(a(1, '')));
    case 'apiButtonSave': return apiButtonSave_(String(a(0, '')), String(a(1, '')), String(a(2, '')), a(3, {}), String(a(4, '')));
    case 'apiButtonDelete': return apiButtonDelete_(String(a(0, '')), String(a(1, '')), String(a(2, '')), String(a(3, '')));
    case 'apiUploadLogoToDrive': return apiUploadLogoToDrive_(String(a(0, '')), String(a(1, '')), String(a(2, '')));
    case 'apiExportBackup': return apiExportBackup_(String(a(0, '')), Boolean(a(1, false)));
    case 'apiImportBackup': return apiImportBackup_(String(a(0, '')), a(1, {}), String(a(2, 'replace')));
    case 'apiCreateRecoveryPoint': return apiCreateRecoveryPoint_(String(a(0, '')), String(a(1, '')));
    case 'apiRestoreRecoveryPoint': return apiRestoreRecoveryPoint_(String(a(0, '')), String(a(1, '')));
    case 'apiDeleteRecoveryPoint': return apiDeleteRecoveryPoint_(String(a(0, '')), String(a(1, '')));
    case 'apiSetupDatabase': return setupDatabase();
    default: throw new Error('Perintah API tidak dikenal: ' + action);
  }
}
