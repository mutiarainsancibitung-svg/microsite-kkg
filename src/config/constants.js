export const APP_VERSION = '11.0';
export const SCHEMA_VERSION = 11;

export const DEFAULT_GAS_WEB_APP_URL =
  'https://script.google.com/macros/s/AKfycbyvIMLTldXbfvLNfZQwvkuoymDbwcdWsDoAgud9rkMSxoiYVtQGIi9g8M7MWcR8mgVzrQ/exec';

export const STORAGE_KEYS = {
  SESSION: 'kelaslink_corp_session_v11',
  GAS_URL: 'kelaslink_corp_gas_url_v11'
};

export const LIMITS = {
  MAX_HTML_BYTES: 1024 * 1024, // 1 MB
  MAX_LOGO_BYTES: 500 * 1024, // 500 KB
  MAX_EXCEL_BYTES: 3 * 1024 * 1024, // 3 MB
  MAX_BACKUP_BYTES: 20 * 1024 * 1024, // 20 MB
  MAX_TRASH_ITEMS: 50,
  MAX_AUDIT_LOG: 200,
  MAX_ACCOUNT_HISTORY: 250
};

export const DEFAULT_HTML_TEMPLATE = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Modul Pembelajaran Interaktif</title>
  <style>
    body { font-family: 'Inter', system-ui, sans-serif; margin: 0; padding: 32px; background: #f8fafc; color: #0f172a; line-height: 1.65; }
    .card { max-width: 760px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06); }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 8px; background: #e9f7f4; color: #0b5e61; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
    h1 { margin: 12px 0 10px; font-size: 26px; color: #0f172a; }
    p { color: #475569; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Materi Pembelajaran</span>
    <h1>Judul Modul Interaktif</h1>
    <p>Tempel atau tulis kode HTML, CSS, dan JavaScript untuk media pembelajaran interaktif di sini.</p>
  </div>
</body>
</html>`;
