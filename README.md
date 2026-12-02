# KelasLink Corporate v11.0

Aplikasi portal microsite pembelajaran berbasis **React.js (`.jsx`)**, Tailwind CSS v3, Framer Motion, dan Lucide React Icons dengan backend **Google Apps Script**, **Google Sheets (13 tab terstruktur)**, dan **Google Drive**.

## Arsitektur Folder
- `src/` — Frontend React.js (`.jsx`), layout publik, microsite kelas, dan panel pengelola (maksimal sudut `rounded-2xl`).
- `backend-gas/` — Backend Google Apps Script (`Code.gs`, `Config.gs`, `DriveService.gs`, `SheetRepo.gs`, `AuthService.gs`, `ButtonSiteService.gs`, `BackupService.gs`, `appsscript.json`).
- `docs/` — Panduan deploy backend ([PANDUAN-DEPLOY-GAS.md](docs/PANDUAN-DEPLOY-GAS.md)).

## Langkah Publikasi ke Produksi

### 1. Deploy Backend Google Apps Script
Ikuti panduan di `docs/PANDUAN-DEPLOY-GAS.md`:
1. Salin seluruh file dari `backend-gas/` ke proyek Google Apps Script (`script.google.com`).
2. Jalankan fungsi `setupDatabase` di `Config.gs` satu kali untuk membuat Spreadsheet `KelasLink_DB` (13 tab) dan folder Drive `KelasLink_Storage`.
3. Deploy sebagai **Web App** (`Execute as: Me`, `Who has access: Anyone`) dan salin URL Web App (`https://script.google.com/macros/s/.../exec`).

### 2. Konfigurasi & Build Frontend
Salin `.env.example` menjadi `.env` lalu isi `VITE_GAS_WEB_APP_URL` dengan URL Web App hasil deploy:
```bash
npm install
npm run build
```
Hasil build produksi di folder `dist/` siap dipublikasikan ke hosting statis (Netlify, Vercel, GitHub Pages, Cloudflare Pages, atau cPanel sekolah).

Atau jika ingin menyajikan frontend langsung dari Google Apps Script (`HtmlService`):
```bash
npm run build:gas
```
Lalu salin isi `dist-gas/index.html` sebagai file HTML bernama `App` di proyek Google Apps Script dan akses `?mode=app`.

### 3. Keamanan Akun Awal
Setelah deploy dan login pertama menggunakan akun inisialisasi `setupDatabase` (`superadmin` / `admin123`), **segera ubah username dan password Super Admin** melalui menu **Pengaturan -> Akun Saya**.
