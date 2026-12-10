'use strict';
/**
 * Mengisi data contoh (program, penerima manfaat, anggaran) agar situs tidak kosong saat demo.
 * Sengaja TIDAK membuat akun pengguna, donasi, atau saldo kas — angka keuangan palsu tidak boleh
 * bercampur dengan data nyata. Aman dijalankan ulang (tidak menimpa bila sudah ada program).
 *
 *   npm run seed:demo
 */
const { loadConfig } = require('./config');
const { openDb } = require('./db');

const CAMPAIGNS = [
  ['Tanggap Darurat Sembako & Pangan Jawa Tengah', 'Bencana', 'img/waste2.jpg', 50_000_000, 12, 'Distribusi beras, minyak goreng, dan makanan siap santap untuk warga terdampak bencana banjir rob dan longsor di wilayah pesisir dan dataran tinggi Jawa Tengah.'],
  ['Beasiswa Perlengkapan Belajar Anak Yatim Piatu', 'Pendidikan', 'img/orphan2.jpg', 75_000_000, 18, 'Penyediaan seragam, tas sekolah, buku tulis, serta bantuan SPP bulanan bagi 150 anak yatim dhuafa di Kabupaten Semarang dan sekitarnya.'],
  ['Layanan Medis Keliling & Paket Nutrisi Lansia Dhuafa', 'Kesehatan', 'img/hug.jpg', 30_000_000, 5, 'Pemeriksaan kesehatan gratis door-to-door, obat-obatan esensial, vitamin, dan paket susu nutrisi khusus lansia tidak mampu di pedesaan.'],
  ['Pembangunan Sumur Bor Air Bersih Warga Kekeringan', 'Infrastruktur', 'img/street1.jpg', 45_000_000, 3, 'Pengeboran sumber mata air tanah sedalam 65 meter dan tandon penampungan umum untuk mengatasi krisis kekeringan tahunan.'],
];
const BENEFICIARIES = [
  ['PM-001', 'Panti Asuhan Bina Siwi', 'Shelter & Panti Asuhan', 'Salatiga'],
  ['PM-002', 'Keluarga Bapak Slamet', 'Bantuan Sosial', 'Kab. Semarang'],
  ['PM-003', 'Posko Pengungsian Balai Desa', 'Tanggap Darurat', 'Sayung, Demak'],
];
const BUDGETS = { 'Bantuan Pangan & Sembako': 110_000_000, 'Beasiswa & Pendidikan': 65_000_000, 'Layanan Medis & Kesehatan': 40_000_000, 'Infrastruktur Air Bersih': 30_000_000, 'Operasional & Logistik': 20_000_000 };

const cfg = loadConfig();
const db = openDb(cfg.dbPath);
if (db.prepare('SELECT COUNT(*) AS n FROM campaigns').get().n > 0) {
  console.log('Sudah ada program; seed dilewati.');
  process.exit(0);
}
const now = Date.now();
const c = db.prepare('INSERT INTO campaigns (title, category, image, target, days_left, description, active, created_at) VALUES (?,?,?,?,?,?,1,?)');
for (const [t, cat, img, target, days, desc] of CAMPAIGNS) c.run(t, cat, img, target, days, desc, now);
const b = db.prepare("INSERT INTO beneficiaries (id, name, grp, address, notes, active) VALUES (?,?,?,?, 'Data contoh', 1)");
for (const [id, n, g, a] of BENEFICIARIES) b.run(id, n, g, a);
const bu = db.prepare('INSERT INTO budgets (category, amount) VALUES (?, ?)');
for (const [k, v] of Object.entries(BUDGETS)) bu.run(k, v);
console.log(`Seed selesai: ${CAMPAIGNS.length} program, ${BENEFICIARIES.length} penerima, ${Object.keys(BUDGETS).length} anggaran.`);
