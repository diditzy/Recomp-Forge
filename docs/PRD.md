# Product Requirements Document (PRD) — RecompForge

---

## 1. Informasi Dokumen & Ringkasan Profil Target

| Atribut | Detail |
|---|---|
| **Nama Proyek (Sementara)** | **RecompForge** *(dapat diganti sesuai preferensi)* |
| **Versi Dokumen** | `v1.0 (Draft Review)` |
| **Status** | Menunggu persetujuan PRD sebelum penyusunan `DESIGN.md` & implementasi |
| **Tanggal** | 20 Desember 2026 |
| **Target Pengguna** | Penggunaan pribadi (*single-user personal app*) |
| **Platform** | Web PWA Offline-First (Mobile-first untuk di gym & Desktop/Laptop untuk review) dengan jalur upgrade ke `.apk` Android (Capacitor) |

### Profil Dasar Pengguna Awal (*Seed Profile*)
- **Berat Badan / Tinggi Badan:** 70 kg / 165 cm
- **Level Pengalaman:** *Intermediate* (sudah memahami dasar eksekusi gerakan, RIR, dan progresi beban)
- **Target Utama:** *Body Recomposition* (menurunkan lemak tubuh sambil menjaga/menambah massa otot)
- **Frekuensi Latihan:** Fleksibel 4–6 hari/minggu (berbasis struktur 5 sesi *rolling* ULPPL)
- **Durasi per Sesi:** 75–90 menit (termasuk *warm-up*, 16–20 *working sets*, dan *incline walk* opsional)
- **Skenario Pakai Utama:**
  1. **Di Gym (HP):** Sinyal tidak selalu stabil; butuh input super cepat, 1 tangan, dan aman offline.
  2. **Di Rumah / Waktu Luang (HP & Laptop):** Evaluasi progres jangka panjang, kalkulasi nutrisi/beban, dan melihat gambaran program secara detail.

---

## 2. Latar Belakang & Tujuan (*Intent & Why*)

Menyimpan program latihan di aplikasi catatan (*Notes*) atau PDF hanya berfungsi sebagai daftar bacaan statis. Bagi lifter *intermediate* yang sedang menjalani fase *body recomposition*, ada empat masalah nyata yang sering menghambat progres:

1. **Progresi beban mudah meleset:** Tanpa riwayat beban, rep, dan *RIR* (*Reps in Reserve*) sesi sebelumnya yang langsung muncul di depan mata, penerapan *double progression* sering berubah jadi tebak-tebakan.
2. **Waktu istirahat tidak terkontrol:** Membuka HP antar set tanpa timer terintegrasi sering membuat istirahat molor (sesi membengkak > 90 menit) atau terlalu singkat di set *compound* berat.
3. **Angka timbangan saja menipu saat recomp:** Berat badan bisa stagnan selama 2–3 minggu meskipun lemak menyusut dan otot/kekuatan bertambah. Tanpa menggabungkan tren BB 7 hari, lingkar perut, dan estimasi kekuatan (*est. 1RM*), lifter sering panik dan salah mengubah kalori.
4. **Jadwal berbasis hari tetap rentan "bolong":** Saat minggu kerja padat dan hanya sempat 4 hari (bukan 5), jadwal yang terkunci ke Senin–Minggu membuat kelompok otot tertentu terlewati terus-menerus.

**Solusi Inti:** Membangun aplikasi web **PWA Offline-First** yang bisa di-*install* ke layar utama HP layaknya aplikasi native sekaligus nyaman dibuka di laptop. Semua input latihan disimpan instan di **IndexedDB lokal** perangkat (0 ms jeda, 100% jalan tanpa sinyal), disinkronkan dua arah melalui **Supabase (PostgreSQL)** agar HP dan laptop selalu identik, serta dilengkapi fitur **Export/Import Backup JSON** langsung ke memori HP.

---

## 3. Goals, Non-Goals, & Anti-Goals

### Goals (Kriteria Sukses v1)
1. **Kecepatan & Keandalan di Gym:** Mencatat 1 set latihan maksimal **≤ 3 tap**, respon UI instan (< 100 ms), dan 100% fungsional saat offline penuh.
2. **Auto Double-Progression Nudge:** Setiap kartu gerakan otomatis menampilkan ringkasan sesi terakhir dan rekomendasi konkret hari ini (naik beban, tambah rep, atau tahan beban).
3. **Recomp Status Check & Smart Tips:** Menggabungkan rata-rata BB 7 hari, lingkar perut, dan tren *est. 1RM* menjadi status recomp yang mudah dipahami beserta saran aksi praktis.
4. **Gambaran Program & Katalog Gerakan Detail:** Menyajikan gambaran utuh program ULPPL, peta otot visual SVG (otot primer & sekunder), *form cues*, kesalahan umum, dan substitusi gerakan instan (*Quick Swap*).
5. **Sinkronisasi Lintas Perangkat & Backup Lokal:** Data otomatis sinkron antara HP dan Web lewat Supabase, disertai tombol *Export/Import JSON* dan *Export CSV*.

### Non-Goals (Di Luar Cakupan v1)
- Fitur sosial, leaderboard, berbagi profil publik, atau manajemen multi-pelatih/klien.
- Database bahan makanan atau *barcode scanner* kalori per item makanan (cukup kalkulator target kalori/protein harian + pencatatan cepat angka harian atau ceklis kepatuhan).
- Integrasi langsung ke *smartwatch* / Apple Health / Google Fit API di versi awal.
- Hosting file video latihan berat (diganti ilustrasi peta otot SVG + *form cues* teks ringkas agar ringan dan 100% jalan offline).

### Anti-Goals (Hal yang Wajib Dihindari)
- **Loading spinner yang memblokir input** saat sinyal gym jelek atau tidak ada internet.
- **UI ramai di layar gym** yang memaksa mengetik panjang atau memakai dua tangan di tengah istirahat.
- **Jadwal berbasis hari kalender kaku** yang membuat program terasa rusak saat hanya sempat 4 hari dalam seminggu.
- **Ketergantungan mutlak pada cache browser tanpa backup:** Pengguna wajib punya jalan keluar instan (*Export/Import JSON* + cloud sync Supabase) jika ganti HP atau membersihkan data browser.

---

## 4. Perbandingan Pendekatan Arsitektur (*Approaches Considered*)

| Aspek | Opsi A — Web PWA Offline-First + Supabase *(Usulan Default)* | Opsi B — Web + Capacitor `.apk` Hari Ke-1 + Firebase Firestore | Opsi C — Native Cross-Platform (Flutter / React Native) + Supabase |
|---|---|---|---|
| **Pengalaman HP** | Installable PWA (*full-screen*, ikon di *home screen*, offline penuh) | File `.apk` Android asli sejak awal | Aplikasi native murni |
| **Pengalaman Web / Laptop** | Native web responsif maksimal | Sama (1 codebase web), tapi fokus rilis terpecah ke build Android | Versi web sering terasa kurang natural dibanding web asli |
| **Database & Sync** | **Supabase (PostgreSQL)** + IndexedDB (`Dexie.js`) + Sync Queue | Firebase Firestore (offline sync bawaan, NoSQL) | Supabase + SQLite lokal |
| **Kecepatan Iterasi & Update** | Paling cepat; update web langsung aktif di HP & laptop tanpa install ulang | Tiap update butuh build Gradle & install ulang `.apk` | Build & maintenance paling berat untuk proyek pribadi |
| **Jalur ke `.apk` Asli** | Sangat mudah: codebase React/Vite tinggal dibungkus **Capacitor** di Milestone 5 tanpa rewrite | Sudah `.apk` dari awal | Sudah `.apk` dari awal |

### Alasan Pemilihan Opsi A + Supabase
- Pilihan database **Supabase (PostgreSQL)** sudah disepakati bersama karena data gym bersifat sangat relasional (`template -> sesi -> set -> metrik tubuh`) dan jauh lebih bersih untuk agregasi analitik recomp.
- Memulai dengan **Opsi A (PWA Offline-First + IndexedDB + Supabase)** memberikan kecepatan pengembangan tercepat agar aplikasi bisa segera dipakai di gym dan laptop, sambil tetap mempertahankan jalur mulus menuju file **`.apk` Android** via Capacitor kapan pun dibutuhkan (misalnya jika nanti membutuhkan notifikasi/getar *background timer* level OS saat layar terkunci rapat).

---

## 5. Dua Mode Penggunaan & Alur Utama (*User Journeys*)

Aplikasi dirancang melayani dua konteks penggunaan yang berbeda dalam satu kesatuan sistem:

### Mode 1 — Active Gym Mode (*Mobile-First, 1 Tangan, Offline*)
1. Pengguna membuka aplikasi di HP → langsung melihat kartu **"Sesi Berikutnya"** sesuai antrean *rolling* ULPPL (contoh: *Upper — Strength & Hypertrophy*).
2. Ketuk **"Mulai Sesi"** → sesi terbuka dengan daftar gerakan hari itu.
3. Setiap kartu gerakan menampilkan *pre-fill* beban/rep sesi sebelumnya beserta **Nudge Double Progression** (misal: *"Sesi lalu: 3×10 @ 22 kg → Hari ini naik ke 24 kg, target 8 rep"*).
4. Pengguna menyesuaikan angka jika perlu, lalu mengetuk tombol **Centang Set** (1 tap) → data langsung tersimpan ke IndexedDB lokal dan **Rest Timer** otomatis berjalan.
5. Jika alat sedang dipakai orang lain, pengguna mengetuk **Quick Swap** untuk menukar gerakan (hanya hari ini atau permanen). Jika pakai barbel, bisa buka **Plate Calculator** sekali tap.
6. Di akhir sesi, pengguna opsional mencatat durasi *Incline Walk* (mis. 15–20 mnt) dan catatan singkat, lalu mengetuk **"Selesai Sesi"** untuk melihat ringkasan total volume, durasi, dan PR baru.

### Mode 2 — Review, Gambaran Detail & Analytics Mode (*Mobile & Desktop*)
1. Pengguna membuka aplikasi saat luang di HP atau laptop.
2. Di tab **Progres**, pengguna melihat **Recomp Status Card** (status otomatis + *Smart Tips* berbasis data 14 hari terakhir), grafik rata-rata BB 7 hari vs lingkar perut, tren *est. 1RM* per gerakan kunci, serta audit volume mingguan per kelompok otot.
3. Di tab **Program**, pengguna dapat melihat gambaran lengkap struktur 5 sesi ULPPL, mengklik gerakan mana pun untuk membuka detail lengkap (peta otot SVG primer/sekunder, *form cues*, kesalahan umum, dan riwayat *PR*), atau menyunting urutan/gerakan di template.
4. Di tab **Kalkulator & Pengaturan**, pengguna menghitung TDEE/Makro recomp, estimasi 1RM, mengaktifkan/mematikan *Mode Deload*, melihat status sinkronisasi Supabase, dan melakukan **Export/Import Backup JSON/CSV**.

### Diagram Alur

```mermaid
flowchart TD
    A["Buka App di HP (Siap Offline)"] --> B["Lihat Sesi Rolling Berikutnya"]
    B --> C["Ketuk Mulai Sesi"]
    C --> D["Lihat Kartu Gerakan + Nudge Beban Sesi Lalu"]
    D --> E{"Alat Tersedia?"}
    E -- "Ya" --> F["Input / Konfirmasi Beban, Rep, RIR"]
    E -- "Dipakai Orang" --> G["Quick Swap Gerakan Alternatif"]
    G --> F
    F --> H["Tap Centang Set"]
    H --> I["Simpan Instan ke IndexedDB + Auto-Start Rest Timer"]
    I --> J{"Masih Ada Set / Gerakan?"}
    J -- "Ya" --> D
    J -- "Selesai" --> K["Catat Incline Walk & Tap Selesai Sesi"]
    K --> L["Tampilkan Ringkasan Volume, PR & Antre Sync Cloud"]
```

```mermaid
flowchart LR
    UI["Aksi Pengguna di UI"] --> IDB["Simpan ke IndexedDB Lokal (0 ms)"]
    IDB --> SQ["Catat ke Sync Queue (UUID + Timestamp)"]
    SQ --> NET{"Online & Terautentikasi?"}
    NET -- "Tidak" --> OFF["Badge: Offline (X Pending) - App Tetap Jalan Normal"]
    NET -- "Ya" --> PUSH["Batch Upsert Pending Queue ke Supabase"]
    PUSH --> PULL["Pull Perubahan Terbaru dari Supabase (Delta updated_at)"]
    PULL --> MERGE["Rekonsiliasi Last-Write-Wins ke IndexedDB"]
    MERGE --> DONE["Badge: Tersinkron"]
```

---

## 6. Spesifikasi Fungsional Detail (6 Modul)

### Modul 1 — Autentikasi Privat & Profil Pengguna
- **Akses Privat Tunggal:** Login menggunakan **Supabase Auth** (Email + Password atau Magic Link). Sesi autentikasi disimpan lokal di perangkat sehingga pengguna tidak perlu login ulang saat membuka app di gym tanpa sinyal.
- **Row-Level Security (RLS):** Seluruh tabel di Supabase dikunci agar hanya baris dengan `auth.uid() = user_id` yang dapat dibaca dan ditulis.
- **Parameter Profil yang Disimpan:**
  - Data fisik: Berat badan awal/terkini (`70 kg`), tinggi badan (`165 cm`), usia, jenis kelamin, tingkat aktivitas harian (*NEAT*).
  - Pengaturan program: `goal` (`recomp`, `cut`, `lean_bulk`), target kalori harian, target protein (`130–155 g`), siklus *deload* (`default: 6 minggu`).
  - Pengaturan gym: berat barbel standar (`default: 20 kg`), daftar ketersediaan piringan (*plates*) di gym (mis. `20, 15, 10, 5, 2.5, 1.25 kg`), dan opsi bunyi/getar timer.

### Modul 2 — Jadwal *Rolling* ULPPL & Mode Deload
- **Antrean Berputar (*Rolling Queue*):**
  - Program bawaan terdiri dari 5 urutan tetap:
    1. `Upper (Strength & Hypertrophy)`
    2. `Lower (Quad Bias)`
    3. `Push (Hypertrophy)`
    4. `Pull (Hypertrophy)`
    5. `Legs (Posterior Bias)`
  - Aplikasi melacak `last_completed_template_order`. Jika sesi terakhir yang selesai adalah #2 (*Lower Quad*), maka rekomendasi hari berikutnya otomatis #3 (*Push*), terlepas dari hari apa sekarang atau berapa hari jeda istirahatnya.
  - Mendukung opsi tambahan **Sesi Ke-6 Opsional** (*Zone 2 Cardio + Core + Weak Point*) saat pengguna sedang luang berlatih 6 hari/minggu tanpa menggeser urutan ULPPL utama.
- **Detektor & Toggle Mode Deload:**
  - **Pemicu Pengingat Otomatis:** Muncul banner saran deload jika salah satu terpenuhi:
    1. Sudah menjalani **≥ 6 minggu** latihan aktif berturut-turut sejak deload terakhir.
    2. Terjadi **penurunan performa > 5%** pada *est. 1RM* atau kegagalan mencapai `rep_min` di ≥ 2 gerakan *compound* utama dalam 2 minggu berturut-turut.
  - **Perilaku Saat Toggle `Mode Deload` Aktif:**
    - Otomatis memangkas jumlah *working sets* setiap gerakan sebesar **40–50%** (dibulatkan ke bawah, minimal **2 set** per gerakan; misal 3 set → 2 set, 4 set → 2 set).
    - Mengubah target RIR di UI menjadi **RIR 2–3** dengan badge pengingat *"Minggu Deload — Fokus Teknik & Pemulihan"*.
    - Mengembalikan set normal otomatis setelah 1 minggu atau saat dimatikan manual.

### Modul 3 — Active Workout Logger (Mode Gym)
- **Tampilan Set & Pre-fill Cerdas:**
  - Mendukung tipe set: `Warm-up (W)`, `Working (1, 2, 3...)`, dan `Drop Set (D)`.
  - Mendukung **Superset** (ditandai garis penghubung & badge `Superset A1/A2`, contoh: *Incline DB Curl + Triceps Pushdown* pada Hari 1), di mana *rest timer* baru berjalan setelah set pasangan A2 selesai dicentang.
  - Setiap baris set menampilkan kolom *Previous* (beban × rep @ RIR sesi lalu) dan input *Weight (kg)*, *Reps*, *RIR* (`0`, `0.5`, `1`, `2`, `3+`), serta tombol centang besar.
- **Algoritma Auto Double-Progression:**
  Untuk setiap gerakan dengan target `target_sets × [rep_min .. rep_max]` dan `target_rir_min` (misal `3 × 8–10` pada `RIR 1–2`), sistem mengevaluasi **semua *working sets*** dari sesi terakhir yang memiliki `exercise_id` yang sama:
  1. **Siap Naik Beban (Hijau):** Jika **semua** *working sets* sesi lalu mencapai `reps >= rep_max` dengan `rir >= target_rir_min` (atau form tercatat rapi) → Nudge: *"Target rep tercapai di semua set! Naikkan beban +2.5 kg (barbel/mesin) atau +1–2 kg/sisi (dumbbell), mulai lagi dari `[rep_min]` rep."*
  2. **Tambah Rep (Biru):** Jika minimal 1 set masih di antara `rep_min` dan `rep_max - 1`, sementara semua set tetap memenuhi `reps >= rep_min` → Nudge: *"Pertahankan beban `[last_weight] kg`, kejar total rep lebih tinggi menuju `[rep_max]`."*
  3. **Pertahankan / Evaluasi Beban (Kuning):** Jika ada ≥ 1 *working set* yang jatuh di bawah `rep_min` (atau RIR 0 pada gerakan compound yang seharusnya RIR 1–2) → Nudge: *"Pertahankan beban `[last_weight] kg` (atau turunkan 5–10% jika kelelahan menumpuk) sampai semua set stabil minimal `[rep_min]` rep."*
  4. **Belum Ada Riwayat (Abu-abu):** Untuk gerakan yang baru pertama kali dicatat → Nudge: *"Sesi pertama: pilih beban yang menyisakan `[target_rir]` rep di akhir set."*
- **Rest Timer Terintegrasi:**
  - Otomatis aktif saat set dicentang sesuai `rest_seconds` gerakan (contoh: 150–180 dtk untuk *compound* berat, 60–90 dtk untuk isolasi).
  - Menggunakan kalkulasi berbasis timestamp (`endTimestamp = Date.now() + durationMs`) agar hitungan tetap akurat meski tab browser diminimalkan atau layar redup.
  - Bar mengambang di bawah layar dengan tombol cepat: `-15s`, `+15s`, `Reset`, `Skip`.
  - Peringatan selesai: bunyi *chime* lembut via **Web Audio API** + getaran **Vibration API** (`navigator.vibrate`), serta opsi toggle **Keep Screen Awake** (*Screen Wake Lock API*) selama sesi aktif.
- **Quick Exercise Swap:**
  - Tombol tukar pada tiap kartu gerakan menampilkan 2–3 alternatif bawaan dengan otot target yang sama (atau pilihan dari seluruh katalog).
  - Pengguna memilih: **"Ganti untuk sesi hari ini saja"** atau **"Ubah permanen di template"**.
  - Set yang dicatat selalu menyimpan `exercise_id` aktual yang dilakukan sehingga riwayat beban tidak tercampur antara dua alat berbeda.
- **Plate Calculator (Barbel):**
  - Ikon kecil di sebelah input beban untuk gerakan barbel/Smith/Leg Press.
  - Menghitung otomatis susunan piringan per satu sisi berdasarkan `(Target Beban - Berat Bar) / 2` menggunakan daftar plate yang tersedia di gym pengguna, lengkap dengan visualisasi warna/ukuran piringan.

### Modul 4 — Katalog Gerakan Visual & Detail Lengkap
Setiap gerakan di katalog memiliki halaman/drawer detail berisi:
- **Peta Otot Visual SVG (Tampak Depan & Belakang):**
  - Menyorot **otot primer** dengan warna aksen utama (misal oranye/emerald pekat) dan **otot sekunder** dengan warna aksen lebih lembut.
- **Parameter Program:** Target set, rentang rep, target RIR, dan rekomendasi waktu istirahat.
- **Panduan Eksekusi (*Form Cues*):** 3–4 poin teknis singkat (setup posisi, tempo eksentrik, titik *pause*/kontraksi) + 2 kesalahan umum yang sering terjadi.
- **Alternatif Alat (*Swap List*):** Daftar gerakan pengganti setara.
- **Riwayat Pribadi Gerakan:** PR beban tertinggi, PR *est. 1RM*, total volume tertinggi, dan grafik mini perkembangan *est. 1RM* dari waktu ke waktu.

### Modul 5 — Recomp Tracker, Kalkulator & Smart Tips Engine
- **Pencatatan Metrik Tubuh Cepat:**
  - Input harian/berkala: Berat Badan pagi (kg), Lingkar Perut setinggi pusar (cm, disarankan 1–2x/minggu), Jumlah Langkah (*NEAT*), Durasi Tidur (jam), serta catatan cepat Asupan Kalori & Protein (atau ceklis *"Target Protein Tercapai"*).
  - Menghitung otomatis **Rata-rata BB 7 Hari (*7-Day Moving Average*)** agar fluktuasi air/natrium harian tidak mengaburkan tren asli.
- **Kalkulator Interaktif:**
  1. **Kalkulator TDEE & Makro Recomp:**
     - Menggunakan rumus **Mifflin-St Jeor** (dan opsi **Katch-McArdle** jika pengguna memasukkan estimasi `% Body Fat`).
     - Untuk profil awal (70 kg, 165 cm), menampilkan rentang *maintenance* dan rekomendasi defisit tipis recomp (`-200 s.d. -300 kkal`, kisaran ~2.000–2.200 kkal disesuaikan faktor aktivitas), **Protein 1,9–2,2 g/kg** (`133–154 g/hari`), **Lemak 0,7–0,9 g/kg** (`49–63 g/hari`), dan sisa kalori sebagai Karbohidrat.
  2. **Kalkulator Estimator 1RM & Tabel Zona Repetisi:**
     - Menggunakan rumus **Epley**: `est_1RM = weight * (1 + reps / 30)` (untuk rep 1–15).
     - Menampilkan tabel estimasi beban kerja ideal untuk target `5`, `8`, `10`, `12`, dan `15` repetisi.
  3. **Audit Volume Mingguan per Kelompok Otot:**
     - Menghitung total *working sets* 7 hari terakhir per kelompok otot (otot primer = `1.0 set`, otot sekunder = `0.5 set`) dengan status zona: `< 10 set` (Kurang), `10–20 set` (Optimal Intermediate), `> 20 set` (Tinggi — waspadai recovery).
- **Smart Recomp Tips Engine (Berbasis Aturan 14 Hari):**
  Membandingkan rata-rata metrik **14 hari terakhir** vs **14 hari sebelumnya** (minimal membutuhkan data ≥ 2 minggu agar status aktif; sebelum itu menampilkan status *"Mengumpulkan Baseline Data"*):

| Kondisi Data (Tren 14 Hari) | Status Recomp | Rekomendasi Tips Otomatis |
|---|---|---|
| BB stabil (`-0.2` s.d. `+0.2 kg/mgg`) **atau** turun tipis (`-0.1` s.d. `-0.35 kg/mgg`) **AND** lingkar perut turun (`≤ -0.3 cm`) **AND** *est. 1RM* compound naik/stabil | **Recomp Berjalan Ideal** | *"Komposisi tubuh membaik. Pertahankan kalori & protein saat ini, terus kejar double progression."* |
| BB turun terlalu cepat (`> 0.6 kg/mgg`) **AND** kekuatan *compound* mulai turun | **Defisit Terlalu Dalam** | *"Penurunan BB terlalu agresif dan berisiko menggerus otot. Tambah asupan +150–200 kkal/hari (prioritaskan karbo sekitar latihan)."* |
| BB naik (`> +0.3 kg/mgg`) **AND** lingkar perut ikut naik tanpa kenaikan kekuatan signifikan | **Surplus Berlebih** | *"Kalori berlebih masuk ke lemak. Kurangi -150–200 kkal/hari atau tambah 1 sesi incline walk + 1.500 langkah harian."* |
| BB stagnan **AND** lingkar perut stagnan ≥ 3 minggu **AND** kepatuhan kalori baik | **Plateau Ringan** | *"Tubuh mulai beradaptasi. Turunkan -100–150 kkal/hari atau naikkan target NEAT +1.500 langkah/hari."* |
| Rata-rata protein tercatat `< 1.7 g/kg BB` selama ≥ 5 hari | **Protein Kurang Optimal** | *"Asupan protein masih di bawah zona aman recomp (target 133–154 g/hari). Tambahkan 1 porsi whey/dada ayam/telur putih."* |
| Performa *compound* turun ≥ 2 sesi berturut-turut **atau** tidur rata-rata `< 6.5 jam` selama 5+ hari | **Waspada Fatigue / Butuh Deload** | *"Sinyal kelelahan atau kurang tidur terdeteksi. Prioritaskan tidur ≥ 7 jam dan pertimbangkan aktifkan Mode Deload."* |

### Modul 6 — Offline-First, Sinkronisasi Supabase & Backup Lokal
- **Arsitektur Offline-First:**
  - **Dexie.js (IndexedDB)** menjadi sumber data utama (*Single Source of Truth*) bagi seluruh tampilan UI. Aplikasi tidak pernah menunggu respons jaringan untuk menampilkan jadwal atau menyimpan set.
  - Setiap operasi tulis (buat/ubah/hapus) di UI langsung ditulis ke tabel IndexedDB lokal sekaligus mencatat entri ke tabel internal `sync_queue`.
- **Mekanisme Sinkronisasi Idempoten:**
  - Semua baris data dibuat dengan **UUID v4 di sisi klien** dan stempel waktu `updated_at` (ISO UTC).
  - Saat koneksi online (`navigator.onLine` + event fokus tab / tombol manual "Sync Sekarang"), `SyncEngine` mengirim batch dari `sync_queue` dengan `upsert` ke Supabase, lalu menarik perubahan dari server sejak `last_pulled_at`.
  - Resolusi konflik memakai *Last-Write-Wins* berbasis `updated_at` (aman dan deterministik untuk penggunaan pribadi satu akun).
  - Penghapusan data menggunakan *soft-delete* (`deleted_at`) agar penghapusan yang terjadi saat offline tetap tersinkron ke perangkat lain.
  - **Indikator Status Sync Permanen di Header:**
    - Hijau: `Tersinkron` (terakhir jam sekian)
    - Biru berputar: `Menyinkronkan...`
    - Kuning/Oranye: `Offline · X perubahan menunggu`
    - Merah: `Gagal Sync (Ketuk untuk coba lagi)`
- **Backup & Restore Lokal di HP:**
  - **Export Backup Penuh (`.json`):** Mengunduh seluruh data profil, template custom, riwayat sesi, set latihan, dan metrik tubuh ke file lokal perangkat (mis. `recompforge-backup-2026-12-20.json`) yang bisa disimpan di memori HP atau Google Drive pribadi.
  - **Import / Restore Backup (`.json`):** Memvalidasi struktur JSON dan menampilkan pratinjau jumlah sesi sebelum impor, dengan pilihan mode *Merge (gabungkan data baru)* atau *Replace (timpa penuh)*.
  - **Export CSV:** Ekspor terpisah untuk *Workout Logs* dan *Body Metrics* agar mudah dibuka di Excel/Google Sheets.

---

## 7. Arsitektur Informasi, Navigasi & Wireframe Ringkas

### Struktur Navigasi (4 Tab Utama)
- **Mobile:** *Bottom Navigation Bar* tetap di bagian bawah (mudah dijangkau ibu jari).
- **Desktop:** *Sidebar* ramping di sebelah kiri dengan area konten lebar di kanan.

1. **Hari Ini (`Today`)** — Sesi *rolling* berikutnya, tombol mulai/lanjut sesi, dan *Active Workout Logger*.
2. **Program (`Program`)** — Gambaran lengkap struktur 5 hari ULPPL, *editor template*, *toggle Deload*, dan **Katalog Gerakan Visual** (Peta Otot SVG + *Form Cues*).
3. **Progres (`Progress`)** — *Recomp Status Card*, *Smart Tips*, log & grafik BB 7 hari vs lingkar perut, grafik *est. 1RM*, riwayat sesi, dan audit volume mingguan.
4. **Alat & Akun (`Tools`)** — Kalkulator TDEE/Makro, Kalkulator 1RM, *Plate Calculator* standalone, status Sync Supabase, dan **Export/Import Backup JSON/CSV**.

### Sketsa Tata Letak (*Wireframe Teks*)

#### A. Layar Active Gym Mode (Mobile `390×844`)
```text
+------------------------------------------+
| < Upper (Strength)   [Wake] [Sync: OK]   |
| Durasi 34:12 | 9/18 Set Selesai          |
+------------------------------------------+
| 1. Incline DB Press        [Swap] [Info] |
| Nudge: Sesi lalu 3x10 @ 22kg (RIR 1)     |
| -> Naik ke 24 kg, target 8 rep           |
| ---------------------------------------- |
| Set | Sebelumnya |  Kg  | Rep | RIR | OK |
|  W  | 14kg x 10  |  14  |  10 |  -  | [v]|
|  1  | 22kg x 10  |  24  |   8 |  2  | [v]|
|  2  | 22kg x 10  |  24  |   8 |  1  | [ ]|
|  3  | 22kg x 10  |  24  |   8 |  1  | [ ]|
| [+ Tambah Set]             [Plate Calc]  |
+------------------------------------------+
| 2. Weighted Pull-Up        [Swap] [Info] |
| ...                                      |
+------------------------------------------+
| REST TIMER: 02:14  [-15s] [+15s] [Skip]  |
+------------------------------------------+
| [Selesaikan Sesi]                        |
+------------------------------------------+
```

#### B. Layar Recomp Dashboard (Desktop / Tablet Review)
```text
+----------------+---------------------------------------------------+
| RecompForge    | Progres & Recomp Overview        [Sync: Tersinkron]|
|                +---------------------------------------------------+
| > Hari Ini     | [RECOMP STATUS: BERJALAN IDEAL]                   |
| > Program      | BB 7-hari: 69.6 kg (-0.2) | Pinggang: 79.5 (-0.5) |
| * Progres      | Tip: Pertahankan ~2.100 kkal & 145g protein.      |
| > Alat & Akun  +------------------------+--------------------------+
|                | Grafik BB 7-Hari vs    | Tren Est. 1RM Compound   |
|                | Lingkar Perut (14/30h) | (Squat, Bench, RDL, Row) |
|                +------------------------+--------------------------+
|                | Audit Volume Otot Mingguan (Set per Otot)         |
|                | Chest: 12 [OK] | Back: 15 [OK] | Quads: 12 [OK]   |
+----------------+---------------------------------------------------+
```

---

## 8. Rancangan Skema Database Supabase (PostgreSQL + RLS)

Seluruh tabel menggunakan `id uuid PRIMARY KEY`, `user_id uuid REFERENCES auth.users(id)`, `created_at timestamptz`, `updated_at timestamptz`, dan `deleted_at timestamptz NULL` untuk mendukung *soft-delete* saat sinkronisasi offline.

| Tabel | Fungsi | Kolom Kunci | Indeks & Catatan Relasi |
|---|---|---|---|
| `profiles` | Profil fisik, target nutrisi, & setting gym pengguna | `id (uuid = auth.uid)`, `weight_kg`, `height_cm`, `age`, `sex`, `goal`, `calorie_target`, `protein_target_g`, `barbell_weight_kg`, `available_plates (jsonb)`, `deload_interval_weeks`, `is_deload_active`, `last_deload_at` | 1 baris per user; RLS `id = auth.uid()`. |
| `exercises` | Katalog gerakan bawaan (`is_system = true`) & gerakan custom user | `id`, `user_id (nullable untuk system)`, `name`, `category (compound/isolation)`, `equipment`, `primary_muscles (text[])`, `secondary_muscles (text[])`, `form_cues (jsonb)`, `common_mistakes (jsonb)`, `swap_ids (uuid[])`, `default_rest_sec` | Indeks pada `(primary_muscles)` GIN. User bisa baca semua `is_system = true` atau miliknya sendiri. |
| `workout_templates` | Definisi sesi dalam program *rolling* (ULPPL 1–5 + opsional ke-6) | `id`, `user_id`, `name`, `focus_tag`, `order_index (int)`, `is_optional (bool)`, `estimated_duration_min` | Indeks `(user_id, order_index)`. |
| `template_exercises` | Daftar & urutan gerakan dalam masing-masing template | `id`, `user_id`, `template_id (FK)`, `exercise_id (FK)`, `order_index`, `superset_group (text nullable)`, `target_sets`, `rep_min`, `rep_max`, `target_rir_min`, `target_rir_max`, `rest_seconds` | Indeks `(template_id, order_index)`. |
| `workout_sessions` | Catatan setiap sesi gym yang dimulai/diselesaikan | `id`, `user_id`, `template_id (FK nullable)`, `session_name`, `started_at`, `completed_at`, `is_deload`, `cardio_type`, `cardio_minutes`, `notes`, `status (in_progress/completed)` | Indeks `(user_id, started_at DESC)` untuk mencari sesi terakhir dengan cepat. |
| `workout_sets` | Log detail per set dalam sesi | `id`, `user_id`, `session_id (FK)`, `exercise_id (FK)`, `set_order`, `set_type (warmup/working/dropset)`, `weight_kg`, `reps`, `rir`, `is_completed`, `completed_at` | Indeks `(user_id, exercise_id, completed_at DESC)` untuk perhitungan *Double Progression* & *est. 1RM*. |
| `body_metrics` | Log harian/berkala BB, lingkar perut, langkah, tidur & nutrisi | `id`, `user_id`, `recorded_date (date)`, `weight_kg`, `waist_cm`, `steps`, `sleep_hours`, `calories_logged`, `protein_logged_g`, `notes` | Unique constraint `(user_id, recorded_date)` (saat `deleted_at IS NULL`). |

### Pemetaan Penyimpanan Lokal (IndexedDB via Dexie.js)
- Menyimpan cermin lokal untuk ke-7 tabel di atas (`exercises`, `workout_templates`, `template_exercises`, `workout_sessions`, `workout_sets`, `body_metrics`, `profiles`).
- Ditambah 2 tabel khusus lokal (tidak dikirim ke server sebagai tabel bisnis):
  1. `sync_queue`: `{ id, table_name, record_id, operation ('upsert'|'delete'), payload, created_at, retry_count, last_error }`.
  2. `sync_meta`: `{ key ('last_pulled_at' | 'active_timer_state'), value }`.

---

## 9. Seed Data Program Bawaan (ULPPL 5 Hari Lengkap)

Saat pertama kali login/inisialisasi, aplikasi otomatis mengisi template **ULPPL 5 Hari** sesuai profil target:

### Hari 1 — Upper (Strength & Hypertrophy)
| # | Gerakan Utama | Set × Rep | RIR | Rest | Otot Primer / Sekunder | Alternatif Quick Swap |
|---|---|---|---|---|---|---|
| 1 | Incline DB Press | 3 × 6–8 | 1–2 | 150–180 dtk | Upper Chest / Front Delt, Triceps | Barbell Bench Press, Incline Smith Press |
| 2 | Weighted Pull-Up | 3 × 6–10 | 1–2 | 120–180 dtk | Lats / Biceps, Mid Back | Lat Pulldown (Wide), Assisted Pull-Up |
| 3 | Chest-Supported Row | 3 × 8–10 | 1–2 | 120 dtk | Mid Back, Rhomboids / Rear Delt, Biceps | T-Bar Row, Seated Cable Row |
| 4 | Overhead Press (DB) | 3 × 8–10 | 1–2 | 120 dtk | Front & Side Delt / Triceps | Machine Shoulder Press, Barbell OHP |
| 5 | Cable Lateral Raise | 3 × 12–15 | 0–1 | 60–90 dtk | Side Delt | Dumbbell Lateral Raise, Machine Lateral Raise |
| 6A | Incline DB Curl *(Superset)* | 3 × 10–12 | 0–1 | 0 dtk (langsung 6B) | Biceps (Long Head) | Bayesian Cable Curl, EZ-Bar Curl |
| 6B | Triceps Pushdown *(Superset)* | 3 × 10–12 | 0–1 | 90 dtk | Triceps (Lateral/Medial) | Rope Pushdown, Machine Dip |

### Hari 2 — Lower (Quad Bias)
| # | Gerakan Utama | Set × Rep | RIR | Rest | Otot Primer / Sekunder | Alternatif Quick Swap |
|---|---|---|---|---|---|---|
| 1 | Back Squat | 3 × 6–8 | 1–2 | 180 dtk | Quads, Glutes / Core, Adductors | Hack Squat, Smith Machine Squat |
| 2 | Romanian Deadlift (RDL) | 3 × 8–10 | 1–2 | 150 dtk | Hamstrings, Glutes / Lower Back | DB RDL, Stiff-Leg Deadlift |
| 3 | Leg Press | 3 × 10–12 | 1–2 | 120 dtk | Quads / Glutes | Bulgarian Split Squat, Pendulum Squat |
| 4 | Seated Leg Curl | 3 × 10–15 | 0–1 | 90 dtk | Hamstrings | Lying Leg Curl, Nordic Curl (Assisted) |
| 5 | Standing Calf Raise (*pause* bawah) | 4 × 10–15 | 0–1 | 60–90 dtk | Calves (Gastrocnemius) | Leg-Press Calf Raise, Smith Calf Raise |
| 6 | Hanging Leg Raise | 3 × 12–15 | 1 | 60–90 dtk | Abs (Lower Bias) / Hip Flexors | Cable Crunch, Captain's Chair Leg Raise |

### Hari 3 — Push (Hypertrophy)
| # | Gerakan Utama | Set × Rep | RIR | Rest | Otot Primer / Sekunder | Alternatif Quick Swap |
|---|---|---|---|---|---|---|
| 1 | Flat DB Press | 3 × 8–10 | 1–2 | 150 dtk | Mid Chest / Front Delt, Triceps | Machine Chest Press, Barbell Bench Press |
| 2 | Incline Smith Press | 3 × 10–12 | 1 | 120 dtk | Upper Chest / Front Delt, Triceps | Incline Machine Press, Low-to-High Cable Fly |
| 3 | Pec Deck Fly | 3 × 12–15 | 0–1 | 90 dtk | Chest (Pectoralis Major) | Seated Cable Chest Fly, DB Flat Fly |
| 4 | DB Lateral Raise | 4 × 12–15 | 0–1 | 60–90 dtk | Side Delt | Machine Lateral Raise, Cable Lateral Raise |
| 5 | Overhead Cable Triceps Extension | 3 × 10–12 | 0–1 | 90 dtk | Triceps (Long Head) | Skullcrusher (EZ-Bar), Single-Arm DB Overhead |
| 6 | Rope Triceps Pushdown | 2–3 × 10–12 | 0–1 | 90 dtk | Triceps (Lateral/Medial) | Machine Dip, Straight-Bar Pushdown |

### Hari 4 — Pull (Hypertrophy)
| # | Gerakan Utama | Set × Rep | RIR | Rest | Otot Primer / Sekunder | Alternatif Quick Swap |
|---|---|---|---|---|---|---|
| 1 | Seated Cable Row (Wide) | 3 × 8–10 | 1–2 | 120 dtk | Mid Back, Traps / Rear Delt, Biceps | Chest-Supported Row, Machine Row |
| 2 | Neutral-Grip Lat Pulldown | 3 × 10–12 | 1 | 120 dtk | Lats / Biceps, Teres Major | Single-Arm Lat Pulldown, Close-Grip Pull-Up |
| 3 | Straight-Arm Pulldown | 3 × 12–15 | 0–1 | 90 dtk | Lats / Rear Delt | Dumbbell Pullover, Machine Pullover |
| 4 | Reverse Pec Deck | 4 × 12–15 | 0–1 | 60–90 dtk | Rear Delt / Mid Traps | Cable Face Pull, Bent-Over DB Rear Raise |
| 5 | Preacher Curl | 3 × 10–12 | 0–1 | 90 dtk | Biceps (Short Head) / Brachialis | Cable Curl, EZ-Bar Curl |
| 6 | Hammer Curl | 3 × 10–12 | 0–1 | 90 dtk | Brachioradialis, Brachialis / Biceps | Rope Cable Hammer Curl, Cross-Body Hammer |

### Hari 5 — Legs (Posterior Bias)
| # | Gerakan Utama | Set × Rep | RIR | Rest | Otot Primer / Sekunder | Alternatif Quick Swap |
|---|---|---|---|---|---|---|
| 1 | Barbell RDL | 3 × 6–8 | 1–2 | 180 dtk | Hamstrings, Glutes / Lower Back | Stiff-Leg Deadlift, DB RDL |
| 2 | Leg Press (Posisi Kaki Tinggi) | 3 × 10–12 | 1–2 | 120 dtk | Glutes, Hamstrings / Quads | Walking Lunges, Hip Thrust |
| 3 | Lying Leg Curl | 3 × 10–12 | 0–1 | 90 dtk | Hamstrings | Seated Leg Curl, Single-Leg Curl |
| 4 | Leg Extension | 3 × 12–15 | 0–1 | 90 dtk | Quads (Rectus Femoris) | Sissy Squat (Assisted), Reverse Nordic |
| 5 | Seated Calf Raise | 4 × 12–15 | 0–1 | 60–90 dtk | Calves (Soleus) | Leg-Press Calf Raise, Standing Calf Raise |
| 6 | Cable Crunch | 3 × 12–15 | 1 | 60–90 dtk | Abs (Rectus Abdominis) | Ab Wheel Rollout, Decline Weighted Crunch |

> **Catatan Cardio & NEAT:** Setiap sesi dilengkapi kolom opsional cepat untuk mencatat *Incline Walk* (target bawaan 15–20 mnt, *incline* 8–12%, *speed* 4,5–5,5 km/jam) dan ringkasan langkah harian.

---

## 10. Tech Stack Usulan & Persyaratan Non-Fungsional (NFR)

### Tech Stack
- **Frontend Framework:** React 18+ + TypeScript + Vite
- **Styling & Komponen:** Tailwind CSS + Lucide Icons
- **Grafik & Visualisasi:** Recharts (tren BB 7 hari, lingkar perut, *est. 1RM*, dan bar volume otot) + komponen SVG interaktif khusus untuk peta otot tubuh
- **Offline & PWA:** `vite-plugin-pwa` (Workbox cache aset statis agar 100% bisa dibuka tanpa internet) + **Dexie.js** (wrapper IndexedDB)
- **Backend & Database:** **Supabase** (`@supabase/supabase-js` — PostgreSQL, Auth, RLS)
- **Hosting Web:** Vercel atau Cloudflare Pages (gratis untuk personal app, HTTPS otomatis untuk syarat PWA)
- **Jalur Upgrade APK (Milestone Opsional):** Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/local-notifications`, `@capacitor/haptics`)

### Persyaratan Non-Fungsional (NFR)
- **Performa:** Cold start dari cache PWA < 1,5 detik; aksi tulis/centang set lokal < 100 ms tanpa spinner pemblokir.
- **Kenyamanan Pemakaian (UX & Ergonomi):**
  - **Dark Mode default** (nyaman dilihat di pencahayaan gym & hemat baterai layar OLED) dengan opsi toggle ke Light Mode.
  - Ukuran tombol sentuh (*tap target*) di Mode Gym minimal **`44×44 px`**.
  - Responsif penuh dan teruji pada viewport Mobile (`390×844`) dan Desktop (`1440×900`) tanpa overflow horizontal.
- **Keamanan & Privasi:**
  - Hanya `SUPABASE_URL` dan `SUPABASE_ANON_KEY` yang ditaruh di klien; kunci `service_role` tidak pernah disimpan di frontend.
  - Kebijakan RLS aktif di seluruh tabel agar data hanya bisa diakses akun pemilik.

---

## 11. Roadmap & Milestones Implementasi

| Milestone | Fokus Deliverable | Kriteria Selesai |
|---|---|---|
| **M1 — Fondasi, PWA & Skema Database** | Setup proyek React+Vite+TS+PWA, setup Supabase schema + RLS, halaman Auth, definisi Dexie.js + Seed data ULPPL 5 hari | Bisa login, program ULPPL muncul lengkap, dan aplikasi bisa di-*install* sebagai PWA & dibuka saat offline |
| **M2 — Active Gym Mode & Logika Progresi** | Sesi *rolling*, Active Workout Logger (set/rep/RIR/superset), algoritma *Auto Double-Progression*, *Rest Timer* berbasis timestamp + Wake Lock, *Quick Swap*, *Plate Calculator*, dan *Mode Deload* | Bisa menyelesaikan 1 sesi latihan penuh secara offline dengan timer & nudge progresi akurat |
| **M3 — Katalog Visual, Recomp Tracker & Kalkulator** | Detail gerakan + peta otot SVG (depan/belakang) + *form cues*, tracker BB/pinggang/langkah/tidur, grafik analitik, *Smart Recomp Tips Engine*, serta kalkulator TDEE/Makro, 1RM, dan Audit Volume | Semua grafik tren, kalkulator, dan tips recomp berjalan otomatis dari data nyata |
| **M4 — Sync Hardening, Backup Lokal & QA** | Mesin `sync_queue` dua arah tahan konflik/putus sinyal, Export/Import JSON + Export CSV, uji responsif Desktop & Mobile + deploy ke Vercel/Cloudflare Pages | Data HP ↔ Laptop sinkron mulus, backup JSON terverifikasi restore-nya, dan Visual QA lulus |
| **M5 (Opsional) — Bungkus `.apk` Android** | Tambah Capacitor Android, integrasi Local Notifications & Haptics untuk *rest timer* di background, dan build file `.apk` | File `.apk` dapat di-*install* di HP Android dengan notifikasi timer aktif saat layar terkunci |

---

## 12. Asumsi, Risiko, Mitigasi & Poin Keputusan

### Asumsi yang Dipakai dalam PRD Ini
1. Pengguna memakai aplikasi untuk **satu akun pribadi** terlebih dahulu (fitur publik/multi-user belum diperlukan di v1).
2. Satuan beban utama adalah **kilogram (kg)** (dengan opsi inkremen kecil 1–1,25 kg untuk dumbbell/piringan).
3. Pengguna menyetujui pendekatan awal **PWA Offline-First + IndexedDB + Supabase**, sementara `.apk` Android via Capacitor dijadikan tahap opsional setelah versi web stabil (kecuali pengguna memilih `.apk` langsung sejak awal).
4. Keempat saran fitur tambahan (Double-Progression Nudge, Recomp Tracker + Smart Tips, Katalog Visual + Quick Swap, Rest Timer + Rolling + Deload) seluruhnya masuk dalam cakupan v1.

### Risiko Teknis & Mitigasi
| Risiko | Dampak | Mitigasi |
|---|---|---|
| **Browser HP membunuh/menjeda timer saat layar terkunci rapat** | Bunyi *rest timer* terlambat saat di saku | Hitung sisa waktu pakai *timestamp* (`endTime - Date.now()`) agar angka langsung akurat saat layar dibuka, aktifkan *Wake Lock* opsional saat sesi aktif, dan sediakan jalur Capacitor `.apk` di M5 jika butuh notifikasi background OS. |
| **Cache browser terhapus otomatis oleh OS (khususnya iOS/Android hemat penyimpanan)** | Data lokal yang belum tersinkron bisa hilang | Panggil `navigator.storage.persist()` saat PWA dijalankan, lakukan sinkronisasi ke Supabase segera setiap online, dan tampilkan pengingat berkala untuk *Export Backup JSON* ke memori HP. |
| **Data lingkar perut atau tidur jarang diisi** | Mesin *Smart Tips* kekurangan sinyal | Atur lingkar perut sebagai input opsional 1–2x/minggu (*carried forward* dalam jendela 14 hari), dan buat *fallback* aturan berbasis tren BB 7 hari + kekuatan *est. 1RM* saja. |

### Keputusan yang Dibutuhkan Sebelum Lanjut ke Tahap Desain & Implementasi
1. **Persetujuan / Revisi PRD:** Apakah isi PRD ini sudah sesuai, atau ada fitur yang perlu ditambah/dikurangi? *(Sekalian konfirmasi: mulai dari **PWA dulu** lalu upgrade `.apk` opsional, atau wajib **Capacitor `.apk` sejak awal**?)*
2. **Nama & Lokasi Folder Proyek:** Apakah nama `RecompForge` cocok, dan oke jika proyeknya dibuat di `C:\Users\lenovo\agy-workspace\recomp-forge`?
3. **Arah Desain UI (`DESIGN.md`):** Mau langsung saya buatkan dokumen desain sistem & mockup visualnya (`Auto`), diskusi arah tampilan dulu (`Ide`), atau lewati langsung ke rencana teknis (`Skip`)?
4. **Kebijakan GitHub & Push:** Pilih mode untuk proyek ini — `ask_before_push` (default aman: selalu tanya sebelum push), `auto_push_feature_branch`, atau `local_only` (tidak di-push ke GitHub)?
