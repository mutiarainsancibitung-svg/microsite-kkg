# Panduan Deploy Backend Google Apps Script + Google Sheets + Google Drive

## 1. Buat Project Google Apps Script
1. Buka [https://script.google.com](https://script.google.com) dan login menggunakan akun Google pengelola sekolah.
2. Klik **New Project** dan beri nama `KelasLink Corporate Backend`.
3. Aktifkan tampilan file manifest: **Project Settings** → centang **Show "appsscript.json" manifest file in editor**.
4. Salin seluruh file dari folder `backend-gas/` ke editor Apps Script:
   - `appsscript.json`
   - `Config.gs`
   - `DriveService.gs`
   - `SheetRepo.gs`
   - `AuthService.gs`
   - `ButtonSiteService.gs`
   - `BackupService.gs`
   - `Code.gs`

## 2. Inisialisasi Otomatis Google Sheets & Google Drive
1. Di editor Apps Script, pilih file `Config.gs`.
2. Pada dropdown fungsi di toolbar atas, pilih `setupDatabase`, lalu klik **Run**.
3. Berikan izin OAuth (Google Sheets & Google Drive) saat diminta.
4. Script akan otomatis membuat:
   - Spreadsheet **`KelasLink_DB`** lengkap dengan **13 tab terstruktur** dan header.
   - Folder Drive **`KelasLink_Storage`** berisi sub-folder `HTML_Pages`, `School_Assets`, dan `Backups_Recovery`.
   - Akun awal Super Admin: username `superadmin`, password `admin123`.

## 3. Deploy Web App
1. Klik **Deploy → New deployment**.
2. Pilih tipe **Web app**.
3. Pengaturan wajib:
   - **Execute as**: `Me (your Google account)`
   - **Who has access**: `Anyone` *(keamanan dikendalikan oleh token autentikasi aplikasi dan RBAC di `AuthService.gs`)*.
4. Klik **Deploy** dan salin **Web App URL** (`https://script.google.com/macros/s/.../exec`).

## 4. Hubungkan ke Frontend React
- **Cara 1 (Build Env)**: Isi `VITE_GAS_WEB_APP_URL=<URL_WEB_APP_ANDA>` di file `.env` sebelum menjalankan `npm run build`.
- **Cara 2 (Runtime Dinamis)**: Buka halaman Pengaturan / panel koneksi di aplikasi React dan tempel URL Web App GAS untuk langsung terhubung secara real-time.
