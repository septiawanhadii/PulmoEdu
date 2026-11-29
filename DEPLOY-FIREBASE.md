# Panduan Persiapan Deployment Firebase — Pulmo Edu

Dokumen ini merangkum kondisi konfigurasi Firebase yang ada saat ini, daftar lengkap environment variable yang dibaca oleh aplikasi, perintah build, kekurangan file konfigurasi yang masih perlu dilengkapi, serta langkah deployment menggunakan Firebase CLI.

> **Penting:** Jangan pernah menuliskan nilai secret asli di dalam kode, file konfigurasi yang di-commit, atau repositori Git.

---

## 1. Status Konfigurasi Firebase di Proyek Saat Ini

### Yang Sudah Ada
- `astro.config.mjs`: Menggunakan Astro SSR (`output: 'server'`) dengan adapter `@astrojs/node` (`mode: 'standalone'`), menghasilkan server Node di `dist/server/entry.mjs`.
- `functions/firebase.json`: File konfigurasi Firebase yang berada di dalam subfolder `functions/` (bukan di root proyek), hanya berisi konfigurasi `firestore` (`rules: "firestore.rules"`, `indexes: "firestore.indexes.json"`) dan `functions` (`source: "functions"`). Tidak memiliki konfigurasi `hosting` atau App Hosting.
- `functions/firestore.rules`: Aturan keamanan Firestore.
- `functions/src/*.ts`: Sumber Cloud Functions (`onPengukuranSubmit.ts`, `onProyekAkhirSubmit.ts`, `onQuizSubmit.ts`).
- `src/lib/firebase-client.ts` & `src/lib/firebase-admin.ts`: Inisialisasi Firebase Client SDK & Firebase Admin SDK (dengan fallback ke store lokal bila environment variable belum diisi).

### Yang Belum Ada (Kekurangan Konfigurasi)
Karena proyek ini adalah aplikasi **Astro SSR (`output: 'server'`) dengan `@astrojs/node` standalone**, file berikut **belum tersedia** di proyek dan perlu disiapkan sesuai jalur deployment Firebase yang dipilih sebelum menjalankan deploy:
1. **`firebase.json` di root proyek (`/firebase.json`)** — belum ada (yang ada hanya `functions/firebase.json`).
2. **`.firebaserc` di root proyek (`/.firebaserc`)** — belum ada untuk memetakan Project ID Firebase target.
3. **`apphosting.yaml` di root proyek (`/apphosting.yaml`)** — belum ada jika memilih jalur **Firebase App Hosting** (jalur utama Firebase untuk aplikasi SSR Node.js/Astro standalone) untuk mengatur runtime, `runConfig`, dan referensi secret/env.
4. **Adapter khusus Firebase di `astro.config.mjs`** — tidak ada; saat ini memakai `@astrojs/node` (cocok untuk Firebase App Hosting / Cloud Run, bukan Firebase Hosting statis murni tanpa backend).
5. **`firestore.indexes.json` dan `functions/package.json`** — belum ada, padahal `functions/firebase.json` mereferensikan `firestore.indexes.json` dan folder `functions/` membutuhkan `package.json` + konfigurasi build TypeScript jika Cloud Functions ikut di-deploy.

---

## 2. Daftar Environment Variable Aplikasi

Seluruh variabel di bawah ini adalah variabel yang **benar-benar dibaca oleh kode proyek** (tanpa nilai secret).

### A. AI Tutor "Pak Alvi" (`src/lib/ai-tutor-providers.ts`, Server-only)
Urutan fallback: **9Router → Gemini → OpenAI → DeepSeek → Demo lokal**.

| Variable | Sifat | Tujuan |
|---|---|---|
| `NINEROUTER_BASE_URL` | Server-only (opsional) | Base URL endpoint OpenAI-compatible 9Router (provider prioritas #1); 9Router dilewati otomatis jika salah satu dari 3 variabel `NINEROUTER_*` kosong. |
| `NINEROUTER_API_KEY` | Server-only / Secret (opsional) | API key autentikasi Bearer untuk memanggil endpoint 9Router. |
| `NINEROUTER_MODEL` | Server-only (opsional) | Nama model yang dikirim pada payload `chat/completions` ke 9Router. |
| `GEMINI_API_KEY` | Server-only / Secret (opsional) | API key Google Gemini untuk AI Tutor memakai model `gemini-2.5-flash` (provider #2). |
| `OPENAI_API_KEY` | Server-only / Secret (opsional) | API key OpenAI untuk fallback AI Tutor memakai model `gpt-4o-mini` (provider #3). |
| `DEEPSEEK_API_KEY` | Server-only / Secret (opsional) | API key DeepSeek untuk fallback AI Tutor memakai model `deepseek-chat` di `https://api.deepseek.com` (provider #4). |

### B. Sesi, Keamanan & Runtime Server (`src/lib/session-cookie.ts`, `package.json`)

| Variable | Sifat | Tujuan |
|---|---|---|
| `SESSION_SECRET` | Server-only / Secret (sangat disarankan di produksi) | Kunci rahasia (minimal 16 karakter) untuk menandatangani cookie sesi `pulmo_session` (HMAC-SHA256) agar sesi tetap valid lintas restart/instance server. |
| `HOST` | Server-only (opsional) | Alamat host bind server Node standalone (`package.json` menggunakan `0.0.0.0`). |
| `PORT` | Server-only (opsional) | Port listen server Node standalone (`package.json` menggunakan `3000`, sesuaikan dengan port runtime cloud jika dibutuhkan). |

### C. Firebase Admin SDK (`src/lib/firebase-admin.ts`, Server-only)

| Variable | Sifat | Tujuan |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT_KEY` | Server-only / Secret (opsional) | JSON string kredensial Service Account Firebase untuk akses Firestore & Auth di API routes server (jika kosong, aplikasi memakai store memori lokal). |

### D. Firebase Client SDK (`src/lib/firebase-client.ts`, Public / Client-side)

| Variable | Sifat | Tujuan |
|---|---|---|
| `PUBLIC_FIREBASE_API_KEY` | Public (build-time) | Web API key proyek Firebase untuk inisialisasi Firebase Client SDK di browser. |
| `PUBLIC_FIREBASE_AUTH_DOMAIN` | Public (build-time) | Domain autentikasi Firebase Auth proyek. |
| `PUBLIC_FIREBASE_PROJECT_ID` | Public (build-time) | Project ID Firebase untuk koneksi Firestore dan Auth sisi klien. |
| `PUBLIC_FIREBASE_STORAGE_BUCKET` | Public (build-time) | Nama bucket Firebase Storage proyek. |
| `PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Public (build-time) | Messaging Sender ID proyek Firebase. |
| `PUBLIC_FIREBASE_APP_ID` | Public (build-time) | Web App ID proyek Firebase. |
| `PUBLIC_FIREBASE_MEASUREMENT_ID` | Public (opsional, build-time) | Measurement ID Google Analytics Firebase. |

> **Catatan:** File `.env.example` juga masih mencantumkan `ANTHROPIC_API_KEY` dan `PUBLIC_APP_CHECK_SITE_KEY` dari template awal, namun keduanya saat ini **tidak dibaca** oleh kode aplikasi.

---

## 3. Perintah Build & Menjalankan Server Produksi

```bash
# 1. Instal dependensi
npm ci

# 2. Typecheck (astro check) dan build produksi (astro build)
npm run build

# 3. Menjalankan hasil build secara lokal untuk verifikasi
npm run start
```

Hasil build Astro (`@astrojs/node` standalone) berada di:
- `dist/server/entry.mjs` (server SSR & endpoint `/api/*`)
- `dist/client/` (aset statis klien)

---

## 4. Langkah Deployment dengan Firebase CLI (Dijalankan Sendiri oleh Pengguna)

### Prasyarat
1. Instal Firebase CLI (jika belum ada):
   ```bash
   npm install -g firebase-tools
   ```
2. Login ke akun Google yang memiliki akses ke proyek Firebase:
   ```bash
   firebase login
   ```
3. Pastikan build lokal lulus terlebih dahulu:
   ```bash
   npm run build
   ```

### Jalur 1 — Aplikasi Web Astro SSR via Firebase App Hosting (Direkomendasikan untuk `@astrojs/node`)
Firebase Hosting statis tidak menjalankan server Node SSR (`/api/*`, halaman SSR dinamis). Untuk aplikasi Node standalone ini, gunakan **Firebase App Hosting**:

1. Hubungkan direktori proyek ke proyek Firebase Anda (membuat `.firebaserc` bila belum ada):
   ```bash
   firebase use --add
   ```
2. Siapkan konfigurasi App Hosting (`apphosting.yaml`) dan backend App Hosting di proyek Firebase Anda:
   ```bash
   firebase init apphosting
   ```
3. Simpan seluruh variabel rahasia (secret) ke Cloud Secret Manager melalui Firebase CLI (ulangi untuk setiap secret yang digunakan, misalnya `SESSION_SECRET`, `NINEROUTER_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_KEY`):
   ```bash
   firebase apphosting:secrets:set SESSION_SECRET
   firebase apphosting:secrets:set NINEROUTER_API_KEY
   firebase apphosting:secrets:set GEMINI_API_KEY
   ```
   Lalu daftarkan secret dan variabel non-secret (`NINEROUTER_BASE_URL`, `NINEROUTER_MODEL`, `PUBLIC_FIREBASE_*`) di blok `env` pada `apphosting.yaml`, serta pastikan izin akses diberikan ke backend App Hosting:
   ```bash
   firebase apphosting:secrets:grantaccess SESSION_SECRET --backend <NAMA_BACKEND>
   ```
4. Picu rollout / deploy backend App Hosting (sesuai alur GitHub integration atau sumber lokal yang Anda pilih di langkah `init`):
   ```bash
   firebase apphosting:rollouts:create <NAMA_BACKEND>
   ```

### Jalur 2 — Deploy Aturan Firestore & Cloud Functions (Opsional, bila digunakan)
Jika Anda juga ingin men-deploy `functions/firestore.rules` dan `functions/src/*.ts`:
1. Lengkapi file konfigurasi yang masih kurang:
   - Pindahkan atau buat `firebase.json` di root proyek (mengacu ke `functions/firestore.rules`, `firestore.indexes.json`, dan `functions/`).
   - Buat `.firebaserc` di root proyek (`firebase use --add`).
   - Buat `firestore.indexes.json` dan `functions/package.json` + konfigurasi TypeScript untuk folder `functions/`.
2. Jalankan deploy rules dan/atau functions:
   ```bash
   firebase deploy --only firestore:rules
   firebase deploy --only functions
   ```
