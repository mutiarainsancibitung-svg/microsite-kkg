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
