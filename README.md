# Awan Putih Foundation — Sistem Informasi & Manajemen Donasi Terpadu Berbasis Web

[![GitHub license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Status](https://img.shields.io/badge/Status-Active_Development-success.svg)]()

> Repositori resmi proyek pengembangan perangkat lunak sistem informasi dan manajemen donasi terpadu (finansial dan logistik barang) untuk **Awan Putih Foundation (Kabupaten Semarang)**. Dirancang untuk mata kuliah **Pengembangan Perangkat Lunak (A12.76706)** — Program Studi S1 Sistem Informasi, Fakultas Ilmu Komputer, Universitas Dian Nuswantoro (UDINUS).

---

## 👥 Tim Pengembang (Kelompok 2)

| No | Nama Lengkap | NIM | Akun GitHub | Bidang & Tanggung Jawab |
| :---: | :--- | :---: | :--- | :--- |
| 1 | **Rizaldi Ilman Maulana** | A12.2023.07126 | [@RizaldiMaulana](https://github.com/RizaldiMaulana) | Perancangan Sistem |
| 2 | **Syahnahl Dilarexa** | A12.2023.07003 | [@Syaahnhl](https://github.com/Syaahnhl) | Fullstack Developer |
| 3 | **Arfizan Rabbani** | A12.2023.06991 | [@fichoss](https://github.com/fichoss) | Perancangan Sistem |
| 4 | **Alief Kariel Ramadhan** | A12.2023.07090 | [@TeaCupCin](https://github.com/TeaCupCin) | Fullstack Developer |
| 5 | **Muhammad Dzaky Hamid** | A12.2023.07109 | [@ovaltinegif](https://github.com/ovaltinegif) | Fullstack Developer |

---

## 🌟 Latar Belakang & Visi Proyek

Awan Putih Foundation merupakan organisasi nirlaba yang berfokus pada tanggap darurat bencana, santunan anak yatim dhuafa, dan distribusi pangan di wilayah Kabupaten Semarang dan sekitarnya. 

Sebelumnya, operasional yayasan masih terkendala pencatatan manual:
1. Rekonsiliasi mutasi bank yang lambat dan rentan *human error*.
2. Ketiadaan visibilitas status donasi logistik barang fisik (sembako, pakaian, buku) bagi donatur setelah diserahkan.
3. Keterlambatan penerbitan bukti setor donasi resmi.

Platform ini hadir sebagai solusi terpadu **End-to-End**:
- Mengotomatisasi penerimaan donasi finansial melalui integrasi *Payment Gateway* dan penerbitan *E-Receipt* instan ber-QR code verifikasi.
- Menyediakan modul **Live Tracking Donasi Logistik Barang** berbasis kode resi unik dengan visualisasi timeline 4 tahap (Diterima di Gudang → Sortir & Mutu → Ekspedisi Relawan → Diserahkan ke Penerima Manfaat).
- Menyajikan **Portal Transparansi Publik** dengan visualisasi alokasi dana dan buku besar serah terima bantuan secara terbuka untuk memelihara akuntabilitas publik.
- Menyediakan **Dasbor Manajemen Pengelola Multi-Peran** (*Super Admin*, *Staf Logistik*, *Manajer Keuangan*) untuk operasional harian yayasan.

---

## 🚀 Fitur Utama

### 1. Portal Publik & Kampanye Donasi
- **Katalog Program Donasi Finansial:** Kartu program dinamis dengan progress bar real-time, nominal terkumpul vs target, sisa hari, dan filter multi-kategori (Bencana, Pendidikan, Kesehatan, Pangan).
- **Checkout Donasi Interaktif:**
  - Pilihan nominal cepat (Rp 25.000 s/d Rp 500.000) dan custom input.
  - Data donatur dengan opsi *"Hamba Allah (Anonim)"* dan kolom titipan doa kebaikan.
  - Pilihan kanal pembayaran: QRIS Instan, Virtual Account (BCA, Mandiri, BRI), E-Wallet (GoPay, OVO, ShopeePay).
  - Simulasi pembayaran real-time dengan efek selebrasi.
  - Generator **E-Receipt Resmi** lengkap dengan kode verifikasi transaksi QR Code yang dapat langsung dicetak atau diunduh.

### 2. Modul Donasi Logistik Barang (In-Kind Donation)
- Pengajuan donasi logistik (Pangan/Sembako, Pakaian Layak, Buku/Peralatan Belajar, Medis).
- Input estimasi bobot paket (Kg) dan deskripsi kondisi barang.
- Fleksibilitas metode drop-off: *Antar Mandiri ke Gudang Cabang (Bawen/Ungaran)* atau *Layanan Jemput Donasi Relawan*.
- Pembuatan kode resi barang otomatis (contoh: `AWP-BRG-2026-9812`).

### 3. Mesin Pelacakan Bantuan Sosial (Live Aid Tracking)
- Pelacakan terbuka bagi publik dan donatur menggunakan kode resi unik.
- Visualisasi riwayat tahapan penyaluran (4 Milestone):
  1. *Donasi Diterima & Terverifikasi di Gudang Induk*
  2. *Sortir & Pengecekan Kualitas Mutu Logistik*
  3. *Pengemasan & Dalam Perjalanan Armada Relawan*
  4. *Telah Diserahkan kepada Penerima Manfaat* (disertai foto dokumentasi & nama penerima)

### 4. Portal Transparansi & Akuntabilitas Terbuka
- Visualisasi grafik interaktif (Chart.js) untuk persentase alokasi penyaluran dana donasi.
- Tabel *Live Handover Ledger* riwayat serah terima logistik dan dana ke komunitas.
- Fitur simulasi unduh laporan pertanggungjawaban publik (PDF).

### 5. Halaman Tentang Kami
Profil yayasan, pendiri, visi & misi, nilai, filosofi logo, struktur organisasi, legalitas, program unggulan, dokumentasi kegiatan, dan kontak. Teks kontak/rekening pada halaman ini ikut berubah saat diubah dari portal admin.

### 6. Portal Admin (Backoffice)
Buka menu **Admin** → situs menampilkan layar *Setup* (pertama kali, memakai token yang dicetak di console server) lalu layar *Login*. Seluruh data & login ditangani backend (`server/`).

| Modul | Fungsi |
| :--- | :--- |
| **Dasbor** | Saldo kas, pemasukan/pengeluaran bulan ini, grafik arus kas 6 bulan, pengeluaran per kategori, daftar "perlu tindakan", aktivitas terbaru |
| **Donasi** | Donasi dana (verifikasi / tolak, input manual tunai & transfer, kuitansi cetak, filter & CSV) dan donasi barang |
| **Donatur** | Rekap donatur otomatis dari transaksi, ekspor CSV |
| **Keuangan** | Buku kas, alur persetujuan pengeluaran, pembatalan (void) dengan alasan, anggaran per kategori, ekspor CSV |
| **Pelacakan Donasi** | Buat resi, naikkan tahap + catatan petugas, PIC & tujuan distribusi; langsung tampil di halaman publik "Lacak Bantuan" |
| **Penyaluran & Penerima** | Data penerima manfaat, riwayat penyaluran, opsi mencatat pengeluaran ke buku kas |
| **Program / Kampanye** | Tambah/ubah/arsipkan kampanye yang tampil di situs publik |
| **Pelaporan** | Laporan arus kas, donasi dana, penyaluran, donasi barang, rekap per program; periode bebas; cetak/PDF & CSV |
| **Kelola Website** | Teks hero, kontak, rekening, alamat, bilah pengumuman, dan "Kabar Terbaru" tanpa menyentuh kode |
| **Staf & Akses** | Tambah staf (kata sandi sementara), ubah peran, nonaktifkan, reset sandi, buka kunci |
| **Log Audit** | Jejak login, perubahan data & akses, ekspor CSV |
| **Sistem & Cadangan** | Ekspor data JSON (tanpa hash kata sandi) dan panduan cadangan database |

**Peran (RBAC):** Super Admin (akses penuh), Bendahara (donasi, donatur, keuangan, laporan), Logistik (pelacakan, penyaluran), Konten (program, website, laporan), Staf (pelacakan, penyaluran, ajukan pengeluaran).

**Keamanan yang diterapkan:** tidak ada akun/kata sandi bawaan (akun Super Admin dibuat di layar Setup); kata sandi di-hash scrypt (salt per pengguna) dengan kebijakan ≥10 karakter + huruf besar/kecil/angka/simbol; kunci 5 menit setelah 5 kali gagal login (termasuk username yang tidak ada); sesi (cookie HttpOnly, token acak yang hanya disimpan sebagai hash di server) berakhir setelah 15 menit tidak aktif atau 8 jam; kata sandi sementara wajib diganti saat login pertama; semua aksi sensitif dicek hak aksesnya dan dicatat di log audit; seluruh data pengguna di-escape sebelum ditampilkan; ekspor CSV memakai penangkal *formula injection*.

> ℹ️ **Hak akses ditegakkan di server.** Pengecekan izin di antarmuka hanya untuk kenyamanan; setiap permintaan API diperiksa ulang oleh backend. Batasan yang masih ada (tidak ada payment gateway sungguhan, CSP longgar karena Tailwind CDN, rate limiter di memori, belum ada MFA/reset sandi lewat email, wajib HTTPS di produksi) dijelaskan di [docs/BACKEND.md](docs/BACKEND.md#batasan-yang-perlu-diketahui).

### 7. Backend API (server/)
Backend Node.js + SQLite (tanpa dependensi npm) yang menegakkan login, hak akses, aturan keuangan, dan log audit di sisi server. Frontend (situs publik + portal admin) sudah memakai API ini (`js/api.js`); status: **API + 43 test otomatis, frontend terhubung**.

```bash
cd server
npm start          # token setup Super Admin dicetak di console
npm test
```
Rancangan, referensi API, model keamanan, batasan, dan rencana migrasi frontend: [docs/BACKEND.md](docs/BACKEND.md).

---

## 🛠️ Arsitektur & Teknologi

- **Frontend Core:** Single Page Application (SPA) arsitektur berbasis Modern Semantic HTML5, CSS3, dan Vanilla JavaScript (ES6+ Module Standard).
- **Styling & UI:** Tailwind CSS (utility-first framework) dipadukan dengan Google Fonts (*Plus Jakarta Sans* & *Inter*) serta *custom glassmorphism*.
- **Iconography:** Lucide Icons.
- **Data Visualization:** Chart.js.
- **Interactive Feedback:** Canvas Confetti.
- **Versi Kompatibilitas:** Mendukung seluruh browser modern (Chrome, Edge, Firefox, Safari, Opera) dengan tata letak responsif penuh (*Mobile*, *Tablet*, *Desktop*).

---

## 💻 Panduan Menjalankan Secara Lokal

Repositori ini telah dikonfigurasi agar dapat langsung dijalankan tanpa dependensi *build tool* yang rumit:

1. **Clone repositori:**
   ```bash
   git clone https://github.com/Syaahnhl/awan-putih.git
   cd awan-putih
   ```

2. **Jalankan backend (Node.js ≥ 22.13, tanpa `npm install`):**
   ```bash
   cd server
   npm run seed:demo   # opsional: program & penerima contoh
   npm start           # server juga menyajikan situs; token setup dicetak di console
   ```

3. **Buka di browser:**
   Akses `http://localhost:3000`, lalu menu **Admin** untuk membuat akun Super Admin pertama (isi token setup dari console).

   > Situs **harus dibuka dari alamat server** (satu origin) — membukanya dari file/`python -m http.server` tidak akan memuat data karena API tidak tersedia. Untuk demo tanpa payment gateway, jalankan dengan `ALLOW_SIMULATED_PAYMENT=true` (tombol bayar langsung melunasi donasi); tanpa itu donasi publik berstatus *Menunggu* sampai diverifikasi admin.

---

## 📋 Struktur Direktori

```
awan-putih/
│
├── index.html              # Berkas utama aplikasi web (SPA lengkap)
├── README.md               # Dokumentasi proyek & daftar kolaborator tim
├── .gitignore              # Konfigurasi pengabaian berkas git
│
├── css/
│   └── style.css           # Styling kustom, animasi smooth, glassmorphism
│
├── js/
│   ├── app.js              # Situs publik: kampanye, checkout donasi, pelacakan
│   ├── api.js              # Klien API (fetch, penanganan 401/403)
│   ├── admin-core.js       # Kerangka portal admin, dasbor, donasi, donatur, keuangan
│   ├── admin-modules.js    # Pelacakan, penyaluran, program, laporan, website, staf, audit, sistem
│   └── site.js             # Menerapkan pengaturan situs (dari API) ke halaman publik
│
├── server/                 # Backend Node.js + SQLite (API, auth, RBAC, audit, test)
├── docs/BACKEND.md         # Rancangan & referensi API
│
└── assets/                 # Direktori aset gambar, logo, dan dokumen pendukung
```

---

## 📄 Lisensi

Proyek ini dilisensikan di bawah lisensi MIT — silakan merujuk ke berkas [LICENSE](LICENSE) untuk rincian selengkapnya.
