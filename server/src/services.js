'use strict';
const { randomCode } = require('./security');
const { HttpError } = require('./http');

const uid = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}${randomCode(4)}`;

const LEDGER_OUT = ['Bantuan Pangan & Sembako', 'Beasiswa & Pendidikan', 'Layanan Medis & Kesehatan', 'Infrastruktur Air Bersih', 'Operasional & Logistik', 'Honor & Transport Relawan', 'Lain-lain'];
const LEDGER_IN = ['Donasi Dana', 'Donasi Tunai / Langsung', 'Hibah / CSR', 'Lain-lain'];
const CAMPAIGN_CATEGORIES = ['Bencana', 'Pendidikan', 'Kesehatan', 'Infrastruktur'];
const PUBLIC_METHODS = ['QRIS', 'BCA VA', 'Mandiri VA', 'GoPay / ShopeePay', 'Transfer Bank'];
const ADMIN_METHODS = [...PUBLIC_METHODS, 'Tunai'];
const BENEFICIARY_GROUPS = ['Shelter & Panti Asuhan', 'Pendampingan Lansia', 'Beasiswa & Pendidikan', 'Pemberdayaan Ekonomi', 'Bantuan Sosial', 'Perawatan Khusus', 'Tanggap Darurat'];
const POST_TAGS = ['Kegiatan', 'Laporan', 'Pengumuman', 'Cerita'];
const INKIND_CATEGORIES = ['Sembako & Pangan Tahan Lama', 'Pakaian Layak Pakai', 'Perlengkapan Belajar & Buku', 'Perlengkapan Medis & Popok Lansia', 'Selimut & Kasur Lipat Darurat', 'Lainnya'];
const DELIVERY = ['Drop-off Gudang Utama (Ungaran)', 'Layanan Jemput Relawan'];

const STEPS = [
  ['Pengajuan Donasi Barang Didaftarkan', 'Pengajuan diterima. Menunggu konfirmasi kedatangan logistik.'],
  ['Pemeriksaan Fisik & Sortir di Gudang', 'Pengecekan kualitas, kebersihan, serta masa kedaluwarsa oleh staf logistik.'],
  ['Pengemasan & Penjadwalan Ekspedisi', 'Pemberian label paket dan pemuatan ke armada distribusi relawan.'],
  ['Penyerahan kepada Penerima Manfaat', 'Distribusi langsung ke warga dengan dokumentasi BAST.'],
];
const STATUS_LABEL = [null, 'Terdaftar - Menunggu Penyerahan Barang', 'Tahap Sortir & Pengecekan Mutu', 'Dalam Perjalanan Distribusi', 'Selesai Disalurkan ke Penerima'];

// ---------- settings ----------
const PUBLIC_SETTING_KEYS = ['heroLine1', 'heroLine2', 'heroLine3', 'heroIntro', 'whatsapp', 'instagram', 'address', 'bankName', 'bankNumber', 'bankHolder', 'announcementOn', 'announcementText'];

function getSettings(db) {
  const out = {};
  for (const r of db.prepare('SELECT key, value FROM settings').all()) out[r.key] = JSON.parse(r.value);
  return out;
}

function setSettings(db, patch) {
  const up = db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const [k, v] of Object.entries(patch)) up.run(k, JSON.stringify(v));
}

// ---------- ledger ----------
function insertLedger(db, e) {
  const row = { id: uid('KAS'), ref: '-', approved_by: null, reason: null, ...e };
  db.prepare('INSERT INTO ledger (id, ts, type, category, program, description, amount, ref, created_by, approved_by, status, reason) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(
    row.id, row.ts, row.type, row.category, row.program, row.description, row.amount, row.ref, row.created_by, row.approved_by, row.status, row.reason,
  );
  return row.id;
}

// ---------- donations ----------
/**
 * Menandai donasi berhasil: update status, masukkan ke buku kas (otomatis Disetujui), tambah total kampanye.
 * HARUS dipanggil di dalam tx() dan hanya untuk donasi berstatus 'Menunggu' (idempoten).
 */
function settleDonation(db, donationId, actor) {
  const d = db.prepare('SELECT * FROM donations WHERE id = ?').get(donationId);
  if (!d) throw new HttpError(404, 'Donasi tidak ditemukan.');
  if (d.status !== 'Menunggu') throw new HttpError(409, `Donasi berstatus ${d.status}; tidak dapat diproses ulang.`);
  const ledgerId = insertLedger(db, {
    ts: Date.now(), type: 'in', category: d.method === 'Tunai' ? 'Donasi Tunai / Langsung' : 'Donasi Dana', program: d.campaign_title,
    description: `Donasi ${d.id}`, amount: d.amount, ref: d.id, created_by: 'sistem', approved_by: actor, status: 'Disetujui',
  });
  db.prepare("UPDATE donations SET status = 'Berhasil', verified_by = ?, ledger_id = ? WHERE id = ?").run(actor, ledgerId, d.id);
  if (d.campaign_id) db.prepare('UPDATE campaigns SET collected = collected + ?, donors_count = donors_count + 1 WHERE id = ?').run(d.amount, d.campaign_id);
  return ledgerId;
}

function createDonation(db, { name, contact, campaignId, amount, method, createdBy }) {
  let title = 'Umum';
  if (campaignId) {
    const c = db.prepare('SELECT id, title, active FROM campaigns WHERE id = ?').get(campaignId);
    if (!c || !c.active) throw new HttpError(400, 'Program donasi tidak ditemukan atau sudah tidak aktif.');
    title = c.title;
  }
  const id = 'AWP-PAY-' + randomCode(8);
  db.prepare("INSERT INTO donations (id, name, contact, campaign_id, campaign_title, amount, method, status, ts, created_by) VALUES (?,?,?,?,?,?,?,'Menunggu',?,?)").run(
    id, name, contact, campaignId || null, title, amount, method, Date.now(), createdBy,
  );
  return id;
}

// ---------- tracking ----------
function createTracking(db, { donorName, phone, category, quantity, origin, destination, notes }) {
  let token;
  do token = 'AWP-BRG-' + randomCode(8);
  while (db.prepare('SELECT 1 FROM trackings WHERE token = ?').get(token));
  const now = Date.now();
  db.prepare('INSERT INTO trackings (token, donor_name, phone, category, quantity, origin, destination, notes, current_step, created_at) VALUES (?,?,?,?,?,?,?,?,1,?)').run(
    token, donorName, phone, category, quantity, origin, destination || 'Posko Penyaluran Bantuan Yayasan', notes || '', now,
  );
  const ins = db.prepare('INSERT INTO tracking_steps (token, step, title, description, done, ts) VALUES (?,?,?,?,?,?)');
  STEPS.forEach((s, i) => ins.run(token, i + 1, s[0], s[1], i === 0 ? 1 : 0, i === 0 ? now : null));
  return token;
}

function maskName(n) {
  const parts = String(n).trim().split(/\s+/);
  return parts.length === 1 ? parts[0] : parts[0] + ' ' + parts.slice(1).map((p) => p[0].toUpperCase() + '.').join(' ');
}

function trackingDto(db, t, { admin = false } = {}) {
  const steps = db.prepare('SELECT step, title, description, done, ts FROM tracking_steps WHERE token = ? ORDER BY step').all(t.token);
  const dto = {
    token: t.token,
    donorName: admin ? t.donor_name : maskName(t.donor_name),
    type: t.type,
    category: t.category,
    quantity: t.quantity,
    origin: t.origin,
    destination: t.destination,
    currentStep: t.current_step,
    statusLabel: STATUS_LABEL[t.current_step],
    timeline: steps.map((s) => ({ title: s.title, desc: s.description, done: !!s.done, ts: s.ts })),
  };
  if (admin) Object.assign(dto, { phone: t.phone, assignee: t.assignee, notes: t.notes, createdTs: t.created_at });
  return dto;
}

module.exports = {
  uid, LEDGER_OUT, LEDGER_IN, CAMPAIGN_CATEGORIES, PUBLIC_METHODS, ADMIN_METHODS, BENEFICIARY_GROUPS, POST_TAGS, INKIND_CATEGORIES, DELIVERY,
  STEPS, STATUS_LABEL, PUBLIC_SETTING_KEYS, getSettings, setSettings, insertLedger, settleDonation, createDonation, createTracking, trackingDto, maskName,
};
