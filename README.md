# RecompForge — Gym & Body Recomposition Companion (Offline-First PWA)

Aplikasi web **PWA Offline-First** untuk lifter *intermediate* dalam fase **Body Recomposition** dengan jadwal **5 Hari Rolling ULPPL** (*Upper / Lower Quad / Push / Pull / Legs Posterior* + sesi ke-6 opsional).

## Fitur Utama
- **Mode Gym (HP, 1 Tangan, 100% Offline):** *Auto Double-Progression Nudge*, *Rest Timer* berbasis timestamp + audio/getar + *Screen Wake Lock*, *Quick Exercise Swap*, *Plate Calculator* barbel, dukungan *Superset*, dan *Mode Deload* otomatis/manual.
- **Gambaran Program & Katalog Visual:** Struktur lengkap ULPPL, editor template, dan peta otot SVG (tampak depan & belakang) beserta *form cues*, kesalahan umum, dan riwayat *Est. 1RM*.
- **Recomp Tracker & Smart Tips Engine:** Log BB pagi, lingkar perut, langkah, tidur, kalori & protein, grafik rata-rata BB 7 hari vs lingkar perut, tren *Est. 1RM*, audit volume otot mingguan, dan rekomendasi otomatis berbasis tren 14 hari.
- **Kalkulator Interaktif:** TDEE & Makro Recomp (Mifflin-St Jeor & Katch-McArdle), Estimator 1RM (Epley) + zona repetisi, dan Kalkulator Piringan Barbel.
- **Sinkronisasi Cloud (Supabase) & Backup Lokal:** Penyimpanan lokal instan di **IndexedDB (`Dexie.js`)**, sinkronisasi dua arah dengan **Supabase PostgreSQL + RLS**, serta **Export/Import Backup JSON** & **Export CSV**.

## Menjalankan Secara Lokal
```bash
npm install
npm run dev
```

Pengujian & build produksi:
```bash
npx tsc --noEmit
npm run test
npm run build
```

## Setup Supabase (Untuk Sinkronisasi HP <-> Laptop)
1. Buat proyek baru di [Supabase](https://supabase.com).
2. Buka **SQL Editor** dan jalankan seluruh isi [`supabase/schema.sql`](supabase/schema.sql) (sudah mencakup seluruh skema 7 tabel, kebijakan RLS, constraint integritas, dan *seed* 68 gerakan bawaan).
3. Salin **Project URL** dan **Anon Public Key** (`Settings -> API`), lalu masukkan ke `.env` (lihat `.env.example`) atau langsung isi melalui tab **Alat & Akun** di dalam aplikasi.
4. Daftar/masuk dengan email pribadi Anda. Data di IndexedDB lokal akan otomatis disinkronkan dua arah.
5. Konfigurasi header keamanan (CSP & `X-Frame-Options: DENY`) sudah tersedia di `vercel.json` (Vercel) dan `public/_headers` (Cloudflare Pages).

## Install di HP Sebagai Aplikasi (PWA)
1. Deploy hasil `npm run build` ke Vercel / Cloudflare Pages (HTTPS).
2. Buka URL di Chrome Android → ketuk menu **⋮ → Install app / Tambahkan ke layar utama**.
3. Aplikasi tampil *full-screen* dan tetap berjalan penuh saat sinyal gym hilang.

## Opsi Upgrade ke File `.apk` Android (Capacitor)
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init RecompForge com.personal.recompforge --web-dir dist
npx cap add android
npm run build && npx cap sync android
```
