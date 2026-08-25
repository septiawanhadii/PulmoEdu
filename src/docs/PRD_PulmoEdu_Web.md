# PRD — Pulmo Edu (Web)

**Version:** 1.0
**Stack:** Astro (islands architecture) + React islands + Tailwind CSS + Firebase (Auth, Firestore, Cloud Functions, App Check, Storage) + Vercel (hosting/CDN/edge) + MediaPipe/TensorFlow.js (Computer Vision, on-device) + Claude API (AI Tutor, via server-side proxy)
**Agent Workflow:** Bangun berdasarkan urutan Section 0 → N+4, per-phase sesuai Section "Build Order" — tidak ada fase yang boleh dilompati, dan setiap fase menunggu persetujuan sebelum lanjut.
**Prioritas Non-Negosiasi:** Efisiensi (bundle kecil, hydration minimal) → Kecepatan (TTFB & LCP rendah, caching agresif) → Keamanan (data anak terlindungi, rules Firestore ketat, kunci rahasia tidak pernah ke client).

---

## 0. Agent Instructions

```
Kamu adalah Senior Full-Stack Web Engineer yang membangun Pulmo Edu — aplikasi
edukasi gamifikasi berbasis website tentang Sistem Pernapasan Manusia untuk
siswa SD kelas 5-6, menggunakan Astro + Firebase + Vercel.

Ikuti PRD ini section demi section. JANGAN PERNAH melompati fase pada Section
"Build Order".
JANGAN PERNAH membuat logic placeholder — setiap komponen harus benar-benar
terhubung dan berfungsi (wired & functional), bukan dummy/mock UI kosong.
SELALU gunakan design token dari Section 1 sebelum menulis kode UI apa pun.
Jika sebuah section menyebutkan library spesifik (mis. `nanostores`,
`@mediapipe/tasks-vision`, `firebase/app`), gunakan PERSIS library tersebut —
jangan mengarang atau mengganti dengan library serupa lainnya.
Astro adalah framework "islands-first": HALAMAN DEFAULT ADALAH STATIC HTML
tanpa JavaScript. Hanya komponen yang secara eksplisit butuh interaktivitas
boleh dijadikan island (`client:load` / `client:idle` / `client:visible`).
Setiap keputusan yang menambah bundle JS harus dijustifikasi terhadap
prioritas Efisiensi & Kecepatan di header PRD ini.
Setiap keputusan yang menyentuh data siswa (anak di bawah umur) harus
dijustifikasi terhadap prioritas Keamanan — default ke opsi paling aman.
Setelah setiap fase selesai, output: "✅ Fase [N] selesai. Menunggu review."
Tunggu persetujuan eksplisit sebelum melanjutkan ke fase berikutnya.
```

---

## 1. Brand & Design System

### 1.1 Color Tokens

Tema: **Health/Wellness (edukasi kesehatan pernapasan)** — hijau teal sebagai warna utama (napas, paru-paru sehat), dipadukan navy untuk kepercayaan/profesionalitas edukasi, dan neutral hangat agar ramah anak.

Prefix token: `plm-`

```ts
// /src/lib/tokens.ts
export const colors = {
  // Base palette
  'plm-bg':           '#F7FAF9',  // latar utama, hijau-putih sangat lembut
  'plm-surface':       '#FFFFFF', // kartu, modal, sheet
  'plm-accent':        '#1E8A7A', // CTA utama (teal — identik napas/paru sehat)
  'plm-accent-muted':  '#156B5F', // hover/pressed state tombol utama
  'plm-text':          '#1F3B57', // teks utama (navy, kontras tinggi)
  'plm-text-muted':    '#5A6B76', // teks sekunder/caption

  // Semantic (dipetakan dari base)
  'bg-primary':   'plm-bg',
  'bg-surface':   'plm-surface',
  'text-primary': 'plm-text',
  'text-muted':   'plm-text-muted',
  'accent':       'plm-accent',
  'accent-muted': 'plm-accent-muted',

  // Status
  'success': '#2FAE60', // jawaban benar, modul selesai
  'warning': '#F4A623', // peringatan ringan (mis. koneksi lambat)
  'error':   '#E5484D', // jawaban salah, error form
  'info':    '#3B82F6', // tips/hint, notifikasi netral
} as const;
```

⛔ **RULE**: Tidak ada `#000000` atau `#FFFFFF` murni dipakai langsung di komponen — selalu lewat token `plm-text`/`plm-surface`. `plm-surface` kebetulan `#FFFFFF`, tapi tetap wajib direferensikan lewat nama token, bukan hex literal, agar tema gelap (jika ditambah nanti) tidak perlu ubah kode komponen.

### 1.2 Typography

| Peran | Font | Sumber | Alasan |
|---|---|---|---|
| Display (judul, hero, nama modul) | **Poppins** (600/700) | Google Fonts, self-hosted via `@fontsource/poppins` | Bentuk bulat, ramah dibaca anak 10-12 tahun |
| Body (paragraf, label UI, soal kuis) | **Inter** (400/500) | Google Fonts, self-hosted via `@fontsource/inter` | Keterbacaan tinggi di layar kecil, hemat lebar |
| Mono (kode lencana, angka piktogram, skor) | **JetBrains Mono** (500) | Google Fonts, self-hosted via `@fontsource/jetbrains-mono` | Angka tabular, cocok untuk skor/statistik napas |

⛔ **RULE**: Font WAJIB self-hosted via paket `@fontsource/*` (bukan Google Fonts CDN `<link>`), agar tidak ada request pihak ketiga saat render — langsung mendukung prioritas **Kecepatan** (menghindari render-blocking request eksternal & third-party layout shift).

```ts
// /src/lib/tokens.ts (lanjutan)
export const fontScale = {
  xs:   { size: 'clamp(0.75rem, 0.7rem + 0.2vw, 0.8rem)',  lineHeight: 1.4, tracking: '0em' },
  sm:   { size: 'clamp(0.875rem, 0.8rem + 0.3vw, 0.95rem)', lineHeight: 1.5, tracking: '0em' },
  base: { size: 'clamp(1rem, 0.95rem + 0.3vw, 1.05rem)',    lineHeight: 1.6, tracking: '0em' },
  lg:   { size: 'clamp(1.125rem, 1rem + 0.5vw, 1.25rem)',   lineHeight: 1.5, tracking: '-0.01em' },
  xl:   { size: 'clamp(1.5rem, 1.3rem + 0.8vw, 1.75rem)',   lineHeight: 1.3, tracking: '-0.01em' },
  '2xl':{ size: 'clamp(1.875rem, 1.6rem + 1.2vw, 2.25rem)', lineHeight: 1.2, tracking: '-0.02em' },
  '4xl':{ size: 'clamp(2.5rem, 2rem + 2vw, 3.25rem)',       lineHeight: 1.1, tracking: '-0.02em' },
} as const;
```

### 1.3 Motion Tokens

```ts
// /src/lib/animations.ts — SATU-SATUNYA sumber varian animasi. Jangan inline.
import type { Variants } from 'framer-motion';

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.25, ease: 'easeOut' } },
};

export const staggerContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
};

export const slideInRight: Variants = {
  hidden: { x: '100%', opacity: 0 },
  visible: { x: 0, opacity: 1, transition: { duration: 0.3, ease: 'easeOut' } },
};

export const slideInUp: Variants = {
  hidden: { y: '100%', opacity: 0 },
  visible: { y: 0, opacity: 1, transition: { duration: 0.3, ease: 'easeOut' } },
};

export const scaleIn: Variants = {
  hidden: { scale: 0.9, opacity: 0 },
  visible: { scale: 1, opacity: 1, transition: { duration: 0.2, ease: 'easeOut' } },
};

// Ikon piktogram "pop-in" saat data napas masuk — animasi khas Pulmo Edu
export const pictogramPop: Variants = {
  hidden: { scale: 0, opacity: 0 },
  visible: { scale: 1, opacity: 1, transition: { type: 'spring', stiffness: 300, damping: 15 } },
};

export const reducedMotionOverride = {
  transition: { duration: 0.01 },
}; // diterapkan otomatis lewat hook useReducedMotion() dari framer-motion
```

⛔ **RULE**: `framer-motion` HANYA di-import di dalam komponen React island yang benar-benar butuh animasi kompleks (piktogram, kuis). Halaman statis (materi teks) pakai CSS transition biasa (`transition-*` Tailwind) — tidak perlu bundle `framer-motion` di halaman yang tidak butuh.

### 1.4 Global Rules

- **Max content width**: `1080px`, padding horizontal `1.5rem` (mobile) / `2rem` (desktop) — device sekolah sering tablet 10", jadi layout harus nyaman di lebar ~768-1080px.
- **Border radius scale**: `sm: 6px`, `md: 12px`, `lg: 20px`, `full: 9999px` — radius besar (`lg`) dipakai untuk kartu modul & tombol utama agar terasa ramah anak, bukan kaku seperti aplikasi enterprise.
- **Shadow scale**: `none`, `sm: 0 1px 2px rgba(31,59,87,0.06)`, `md: 0 4px 12px rgba(31,59,87,0.08)`, `lg: 0 8px 24px rgba(31,59,87,0.10)`, `xl: 0 16px 40px rgba(31,59,87,0.12)` — semua shadow pakai warna dari `plm-text` (navy) dengan opacity rendah, bukan hitam murni.
- **Image handling**: semua gambar lewat komponen `astro:assets` (`<Image />`), format `webp` otomatis, `aspect-ratio` eksplisit di setiap kartu (mis. `4:3` untuk ilustrasi organ), `loading="lazy"` untuk semua gambar di bawah lipatan pertama (below-the-fold).
- **Primary CTA**: `bg-plm-accent text-white rounded-lg px-6 py-3 font-semibold hover:bg-plm-accent-muted active:scale-[0.98] transition`
- **Secondary/Ghost CTA**: `bg-transparent text-plm-accent border border-plm-accent rounded-lg px-6 py-3 font-semibold hover:bg-plm-accent/5 transition`
- **prefers-reduced-motion**: WAJIB dihormati di semua island animasi — gunakan `useReducedMotion()` dari `framer-motion`, fallback ke `reducedMotionOverride`.

---

## 2. Project Architecture

### 2.1 Folder Structure

```
/pulmo-edu
  /src
    /pages                          # Astro file-based routing — default STATIC, no JS
      index.astro                   # Landing / redirect ke login sesuai role
      login-guru.astro              # Login guru (email/password atau Google)
      login-siswa.astro             # Login siswa (kode kelas + nama)
      /dashboard
        index.astro                 # Dashboard siswa
      /modul
        index.astro                 # Daftar 5 modul
        [modulId].astro             # Detail modul (daftar materi + kuis)
        [modulId]/materi/[topicId].astro   # Konten materi (dari content collection)
        [modulId]/kuis.astro        # Halaman kuis (island QuizIsland)
      /pengukuran-napas.astro       # Aktivitas CV + piktogram (Modul 3)
      /proyek-akhir.astro           # Proyek STEM terpadu (Modul 5)
      /leaderboard.astro            # Papan peringkat kelas
      /profil.astro                 # Profil siswa, lencana, Buku Piktogram-ku
      /guru
        dashboard.astro             # Ringkasan progres kelas
        siswa/[siswaId].astro       # Detail progres 1 siswa
      /api                          # Astro API routes (server-side, jalan di Vercel Functions)
        chat-tutor.ts               # Proxy ke Claude API (kunci rahasia aman di server)
        session.ts                  # Verifikasi kode kelas → custom token Firebase
    /components
      /islands                      # Komponen INTERAKTIF (React), hydration eksplisit
        QuizIsland.tsx               # Kuis pilihan ganda + skor
        PictogramIsland.tsx          # Render piktogram animasi dari data napas
        CameraCaptureIsland.tsx      # Akses kamera + MediaPipe, hitung napas on-device
        ChatTutorIsland.tsx          # Widget chat Asisten Pulmo (AI tutor)
        LungModelBuilderIsland.tsx   # Simulasi rakit model paru-paru (Proyek Akhir)
        StreakBadgeToastIsland.tsx   # Notifikasi lencana/streak baru
      /ui                           # Komponen statis (Astro), bagian dari design system
        Button.astro
        Card.astro
        Badge.astro
        ProgressBar.astro
        PictogramIcon.astro
      /layout
        Header.astro
        SidebarGuru.astro
        Footer.astro
        BottomNavSiswa.astro        # Navigasi bawah gaya app, untuk tablet/mobile
    /content                        # Astro Content Collections — materi modul sbg Markdown
      /materi
        organ-pernapasan.md
        proses-inspirasi-ekspirasi.md
        napas-dan-aktivitas.md
        kesehatan-pernapasan.md
      config.ts                    # Skema Zod untuk frontmatter content collection
    /lib
      firebase-client.ts           # Init Firebase SDK (client-only, dipakai di islands)
      firebase-admin.ts            # Init Firebase Admin SDK (SERVER-ONLY, dipakai di /pages/api)
      api.ts                       # SATU-SATUNYA wrapper untuk semua panggilan Firestore/Functions
      auth.ts                      # Helper sesi (custom token siswa, email/password guru)
      animations.ts                # Semua varian motion (lihat Section 1.3)
      tokens.ts                    # Semua design token (lihat Section 1.1-1.2)
      cv-napas.ts                  # Logic hitung napas dari landmark MediaPipe (murni fungsi, testable)
      stores.ts                    # State global (nanostores)
    /types
      index.ts                     # Semua TypeScript interface (lihat Section 8)
    /styles
      global.css                   # Tailwind base + font-face self-hosted
    /constants
      config.ts                    # Feature flags, konstanta XP/level, skala piktogram
  /functions                       # Firebase Cloud Functions (Node.js, terpisah dari Vercel)
    /src
      onQuizSubmit.ts               # Hitung skor, update XP, cek kriteria lencana
      onPengukuranNapasCreate.ts    # Validasi & agregasi data napas untuk leaderboard/guru
      generateClassCode.ts          # Guru membuat kelas → generate kode unik
      index.ts
    firestore.rules                 # Security rules (lihat Section 7.9)
    firebase.json
  astro.config.mjs                  # adapter: @astrojs/vercel, integrations: react, tailwind
  vercel.json                       # Header caching, region (sin1 — dekat Indonesia)
  tailwind.config.mjs
  tsconfig.json
  package.json
  .env.example
```

Setiap file di atas WAJIB punya komentar inline yang menjelaskan fungsinya (sudah tercermin di tree ini — pertahankan pola ini saat generate file sungguhan).

### 2.2 Tech Dependencies

**Core framework**
```bash
npm create astro@latest pulmo-edu -- --template minimal --typescript strict
npx astro add react            # untuk islands interaktif
npx astro add tailwind         # styling
npx astro add vercel           # adapter deploy (SSR hybrid + edge caching)
```

**State management**
```bash
npm install nanostores @nanostores/react
# nanostores dipilih (bukan Redux/Zustand) karena bundle ~1KB dan cocok
# dengan filosofi islands Astro — tiap island bisa subscribe store tanpa
# perlu Provider global yang membungkus seluruh halaman (menjaga bundle kecil)
```

**Backend/API**
```bash
npm install firebase              # Client SDK (Auth, Firestore, Storage) — dipakai di islands & /lib/firebase-client.ts
npm install firebase-admin        # Admin SDK — HANYA dipakai di /pages/api/*.ts (server) & /functions
```

**Computer Vision**
```bash
npm install @mediapipe/tasks-vision
# Dipakai HANYA di CameraCaptureIsland.tsx, di-lazy-load via dynamic import()
# agar tidak membebani bundle halaman lain yang tidak pakai kamera
```

**Animasi (hanya di island yang butuh)**
```bash
npm install framer-motion
```

**Validasi & Utilitas**
```bash
npm install zod                   # Validasi form, skema content collection, validasi payload API
npm install date-fns              # Format tanggal (streak, riwayat)
```

**Font self-hosted**
```bash
npm install @fontsource/poppins @fontsource/inter @fontsource/jetbrains-mono
```

**Dev tools**
```bash
npm install -D @typescript-eslint/parser eslint eslint-plugin-astro
npm install -D vitest                 # Unit test untuk /lib/cv-napas.ts (logic hitung napas)
npm install -D @axe-core/playwright playwright   # Audit aksesibilitas otomatis
```

### 2.3 Special Setup Instructions

**Firebase**
```bash
npm install -g firebase-tools
firebase login
firebase init firestore functions hosting
# Saat init:
# - Firestore: pilih region asia-southeast2 (Jakarta) — latensi terendah untuk pengguna Indonesia
# - Functions: TypeScript, Node 20
# - Hosting: LEWATI (hosting sebenarnya dipakai Vercel, bukan Firebase Hosting)
firebase deploy --only firestore:rules,functions
```
Ini menghasilkan `firestore.rules` dan folder `/functions` — sudah dipetakan di folder structure Section 2.1.

**Firebase App Check** (wajib untuk keamanan — mencegah abuse ke Firestore/Functions dari luar domain resmi)
```bash
# Aktifkan di Firebase Console → App Check → provider reCAPTCHA v3
# Daftarkan domain Vercel production & preview
```

**Vercel**
```bash
npm install -g vercel
vercel link
vercel env pull .env.local     # tarik env var dari dashboard Vercel ke lokal
vercel deploy --prod
```
Set region deploy Vercel Functions ke `sin1` (Singapore) di `vercel.json` — latensi terendah ke server Firebase Jakarta & pengguna sekolah Indonesia.

---

## 3. Navigation & Global Shell

- **Navigator type**: Kombinasi — `BottomNavSiswa` (mobile/tablet, gaya app) untuk siswa, `SidebarGuru` (desktop-first) untuk guru. Astro routing murni file-based, tidak ada client-side router tambahan (React Router dsb) — setiap navigasi = full page load statis Astro (cepat karena halaman sudah pre-render/edge-cached), KECUALI transisi dalam 1 island yang memang butuh SPA-like (pakai Astro View Transitions API bawaan, bukan library eksternal).
- **Bottom Nav Siswa items**: `Dashboard` (home), `Modul` (book), `Piktogram-ku` (chart), `Peringkat` (trophy), `Profil` (user)
- **Header behavior**: sticky, transparan di halaman materi (blend dengan background), solid `plm-surface` di halaman dashboard/kuis
- **Back button**: browser native back selalu didukung karena setiap route adalah URL sungguhan (bukan SPA state) — penting untuk anak yang belum familiar navigasi aplikasi kompleks
- **Deep link structure**: `/modul/[modulId]/kuis` bisa langsung dibagikan guru ke siswa (mis. via link kelas), tanpa perlu login ulang jika sesi masih aktif

---

## 4. Screens (Halaman)

### 4.1 Login Siswa — `/login-siswa`

```
ROUTE/PATH:    /login-siswa
BACKGROUND:    plm-bg dengan ilustrasi paru-paru kartun di sisi kanan (desktop) / atas (mobile)
LAYOUT:        Astro statis, form di dalam React island kecil (LoginSiswaFormIsland)
HEADER:        Logo Pulmo Edu saja, tanpa navigasi lain
SECTIONS:
  1. FormKodeKelas   — input kode kelas (6 karakter, uppercase auto)
  2. FormNama        — dropdown/pilih nama dari daftar siswa kelas tsb (bukan free-text,
                        agar tidak ada input bebas dari anak → alasan keamanan & privasi)
CTAs:          "Masuk" (primary) → panggil /api/session.ts
LOADING STATE: tombol jadi spinner + disabled
EMPTY STATE:   n/a (halaman form)
ERROR STATE:   toast "Kode kelas tidak ditemukan" / "Nama tidak ditemukan di kelas ini"
ANIMATION:     fadeUp saat form muncul
DATA SOURCE:   POST /api/session.ts → validasi kode kelas ke Firestore via Admin SDK
```

⛔ **RULE**: Siswa TIDAK PERNAH mengisi email/password sendiri. Login siswa murni berbasis kode kelas (dibagikan guru) + pilih nama dari daftar — meminimalkan permukaan data pribadi yang diminta dari anak.

### 4.2 Login Guru — `/login-guru`

```
ROUTE/PATH:    /login-guru
BACKGROUND:    plm-bg
LAYOUT:        Form statis + island kecil untuk submit
HEADER:        Logo saja
SECTIONS:
  1. FormEmail       — email
  2. FormPassword    — password (min 8 karakter)
  3. TombolGoogle    — "Masuk dengan Google" (Firebase Auth Google provider)
CTAs:          "Masuk" (primary), "Masuk dengan Google" (secondary)
LOADING STATE: spinner di tombol
ERROR STATE:   toast sesuai kode error Firebase Auth (dipetakan ke bahasa Indonesia yang ramah)
ANIMATION:     fadeUp
DATA SOURCE:   Firebase Auth (client SDK) langsung — signInWithEmailAndPassword / signInWithPopup
```

### 4.3 Dashboard Siswa — `/dashboard`

```
ROUTE/PATH:    /dashboard
BACKGROUND:    plm-bg
LAYOUT:        Astro statis (shell) + beberapa island kecil untuk data live (XP, streak)
HEADER:        Avatar siswa, nama, XP total, ikon lonceng (notifikasi lencana baru)
SECTIONS:
  1. SapaanHarian        — "Halo, [Nama]! 👋" + tanggal
  2. KartuStreak          — jumlah hari streak berturut-turut, island (StreakBadgeToastIsland
                             trigger di sini saat streak baru tercapai)
  3. ProgresModul         — 5 kartu modul dengan ProgressBar.astro (status: terkunci/berlangsung/selesai)
  4. LencanaTerbaru       — 3 lencana terakhir diperoleh, link ke /profil
  5. CTA "Lanjutkan Belajar" — mengarah ke modul yang sedang berlangsung
CTAs:          "Lanjutkan Belajar" (primary) → /modul/[modulId]
LOADING STATE: skeleton kartu modul (5 kotak abu-abu animasi pulse)
EMPTY STATE:   siswa baru → semua modul "belum dimulai", CTA berubah jadi "Mulai Modul 1"
ERROR STATE:   toast "Gagal memuat progres, coba lagi" + tombol retry
ANIMATION:     staggerContainer pada 5 kartu modul, tiap kartu pakai fadeUp
DATA SOURCE:   /lib/api.ts → getSiswaProgress(siswaId) [Firestore, real-time listener via onSnapshot]
```

### 4.4 Daftar Modul — `/modul`

```
ROUTE/PATH:    /modul
BACKGROUND:    plm-bg
LAYOUT:        Grid statis Astro, tidak perlu island (data di-fetch server-side saat build/request)
HEADER:        "Modul Belajar" + breadcrumb
SECTIONS:
  1. GridModul — 5 Card.astro (Modul 1-5), masing-masing: judul, ikon, status, jumlah materi+kuis
CTAs:          Tiap kartu klik → /modul/[modulId]
LOADING STATE: n/a (data statis dari content collection + status dari Firestore, SSR)
EMPTY STATE:   n/a
ERROR STATE:   n/a (fallback ke data statis jika Firestore gagal — modul tetap terlihat, hanya status tidak update)
ANIMATION:     staggerContainer + fadeUp per kartu
DATA SOURCE:   Astro Content Collection (`/content/materi`) untuk metadata modul (statis, di-build) +
                Firestore untuk status progres per siswa (SSR fetch, bukan client-side)
```

### 4.5 Detail Modul & Materi — `/modul/[modulId]/materi/[topicId]`

```
ROUTE/PATH:    /modul/[modulId]/materi/[topicId]
BACKGROUND:    plm-surface (kartu materi di atas plm-bg)
LAYOUT:        Astro render Markdown dari content collection — HALAMAN INI 100% STATIS,
                nol JavaScript kecuali tombol "Tandai Selesai" (island kecil)
HEADER:        Judul materi + breadcrumb Modul > Materi
SECTIONS:
  1. KontenMateri     — teks, ilustrasi (astro:assets Image), embed video pendek (native <video>,
                         bukan iframe YouTube agar tidak load script pihak ketiga)
  2. TombolTandaiSelesai — island kecil, update progres ke Firestore
CTAs:          "Tandai Selesai & Lanjut" (primary)
LOADING STATE: n/a (statis)
EMPTY STATE:   n/a
ERROR STATE:   toast jika gagal update progres
ANIMATION:     fadeIn konten saat halaman termuat (CSS-only, bukan framer-motion)
DATA SOURCE:   Content Collection (statis) + /lib/api.ts → markMateriSelesai()
```

⛔ **RULE**: Halaman materi TIDAK BOLEH memuat `framer-motion` atau `firebase` client SDK secara penuh — hanya island kecil `TombolTandaiSelesai` yang di-hydrate (`client:visible`), agar halaman baca teks tetap seringan mungkin (prioritas Kecepatan).

### 4.6 Halaman Kuis — `/modul/[modulId]/kuis`

```
ROUTE/PATH:    /modul/[modulId]/kuis
BACKGROUND:    plm-bg
LAYOUT:        Shell statis + QuizIsland (client:load — butuh interaktif sejak awal)
HEADER:        Judul kuis + progress "Soal 2 dari 5"
SECTIONS:
  1. QuizIsland
     - Tampilkan 1 soal per layar (bukan scroll panjang — sesuai prinsip CLT,
       kurangi beban kognitif)
     - 4 pilihan jawaban (radio card, bukan dropdown — lebih mudah disentuh anak)
     - Feedback instan (benar/salah) sebelum lanjut ke soal berikutnya
     - Skor akhir + animasi confetti ringan (CSS, bukan library confetti eksternal)
CTAs:          "Jawab" → "Lanjut" → di soal terakhir jadi "Lihat Hasil"
LOADING STATE: skeleton soal
EMPTY STATE:   n/a
ERROR STATE:   toast jika gagal submit skor, jawaban tersimpan lokal (nanostores) untuk retry
ANIMATION:     scaleIn saat pilihan jawaban benar disorot, fadeUp transisi antar soal
DATA SOURCE:   Soal dari Content Collection (statis, bagian dari materi),
                submit hasil via /lib/api.ts → submitQuizAttempt() → trigger Cloud
                Function onQuizSubmit.ts (hitung XP, cek lencana)
```

### 4.7 Pengukuran Napas & Piktogram (Modul 3) — `/pengukuran-napas`

```
ROUTE/PATH:    /pengukuran-napas
BACKGROUND:    plm-bg
LAYOUT:        Shell statis + 2 island: CameraCaptureIsland (client:visible, lazy-load
                MediaPipe hanya saat elemen terlihat) dan PictogramIsland (client:load)
HEADER:        "Pengukuran Napas — Modul 3"
SECTIONS:
  1. PilihKondisi        — 3 tombol: "Saat Istirahat", "Setelah Loncat 10x", "Tarik Napas Dalam"
  2. CameraCaptureIsland
     LIBRARY:    @mediapipe/tasks-vision (Pose Landmarker, running mode VIDEO)
     BEHAVIOR:   Minta izin kamera → deteksi landmark bahu/dada → hitung siklus naik-turun
                  selama 30-60 detik → hasil akhir berupa 1 angka (napas/menit)
     EDGE CASES: izin kamera ditolak → fallback ke input manual (angka via stepper +/-);
                  kamera tidak terdeteksi → pesan ramah + fallback manual;
                  pencahayaan kurang → peringatan "coba di tempat lebih terang"
  3. PictogramIsland
     - Render ikon 🫁 berdasarkan hasil (kunci skala mis. 1 ikon = 4 napas)
     - Animasi pictogramPop saat tiap ikon muncul
     - Mode "Hitung Bareng": anak tap tiap ikon, sistem cek hitungan cocok
     - 3 pertanyaan pemandu (pilihan ganda ringan) setelah piktogram tampil
CTAs:          "Mulai Ukur" → "Simpan ke Buku Piktogram-ku"
LOADING STATE: "Menyiapkan kamera..." skeleton, indikator progress 30/60 detik
EMPTY STATE:   belum pernah mengukur → tampilkan ilustrasi + CTA "Ukur Sekarang"
ERROR STATE:   kamera gagal → fallback manual (lihat EDGE CASES)
ANIMATION:     pictogramPop per ikon, staggerContainer untuk seluruh baris ikon
DATA SOURCE:   Hasil hitung LOKAL di /lib/cv-napas.ts (murni on-device), HANYA hasil
                akhir (angka) dikirim ke Firestore via submitPengukuranNapas()
```

⛔ **RULE — PALING KRITIS UNTUK KEAMANAN**: Frame video/gambar dari kamera **TIDAK PERNAH** dikirim ke server dalam bentuk apa pun (tidak di-upload ke Firebase Storage, tidak dikirim ke Cloud Function, tidak di-log). Seluruh inference MediaPipe berjalan di browser (`WASM backend`). Yang boleh dikirim ke Firestore hanyalah `jumlahNapasPerMenit` (number) dan `metodeInput` (string enum) — lihat skema `PengukuranNapas` di Section 8.

### 4.8 Proyek STEM Terpadu (Modul 5) — `/proyek-akhir`

```
ROUTE/PATH:    /proyek-akhir
BACKGROUND:    plm-bg
LAYOUT:        Shell statis + LungModelBuilderIsland (client:load)
HEADER:        "Proyek Akhir: Rancang Model Paru-paru"
SECTIONS:
  1. LungModelBuilderIsland
     - Drag & drop virtual: balon, sedotan, botol, karet gelang (SVG interaktif)
     - Simulasi "tarik diafragma" → animasi balon mengembang-kempis sesuai rakitan benar/salah
     - Kuis reflektif: "Kenapa balon mengembang saat karet ditarik?"
  2. RingkasanDataNapas   — tarik data dari /pengukuran-napas (piktogram ringkas) sebagai
                             bagian laporan proyek
CTAs:          "Uji Rancangan", "Selesaikan Proyek"
LOADING STATE: skeleton area drag-drop
EMPTY STATE:   n/a
ERROR STATE:   toast jika gagal simpan hasil proyek
ANIMATION:     slideInUp untuk panel instruksi, scaleIn untuk feedback rakitan benar
DATA SOURCE:   /lib/api.ts → submitProyekAkhir(), baca data lama via getPengukuranNapasHistory()
```

### 4.9 Leaderboard — `/leaderboard`

```
ROUTE/PATH:    /leaderboard
BACKGROUND:    plm-bg
LAYOUT:        Shell statis + island kecil untuk data real-time (LeaderboardListIsland)
HEADER:        "Papan Peringkat" + toggle "Kelasku" / "Sekolah" (jika multi-kelas)
SECTIONS:
  1. PodiumTop3           — 3 besar dengan avatar & XP, gaya podium visual
  2. DaftarPeringkat       — list peringkat 4 dst, PAGINATED (10 per halaman)
CTAs:          Pagination "Muat Lebih Banyak"
LOADING STATE: skeleton list
EMPTY STATE:   "Belum ada data peringkat di kelas ini"
ERROR STATE:   toast retry
ANIMATION:     staggerContainer pada daftar
DATA SOURCE:   Firestore query terpaginasi (limit 10, orderBy xpTotal desc, startAfter cursor)
```

⛔ **RULE**: Leaderboard WAJIB paginasi (bukan render semua siswa sekaligus) — lihat aturan global di Section 10.

### 4.10 Profil / Buku Piktogram-ku — `/profil`

```
ROUTE/PATH:    /profil
BACKGROUND:    plm-bg
LAYOUT:        Shell statis + island untuk grid lencana & riwayat piktogram
HEADER:        Avatar besar, nama, level
SECTIONS:
  1. GridLencana           — semua lencana (terkunci = abu-abu, terbuka = warna),
                              minimal 8 slot
  2. BukuPiktogramku       — riwayat piktogram napas dari waktu ke waktu (grafik mini per sesi)
CTAs:          Tap lencana → modal detail kriteria
LOADING STATE: skeleton grid
EMPTY STATE:   "Belum ada lencana, yuk selesaikan modul pertama!"
ERROR STATE:   toast retry
ANIMATION:     scaleIn per lencana saat grid termuat
DATA SOURCE:   /lib/api.ts → getSiswaBadges(), getPengukuranNapasHistory()
```

### 4.11 Dashboard Guru — `/guru/dashboard`

```
ROUTE/PATH:    /guru/dashboard
BACKGROUND:    plm-bg, layout sidebar (desktop-first, guru biasanya pakai laptop)
LAYOUT:        SidebarGuru.astro (statis) + island untuk tabel data live
HEADER:        Nama kelas aktif (dropdown jika guru pegang >1 kelas)
SECTIONS:
  1. RingkasanKelas        — rata-rata skor, jumlah siswa aktif minggu ini, modul tersulit
  2. TabelSiswa             — nama, progres modul (5 dot status), skor rata-rata, terakhir aktif
  3. PeringatanDini         — daftar siswa yang berisiko tertinggal (dari analitik prediktif sederhana)
CTAs:          Klik nama siswa → /guru/siswa/[siswaId]
LOADING STATE: skeleton tabel
EMPTY STATE:   "Belum ada siswa terdaftar di kelas ini" + CTA "Bagikan Kode Kelas"
ERROR STATE:   toast retry
ANIMATION:     fadeUp per section
DATA SOURCE:   /lib/api.ts → getKelasSummary(kelasId) [Cloud Function teragregasi, bukan
                query mentah dari client — lihat Section 7.4]
```

### 4.12 Detail Siswa (Guru) — `/guru/siswa/[siswaId]`

```
ROUTE/PATH:    /guru/siswa/[siswaId]
BACKGROUND:    plm-bg
LAYOUT:        SidebarGuru.astro + konten detail statis + island grafik ringkas
HEADER:        Nama siswa + breadcrumb
SECTIONS:
  1. ProgresPerModul       — 5 modul dengan skor & waktu pengerjaan
  2. RiwayatPiktogram       — ringkasan data napas siswa (agregat, bukan raw per-detik)
  3. LencanaDiperoleh
CTAs:          n/a (halaman baca)
LOADING STATE: skeleton
EMPTY STATE:   "Siswa belum memulai modul apa pun"
ERROR STATE:   toast retry
ANIMATION:     fadeUp
DATA SOURCE:   /lib/api.ts → getSiswaDetail(siswaId) — HANYA bisa diakses guru yang
                memegang kelasId siswa tsb (dicek di Firestore rules, Section 7.9)
```

---

## 5. Global Features

### 5.1 Navigation Shell
Sudah dijelaskan di Section 3.

### 5.2 Authentication Flow

- **Siswa**: `/login-siswa` → pilih kode kelas + nama → `POST /api/session.ts` (server) memvalidasi ke Firestore via Admin SDK → jika cocok, server membuat **Firebase Custom Token** (`admin.auth().createCustomToken(siswaUid, { role: 'siswa', kelasId })`) → dikirim ke client → client `signInWithCustomToken()` → sesi tersimpan di Firebase Auth (persistence `local`).
- **Guru**: `/login-guru` → Firebase Auth langsung (email/password atau Google) di client → custom claim `role: 'guru'` di-set via Cloud Function trigger `onCreate` user baru (harus diverifikasi manual/whitelist domain sekolah — lihat Open Questions).
- **Session persistence**: Firebase Auth `browserLocalPersistence` — sesi bertahan sampai logout eksplisit (anak SD tidak diharapkan login ulang tiap hari).
- **Token storage**: ditangani otomatis oleh Firebase Auth SDK (IndexedDB), TIDAK disimpan manual di `localStorage`.
- **Redirect logic**: middleware Astro (`src/middleware.ts`) mengecek custom claim `role` di setiap request ke `/dashboard/*` (siswa) dan `/guru/*` (guru) — redirect ke halaman login sesuai role jika tidak cocok.

### 5.3 Forms & Validation

Semua form pakai `zod` untuk skema validasi, dijalankan di client (UX cepat) DAN di server/Cloud Function (keamanan — never trust client).

| Form | Field | Validasi |
|---|---|---|
| Login Siswa | kodeKelas, namaSiswa | kodeKelas: 6 char alfanumerik; namaSiswa: harus ada di daftar kelas |
| Login Guru | email, password | email valid; password min 8 karakter |
| Kuis | jawabanDipilih (per soal) | harus salah satu dari opsi yang tersedia, tidak boleh kosong |
| Pengukuran Napas (manual) | jumlahNapas | integer 5-80 (batas wajar fisiologis, mencegah input iseng) |

### 5.4 API Integration

```ts
// /src/lib/api.ts — SATU-SATUNYA SUMBER untuk semua panggilan data.
// Island TIDAK BOLEH memanggil Firestore langsung — selalu lewat fungsi di sini.
import { db } from './firebase-client';
import { collection, doc, getDoc, getDocs, query, where, limit, startAfter, onSnapshot } from 'firebase/firestore';

export async function getSiswaProgress(siswaId: string) { /* ... */ }
export async function submitQuizAttempt(payload: QuizAttemptPayload) { /* ... */ }
export async function submitPengukuranNapas(payload: PengukuranNapasPayload) { /* ... */ }
export async function getLeaderboardPage(kelasId: string, cursor?: unknown) { /* ... */ }
export async function getSiswaBadges(siswaId: string) { /* ... */ }
export async function getKelasSummary(kelasId: string) { /* ... */ } // panggil Cloud Function, bukan query mentah
```

⛔ **RULE**: Semua panggilan data WAJIB lewat `/lib/api.ts` — tidak ada `getDoc`/`getDocs` langsung di dalam file island manapun.

### 5.5 State Management

- **Global store** (`nanostores`): `sesiPengguna` (role, uid, nama, kelasId), `xpLokal` (untuk update optimistik UI sebelum konfirmasi server), `koneksiOffline` (boolean, untuk banner)
- **Local state** (React `useState` di dalam island): jawaban kuis sementara, progress kamera, langkah drag-drop proyek akhir
- **Persistence**: nanostores + `persistentAtom` HANYA untuk data non-sensitif (mis. preferensi UI seperti "sudah lihat tutorial"), TIDAK PERNAH untuk token/kredensial (itu tanggung jawab Firebase Auth SDK sendiri).

### 5.6 AI Tutor (Asisten Pulmo)

- **Provider**: Claude API, dipanggil HANYA dari `/src/pages/api/chat-tutor.ts` (server-side, Vercel Function) — kunci API tidak pernah ke client.
- **Alur**: `ChatTutorIsland` (client:idle — dimuat setelah halaman selesai render, tidak menghalangi LCP) → `POST /api/chat-tutor` dengan `{ pertanyaan, modulId, riwayatSingkat }` → server menyusun system prompt terbatas pada materi kurikulum modul tsb → panggil Claude API → jawab.
- **Guardrail**: system prompt di server membatasi topik ke sistem pernapasan manusia & kesehatan dasar; menolak topik di luar itu dengan sopan.
- **Rate limit**: 1 pertanyaan per 5 detik per siswa (dicegah di server, bukan hanya UI), untuk mencegah biaya API membengkak & abuse.

### 5.7 Analytics & Tracking

- **Provider**: Firebase Analytics (terintegrasi native dengan Firebase, tanpa tambahan SDK pihak ketiga → mendukung Efisiensi & Keamanan)
- **Event names** (snake_case): `modul_dimulai`, `modul_selesai`, `kuis_disubmit`, `pengukuran_napas_disimpan`, `lencana_diperoleh`, `chat_tutor_digunakan`
- **User properties**: `role` (siswa/guru), `kelas_id`, `level_xp`
- ⛔ **RULE**: TIDAK ADA data pribadi (nama lengkap, wajah, dsb.) yang dikirim sebagai event parameter — hanya ID anonim.

### 5.8 Performance (Efisiensi & Kecepatan)

- **Target LCP**: ≤ 2.0 detik (halaman materi/dashboard, koneksi 4G rata-rata sekolah)
- **Target TTFB**: ≤ 200ms (berkat Vercel Edge + Astro static/ISR untuk halaman materi)
- **Strategi rendering per halaman**:
  - Halaman materi (`/modul/*/materi/*`) → **fully static** (build-time), di-cache di Vercel Edge selamanya sampai deploy baru
  - Dashboard, leaderboard → **SSR dengan cache header pendek** (`s-maxage=30, stale-while-revalidate=60`)
  - Halaman kamera/kuis → shell statis + island `client:load` hanya untuk bagian interaktif
- **Image optimization**: `astro:assets`, format `webp`, ukuran diresize otomatis sesuai breakpoint, `loading="lazy"` di bawah lipatan
- **Code-splitting CV**: `@mediapipe/tasks-vision` (~pustaka besar) di-`import()` dinamis HANYA saat `CameraCaptureIsland` benar-benar dimuat (`client:visible`) — tidak membebani halaman lain
- **Bundle size budget**: JS per halaman ≤ 150KB (gzip) untuk halaman non-kamera; halaman kamera boleh lebih besar tapi harus lazy-loaded terpisah
- **List virtualization**: leaderboard & riwayat kuis >20 item wajib paginasi cursor-based (bukan infinite unbounded render)

### 5.9 Security (Keamanan)

- **Firebase App Check**: aktif di semua akses Firestore & Cloud Functions, provider reCAPTCHA v3 — menolak request dari luar domain resmi Vercel.
- **Firestore Security Rules** (`/functions/firestore.rules`, prinsip *deny by default*):
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSiswa() { return request.auth != null && request.auth.token.role == 'siswa'; }
    function isGuru()  { return request.auth != null && request.auth.token.role == 'guru'; }
    function isOwner(siswaId) { return isSiswa() && request.auth.uid == siswaId; }
    function isGuruKelas(kelasId) {
      return isGuru() && kelasId in request.auth.token.kelasIds;
    }

    match /siswa/{siswaId} {
      allow read: if isOwner(siswaId) || isGuruKelas(resource.data.kelasId);
      allow write: if isOwner(siswaId); // hanya field tertentu, divalidasi lebih lanjut per field
    }
    match /pengukuranNapas/{docId} {
      allow create: if isOwner(request.resource.data.siswaId);
      allow read: if isOwner(resource.data.siswaId) || isGuruKelas(resource.data.kelasId);
      allow update, delete: if false; // data napas immutable setelah dibuat
    }
    match /kelas/{kelasId} {
      allow read: if isGuruKelas(kelasId) || isSiswa(); // siswa boleh baca info kelasnya sendiri
      allow write: if isGuruKelas(kelasId);
    }
    match /{document=**} {
      allow read, write: if false; // default deny
    }
  }
}
```
- **Kunci rahasia**: `ANTHROPIC_API_KEY` dan `FIREBASE_SERVICE_ACCOUNT_KEY` HANYA ada di environment server (Vercel server env / Firebase Functions config) — tidak pernah diawali `PUBLIC_`, tidak pernah di-bundle ke client.
- **Data anak (privasi)**: tidak ada email/nomor telepon anak yang dikumpulkan; tidak ada foto/video yang disimpan (lihat Section 4.7); nama siswa hanya first-name/nama panggilan yang diinput guru saat setup kelas, bukan data identitas lengkap.
- **HTTPS**: dipaksa otomatis oleh Vercel (redirect HTTP→HTTPS default).
- **Rate limiting Cloud Functions**: pakai `firebase-functions` App Check enforcement + quota per-UID sederhana di Firestore (counter per menit) untuk endpoint `chat-tutor` dan `session`.

### 5.10 Accessibility

- Minimum tap target: `44×44px` untuk semua tombol & ikon interaktif (penting karena target pengguna anak-anak dengan koordinasi motorik halus yang masih berkembang)
- Kontras warna minimum: WCAG AA (4.5:1 teks normal, 3:1 teks besar) — dicek terhadap semua kombinasi token di Section 1.1
- Semua gambar dekoratif: `alt=""`; semua ilustrasi bermakna: `alt` deskriptif dalam Bahasa Indonesia sederhana
- Dukungan keyboard navigation penuh di QuizIsland & LeaderboardListIsland (untuk aksesibilitas & juga sekolah yang mungkin pakai keyboard/trackpad, bukan hanya touch)
- `prefers-reduced-motion` dihormati (lihat Section 1.3)

---

## 6. Data Schemas & Mock Data

```ts
// /src/types/index.ts

interface Siswa {
  id: string;                 // = Firebase Auth uid
  createdAt: string;          // ISO 8601
  updatedAt: string;
  nama: string;
  kelasId: string;
  avatarUrl?: string;
  xpTotal: number;
  level: number;
  streakCount: number;
  lastActiveAt: string;
  badgeIds: string[];
}

interface Guru {
  id: string;                 // = Firebase Auth uid
  createdAt: string;
  updatedAt: string;
  nama: string;
  email: string;
  kelasIds: string[];
}

interface Kelas {
  id: string;
  createdAt: string;
  updatedAt: string;
  namaKelas: string;
  kodeKelas: string;          // 6 karakter unik, dipakai untuk login siswa
  guruId: string;
  jumlahSiswa: number;
}

interface ModulProgress {
  id: string;
  siswaId: string;
  modulId: '1' | '2' | '3' | '4' | '5';
  status: 'belum' | 'berlangsung' | 'selesai';
  skorRataRata?: number;
  waktuMulai?: string;
  waktuSelesai?: string;
}

interface QuizAttempt {
  id: string;
  createdAt: string;
  siswaId: string;
  modulId: string;
  kuisId: string;
  jawaban: Array<{ soalId: string; jawabanDipilih: string; benar: boolean }>;
  skor: number;                // 0-100
  durasiDetik: number;
}

interface PengukuranNapas {
  id: string;
  createdAt: string;
  siswaId: string;
  kelasId: string;             // denormalized, untuk query guru tanpa join
  kondisi: 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam';
  jumlahNapasPerMenit: number;
  metodeInput: 'kamera' | 'manual';
}

interface Badge {
  id: string;
  kode: string;                // mis. 'master-piktogram'
  nama: string;
  deskripsi: string;
  iconUrl: string;
  kriteria: string;            // deskripsi teks, logic sesungguhnya di Cloud Function
}

interface LeaderboardEntry {   // dokumen denormalized, di-update via Cloud Function
  siswaId: string;
  nama: string;
  kelasId: string;
  xpTotal: number;
  avatarUrl?: string;
}
```

**Mock data seed (untuk development sebelum data sungguhan tersedia):**
- Daftar Modul: 5 modul (statis, dari content collection — sudah pasti 5, sesuai kurikulum)
- Soal kuis per modul: minimum 5 soal
- Leaderboard: minimum 10 entri siswa dummy
- Lencana: minimum 8 lencana (`ahli-alveolus`, `master-diafragma`, `master-piktogram`, `penjaga-paru-sehat`, dst.)
- Riwayat piktogram: minimum 3 sesi pengukuran dummy per siswa demo
- Siswa dummy per kelas demo: minimum 10 siswa

---

## 7. Environment Variables

| Variable | Contoh/Deskripsi | Sumber | Public/Server | Dampak jika hilang |
|---|---|---|---|---|
| `PUBLIC_FIREBASE_API_KEY` | `AIzaSy...` | Firebase Console → Project Settings | Public | Firebase client SDK gagal init, seluruh app tidak bisa auth/baca data |
| `PUBLIC_FIREBASE_AUTH_DOMAIN` | `pulmo-edu.firebaseapp.com` | Firebase Console | Public | Login gagal total |
| `PUBLIC_FIREBASE_PROJECT_ID` | `pulmo-edu-prod` | Firebase Console | Public | Semua query Firestore gagal |
| `PUBLIC_FIREBASE_STORAGE_BUCKET` | `pulmo-edu-prod.appspot.com` | Firebase Console | Public | Upload avatar/aset gagal |
| `PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | `123456789` | Firebase Console | Public | Push notification (jika ditambah nanti) tidak berfungsi |
| `PUBLIC_FIREBASE_APP_ID` | `1:123:web:abc` | Firebase Console | Public | Firebase client SDK gagal init |
| `PUBLIC_FIREBASE_MEASUREMENT_ID` | `G-XXXXXXX` | Firebase Console (Analytics) | Public | Analytics tidak tercatat (non-fatal) |
| `PUBLIC_APP_CHECK_SITE_KEY` | reCAPTCHA v3 site key | Firebase Console → App Check | Public | App Check gagal → semua request Firestore/Functions ditolak (fail-closed, disengaja untuk keamanan) |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | JSON string service account | Firebase Console → Service Accounts | **Server-only** | Admin SDK di `/api/*.ts` gagal, login siswa via kode kelas tidak berfungsi |
| `ANTHROPIC_API_KEY` | `sk-ant-...` | Anthropic Console | **Server-only** | Fitur Asisten Pulmo (AI tutor) mati total |
| `VERCEL_ENV` | `production` / `preview` / `development` | Auto-set Vercel | Server | Salah environment detection untuk logic caching |

⛔ **RULE**: Semua variable TANPA prefix `PUBLIC_` tidak boleh direferensikan di file mana pun di dalam `/src/components/islands` atau file yang dijalankan di client — hanya boleh diakses di `/src/pages/api/*.ts` dan `/functions`.

`.env.example` wajib dibuat di root, berisi semua nama variable di atas dengan nilai placeholder kosong (tanpa nilai asli).

---

## 8. Build Order — Phase-Locked

```
Fase 1:  Design tokens + global styles (tokens.ts, animations.ts, tailwind.config.mjs,
         font self-hosted)                                  ← Tidak ada UI dibangun tanpa ini
Fase 2:  Project scaffold (struktur folder Section 2.1, init Firebase project,
         firestore.rules skeleton deny-by-default)          ← Arsitektur dikunci sebelum kode fitur
Fase 3:  Layout & navigation shell (Header, BottomNavSiswa, SidebarGuru, Footer,
         middleware.ts untuk role-based redirect)           ← Semua rute punya shell sebelum diisi
Fase 4:  Auth flow (login-siswa, login-guru, /api/session.ts, custom token flow)
                                                              ← Gerbang semua halaman terproteksi
Fase 5:  Dashboard Siswa + Daftar Modul                      ← Halaman paling sederhana, bangun momentum
Fase 6:  Halaman Materi (content collection + TombolTandaiSelesai island)
Fase 7:  QuizIsland + logic skor + Cloud Function onQuizSubmit.ts
Fase 8:  CameraCaptureIsland + PictogramIsland + cv-napas.ts
                                                              ← Fase paling kompleks, kerjakan setelah
                                                                pola island & Firestore sudah stabil
Fase 9:  LungModelBuilderIsland (Proyek Akhir) + gamifikasi (XP, level, streak, badge logic)
Fase 10: ChatTutorIsland + /api/chat-tutor.ts (proxy Claude API)
Fase 11: Leaderboard (paginasi) + Dashboard Guru + Detail Siswa
Fase 12: Audit performa (Lighthouse ≥90 semua kategori) + audit aksesibilitas (axe-core)
         + hardening keamanan final (review firestore.rules, App Check enforcement,
         cek tidak ada secret bocor ke client bundle)        ← SELALU TERAKHIR

⛔ RULE: Jangan mulai Fase N+1 sebelum Fase N disetujui secara visual/fungsional.
⛔ RULE: Jangan pernah hardcode hex warna — hanya pakai token dari tokens.ts.
⛔ RULE: Hanya pakai varian dari /lib/animations.ts — jangan inline animasi.
⛔ RULE: Setiap list berpotensi >20 item (leaderboard, riwayat kuis) wajib paginasi/cursor.
⛔ RULE: Setiap panggilan data wajib lewat /lib/api.ts — jangan fetch/Firestore call langsung di komponen.
⛔ RULE: Frame kamera tidak pernah dikirim ke server — hanya hasil angka akhir (lihat Section 4.7).
⛔ RULE: Kunci rahasia (ANTHROPIC_API_KEY, FIREBASE_SERVICE_ACCOUNT_KEY) hanya boleh
         direferensikan di /pages/api/*.ts dan /functions — audit sebelum tiap deploy.
⛔ RULE: Setiap halaman baru dicek dulu: apakah benar-benar butuh island, atau bisa
         statis? Default ke statis (prioritas Efisiensi).
```

---

## 9. Open Questions

| # | Pertanyaan | Status | Dampak jika Belum Terjawab |
|---|---|---|---|
| 1 | Bagaimana proses verifikasi bahwa akun guru yang mendaftar benar-benar guru (bukan sembarang orang)? Whitelist domain email sekolah? Approval manual admin? | ⏳ PENDING | Menentukan logic Cloud Function `onCreate` user & custom claim `role: 'guru'` di Section 5.2 |
| 2 | Apakah aplikasi perlu mode offline (PWA) mengingat kualitas internet sekolah bisa tidak stabil? | ⏳ PENDING | Menentukan apakah perlu tambah Service Worker/Workbox — berdampak besar ke arsitektur caching |
| 3 | Berapa lama data siswa (termasuk riwayat piktogram) disimpan setelah tahun ajaran berakhir? | ⏳ PENDING | Menentukan kebijakan retensi data & kebutuhan fitur "arsip/hapus data kelas lama" |
| 4 | Apakah orang tua butuh akses (lihat progres anak dari luar sekolah), sesuai draft awal konsep? | ⚠️ PARTIAL | Sudah disebut sebagai fitur opsional versi lanjutan di awal diskusi, belum ada keputusan final — belum ada halaman/role terpisah untuk orang tua di PRD ini |
| 5 | Model bisnis/monetisasi (gratis, lisensi per sekolah, per siswa)? | ⏳ PENDING | Tidak berdampak ke arsitektur teknis langsung, tapi berdampak ke struktur `Kelas`/`Guru` (butuh field status langganan?) |
| 6 | Minimum device/browser yang didukung di sekolah target (mis. Chromebook lama, tablet Android murah)? Terutama untuk kebutuhan performa MediaPipe (Modul 3) | ⏳ PENDING | Menentukan apakah perlu fallback lebih agresif ke input manual jika device tidak sanggup jalankan CV real-time |
| 7 | Apakah kode kelas bisa dipakai berulang tahun ajaran (reset), atau harus unik permanen? | ⏳ PENDING | Menentukan skema `Kelas.kodeKelas` — apakah butuh field `tahunAjaran` |

---

*Dokumen ini adalah kontrak build untuk AI coding agent. Jika ada input baru (perubahan fitur, koreksi, feedback klien), lakukan surgical edit pada section terkait dan naikkan versi (1.0 → 1.1), jangan generate ulang seluruh dokumen.*
