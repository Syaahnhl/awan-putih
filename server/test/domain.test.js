'use strict';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, Client, setupAdmin, makeStaff } = require('./helpers');

const A = '/api/v1/admin';
const P = '/api/v1/public';
const today = () => new Date().toISOString().slice(0, 10);

describe('donasi, keuangan, pelacakan', () => {
  let app, admin, bendahara, staf, logistik, campId;
  before(async () => {
    app = await startApp();
    admin = await setupAdmin(app);
    bendahara = await makeStaff(app, admin, 'bendahara1', 'bendahara');
    staf = await makeStaff(app, admin, 'staf1', 'staf');
    logistik = await makeStaff(app, admin, 'logistik1', 'logistik');
    const r = await admin.post(`${A}/campaigns`, { title: 'Program Uji', category: 'Bencana', image: 'img/hug.jpg', target: 10_000_000, daysLeft: 20, description: 'Deskripsi uji' });
    assert.equal(r.status, 201);
    campId = r.json.id;
  });
  after(() => app.close());

  test('donasi publik berstatus Menunggu: belum masuk kas, total, atau kampanye', async () => {
    const pub = new Client(app.base);
    const r = await pub.post(`${P}/donations`, { name: 'Budi <b>Santoso</b>', contact: '0812', amount: 100000, method: 'QRIS', campaignId: campId });
    assert.equal(r.status, 201);
    assert.equal(r.json.donation.status, 'Menunggu');
    assert.equal((await pub.get(`${P}/stats`)).json.totalDana, 0);
    assert.equal((await pub.get(`${P}/campaigns`)).json.campaigns[0].collected, 0);
    assert.equal(app.db.prepare('SELECT COUNT(*) n FROM ledger').get().n, 0);
  });

  test('klien tidak bisa menentukan status/sukses sendiri; endpoint simulasi mati secara default', async () => {
    const pub = new Client(app.base);
    const r = await pub.post(`${P}/donations`, { name: 'Curang', amount: 50000, method: 'QRIS', status: 'Berhasil' });
    assert.equal(r.json.donation.status, 'Menunggu');
    assert.equal((await pub.post(`${P}/donations/${r.json.donation.id}/simulate-payment`)).status, 404);
  });

  test('validasi input publik: nominal, metode, kampanye', async () => {
    const pub = new Client(app.base);
    for (const bad of [{ amount: 5 }, { amount: -1000 }, { amount: 1.5e4 + 0.5 }, { amount: '100000abc' }, { method: 'Bitcoin' }, { campaignId: 9999 }, { name: 'x'.repeat(200) }]) {
      const r = await pub.post(`${P}/donations`, { name: 'Uji', amount: 50000, method: 'QRIS', ...bad });
      assert.equal(r.status, 400, JSON.stringify(bad));
    }
  });

  test('verifikasi: masuk kas + total kampanye, idempoten (tidak bisa dobel)', async () => {
    const id = (await admin.get(`${A}/donations?status=Menunggu`)).json.donations.find((d) => d.name.includes('Budi')).id;
    assert.equal((await staf.post(`${A}/donations/${id}/verify`)).status, 403, 'staf lapangan tidak boleh');
    assert.equal((await bendahara.post(`${A}/donations/${id}/verify`)).status, 200);
    assert.equal((await bendahara.post(`${A}/donations/${id}/verify`)).status, 409, 'verifikasi ulang');

    const camp = (await new Client(app.base).get(`${P}/campaigns`)).json.campaigns.find((c) => c.id === campId);
    assert.equal(camp.collected, 100000);
    assert.equal(camp.donorsCount, 1);
    assert.equal((await new Client(app.base).get(`${P}/stats`)).json.totalDana, 100000);
    assert.equal(app.db.prepare("SELECT COUNT(*) n FROM ledger WHERE ref = ? AND status = 'Disetujui'").get(id).n, 1);
  });

  test('tolak donasi butuh alasan dan hanya dari Menunggu', async () => {
    const created = await new Client(app.base).post(`${P}/donations`, { name: 'Tolak', amount: 20000, method: 'GoPay' });
    const id = created.json.donation.id;
    assert.equal((await bendahara.post(`${A}/donations/${id}/reject`, {})).status, 400);
    assert.equal((await bendahara.post(`${A}/donations/${id}/reject`, { reason: 'Tidak ada dana masuk' })).status, 200);
    assert.equal((await bendahara.post(`${A}/donations/${id}/verify`)).status, 409);
    assert.equal((await bendahara.post(`${A}/donations/${id}/reject`, { reason: 'lagi' })).status, 409);
  });

  test('catat donasi manual (tunai) langsung masuk kas', async () => {
    const r = await bendahara.post(`${A}/donations`, { name: 'Ibu Tunai', amount: 250000, method: 'Tunai', campaignId: campId, status: 'Berhasil' });
    assert.equal(r.status, 201);
    const l = app.db.prepare('SELECT * FROM ledger WHERE ref = ?').get(r.json.id);
    assert.equal(l.category, 'Donasi Tunai / Langsung');
    assert.equal(l.status, 'Disetujui');
  });

  test('buku kas: pembuat pengeluaran (staf) -> Menunggu; tidak boleh mencatat pemasukan', async () => {
    const out = await staf.post(`${A}/ledger`, { type: 'out', category: 'Operasional & Logistik', date: today(), amount: 75000, desc: 'Bensin' });
    assert.equal(out.status, 201);
    assert.equal(out.json.status, 'Menunggu');
    const inn = await staf.post(`${A}/ledger`, { type: 'in', category: 'Hibah / CSR', date: today(), amount: 1000000, desc: 'Hibah' });
    assert.equal(inn.status, 403);
    assert.equal((await staf.get(`${A}/ledger`)).status, 403, 'staf tak boleh membaca buku kas');
    assert.equal((await logistik.post(`${A}/ledger`, { type: 'out', category: 'Operasional & Logistik', date: today(), amount: 1, desc: 'x' })).status, 403);
  });

  test('validasi buku kas: kategori sesuai jenis, tanggal, nominal', async () => {
    const base = { type: 'out', category: 'Operasional & Logistik', date: today(), amount: 1000, desc: 'x' };
    for (const bad of [{ category: 'Donasi Dana' }, { date: '2999-01-01' }, { date: 'kemarin' }, { date: '2026-02-31' }, { amount: 0 }, { amount: 1.5 }, { desc: '' }, { type: 'transfer' }]) {
      assert.equal((await bendahara.post(`${A}/ledger`, { ...base, ...bad })).status, 400, JSON.stringify(bad));
    }
  });

  test('persetujuan: bendahara menyetujui entri staf; status tidak bisa dilompati', async () => {
    const e = (await staf.post(`${A}/ledger`, { type: 'out', category: 'Operasional & Logistik', date: today(), amount: 120000, desc: 'ATK' })).json;
    assert.equal((await staf.post(`${A}/ledger/${e.id}/approve`)).status, 403);
    assert.equal((await bendahara.post(`${A}/ledger/${e.id}/void`, { reason: 'x' })).status, 409, 'void hanya dari Disetujui');
    assert.equal((await bendahara.post(`${A}/ledger/${e.id}/approve`)).status, 200);
    assert.equal((await bendahara.post(`${A}/ledger/${e.id}/approve`)).status, 409, 'approve dua kali');
    assert.equal((await bendahara.post(`${A}/ledger/${e.id}/reject`, { reason: 'x' })).status, 409, 'reject setelah disetujui');
    assert.equal((await bendahara.post(`${A}/ledger/${e.id}/void`, {})).status, 400, 'void wajib alasan');
    assert.equal((await bendahara.post(`${A}/ledger/${e.id}/void`, { reason: 'Salah input' })).status, 200);
    assert.equal((await bendahara.post(`${A}/ledger/${e.id}/void`, { reason: 'lagi' })).status, 409);
    assert.equal(app.db.prepare('SELECT status, reason FROM ledger WHERE id = ?').get(e.id).status, 'Dibatalkan');
  });

  test('entri kas yang berasal dari donasi tidak bisa di-void langsung', async () => {
    const l = app.db.prepare("SELECT l.id FROM ledger l JOIN donations d ON d.ledger_id = l.id LIMIT 1").get();
    assert.equal((await bendahara.post(`${A}/ledger/${l.id}/void`, { reason: 'coba' })).status, 409);
  });

  test('entri yang dibatalkan/ditolak tidak dihitung di saldo & laporan', async () => {
    const rej = (await staf.post(`${A}/ledger`, { type: 'out', category: 'Operasional & Logistik', date: today(), amount: 999000, desc: 'Akan ditolak' })).json;
    await bendahara.post(`${A}/ledger/${rej.id}/reject`, { reason: 'Tidak sah' });
    const dash = (await bendahara.get(`${A}/dashboard`)).json;
    assert.equal(dash.balance, 100000 + 250000, 'hanya donasi disetujui; pengeluaran belum/tidak disetujui tidak dihitung');
    const rep = (await bendahara.get(`${A}/reports/keuangan`)).json;
    assert.equal(rep.summary[0].value, 350000);
    assert.equal(rep.summary[1].value, 0);
  });

  test('anggaran: validasi kategori & hak akses', async () => {
    assert.equal((await bendahara.put(`${A}/budgets/${encodeURIComponent('Operasional & Logistik')}`, { amount: 5_000_000 })).status, 200);
    assert.equal((await bendahara.put(`${A}/budgets/Fiktif`, { amount: 1 })).status, 400);
    assert.equal((await staf.put(`${A}/budgets/${encodeURIComponent('Operasional & Logistik')}`, { amount: 1 })).status, 403);
    const b = (await bendahara.get(`${A}/budgets`)).json.budgets.find((x) => x.category === 'Operasional & Logistik');
    assert.equal(b.budget, 5_000_000);
  });

  test('laporan: jenis tidak dikenal, rentang tidak valid, hak akses', async () => {
    assert.equal((await bendahara.get(`${A}/reports/rahasia`)).status, 400);
    assert.equal((await bendahara.get(`${A}/reports/donasi?from=2026-12-10&to=2026-01-01`)).status, 400);
    assert.equal((await logistik.get(`${A}/reports/donasi`)).status, 403);
    const r = (await bendahara.get(`${A}/reports/donasi?from=2020-01-01&to=2999-12-31`)).json;
    assert.equal(r.rows.length, 2);
    for (const t of ['penyaluran', 'barang', 'program']) assert.equal((await bendahara.get(`${A}/reports/${t}`)).status, 200);
  });

  test('penyaluran: catat + pengeluaran kas atomik, hak akses', async () => {
    const ben = (await logistik.post(`${A}/beneficiaries`, { name: 'Panti Uji', group: 'Shelter & Panti Asuhan', active: true })).json;
    assert.match(ben.id, /^PM-\d{3}$/);
    assert.equal((await bendahara.post(`${A}/beneficiaries`, { name: 'x', group: 'Bantuan Sosial' })).status, 403);
    assert.equal((await logistik.post(`${A}/disbursements`, { date: today(), beneficiaryId: ben.id, program: 'Bantuan Pangan & Sembako', desc: '10 paket', value: 500000, recordExpense: true })).status, 403, 'logistik tak berhak mencatat kas');
    assert.equal(app.db.prepare('SELECT COUNT(*) n FROM disbursements').get().n, 0, 'gagal => tidak ada baris setengah jadi');

    const ok = await staf.post(`${A}/disbursements`, { date: today(), beneficiaryId: ben.id, program: 'Bantuan Pangan & Sembako', desc: '10 paket', value: 500000, recordExpense: true });
    assert.equal(ok.status, 201);
    const row = app.db.prepare("SELECT l.status, l.amount FROM disbursements d JOIN ledger l ON l.id = d.ledger_id WHERE d.id = ?").get(ok.json.id);
    assert.deepEqual({ ...row }, { status: 'Menunggu', amount: 500000 });
    assert.equal((await staf.post(`${A}/disbursements`, { date: today(), beneficiaryId: 'PM-999', program: 'Bantuan Pangan & Sembako', desc: 'x' })).status, 400);
  });

  test('program: gambar hanya dari img/, arsip menyembunyikan dari publik', async () => {
    assert.equal((await admin.post(`${A}/campaigns`, { title: 'X', category: 'Bencana', image: 'javascript:alert(1)', target: 200000, daysLeft: 1, description: 'x' })).status, 400);
    assert.equal((await admin.post(`${A}/campaigns`, { title: 'X', category: 'Bencana', image: 'img/../../etc/passwd', target: 200000, daysLeft: 1, description: 'x' })).status, 400);
    app.limiter.reset(); // batas donasi per IP dipakai bersama oleh test lain
    assert.equal((await admin.post(`${A}/campaigns/${campId}/active`, { active: false })).status, 200);
    assert.equal((await new Client(app.base).get(`${P}/campaigns`)).json.campaigns.length, 0);
    const don = await new Client(app.base).post(`${P}/donations`, { name: 'Uji', amount: 50000, method: 'QRIS', campaignId: campId });
    assert.equal(don.status, 400, 'tidak bisa berdonasi ke program yang diarsipkan');
    await admin.post(`${A}/campaigns/${campId}/active`, { active: true });
  });

  test('pelacakan: publik membuat resi, nama disamarkan, telepon tersembunyi', async () => {
    const pub = new Client(app.base);
    const r = await pub.post(`${P}/inkind`, { name: 'Siti Rahayu Putri', phone: '0811223344', category: 'Sembako (Beras & Minyak)', quantity: '20 dus', delivery: 'Layanan Jemput Donasi Relawan' });
    assert.equal(r.status, 201);
    assert.match(r.json.token, /^AWP-BRG-[A-Z2-9]{8}$/);
    const t = (await pub.get(`${P}/tracking/${r.json.token.toLowerCase()}`)).json.tracking;
    assert.equal(t.donorName, 'Siti R. P.');
    assert.ok(!JSON.stringify(t).includes('0811223344'));
    assert.equal(t.currentStep, 1);
    assert.equal((await pub.get(`${P}/tracking/AWP-BRG-TIDAKADA`)).status, 404);
    assert.equal((await pub.post(`${P}/inkind`, { name: 'x', category: 'Senjata', quantity: '1', delivery: 'Layanan Jemput Donasi Relawan' })).status, 400);
  });

  test('pelacakan: logistik menaikkan tahap sampai selesai, lalu 409; publik melihat perubahan', async () => {
    const pub = new Client(app.base);
    const { token } = (await pub.post(`${P}/inkind`, { name: 'Andi', category: 'Pakaian Layak Pakai', quantity: '5 karung', delivery: 'Antar sendiri ke Drop Point Gudang' })).json;
    assert.equal((await bendahara.post(`${A}/trackings/${token}/advance`, {})).status, 403);
    for (let step = 2; step <= 4; step++) {
      const r = await logistik.post(`${A}/trackings/${token}/advance`, { note: `catatan ${step}` });
      assert.equal(r.status, 200);
      assert.equal(r.json.currentStep, step);
    }
    assert.equal((await logistik.post(`${A}/trackings/${token}/advance`, {})).status, 409);
    const t = (await pub.get(`${P}/tracking/${token}`)).json.tracking;
    assert.equal(t.currentStep, 4);
    assert.equal(t.timeline.filter((s) => s.done).length, 4);
    assert.match(t.timeline[1].desc, /catatan 2/);
    assert.equal((await logistik.patch(`${A}/trackings/${token}`, { destination: 'Posko A', assignee: 'Pak Budi' })).status, 200);
    assert.equal((await logistik.get(`${A}/trackings/${token}`)).json.tracking.assignee, 'Pak Budi');
  });

  test('pengaturan situs: validasi, publik hanya melihat kunci publik, audit rekening', async () => {
    const cur = (await admin.get(`${A}/settings`)).json.settings;
    assert.equal((await admin.put(`${A}/settings`, { ...cur, bankNumber: '12ab' })).status, 400);
    assert.equal((await admin.put(`${A}/settings`, { ...cur, whatsapp: 'abc' })).status, 400);
    assert.equal((await admin.put(`${A}/settings`, { ...cur, announcementOn: true, announcementText: '' })).status, 400);
    assert.equal((await new Client(app.base).put(`${A}/settings`, cur)).status, 401);
    assert.equal((await bendahara.put(`${A}/settings`, cur)).status, 403);
    assert.equal((await admin.put(`${A}/settings`, { ...cur, bankNumber: '123456789012', heroLine2: '<img src=x onerror=alert(1)>' })).status, 200);
    const pub = (await new Client(app.base).get(`${P}/settings`)).json.settings;
    assert.equal(pub.bankNumber, '123456789012');
    assert.deepEqual(Object.keys(pub).sort(), ['address', 'announcementOn', 'announcementText', 'bankHolder', 'bankName', 'bankNumber', 'heroIntro', 'heroLine1', 'heroLine2', 'heroLine3', 'instagram', 'whatsapp']);
    const a = app.db.prepare("SELECT detail FROM audit_log WHERE action = 'website.simpan' ORDER BY id DESC LIMIT 1").get();
    assert.match(a.detail, /032701566566564 → 123456789012/);
  });

  test('kabar: CRUD, hanya yang tayang tampil publik', async () => {
    const mk = await admin.post(`${A}/posts`, { title: 'Posko baru', tag: 'Kegiatan', body: 'Isi', published: true });
    assert.equal(mk.status, 201);
    await admin.post(`${A}/posts`, { title: 'Draf', tag: 'Cerita', body: 'rahasia', published: false });
    const pub = (await new Client(app.base).get(`${P}/posts`)).json.posts;
    assert.deepEqual(pub.map((p) => p.title), ['Posko baru']);
    assert.equal((await admin.post(`${A}/posts`, { title: 'x', tag: 'Hoaks', body: 'x' })).status, 400);
    assert.equal((await admin.del(`${A}/posts/${mk.json.id}`)).status, 204);
    assert.equal((await admin.del(`${A}/posts/${mk.json.id}`)).status, 404);
  });

  test('audit: hanya superadmin, append-only di level database', async () => {
    assert.equal((await bendahara.get(`${A}/audit`)).status, 403);
    const rows = (await admin.get(`${A}/audit?limit=500`)).json.audit;
    assert.ok(rows.some((r) => r.action === 'donasi.verifikasi'));
    assert.ok(rows.some((r) => r.action === 'akses.ditolak'), 'percobaan akses terlarang tercatat');
    assert.throws(() => app.db.prepare("UPDATE audit_log SET actor = 'palsu'").run(), /append-only/);
    assert.throws(() => app.db.prepare('DELETE FROM audit_log').run(), /append-only/);
  });

  test('cadangan: superadmin saja, tanpa hash kata sandi / sesi', async () => {
    assert.equal((await bendahara.get(`${A}/system/backup`)).status, 403);
    const r = await admin.get(`${A}/system/backup`);
    assert.equal(r.status, 200);
    assert.ok(!/pass_hash|scrypt\$|id_hash/.test(r.text));
    assert.ok(r.json.ledger.length > 0);
    assert.ok(r.json.users.every((u) => !('pass_hash' in u)));
  });

  test('donatur: agregasi hanya donasi berhasil', async () => {
    const d = (await bendahara.get(`${A}/donors`)).json.donors;
    assert.ok(d.find((x) => x.name.includes('Budi')));
    assert.ok(!d.find((x) => x.name === 'Tolak'));
    assert.equal((await logistik.get(`${A}/donors`)).status, 403);
  });
});
