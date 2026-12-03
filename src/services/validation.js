export function trimText(value, maxLength = 5000) {
  return String(value || '').trim().slice(0, maxLength);
}

export function normalizeUrl(value) {
  let url = trimText(value, 2000);
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url;
}

export function isValidUrl(value) {
  try {
    const normalized = normalizeUrl(value);
    if (!normalized || /^(javascript|data|vbscript):/i.test(normalized)) return false;
    const url = new URL(normalized);
    return ['http:', 'https:'].includes(url.protocol);
  } catch (error) {
    return false;
  }
}

export function normalizeUsername(value) {
  return trimText(value, 40).toLowerCase();
}

export function isValidUsername(value) {
  return /^[a-z0-9](?:[a-z0-9._-]{2,39})$/.test(normalizeUsername(value));
}

export function slugify(value, fallback = 'halaman-baru') {
  return String(value || '')
    .toLocaleLowerCase('id-ID')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || fallback;
}

export function isValidSlug(value) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(value || '').trim().toLowerCase());
}

export function duplicateName(items, name, ignoredId) {
  const normalized = trimText(name, 200).toLocaleLowerCase('id-ID');
  return (items || []).some((item) => item.id !== ignoredId && trimText(item.name, 200).toLocaleLowerCase('id-ID') === normalized);
}

export function validateClass(payload, classes, ignoredId) {
  const errors = [];
  const name = trimText(payload.name, 50);
  const slug = String(payload.slug || '').trim().toLowerCase();
  if (!name) errors.push('Nama kelas wajib diisi.');
  if (duplicateName(classes, name, ignoredId)) errors.push('Nama kelas sudah digunakan.');
  if (slug && !isValidSlug(slug)) {
    errors.push('Slug kelas hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).');
  }
  if (
    slug &&
    (classes || []).some((c) => c.id !== ignoredId && (c.slug || slugify(c.name, '')) === slug)
  ) {
    errors.push('Alamat slug kelas sudah digunakan kelas lain.');
  }
  if (String(payload.description || '').trim().length > 300) errors.push('Deskripsi maksimal 300 karakter.');
  return errors;
}

export function validateSubject(payload, subjects, ignoredId) {
  const errors = [];
  const name = trimText(payload.name, 60);
  const slug = String(payload.slug || '').trim().toLowerCase();
  if (!name) errors.push('Nama mata pelajaran wajib diisi.');
  if (duplicateName(subjects, name, ignoredId)) errors.push('Mata pelajaran dengan nama yang sama sudah ada.');
  if (slug && !isValidSlug(slug)) {
    errors.push('Slug mata pelajaran hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).');
  }
  if (
    slug &&
    (subjects || []).some((s) => s.id !== ignoredId && (s.slug || slugify(s.name, '')) === slug)
  ) {
    errors.push('Alamat slug mata pelajaran sudah digunakan di kelas ini.');
  }
  return errors;
}

export function validateButton(payload) {
  const errors = [];
  if (!trimText(payload.name, 120)) errors.push('Nama tombol wajib diisi.');
  if (!trimText(payload.url, 2000)) errors.push('URL wajib diisi.');
  else if (!isValidUrl(payload.url)) errors.push('Format URL tidak valid. Gunakan alamat http:// atau https://.');
  return errors;
}

export function normalizeEmail(value) {
  return trimText(value, 120).toLowerCase();
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(normalizeEmail(value));
}

export const TEACHER_ROLE_OPTIONS = [
  { value: 'mapel', label: 'Guru Mata Pelajaran' },
  { value: 'wali_kelas', label: 'Wali Kelas' },
  { value: 'keduanya', label: 'Guru Mata Pelajaran & Wali Kelas' }
];

export function normalizeTeacherRole(value) {
  const s = String(value || '').trim().toLowerCase();
  if (!s) return 'mapel';
  if (
    ['keduanya', 'dua-duanya', 'dua duanya', 'duanya', 'both', 'semua'].includes(s) ||
    (s.includes('mapel') && s.includes('wali'))
  ) {
    return 'keduanya';
  }
  if (s.includes('wali') || s === 'homeroom') return 'wali_kelas';
  return 'mapel';
}

export function teacherRoleLabel(role) {
  const norm = normalizeTeacherRole(role);
  if (norm === 'keduanya') return 'Guru Mapel & Wali Kelas';
  if (norm === 'wali_kelas') return 'Wali Kelas';
  return 'Guru Mata Pelajaran';
}

export function validateDirectoryTeacher(payload, teachers, ignoredId) {
  const errors = [];
  const name = trimText(payload.name, 100);
  const nip = trimText(payload.nip, 50);
  const phone = trimText(payload.phone, 40);
  const email = normalizeEmail(payload.email);
  if (!name) errors.push('Nama guru wajib diisi.');
  if ((teachers || []).some((t) => t.id !== ignoredId && nip && String(t.nip || '').toLowerCase() === nip.toLowerCase())) {
    errors.push('NIP / NUPTK sudah digunakan pada Daftar Guru.');
  }
  if (phone && !/^[0-9+()\-\s.]{6,40}$/.test(phone)) {
    errors.push('Nomor HP hanya boleh berisi angka dan tanda telepon umum.');
  }
  if (email && !isValidEmail(email)) {
    errors.push('Format alamat email tidak valid.');
  }
  if ((teachers || []).some((t) => t.id !== ignoredId && email && String(t.email || '').toLowerCase() === email)) {
    errors.push('Email sudah digunakan pada Daftar Guru.');
  }
  return [...new Set(errors)];
}

export function validateTeacherRegistration(payload) {
  const errors = [];
  const name = trimText(payload.name, 100);
  const schoolName = trimText(payload.schoolName, 120);
  const phone = trimText(payload.phone, 40);
  const nip = trimText(payload.nip, 50);
  const email = normalizeEmail(payload.email);

  if (!name) errors.push('Nama lengkap wajib diisi.');
  if (!schoolName) errors.push('Asal sekolah wajib diisi.');
  if (!phone) errors.push('Nomor HP wajib diisi.');
  else if (!/^[0-9+()\-\s.]{6,40}$/.test(phone)) errors.push('Format Nomor HP tidak valid.');
  if (!nip || nip.length < 5) errors.push('NIP atau NUPTK wajib diisi (minimal 5 karakter).');
  if (!email) errors.push('Email wajib diisi untuk notifikasi dan reset password.');
  else if (!isValidEmail(email)) errors.push('Format email tidak valid.');
  return [...new Set(errors)];
}

export function validateTeacher(payload, teachers, ignoredId, requirePassword) {
  const errors = [];
  const name = trimText(payload.name, 100);
  const username = normalizeUsername(payload.username);
  if (!name) errors.push('Nama pengguna wajib diisi.');
  if (!username) errors.push('Username wajib diisi.');
  else if (!isValidUsername(username)) errors.push('Username minimal 3 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).');
  if ((teachers || []).some((t) => t.id !== ignoredId && String(t.username || '').toLowerCase() === username)) {
    errors.push('Username sudah digunakan akun guru lain.');
  }
  if (requirePassword && String(payload.password || '').length < 6) {
    errors.push('Password awal minimal 6 karakter.');
  }
  if (payload.password && String(payload.password).length < 6) {
    errors.push('Password baru minimal 6 karakter.');
  }
  return [...new Set(errors)];
}

export function unwrapBackup(input) {
  if (input && input.format === 'kelaslink-full-backup' && input.data) return input.data;
  return input;
}

export function validateImport(input) {
  const data = unwrapBackup(input);
  if (!data || typeof data !== 'object') return { valid: false, message: 'Isi file bukan objek JSON.', data: null };
  if (!data.app || typeof data.app !== 'object') return { valid: false, message: 'Bagian app tidak ditemukan.', data: null };
  if (!Array.isArray(data.classes)) return { valid: false, message: 'Bagian classes harus berupa daftar.', data: null };
  if (data.teacherDirectory != null && !Array.isArray(data.teacherDirectory)) return { valid: false, message: 'Bagian teacherDirectory harus berupa daftar.', data: null };
  if (data.teachers != null && !Array.isArray(data.teachers)) return { valid: false, message: 'Bagian teachers harus berupa daftar akun.', data: null };

  for (const teacher of data.teacherDirectory || []) {
    if (!teacher || typeof teacher !== 'object' || !String(teacher.name || '').trim()) {
      return { valid: false, message: 'Terdapat Daftar Guru tanpa nama.', data: null };
    }
  }
  for (const teacher of data.teachers || []) {
    if (!teacher || typeof teacher !== 'object' || !String(teacher.name || '').trim()) {
      return { valid: false, message: 'Terdapat data guru tanpa nama.', data: null };
    }
  }
  for (const classItem of data.classes) {
    if (!classItem || typeof classItem !== 'object' || !String(classItem.name || '').trim()) {
      return { valid: false, message: 'Terdapat data kelas tanpa nama.', data: null };
    }
    if (classItem.subjects != null && !Array.isArray(classItem.subjects)) {
      return { valid: false, message: `Daftar mata pelajaran pada ${classItem.name} tidak valid.`, data: null };
    }
    for (const subject of classItem.subjects || []) {
      if (!String(subject.name || '').trim()) {
        return { valid: false, message: `Terdapat mata pelajaran tanpa nama pada ${classItem.name}.`, data: null };
      }
      if (subject.buttons != null && !Array.isArray(subject.buttons)) {
        return { valid: false, message: `Daftar tombol pada ${subject.name} tidak valid.`, data: null };
      }
      for (const button of subject.buttons || []) {
        if (!String(button.name || '').trim()) {
          return { valid: false, message: `Terdapat tombol tanpa nama pada ${subject.name}.`, data: null };
        }
        const isContentLink = (button.nodeType || 'content') === 'content' && (button.contentMode || 'link') === 'link';
        if (isContentLink && !isValidUrl(button.url || '')) {
          return { valid: false, message: `Terdapat tautan tidak valid pada ${subject.name}.`, data: null };
        }
      }
    }
  }
  return { valid: true, message: 'Struktur data valid.', data };
}
