/**
 * AuthService.gs — Hashing Password, Session Management & RBAC Guards
 */

function bytesToHex_(bytes) {
  return bytes.map((b) => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

function sha256Hex_(input) {
  return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8));
}

function hmacSha256Hex_(key, msg) {
  return bytesToHex_(Utilities.computeHmacSha256Signature(String(msg), String(key), Utilities.Charset.UTF_8));
}

function constantTimeEquals_(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function hashPassword_(password) {
  const pwd = String(password || '');
  if (pwd.length < 6 || pwd.length > 128) {
    throw new Error('Password harus terdiri dari 6–128 karakter.');
  }
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const iterations = 120;
  let derived = hmacSha256Hex_(salt, pwd);
  for (let i = 1; i < iterations; i++) {
    derived = hmacSha256Hex_(salt, derived + ':' + pwd);
  }
  return 'gass256$' + iterations + '$' + salt + '$' + derived;
}

function verifyPassword_(password, stored) {
  const pwd = String(password || '');
  const hash = String(stored || '');
  if (!hash) return false;

  if (hash.indexOf('gass256$') === 0) {
    const parts = hash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Math.max(1, Math.min(2000, Number(parts[1]) || 120));
    const salt = parts[2];
    const expected = parts[3];
    let derived = hmacSha256Hex_(salt, pwd);
    for (let i = 1; i < iterations; i++) {
      derived = hmacSha256Hex_(salt, derived + ':' + pwd);
    }
    return constantTimeEquals_(derived.toLowerCase(), expected.toLowerCase());
  }

  if (hash.indexOf('s256$') === 0) {
    const parts = hash.split('$');
    if (parts.length !== 3) return false;
    return constantTimeEquals_(parts[2], sha256Hex_(parts[1] + ':' + pwd));
  }

  if (hash.indexOf('sha256:') === 0) {
    return constantTimeEquals_(hash.slice(7), sha256Hex_(pwd));
  }

  return false;
}

function isLegacyHash_(stored) {
  return String(stored || '').indexOf('gass256$') !== 0;
}

function isValidPasswordHash_(stored) {
  return /^(gass256\$\d+\$[^$]+\$[a-f0-9]+|sha256:[a-f0-9]{64}|s256\$[^$]+\$[a-f0-9]{64}|pbkdf2\$\d+\$[^$]+\$[a-f0-9]+)$/i.test(String(stored || ''));
}

function randomTemporaryPassword_() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = 'Kl';
  const uuid = Utilities.getUuid().replace(/-/g, '');
  for (let i = 0; i < 8; i++) {
    const code = parseInt(uuid.substr((i * 2) % uuid.length, 2), 16);
    out += chars[code % chars.length];
  }
  return out;
}

function usernameFromName_(name) {
  const cleaned = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  return (cleaned.join('.') || 'guru').slice(0, 40);
}

function safeUserFromDb_(db, session) {
  if (!session) return null;
  if (session.type === 'superadmin') {
    return {
      id: db.app.superAdmin.id,
      name: db.app.superAdmin.name,
      username: db.app.superAdmin.username,
      email: db.app.superAdmin.email || '',
      type: 'superadmin'
    };
  }
  const teacher = (db.teachers || []).find((t) => t.id === session.userId);
  if (!teacher) return null;
  const master = (db.teacherDirectory || []).find((d) => d.id === teacher.teacherDirectoryId);
  return {
    id: teacher.id,
    name: master ? master.name : teacher.name,
    username: teacher.username,
    email: (master && master.email) || teacher.email || '',
    type: 'teacher'
  };
}

function readSessions_() {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('Sessions');
  const nowMs = Date.now();
  const rows = readSheetObjects_(sheet, KL_SHEETS.Sessions);
  return rows.filter((r) => new Date(r.expiresAt).getTime() > nowMs);
}

function writeSessions_(sessions) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('Sessions');
  const rows = sessions.map((s) => [s.tokenHash, s.userId, s.userType, s.userName, s.expiresAt, s.createdAt]);
  writeSheetRows_(sheet, KL_SHEETS.Sessions, rows);
}

function requireSession_(token) {
  const raw = String(token || '').trim();
  if (raw.length < 24) throw new Error('Sesi berakhir. Silakan login kembali.');
  const tokenHash = sha256Hex_(raw);
  const cacheKey = 'kl_sess_' + tokenHash;
  const cache = CacheService.getScriptCache();
  let session = null;

  const cachedJson = cache.get(cacheKey);
  if (cachedJson) {
    session = parseJsonSafe_(cachedJson, null);
  }

  if (!session) {
    const active = readSessions_();
    const row = active.find((s) => s.tokenHash === tokenHash);
    if (!row) throw new Error('Sesi berakhir. Silakan login kembali.');
    session = {
      type: String(row.userType),
      userId: String(row.userId),
      userName: String(row.userName),
      createdAt: String(row.createdAt),
      expiresAt: String(row.expiresAt)
    };
    cache.put(cacheKey, JSON.stringify(session), 900);
  }

  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    cache.remove(cacheKey);
    throw new Error('Sesi berakhir. Silakan login kembali.');
  }

  if (session.type === 'teacher') {
    const db = readFullDb_();
    const teacher = (db.teachers || []).find((t) => t.id === session.userId);
    if (!teacher || !teacher.isActive) {
      throw new Error('Akun guru tidak aktif.');
    }
  }

  return session;
}

function requireSuperAdmin_(token) {
  const session = requireSession_(token);
  if (session.type !== 'superadmin') {
    throw new Error('Fitur ini hanya dapat digunakan oleh Super Admin.');
  }
  return session;
}

function revokeUserSessions_(userId) {
  if (!userId) return;
  const sessions = readSessions_();
  const cache = CacheService.getScriptCache();
  const kept = [];
  sessions.forEach((s) => {
    if (String(s.userId) === String(userId)) {
      cache.remove('kl_sess_' + s.tokenHash);
    } else {
      kept.push(s);
    }
  });
  writeSessions_(kept);
}

function revokeUserSessionsExcept_(userId, keepToken) {
  if (!userId) return;
  const keepHash = sha256Hex_(keepToken);
  const sessions = readSessions_();
  const cache = CacheService.getScriptCache();
  const kept = [];
  sessions.forEach((s) => {
    if (String(s.userId) === String(userId) && s.tokenHash !== keepHash) {
      cache.remove('kl_sess_' + s.tokenHash);
    } else {
      kept.push(s);
    }
  });
  writeSessions_(kept);
}

function apiLogin_(username, password) {
  const userName = String(username || '').trim().toLowerCase();
  const pass = String(password || '');
  if (!userName || !pass) throw new Error('Username dan password wajib diisi.');

  const ss = getSpreadsheet_();
  const attemptsSheet = ss.getSheetByName('LoginAttempts');
  const usernameHash = sha256Hex_(userName);
  let attemptsList = readSheetObjects_(attemptsSheet, KL_SHEETS.LoginAttempts);
  const existingAttempt = attemptsList.find((a) => a.usernameHash === usernameHash);

  if (existingAttempt && existingAttempt.lockedUntil) {
    if (new Date(existingAttempt.lockedUntil).getTime() > Date.now()) {
      throw new Error('Terlalu banyak percobaan login. Coba kembali dalam 15 menit.');
    }
    attemptsList = attemptsList.filter((a) => a.usernameHash !== usernameHash);
  }

  const db = readFullDb_();
  let account = null;
  let type = '';
  if (db.app.superAdmin.username === userName) {
    account = db.app.superAdmin;
    type = 'superadmin';
  } else {
    account = (db.teachers || []).find((t) => t.username === userName) || null;
    type = 'teacher';
  }

  const valid = Boolean(account) && (type === 'superadmin' || account.isActive) && verifyPassword_(pass, account.passwordHash);
  if (!valid) {
    const prevCount = existingAttempt ? Number(existingAttempt.attempts || 0) : 0;
    const nextCount = prevCount + 1;
    const lockedUntil = nextCount >= KL_CONFIG.MAX_LOGIN_ATTEMPTS
      ? new Date(Date.now() + KL_CONFIG.LOGIN_LOCK_MINUTES * 60000).toISOString()
      : '';
    const filtered = attemptsList.filter((a) => a.usernameHash !== usernameHash);
    filtered.push({
      usernameHash: usernameHash,
      attempts: nextCount,
      lockedUntil: lockedUntil,
      updatedAt: nowIso_()
    });
    writeSheetRows_(attemptsSheet, KL_SHEETS.LoginAttempts, filtered.map((a) => [a.usernameHash, a.attempts, a.lockedUntil, a.updatedAt]));
    throw new Error('Username atau password tidak sesuai.');
  }

  // Bersihkan percobaan login gagal
  const clearedAttempts = attemptsList.filter((a) => a.usernameHash !== usernameHash);
  writeSheetRows_(attemptsSheet, KL_SHEETS.LoginAttempts, clearedAttempts.map((a) => [a.usernameHash, a.attempts, a.lockedUntil, a.updatedAt]));

  const now = nowIso_();
  if (isLegacyHash_(account.passwordHash)) {
    account.passwordHash = hashPassword_(pass);
  }
  if (type === 'superadmin') {
    db.app.superAdmin.passwordHash = account.passwordHash;
    db.app.superAdmin.updatedAt = now;
    writeFullDb_(db, { AppConfig: true });
  } else {
    const tObj = db.teachers.find((t) => t.id === account.id);
    if (tObj) {
      tObj.passwordHash = account.passwordHash;
      tObj.lastLoginAt = now;
      tObj.updatedAt = now;
      writeFullDb_(db, { Teachers: true });
    }
  }

  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const tokenHash = sha256Hex_(token);
  const expiresAt = new Date(Date.now() + KL_CONFIG.SESSION_TTL_SECONDS * 1000).toISOString();
  const session = {
    type: type,
    userId: account.id,
    userName: account.name || 'Pengguna',
    createdAt: now,
    expiresAt: expiresAt
  };

  const activeSessions = readSessions_();
  activeSessions.push({
    tokenHash: tokenHash,
    userId: session.userId,
    userType: session.type,
    userName: session.userName,
    expiresAt: session.expiresAt,
    createdAt: session.createdAt
  });
  writeSessions_(activeSessions);
  CacheService.getScriptCache().put('kl_sess_' + tokenHash, JSON.stringify(session), 900);

  return {
    token: token,
    user: safeUserFromDb_(db, session),
    expiresIn: KL_CONFIG.SESSION_TTL_SECONDS
  };
}

function apiLogout_(token) {
  const raw = String(token || '').trim();
  if (raw) {
    const tokenHash = sha256Hex_(raw);
    CacheService.getScriptCache().remove('kl_sess_' + tokenHash);
    const active = readSessions_().filter((s) => s.tokenHash !== tokenHash);
    writeSessions_(active);
  }
  return { ok: true };
}

function apiHashPasswords_(token, passwords) {
  requireSession_(token);
  if (!Array.isArray(passwords) || passwords.length > 500) {
    throw new Error('Daftar password tidak valid atau melebihi 500 akun.');
  }
  return {
    passwordHashes: passwords.map((p) => hashPassword_(p))
  };
}

function apiHashPassword_(token, password) {
  const res = apiHashPasswords_(token, [password]);
  return { passwordHash: res.passwordHashes[0] || '' };
}

function teacherRoleLabel_(role) {
  const r = normalizeTeacherRole_(role);
  if (r === 'keduanya') return 'Guru Mata Pelajaran & Wali Kelas';
  if (r === 'wali_kelas') return 'Wali Kelas';
  return 'Guru Mata Pelajaran';
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(String(email || '').trim());
}

function maskEmail_(email) {
  const parts = String(email || '').trim().split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  const visible = local.length <= 2 ? local.charAt(0) : local.slice(0, 2);
  return visible + '***@' + parts[1];
}

function escapeHtmlBasic_(val) {
  return String(val || '').replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function buildBrandEmailHtml_(appName, schoolName, heading, bodyHtml) {
  return (
    '<div style="font-family:Arial,sans-serif;background:#F5FAF8;padding:24px;color:#0B3B45">' +
    '<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #DCECE8;border-radius:14px;overflow:hidden">' +
    '<div style="background:linear-gradient(135deg,#2BB673,#0E8A8D);padding:20px 24px;color:#FFFFFF">' +
    '<div style="font-size:12px;font-weight:700;opacity:.9">' + escapeHtmlBasic_(schoolName) + '</div>' +
    '<div style="font-size:20px;font-weight:800;margin-top:4px">' + escapeHtmlBasic_(appName) + '</div>' +
    '</div>' +
    '<div style="padding:24px;font-size:14px;line-height:1.6;color:#1E293B">' +
    '<h2 style="margin:0 0 12px;font-size:18px;color:#0B3B45">' + escapeHtmlBasic_(heading) + '</h2>' +
    bodyHtml +
    '<hr style="border:none;border-top:1px solid #E2E8F0;margin:20px 0"/>' +
    '<p style="margin:0;font-size:12px;color:#64748B">Email ini dikirim otomatis oleh sistem ' + escapeHtmlBasic_(appName) + '.</p>' +
    '</div></div></div>'
  );
}

function sendEmailSafe_(to, subject, htmlBody, plainBody) {
  if (!isValidEmail_(to)) return { sent: false, error: 'Alamat email tujuan tidak valid.' };
  try {
    MailApp.sendEmail({
      to: String(to).trim(),
      subject: String(subject || 'Notifikasi'),
      body: String(plainBody || ''),
      htmlBody: String(htmlBody || '')
    });
    return { sent: true, error: '' };
  } catch (err) {
    Logger.log('Gagal mengirim email ke ' + to + ': ' + err.message);
    return { sent: false, error: err && err.message ? err.message : 'Gagal mengirim email.' };
  }
}

function apiRegisterTeacher_(payload) {
  const src = payload && typeof payload === 'object' ? payload : {};
  const name = String(src.name || '').trim().slice(0, 100);
  const schoolName = String(src.schoolName || '').trim().slice(0, 120);
  const teacherRole = normalizeTeacherRole_(src.teacherRole);
  const phone = String(src.phone || '').trim().slice(0, 40);
  const nip = String(src.nip || '').trim().slice(0, 50);
  const email = String(src.email || '').trim().toLowerCase().slice(0, 120);

  if (!name) throw new Error('Nama lengkap wajib diisi.');
  if (!schoolName) throw new Error('Asal sekolah wajib diisi.');
  if (!phone || !/^[0-9+()\-\s.]{6,40}$/.test(phone)) throw new Error('Nomor HP wajib diisi dengan format yang valid.');
  if (!nip || nip.length < 5) throw new Error('NIP atau NUPTK wajib diisi (minimal 5 karakter).');
  if (!isValidEmail_(email)) throw new Error('Alamat email notifikasi tidak valid.');

  const db = readFullDb_();
  const regs = readRegistrations_();
  const nipLow = nip.toLowerCase();

  const existingDir = (db.teacherDirectory || []).find(
    (d) => (d.email && d.email.toLowerCase() === email) || (d.nip && d.nip.toLowerCase() === nipLow)
  );
  if (existingDir) {
    throw new Error('Email atau NIP/NUPTK sudah terdaftar pada Daftar Guru. Silakan login atau gunakan Lupa Password.');
  }

  const pendingReg = regs.find(
    (r) => r.status === 'pending' && ((r.email && r.email === email) || (r.nip && r.nip.toLowerCase() === nipLow))
  );
  if (pendingReg) {
    throw new Error('Pendaftaran dengan Email atau NIP/NUPTK tersebut sedang menunggu verifikasi Super Admin.');
  }

  const now = nowIso_();
  const reg = {
    id: uid_('reg'),
    name: name,
    schoolName: schoolName,
    teacherRole: teacherRole,
    phone: phone,
    nip: nip,
    email: email,
    status: 'pending',
    rejectionReason: '',
    notes: '',
    createdAt: now,
    reviewedAt: '',
    reviewedBy: '',
    directoryTeacherId: '',
    teacherAccountId: ''
  };

  regs.unshift(reg);
  writeRegistrations_(regs);
  addAudit_(db, 'teacher-register', name + ' (' + schoolName + ') mendaftar menunggu verifikasi', null);
  writeFullDb_(db, { AuditLog: true });

  const roleText = teacherRoleLabel_(teacherRole);
  const bodyHtml =
    '<p>Halo <strong>' + escapeHtmlBasic_(name) + '</strong>,</p>' +
    '<p>Terima kasih telah mendaftar di <strong>' + escapeHtmlBasic_(db.app.name) + '</strong>. Data pendaftaran Anda telah diterima dan sedang menunggu verifikasi Super Admin:</p>' +
    '<ul>' +
    '<li><strong>Asal Sekolah:</strong> ' + escapeHtmlBasic_(schoolName) + '</li>' +
    '<li><strong>Peran Guru:</strong> ' + escapeHtmlBasic_(roleText) + '</li>' +
    '<li><strong>NIP / NUPTK:</strong> ' + escapeHtmlBasic_(nip) + '</li>' +
    '<li><strong>Nomor HP:</strong> ' + escapeHtmlBasic_(phone) + '</li>' +
    '</ul>' +
    '<p>Anda akan menerima notifikasi email kembali setelah pendaftaran diverifikasi.</p>';
  const mailRes = sendEmailSafe_(
    email,
    '[' + db.app.name + '] Pendaftaran Guru Menunggu Verifikasi',
    buildBrandEmailHtml_(db.app.name, db.app.schoolName, 'Pendaftaran Berhasil Dikirim', bodyHtml),
    'Halo ' + name + ', pendaftaran guru Anda (' + schoolName + ' - ' + roleText + ') telah diterima dan menunggu verifikasi Super Admin.'
  );

  if (db.app.superAdmin && isValidEmail_(db.app.superAdmin.email)) {
    const adminBody =
      '<p>Terdapat pendaftaran guru baru yang perlu diverifikasi di menu <strong>Verifikasi Guru</strong>:</p>' +
      '<ul>' +
      '<li><strong>Nama:</strong> ' + escapeHtmlBasic_(name) + '</li>' +
      '<li><strong>Asal Sekolah:</strong> ' + escapeHtmlBasic_(schoolName) + '</li>' +
      '<li><strong>Peran:</strong> ' + escapeHtmlBasic_(roleText) + '</li>' +
      '<li><strong>NIP/NUPTK:</strong> ' + escapeHtmlBasic_(nip) + '</li>' +
      '<li><strong>Email:</strong> ' + escapeHtmlBasic_(email) + '</li>' +
      '</ul>';
    sendEmailSafe_(
      db.app.superAdmin.email,
      '[' + db.app.name + '] Pendaftar Guru Baru: ' + name,
      buildBrandEmailHtml_(db.app.name, db.app.schoolName, 'Verifikasi Pendaftar Guru Baru', adminBody),
      'Pendaftar guru baru: ' + name + ' (' + schoolName + ') menunggu verifikasi Anda di dashboard.'
    );
  }

  return { ok: true, registration: reg, mailSent: mailRes.sent };
}

function apiGetRegistrations_(token) {
  requireSuperAdmin_(token);
  const registrations = readRegistrations_();
  return {
    registrations: registrations,
    pendingCount: registrations.filter((r) => r.status === 'pending').length
  };
}

function apiVerifyRegistration_(token, registrationId, decision, options) {
  const session = requireSuperAdmin_(token);
  const opts = options && typeof options === 'object' ? options : {};
  const regs = readRegistrations_();
  const reg = regs.find((r) => r.id === String(registrationId || ''));
  if (!reg) throw new Error('Data pendaftaran tidak ditemukan.');
  if (reg.status !== 'pending') throw new Error('Pendaftaran ini sudah diproses sebelumnya.');

  const db = readFullDb_();
  const now = nowIso_();
  const roleText = teacherRoleLabel_(reg.teacherRole);

  if (decision === 'reject') {
    const reason = String(opts.rejectionReason || '').trim().slice(0, 500);
    if (!reason) throw new Error('Masukkan alasan penolakan agar dapat dikirimkan ke email pendaftar.');

    reg.status = 'rejected';
    reg.rejectionReason = reason;
    reg.reviewedAt = now;
    reg.reviewedBy = session.userName || db.app.superAdmin.name;
    writeRegistrations_(regs);

    addAudit_(db, 'registration-rejected', 'Menolak pendaftaran ' + reg.name + ': ' + reason, session);
    const saved = writeFullDb_(db, { AuditLog: true });

    const rejectHtml =
      '<p>Halo <strong>' + escapeHtmlBasic_(reg.name) + '</strong>,</p>' +
      '<p>Mohon maaf, pendaftaran akun guru Anda pada <strong>' + escapeHtmlBasic_(db.app.name) + '</strong> belum dapat disetujui.</p>' +
      '<div style="background:#FFF1F2;border:1px solid #FECDD3;border-radius:10px;padding:12px 14px;color:#9F1239;margin:12px 0">' +
      '<strong>Alasan Penolakan:</strong><br/>' + escapeHtmlBasic_(reason) +
      '</div>' +
      '<p>Silakan lengkapi atau perbaiki persyaratan yang diminta, lalu lakukan pendaftaran ulang bila memenuhi ketentuan.</p>';

    const mailRes = sendEmailSafe_(
      reg.email,
      '[' + db.app.name + '] Status Pendaftaran Guru Ditolak',
      buildBrandEmailHtml_(db.app.name, db.app.schoolName, 'Pendaftaran Belum Disetujui', rejectHtml),
      'Halo ' + reg.name + ', pendaftaran guru Anda ditolak dengan alasan: ' + reason
    );

    return {
      ok: true,
      registration: reg,
      registrations: regs,
      mailSent: mailRes.sent,
      mailError: mailRes.error,
      data: sanitizeForClient_(saved, session)
    };
  }

  if (decision !== 'approve') {
    throw new Error('Keputusan verifikasi tidak valid.');
  }

  const dirActive = opts.isActive !== false;
  const createAccount = opts.createAccount !== false;
  const dirNotes = String(opts.notes || ('Terdaftar mandiri (' + roleText + ')')).trim().slice(0, 300);

  let dirEntry = (db.teacherDirectory || []).find(
    (d) => (d.email && reg.email && d.email.toLowerCase() === reg.email.toLowerCase()) ||
           (d.nip && reg.nip && d.nip.toLowerCase() === reg.nip.toLowerCase())
  );

  if (!dirEntry) {
    dirEntry = {
      id: uid_('directory'),
      name: reg.name,
      schoolName: reg.schoolName,
      teacherRole: reg.teacherRole,
      nip: reg.nip,
      phone: reg.phone,
      email: reg.email,
      notes: dirNotes,
      isActive: dirActive,
      createdAt: now,
      updatedAt: now
    };
    db.teacherDirectory.push(dirEntry);
  } else {
    dirEntry.name = reg.name;
    dirEntry.schoolName = reg.schoolName;
    dirEntry.teacherRole = reg.teacherRole;
    dirEntry.nip = reg.nip;
    dirEntry.phone = reg.phone;
    dirEntry.email = reg.email;
    dirEntry.isActive = dirActive;
    dirEntry.updatedAt = now;
  }

  let credentials = null;
  let teacherAccountId = '';
  if (createAccount) {
    let existingAccount = (db.teachers || []).find((t) => t.teacherDirectoryId === dirEntry.id);
    if (!existingAccount) {
      const used = {};
      used[db.app.superAdmin.username] = true;
      (db.teachers || []).forEach((t) => { used[t.username] = true; });
      const base = usernameFromName_(reg.name);
      let candidate = base;
      let suffix = 2;
      while (used[candidate]) {
        candidate = base.slice(0, 35) + '.' + suffix++;
      }
      const tempPassword = randomTemporaryPassword_();
      const validClassMap = {};
      (db.classes || []).forEach((c) => { validClassMap[c.id] = true; });
      const requestedHomeroom = uniqueStrings_(opts.homeroomClassIds).filter((id) => validClassMap[id]);
      const requestedClasses = uniqueStrings_((opts.classIds || []).concat(requestedHomeroom)).filter((id) => validClassMap[id]);

      existingAccount = {
        id: uid_('teacher'),
        teacherDirectoryId: dirEntry.id,
        name: dirEntry.name,
        username: candidate,
        email: reg.email,
        passwordHash: hashPassword_(tempPassword),
        isActive: dirActive,
        classIds: requestedClasses,
        homeroomClassIds: requestedHomeroom,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: ''
      };
      db.teachers.push(existingAccount);

      requestedHomeroom.forEach((cid) => {
        const cls = db.classes.find((c) => c.id === cid);
        if (cls) {
          cls.homeroomTeacherId = existingAccount.id;
          cls.teacher = existingAccount.name;
        }
      });

      db.accountHistory.unshift({
        id: uid_('acchist'),
        createdAt: now,
        userId: existingAccount.id,
        userName: existingAccount.name,
        actorId: session.userId,
        actorType: 'superadmin',
        actorName: session.userName || db.app.superAdmin.name,
        changes: [
          { field: 'name', before: '', after: existingAccount.name },
          { field: 'username', before: '', after: candidate },
          { field: 'status', before: '', after: dirActive ? 'Aktif' : 'Nonaktif' },
          { field: 'password', before: '', after: 'Verifikasi pendaftar' }
        ]
      });
      credentials = { name: existingAccount.name, username: candidate, password: tempPassword };
    }
    teacherAccountId = existingAccount.id;
  }

  reg.status = 'approved';
  reg.rejectionReason = '';
  reg.reviewedAt = now;
  reg.reviewedBy = session.userName || db.app.superAdmin.name;
  reg.directoryTeacherId = dirEntry.id;
  reg.teacherAccountId = teacherAccountId;
  writeRegistrations_(regs);

  addAudit_(db, 'registration-approved', 'Memverifikasi & menerima ' + reg.name + ' ke Daftar Guru', session);
  const saved = writeFullDb_(db);

  const extraNote = String(opts.emailNote || '').trim();
  let credHtml = '<p>Data Anda kini telah resmi masuk ke <strong>Daftar Guru</strong> dan siap diatur oleh Super Admin.</p>';
  let credPlain = 'Data Anda telah resmi masuk ke Daftar Guru.';
  if (credentials) {
    credHtml =
      '<div style="background:#EFFAF5;border:1px solid #CBEAE4;border-radius:10px;padding:14px;margin:14px 0">' +
      '<div style="font-weight:700;color:#0B5E61;margin-bottom:6px">Kredensial Akun Login Anda:</div>' +
      '<div><strong>Username:</strong> <code>' + escapeHtmlBasic_(credentials.username) + '</code></div>' +
      '<div><strong>Password Awal:</strong> <code>' + escapeHtmlBasic_(credentials.password) + '</code></div>' +
      '<div><strong>Status Akun:</strong> ' + (dirActive ? 'Aktif' : 'Menunggu Aktivasi Admin') + '</div>' +
      '</div>' +
      '<p>Setelah masuk, Anda dapat mengganti atau melakukan reset password sendiri melalui menu Login/Pengaturan.</p>';
    credPlain = 'Username: ' + credentials.username + ' | Password Awal: ' + credentials.password + ' | Status: ' + (dirActive ? 'Aktif' : 'Menunggu Aktivasi');
  }

  const approveHtml =
    '<p>Selamat <strong>' + escapeHtmlBasic_(reg.name) + '</strong>,</p>' +
    '<p>Pendaftaran guru Anda (<strong>' + escapeHtmlBasic_(reg.schoolName) + '</strong> • ' + escapeHtmlBasic_(roleText) + ') telah <strong>DITERIMA</strong> oleh Super Admin.</p>' +
    credHtml +
    (extraNote ? '<p><strong>Catatan Admin:</strong> ' + escapeHtmlBasic_(extraNote) + '</p>' : '');

  const mailRes = sendEmailSafe_(
    reg.email,
    '[' + db.app.name + '] Pendaftaran Guru Diterima & Diverifikasi',
    buildBrandEmailHtml_(db.app.name, db.app.schoolName, 'Selamat! Pendaftaran Anda Diterima', approveHtml),
    'Selamat ' + reg.name + ', pendaftaran guru Anda diterima. ' + credPlain
  );

  return {
    ok: true,
    registration: reg,
    registrations: regs,
    credentials: credentials,
    mailSent: mailRes.sent,
    mailError: mailRes.error,
    data: sanitizeForClient_(saved, session)
  };
}

function findAccountForReset_(db, identifier) {
  const key = String(identifier || '').trim().toLowerCase();
  if (!key) return null;

  const sa = db.app && db.app.superAdmin ? db.app.superAdmin : null;
  if (sa && ((sa.email && sa.email.toLowerCase() === key) || (sa.username && sa.username.toLowerCase() === key))) {
    return {
      userType: 'superadmin',
      userId: sa.id,
      name: sa.name,
      username: sa.username,
      email: String(sa.email || '').trim().toLowerCase(),
      isActive: true
    };
  }

  const dirByEmail = (db.teacherDirectory || []).find((d) => d.email && d.email.toLowerCase() === key);
  const teacher = (db.teachers || []).find(
    (t) =>
      (t.username && t.username.toLowerCase() === key) ||
      (t.email && t.email.toLowerCase() === key) ||
      (dirByEmail && t.teacherDirectoryId === dirByEmail.id)
  );
  if (!teacher) return null;

  const master = (db.teacherDirectory || []).find((d) => d.id === teacher.teacherDirectoryId);
  return {
    userType: 'teacher',
    userId: teacher.id,
    name: master ? master.name : teacher.name,
    username: teacher.username,
    email: String((master && master.email) || teacher.email || '').trim().toLowerCase(),
    isActive: Boolean(teacher.isActive && (!master || master.isActive))
  };
}

function apiRequestPasswordReset_(identifier) {
  const db = readFullDb_();
  const target = findAccountForReset_(db, identifier);
  if (!target) {
    throw new Error('Email atau username tidak ditemukan di sistem.');
  }
  if (!target.isActive) {
    throw new Error('Akun Anda berstatus nonaktif. Hubungi Super Admin untuk mengaktifkan akun.');
  }
  if (!isValidEmail_(target.email)) {
    throw new Error('Akun ini belum memiliki alamat email terdaftar. Hubungi Super Admin.');
  }

  const uuidHex = Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  const otpNum = (parseInt(uuidHex, 16) % 900000) + 100000;
  const otp = String(otpNum);
  const now = nowIso_();
  const ttlMinutes = KL_CONFIG.OTP_TTL_MINUTES || 15;
  const expiresAt = new Date(Date.now() + ttlMinutes * 60000).toISOString();

  const resets = readPasswordResets_().map((r) => {
    if (r.userId === target.userId && !r.usedAt) {
      r.usedAt = now; // batalkan kode OTP lama agar hanya kode terbaru yang valid
    }
    return r;
  });

  resets.push({
    id: uid_('rst'),
    userId: target.userId,
    userType: target.userType,
    email: target.email,
    otpHash: sha256Hex_(otp + ':' + target.email),
    expiresAt: expiresAt,
    usedAt: '',
    attempts: 0,
    createdAt: now
  });
  writePasswordResets_(resets);

  const resetHtml =
    '<p>Halo <strong>' + escapeHtmlBasic_(target.name) + '</strong> (<code>' + escapeHtmlBasic_(target.username) + '</code>),</p>' +
    '<p>Kami menerima permintaan reset password untuk akun Anda. Gunakan kode verifikasi berikut:</p>' +
    '<div style="background:#EFFAF5;border:2px dashed #0E8A8D;border-radius:12px;padding:16px;text-align:center;margin:16px 0">' +
    '<div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#0B3B45;font-family:monospace">' + otp + '</div>' +
    '</div>' +
    '<p>Kode ini berlaku selama <strong>' + ttlMinutes + ' menit</strong>. Abaikan email ini bila Anda tidak meminta reset password.</p>';

  const mailRes = sendEmailSafe_(
    target.email,
    '[' + db.app.name + '] Kode Reset Password (' + otp + ')',
    buildBrandEmailHtml_(db.app.name, db.app.schoolName, 'Permintaan Reset Password', resetHtml),
    'Kode reset password akun ' + target.username + ': ' + otp + ' (berlaku ' + ttlMinutes + ' menit).'
  );

  if (!mailRes.sent) {
    throw new Error('Gagal mengirim kode reset ke email (' + mailRes.error + '). Pastikan Apps Script sudah mengizinkan pengiriman email.');
  }

  return {
    ok: true,
    maskedEmail: maskEmail_(target.email),
    expiresMinutes: ttlMinutes
  };
}

function apiConfirmPasswordReset_(identifier, otpCode, newPassword) {
  const code = String(otpCode || '').trim();
  const pwd = String(newPassword || '');
  if (!/^\d{6}$/.test(code)) throw new Error('Masukkan kode OTP 6 digit dari email Anda.');
  if (pwd.length < 6 || pwd.length > 128) throw new Error('Password baru harus terdiri dari 6–128 karakter.');

  const db = readFullDb_();
  const target = findAccountForReset_(db, identifier);
  if (!target || !target.isActive || !isValidEmail_(target.email)) {
    throw new Error('Akun atau email reset tidak valid.');
  }

  const resets = readPasswordResets_();
  let activeReset = null;
  for (let i = resets.length - 1; i >= 0; i--) {
    if (resets[i].userId === target.userId && !resets[i].usedAt) {
      activeReset = resets[i];
      break;
    }
  }
  if (!activeReset) {
    throw new Error('Kode reset tidak ditemukan atau sudah digunakan. Silakan minta kode baru.');
  }
  if (new Date(activeReset.expiresAt).getTime() <= Date.now()) {
    throw new Error('Kode OTP telah kedaluwarsa. Silakan minta kode reset baru.');
  }
  if (Number(activeReset.attempts || 0) >= 5) {
    throw new Error('Terlalu banyak percobaan kode OTP salah. Silakan minta kode baru.');
  }

  const expectedHash = sha256Hex_(code + ':' + target.email);
  if (!constantTimeEquals_(expectedHash, activeReset.otpHash)) {
    activeReset.attempts = Number(activeReset.attempts || 0) + 1;
    writePasswordResets_(resets);
    throw new Error('Kode OTP tidak cocok. Periksa kembali email Anda.');
  }

  const now = nowIso_();
  activeReset.usedAt = now;
  writePasswordResets_(resets);

  const newHash = hashPassword_(pwd);
  if (target.userType === 'superadmin') {
    db.app.superAdmin.passwordHash = newHash;
    db.app.superAdmin.updatedAt = now;
  } else {
    const tObj = db.teachers.find((t) => t.id === target.userId);
    if (!tObj) throw new Error('Akun guru tidak ditemukan.');
    tObj.passwordHash = newHash;
    tObj.updatedAt = now;
  }

  db.accountHistory.unshift({
    id: uid_('acchist'),
    createdAt: now,
    userId: target.userId,
    userName: target.name,
    actorId: target.userId,
    actorType: target.userType,
    actorName: target.name,
    changes: [{ field: 'password', before: 'Lama', after: 'Direset mandiri via email' }]
  });
  addAudit_(db, 'password-reset-self', target.name + ' mereset password melalui verifikasi email', null);
  writeFullDb_(db, { AppConfig: true, Teachers: true, AccountHistory: true, AuditLog: true });
  revokeUserSessions_(target.userId);

  sendEmailSafe_(
    target.email,
    '[' + db.app.name + '] Password Berhasil Diperbarui',
    buildBrandEmailHtml_(
      db.app.name,
      db.app.schoolName,
      'Password Anda Berhasil Direset',
      '<p>Halo <strong>' + escapeHtmlBasic_(target.name) + '</strong>,</p><p>Password untuk akun <code>' + escapeHtmlBasic_(target.username) + '</code> baru saja berhasil diperbarui. Anda sekarang dapat masuk menggunakan password baru.</p>'
    ),
    'Password akun ' + target.username + ' berhasil diperbarui.'
  );

  return { ok: true, username: target.username };
}
