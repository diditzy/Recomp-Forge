# Implementation Plan — RecompForge

1. **Fondasi, PWA & Skema Database**
   - Setup React + Vite + TypeScript + Tailwind CSS v4 + `vite-plugin-pwa` + `@fontsource`.
   - Buat `supabase/schema.sql` dengan 7 tabel relasional + RLS ketat + indeks performa.
   - Definisikan model domain, seed catalog (~50 gerakan + form cues + swap list), seed ULPPL 5 hari + opsional hari ke-6, dan Dexie.js IndexedDB offline-first.
2. **Engine Domain, Sinkronisasi & Backup**
   - Implementasi *Auto Double-Progression*, Epley 1RM, *Rest Timer* berbasis timestamp, Kalkulator TDEE/Makro, *Plate Calculator*, Audit Volume Mingguan, *Smart Recomp Tips Engine*, Detektor Deload, dan *Rolling Schedule*.
   - Implementasi `SyncEngine` dua arah ke Supabase + *Export/Import Backup JSON* aman + *Export CSV*.
3. **Antarmuka 4 Tab & Active Gym Mode**
   - Peta Otot SVG interaktif (tampak depan & belakang).
   - Tab **Hari Ini** + **Active Gym Mode** (pre-fill, superset, timer bar, Quick Swap, Plate Calc, finish summary).
   - Tab **Program** (ULPPL overview, Deload toggle, editor template, katalog & drawer detail gerakan).
   - Tab **Progres** (Recomp Status Card, Smart Tips, log body metrics, grafik Recharts, audit volume, riwayat sesi).
   - Tab **Alat & Akun** (Kalkulator, profil & inventaris plate, Supabase auth/sync, Backup/Restore).
4. **Verifikasi Menyeluruh & Multi-Resource Review**
   - `npx tsc --noEmit`, `npm run test` (Vitest + `fake-indexeddb`), `npm run build`.
   - Visual QA headless (`visual-qa.mjs`) Desktop `1440×900` & Mobile `390×844` + Playwright E2E multi-halaman + inspeksi screenshot.
   - Review paralel oleh `code-reviewer`, `security-auditor`, dan `frontend-specialist`, perbaikan temuan, lalu verifikasi ulang hingga seluruh gate lulus.
