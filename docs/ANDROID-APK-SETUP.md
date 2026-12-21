# Panduan Build APK Android (Tauri v2 Rust Core)

RecompForge sekarang sudah siap di-compile menjadi file **`.apk` Android** berbasis **Rust (`Tauri v2 Mobile`)** otomatis lewat **GitHub Actions** — jadi kamu **tidak perlu** menginstall Android SDK/NDK ~15 GB di laptop.

APK Android dan Web (`https://recomp-forge.vercel.app`) memakai **1 UI codebase** dan terhubung ke **proyek Supabase yang sama**.

---

## Langkah 1 — Push Repository ke GitHub
1. Buat repository baru di GitHub (boleh **Private**).
2. Hubungkan remote & push branch `feat/recomp-forge-v1` (atau `main`):
   ```powershell
   git remote add origin https://github.com/<username>/<nama-repo>.git
   git push -u origin feat/recomp-forge-v1
   ```

## Langkah 2 — (Opsional tapi Disarankan) Pasang Supabase Secrets di GitHub
Agar APK langsung terhubung ke proyek Supabase tanpa perlu mengetik URL & Anon Key di HP:
1. Buka repo GitHub → **Settings → Secrets and variables → Actions → New repository secret**.
2. Tambahkan 2 secret berikut (sama persis dengan yang dipakai di Vercel):
   - `VITE_SUPABASE_URL` → `https://<project-ref>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` → *anon public* atau *Publishable key* (bukan `service_role` / `sb_secret_`).

*(Jika dilewati, APK tetap bisa dipakai offline dan kredensial Supabase tetap bisa dimasukkan manual lewat tab **Alat & Akun → Akun & Backup**.)*

## Langkah 3 — Jalankan Sinkronisasi Kalender & Foto di Supabase
Jalankan isi file [`supabase/migration_v2_calendar_photos.sql`](../supabase/migration_v2_calendar_photos.sql) sekali di **Supabase Dashboard → SQL Editor** agar jadwal mingguan & foto bukti ikut tersinkron antara HP dan Web.

## Langkah 4 — Build & Download File `.apk`
1. Buka tab **Actions** di GitHub → pilih workflow **`Build Android APK (Tauri v2 Rust)`**.
2. Klik **Run workflow** (default arsitektur: `aarch64`, cocok untuk hampir semua HP Android modern).
3. Setelah selesai, scroll ke bagian **Artifacts** → download **`recomp-forge-android-apk`**.
4. Ekstrak `.zip`, kirim file `.apk` ke HP Android, lalu install (izinkan *Install from unknown sources* jika diminta).

*(Atau dorong tag versi, mis. `git tag v1.0.0 && git push origin v1.0.0`, agar file `.apk` otomatis terlampir di halaman **GitHub Releases**.)*

---

## Catatan Arsitektur Rust (`src-tauri/`)
- Entry point Rust: [`src-tauri/src/lib.rs`](../src-tauri/src/lib.rs) (`#[cfg_attr(mobile, tauri::mobile_entry_point)]`).
- Konfigurasi Tauri: [`src-tauri/tauri.conf.json`](../src-tauri/tauri.conf.json) (`identifier: app.recompforge.android`, `minSdkVersion: 24`).
- Mode build Tauri memakai `VITE_TAURI_BUILD=1` sehingga `vite-plugin-pwa` otomatis dilewati saat membungkus ke APK, sementara build Vercel Web PWA tetap utuh 100%.
- Permission `CAMERA` & `VIBRATE` disuntikkan otomatis oleh GitHub Actions ke `AndroidManifest.xml`.
