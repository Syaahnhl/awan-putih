# Backend Awan Putih Foundation — Rancangan & Panduan

Backend ini menggantikan `js/store.js` (data) dan `js/auth.js` (login/otorisasi) prototipe lama yang berjalan di
browser (kedua berkas itu sudah dihapus). Pindahnya logika ke server membuat keamanan **benar-benar ditegakkan**: pemeriksaan hak akses,
aturan keuangan, dan log audit tidak lagi bisa dilewati lewat DevTools.

> **Status:** backend + API + 43 test otomatis di folder `server/`, dan **frontend sudah dimigrasikan ke API** (`js/api.js`; lihat [Migrasi frontend](#8-migrasi-frontend)). Situs disajikan oleh server yang sama (satu origin), jadi buka `http://localhost:3000`, bukan berkas HTML langsung.

## 1. Keputusan arsitektur

| Aspek | Pilihan | Alasan |
| :--- | :--- | :--- |
| Runtime | Node.js ≥ 22.13 (dites di 24) | Tim sudah memakai JavaScript |
| HTTP | `node:http` + router mini (±60 baris) | Nol dependensi → tidak ada risiko supply-chain, tanpa `npm install` |
| Database | SQLite bawaan Node (`node:sqlite`), mode WAL | Satu berkas, mudah dicadangkan, cukup untuk skala yayasan; tanpa kompilasi native di Windows |
| Hash sandi | scrypt (`node:crypto`), N=32768, salt per-akun | Memory-hard, bawaan Node |
| Sesi | Token acak 256-bit di cookie `HttpOnly; SameSite=Strict` (`__Host-…; Secure` di produksi); **hanya hash SHA-256 token** disimpan di DB | Token tidak bisa dibaca JS (anti-XSS), dan DB bocor ≠ sesi bocor |
| Deploy | Satu origin: server juga menyajikan frontend (`index.html`, `/css`, `/js`, `/img`) | Cookie `SameSite=Strict` + tanpa CORS = permukaan CSRF minimal |
| Uang | Bilangan bulat rupiah, `CHECK (amount > 0)` | Tanpa galat pembulatan |

Jika kelak perlu skala lebih besar: ganti `db.js` ke PostgreSQL dan rate-limiter in-memory ke Redis; rute
dan aturan bisnis tidak perlu berubah.

## 2. Struktur

```
server/
├── src/
│   ├── index.js          # entri: cetak token setup, graceful shutdown
│   ├── app.js            # dispatch, sesi, cek Origin, RBAC, penanganan error
│   ├── config.js         # semua konfigurasi dari environment variable
│   ├── db.js             # skema + migrasi (PRAGMA user_version), tx()
│   ├── security.js       # scrypt, kebijakan sandi, token acak
│   ├── rbac.js           # matriks peran (sama dengan frontend)
│   ├── http.js           # router, cookie, body JSON, rate limit, header, static
│   ├── validate.js       # validator input (pesan Indonesia)
│   ├── services.js       # aturan bisnis bersama (donasi→kas, resi, pengaturan)
│   ├── seed-demo.js      # data contoh (tanpa akun & tanpa angka keuangan)
│   └── routes/           # auth, public, admin-money, admin-ops, admin-site
└── test/                 # 43 test (node:test) terhadap server sungguhan
```

## 3. Menjalankan

```powershell
cd server
npm start                         # tanpa npm install
npm run seed:demo                 # opsional: 4 program + 3 penerima contoh
npm test                          # 43 test
```

Saat belum ada akun, server mencetak **token setup sekali-pakai** di console. Token itu diperlukan untuk
`POST /api/v1/auth/setup` — mencegah orang asing mengklaim akun Super Admin pada server yang baru
dipublikasikan. Semua konfigurasi ada di [`server/.env.example`](../server/.env.example).

## 4. Skema data (ringkas)

`users`, `sessions`, `login_throttle`, `audit_log`, `settings`, `budgets`, `campaigns`, `donations`,
`ledger`, `trackings` + `tracking_steps`, `beneficiaries`, `disbursements`, `posts`.

Aturan yang ditegakkan **oleh database** (bukan hanya kode):

- `audit_log` **append-only**: trigger menolak `UPDATE` dan `DELETE`.
- `CHECK` pada nominal (> 0), status, jenis, peran, tahap resi (1–4); `FOREIGN KEY` aktif.
- `username` unik tanpa membedakan huruf besar/kecil.

## 5. Aturan bisnis yang kini ditegakkan di server

| Aturan | Sebelumnya (frontend) | Sekarang |
| :--- | :--- | :--- |
| Donasi dari situs publik | Langsung "Berhasil" dan menambah saldo | Berstatus **Menunggu**; baru masuk kas/total setelah diverifikasi (atau webhook gateway) |
| Verifikasi donasi | Bisa terhitung dobel | Transaksi atomik, idempoten (ulang ⇒ 409) |
| Status entri kas | Bisa diubah dari status apa pun | State machine: `Menunggu → Disetujui/Ditolak`, `Disetujui → Dibatalkan`; selain itu 409 |
| Persetujuan pengeluaran | Cek di klien | Server; pembuat tidak boleh menyetujui entri sendiri (kecuali Super Admin) |
| Entri kas hasil donasi | Bisa dibatalkan | Tidak bisa di-void langsung (409) |
| Pengeluaran penyaluran | Dua langkah terpisah | Satu transaksi: gagal ⇒ tidak ada baris setengah jadi |
| Gambar program | Teks bebas | Hanya `img/nama.(jpg|png|webp)` |
| Kode resi | `AWP-BRG-` + 4 digit (bisa ditebak) | 8 karakter acak (±10¹²) + rate limit; nama donatur disamarkan, telepon tidak ditampilkan |
| Cadangan | JSON memuat hash sandi | Tanpa hash sandi/sesi |
| Perubahan nomor rekening | Tidak dicatat khusus | Audit mencatat `lama → baru` |

## 6. Keamanan

- **Autentikasi:** scrypt; kebijakan sandi ≥10 karakter (besar/kecil/angka/simbol); kunci 5 menit setelah
  5 gagal, **juga untuk username yang tidak ada**; hash tiruan menyamakan waktu respons; pesan galat generik.
- **Sesi:** idle 15 menit, mutlak 8 jam; logout/ganti/reset sandi/nonaktif/ubah peran menghapus sesi di
  server; sandi sementara memaksa ganti sandi (semua API lain 403 `MUST_CHANGE_PASSWORD`).
- **Otorisasi:** setiap rute admin menyatakan izin yang dibutuhkan; peran dibaca dari DB tiap request
  (perubahan peran langsung berlaku). Akses terlarang dicatat di audit (`akses.ditolak`).
- **CSRF:** cookie `SameSite=Strict` + penolakan `Origin` asing + hanya `application/json`.
- **Injeksi:** semua query berparameter; input divalidasi (tipe, panjang, daftar nilai, karakter kontrol).
- **XSS:** API hanya JSON; frontend tetap wajib meng-escape (sudah lewat `esc()`/`textContent`). CSP diterapkan.
- **Header:** `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, HSTS (produksi), `Cache-Control: no-store` pada API.
- **Statis:** hanya `index.html`, `/css`, `/js`, `/img`; path traversal & null-byte ditolak (ada test).
- **Rate limit:** global per IP, login, setup, donasi, resi, ganti sandi.
- **Kesalahan 500:** pesan generik ke klien, detail hanya di log server.

### Batasan yang perlu diketahui

1. **CSP masih longgar** (`'unsafe-inline'`, `'unsafe-eval'`) karena frontend memakai Tailwind Play CDN dan
   handler `onclick` inline. Perketat dengan build Tailwind sendiri + `addEventListener`.
2. **Rate limiter & lockout-per-IP berada di memori proses.** Untuk lebih dari satu proses, pindahkan ke Redis.
   Lockout per-username tersimpan di DB sehingga tetap berlaku.
3. **Lockout per-username memungkinkan pihak lain mengunci akun yang diketahui** (DoS ringan); Super Admin dapat
   membuka kunci. Mitigasi lanjutan: CAPTCHA / tantangan setelah beberapa kali gagal.
4. **Belum ada payment gateway.** `POST /public/donations` hanya membuat donasi *Menunggu*. Hubungkan
   Midtrans/Xendit: buat transaksi di endpoint itu, lalu verifikasi **webhook bertanda tangan** yang memanggil
   `settleDonation()`. `ALLOW_SIMULATED_PAYMENT` hanya untuk demo.
5. **Belum ada MFA, pemulihan sandi mandiri (email), maupun penghapusan data pribadi donatur** (UU PDP). Reset sandi
   saat ini dilakukan Super Admin.
6. **Cadangan:** gunakan salinan berkas DB (`sqlite3 awanputih.db ".backup file"`) terjadwal; ekspor JSON hanya
   pelengkap dan tidak memuat akun/sandi.
7. **HTTPS wajib** di produksi (terminasi di nginx/Caddy), dengan `SECURE_COOKIES=true` dan `TRUST_PROXY=true`.

## 7. Referensi API

Basis: `/api/v1`. Galat berbentuk `{ "error": "pesan" }`. Perubahan data butuh `Content-Type: application/json`.

**Publik** (tanpa login)

| Metode & path | Fungsi |
| :--- | :--- |
| `GET /public/campaigns` · `/stats` · `/settings` · `/posts` · `/transparency` | Data situs publik |
| `GET /public/tracking/:token` | Lacak resi (nama disamarkan) |
| `POST /public/donations` · `GET /public/donations/:id` | Buat donasi (Menunggu) / cek status |
| `POST /public/inkind` | Ajukan donasi barang → `{token}` |
| `POST /public/donations/:id/simulate-payment` | Hanya bila `ALLOW_SIMULATED_PAYMENT=true` |

**Autentikasi**

| Metode & path | Fungsi |
| :--- | :--- |
| `GET /auth/status` | `{needsSetup}` |
| `POST /auth/setup` | Super Admin pertama (butuh token setup) |
| `POST /auth/login` · `/logout` | Masuk / keluar |
| `GET /auth/me` | Pengguna + daftar izin (untuk menyembunyikan menu di UI) |
| `POST /auth/change-password` | Ganti sandi (mengeluarkan sesi lain) |

**Admin** (izin dalam kurung; `*` = hanya Super Admin)

| Area | Endpoint |
| :--- | :--- |
| Dasbor (`dash`) | `GET /admin/dashboard` |
| Donasi (`donasi.view/manage`) | `GET/POST /admin/donations`, `POST …/:id/verify`, `POST …/:id/reject` |
| Donatur (`donatur.view`) | `GET /admin/donors` |
| Kas (`keuangan.*`) | `GET/POST /admin/ledger`, `POST …/:id/approve｜reject｜void`, `GET /admin/budgets`, `PUT /admin/budgets/:kategori` |
| Pelacakan (`tracking.manage`) | `GET/POST /admin/trackings`, `GET/PATCH …/:token`, `POST …/:token/advance` |
| Penyaluran (`penyaluran.*`) | `GET/POST /admin/beneficiaries`, `PUT …/:id`, `GET/POST /admin/disbursements` |
| Program (`program.manage`) | `GET/POST /admin/campaigns`, `PUT …/:id`, `POST …/:id/active` |
| Laporan (`laporan.view`) | `GET /admin/reports/:jenis?from=YYYY-MM-DD&to=YYYY-MM-DD` |
| Website (`website.manage`) | `GET/PUT /admin/settings`, `GET/POST /admin/posts`, `PUT/DELETE …/:id` |
| Staf (`*`) | `GET/POST /admin/staff`, `PATCH …/:id`, `POST …/:id/reset-password｜unlock` |
| Audit (`*`) | `GET /admin/audit?q=&before=&limit=` |
| Sistem (`*`) | `GET /admin/system/backup` |

## 8. Migrasi frontend

**Selesai.** Ringkasan hasilnya:

- `js/api.js` — pembungkus `fetch` (`credentials: 'same-origin'`, JSON). Respons 401 ⇒ layar login, 403
  `MUST_CHANGE_PASSWORD` ⇒ layar ganti sandi, `429` ⇒ pesan dari server.
- Situs publik (`app.js`, `site.js`) memakai `GET /public/*`, `POST /public/donations` & `/public/inkind`, dan
  `/public/tracking/:token`. Struk donasi berstatus *Menunggu Verifikasi* kecuali server dijalankan dengan
  `ALLOW_SIMULATED_PAYMENT=true` (mode demo).
- Portal admin (`admin-core.js`, `admin-modules.js`): setiap modul punya `load()` (memanggil API) dan `render()`.
  `can()` memakai `permissions` dari `GET /auth/me` (hanya UX — server tetap penegak). Layar Setup memakai
  `/auth/status` + `/auth/setup` dengan kolom token setup. Daftar kategori/metode diambil dari `GET /meta`.
- `js/store.js`, `js/auth.js`, dan `localStorage` `awp_db_v1` dihapus. Fitur "pulihkan/atur ulang" prototipe
  dihapus; diganti ekspor JSON dari server dan salinan berkas database untuk cadangan penuh.
- Diuji end-to-end di peramban: setup → login → seluruh 13 modul, donasi publik → verifikasi admin → total
  publik, donasi barang → naikkan tahap → pelacakan publik, peran terbatas (menu & 403), penguncian login.

Perubahan di sisi server yang menyertai migrasi: `GET /meta`, `GET /admin/inkind`, total buku kas pada
`GET /admin/ledger`, kolom `notes` pada donasi barang (migrasi skema 2), daftar enum disamakan dengan formulir
publik, dan `worker-src blob:` pada CSP (efek confetti).

Pemetaan field yang berbeda dari prototipe: badge warna kategori dihitung di frontend dari `category`;
`timeline[].time` → `timeline[].ts` (epoch ms); jumlah uang selalu bilangan bulat rupiah.

## 9. Deploy singkat (VPS)

1. Pasang Node ≥ 22.13, salin repo, `cd server`.
2. Set environment (lihat `.env.example`), minimal `SECURE_COOKIES=true`, `TRUST_PROXY=true`, `HOST=127.0.0.1`.
3. Jalankan sebagai layanan (systemd/pm2) di belakang Caddy/nginx dengan HTTPS.
4. Buka situs → buat Super Admin dengan token dari log server (`journalctl -u awanputih`).
5. Jadwalkan cadangan DB harian dan uji pemulihannya.
