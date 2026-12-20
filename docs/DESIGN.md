# Design System — RecompForge

**Surface Mode:** `Operate` — aplikasi instrumen kebugaran pribadi untuk mengeksekusi latihan di gym (1 tangan, cepat, bebas silau) dan meninjau progres recomp secara presisi di desktop maupun HP.

## 1. Arah Visual & Prinsip
- **Athletic Precision Instrument:** Tampilan bersih berdensitas terkontrol layaknya instrumen performa olahraga, bukan template kartu SaaS berkilau atau tema neon gelap generik.
- **Satu Aksen Fungsional:** Warna hanya digunakan untuk menandai makna operasional (siap naik beban, aksi utama, status deload/offline, peringatan), bukan dekorasi acak.
- **Ergonomi 1 Tangan di Gym:** Seluruh kontrol interaktif utama memiliki ukuran sentuh minimal `44×44 px`, label kalimat natural dalam Bahasa Indonesia (hindari spam huruf kapital semua atau panah dekoratif), dan angka beban/rep/timer memakai tabular monospace agar tidak bergeser saat berubah.

## 2. Token Warna
### Dark Mode (Default)
- **Canvas:** `#0E1319`
- **Surface:** `#151C24`
- **Elevated:** `#1C2530`
- **Border:** `#273241`
- **Ink Primary:** `#F1F5F9`
- **Ink Secondary:** `#94A3B8`

### Light Mode (Opsional Toggle)
- **Canvas:** `#F4F6F9`
- **Surface:** `#FFFFFF`
- **Elevated:** `#EDF1F6`
- **Border:** `#D8E0EA`
- **Ink Primary:** `#0F172A`
- **Ink Secondary:** `#475569`

### Aksen Semantik
- **Cobalt Steel (`#3B82F6`):** CTA utama, tab aktif, tombol selesai set, elemen primer.
- **Emerald (`#10B981`):** Double progression siap naik beban, status recomp ideal, tersinkron.
- **Amber (`#F59E0B`):** Mode deload, status evaluasi/offline pending, otot sekunder.
- **Rose (`#F43F5E`):** Peringatan defisit berlebih/fatigue, aksi hapus/reset.

## 3. Tipografi (Bundled Lokal via `@fontsource`)
- **UI & Heading:** `Plus Jakarta Sans` (400, 500, 600, 700, 800) — bersih, modern, terbaca jelas di layar HP kecil maupun monitor desktop.
- **Angka & Timer:** `JetBrains Mono` (500, 600, 700) dengan `font-variant-numeric: tabular-nums` untuk beban (kg), repetisi, estimasi 1RM, makronutrien, dan hitung mundur *rest timer*.
- Seluruh font dibundel lokal agar 100% jalan offline tanpa permintaan CDN eksternal.

## 4. Layout & Responsivitas
- **Mobile (`390×844`):** Top header ringkas (brand + status sync + toggle tema) + konten satu kolom + *bottom navigation bar* tetap (4 tab utama: Hari Ini, Program, Progres, Alat & Akun). Saat Active Gym Mode aktif, *Rest Timer Bar* mengambang rapi di atas navigasi bawah tanpa menutupi tombol simpan set.
- **Desktop (`1440×900`):** Sidebar kiri tetap (`240px`) + area konten terpusat (`max-w-6xl`) dengan grid 2 kolom untuk grafik analitik dan preview template ULPPL.
- **Kualitas Visual:** Nol *horizontal overflow*, nol *text clipping*, nol elemen interaktif bertumpuk, dan kontras teks AA+.
