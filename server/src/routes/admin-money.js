'use strict';
const { HttpError } = require('../http');
const { tx } = require('../db');
const { can } = require('../rbac');
const v = require('../validate');
const S = require('../services');

const WIB = 7 * 3600_000;
/** 'YYYY-MM-DD' -> epoch ms pukul 10:00 WIB (mengikuti kebiasaan frontend). */
function parseDay(str, name) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''));
  if (!m) throw new HttpError(400, `${name} harus berformat YYYY-MM-DD.`);
  const ts = Date.UTC(+m[1], +m[2] - 1, +m[3], 3, 0, 0);
  if (Number.isNaN(ts) || new Date(ts).getUTCDate() !== +m[3]) throw new HttpError(400, `${name} tidak valid.`);
  return ts;
}
/** Awal bulan (WIB) sebagai epoch ms UTC, `back` bulan ke belakang. */
function monthStart(now, back = 0) {
  const d = new Date(now + WIB);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1) - WIB;
}

const donationDto = (d) => ({ id: d.id, name: d.name, contact: d.contact, campaignId: d.campaign_id, campaign: d.campaign_title, amount: d.amount, method: d.method, status: d.status, reason: d.reason, ts: d.ts, createdBy: d.created_by, verifiedBy: d.verified_by });
const ledgerDto = (l) => ({ id: l.id, ts: l.ts, type: l.type, category: l.category, program: l.program, desc: l.description, amount: l.amount, ref: l.ref, by: l.created_by, approvedBy: l.approved_by, status: l.status, reason: l.reason });

module.exports = (app) => {
  const { db, router } = app;
  const sumLedger = (type, from = 0, to = 8.64e15) => db.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE type = ? AND status = 'Disetujui' AND ts >= ? AND ts < ?").get(type, from, to).n;

  // ================= dasbor =================
  router.add('GET', '/admin/dashboard', { perm: 'dash' }, (ctx) => {
    const role = ctx.user.role;
    const now = Date.now();
    const out = {};
    if (can(role, 'keuangan.view')) {
      const m0 = monthStart(now);
      const cash = [];
      for (let i = 5; i >= 0; i--) {
        const a = monthStart(now, i);
        const b = i === 0 ? now + 1 : monthStart(now, i - 1);
        cash.push({ monthStart: a, in: sumLedger('in', a, b), out: sumLedger('out', a, b) });
      }
      Object.assign(out, {
        balance: sumLedger('in') - sumLedger('out'),
        monthIn: sumLedger('in', m0),
        monthOut: sumLedger('out', m0),
        cashflow: cash,
        expenseByCategory: db.prepare("SELECT category, SUM(amount) AS total FROM ledger WHERE type = 'out' AND status = 'Disetujui' GROUP BY category ORDER BY total DESC").all(),
        pendingLedger: db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE status = 'Menunggu'").get().n,
      });
    }
    if (can(role, 'donasi.view')) {
      out.pendingDonations = db.prepare("SELECT COUNT(*) AS n FROM donations WHERE status = 'Menunggu'").get().n;
      out.totalDonors = db.prepare("SELECT COUNT(*) AS n FROM donations WHERE status = 'Berhasil'").get().n;
    }
    if (can(role, 'tracking.manage')) out.openTrackings = db.prepare('SELECT COUNT(*) AS n FROM trackings WHERE current_step < 4').get().n;
    out.activeCampaigns = db.prepare('SELECT COUNT(*) AS n FROM campaigns WHERE active = 1').get().n;
    return out;
  });

  // ================= donasi =================
  router.add('GET', '/admin/donations', { perm: 'donasi.view' }, (ctx) => {
    const q = ctx.query;
    const where = [];
    const args = [];
    if (q.status) { where.push('status = ?'); args.push(v.oneOf(q.status, 'status', ['Menunggu', 'Berhasil', 'Ditolak'])); }
    if (q.q) { where.push('(name LIKE ? OR id LIKE ?)'); const like = `%${String(q.q).slice(0, 50).replace(/[%_]/g, '')}%`; args.push(like, like); }
    const limit = v.int(q.limit, 'limit', { min: 1, max: 1000, def: 200 });
    const rows = db.prepare(`SELECT * FROM donations ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ts DESC LIMIT ?`).all(...args, limit);
    return { donations: rows.map(donationDto) };
  });

  router.add('POST', '/admin/donations', { perm: 'donasi.manage' }, (ctx) => {
    const b = v.obj(ctx.body);
    const status = v.oneOf(b.status ?? 'Berhasil', 'Status', ['Berhasil', 'Menunggu']);
    const id = tx(db, () => {
      const id = S.createDonation(db, {
        name: v.str(b.name, 'Nama', { max: 80 }),
        contact: v.str(b.contact, 'Kontak', { max: 80, optional: true }),
        campaignId: v.int(b.campaignId, 'Program', { min: 1, max: 1e9, optional: true }),
        amount: v.int(b.amount, 'Nominal', { min: 1000, max: 10_000_000_000 }),
        method: v.oneOf(b.method, 'Metode', S.ADMIN_METHODS),
        createdBy: ctx.user.username,
      });
      if (status === 'Berhasil') S.settleDonation(db, id, ctx.user.username);
      return id;
    });
    app.audit(ctx.user.username, 'donasi.catat', `${id} ${status}`, ctx.ip);
    ctx.status = 201;
    return { id };
  });

  router.add('POST', '/admin/donations/:id/verify', { perm: 'donasi.manage' }, (ctx) => {
    tx(db, () => S.settleDonation(db, ctx.params.id, ctx.user.username));
    app.audit(ctx.user.username, 'donasi.verifikasi', ctx.params.id, ctx.ip);
    return { ok: true };
  });

  router.add('POST', '/admin/donations/:id/reject', { perm: 'donasi.manage' }, (ctx) => {
    const reason = v.str(v.obj(ctx.body).reason, 'Alasan', { max: 200 });
    const r = db.prepare("UPDATE donations SET status = 'Ditolak', reason = ?, verified_by = ? WHERE id = ? AND status = 'Menunggu'").run(reason, ctx.user.username, ctx.params.id);
    if (r.changes === 0) throw new HttpError(409, 'Donasi tidak ditemukan atau bukan berstatus Menunggu.');
    app.audit(ctx.user.username, 'donasi.tolak', `${ctx.params.id} ${reason}`, ctx.ip);
    return { ok: true };
  });

  router.add('GET', '/admin/donors', { perm: 'donatur.view' }, () => ({
    donors: db
      .prepare("SELECT name, contact, COUNT(*) AS count, SUM(amount) AS total, MAX(ts) AS lastTs FROM donations WHERE status = 'Berhasil' AND name != 'Hamba Allah' GROUP BY lower(name), contact ORDER BY total DESC LIMIT 1000")
      .all(),
  }));

  // ================= buku kas =================
  router.add('GET', '/admin/ledger', { perm: 'keuangan.view' }, (ctx) => {
    const q = ctx.query;
    const where = [];
    const args = [];
    if (q.type) { where.push('type = ?'); args.push(v.oneOf(q.type, 'type', ['in', 'out'])); }
    if (q.status) { where.push('status = ?'); args.push(v.oneOf(q.status, 'status', ['Menunggu', 'Disetujui', 'Ditolak', 'Dibatalkan'])); }
    if (q.from) { where.push('ts >= ?'); args.push(parseDay(q.from, 'from') - 10 * 3600_000); }
    if (q.to) { where.push('ts < ?'); args.push(parseDay(q.to, 'to') + 14 * 3600_000); }
    const limit = v.int(q.limit, 'limit', { min: 1, max: 2000, def: 500 });
    const rows = db.prepare(`SELECT * FROM ledger ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ts DESC, id DESC LIMIT ?`).all(...args, limit);
    // total seluruh buku kas (tidak terpengaruh filter/limit) untuk kartu ringkasan
    const totals = { in: sumLedger('in'), out: sumLedger('out'), pending: db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE status = 'Menunggu'").get().n };
    return { ledger: rows.map(ledgerDto), totals: { ...totals, balance: totals.in - totals.out } };
  });

  router.add('POST', '/admin/ledger', { auth: true }, (ctx) => {
    const role = ctx.user.role;
    if (!can(role, 'keuangan.manage') && !can(role, 'keuangan.submit')) throw new HttpError(403, 'Anda tidak memiliki hak akses untuk aksi ini.');
    const b = v.obj(ctx.body);
    const type = v.oneOf(b.type, 'Jenis', ['in', 'out']);
    if (type === 'in' && !can(role, 'keuangan.manage')) throw new HttpError(403, 'Hanya pengelola keuangan yang boleh mencatat pemasukan.');
    const category = v.oneOf(b.category, 'Kategori', type === 'in' ? S.LEDGER_IN : S.LEDGER_OUT);
    const ts = parseDay(b.date, 'Tanggal');
    if (ts > Date.now() + 36 * 3600_000) throw new HttpError(400, 'Tanggal tidak boleh di masa depan.');
    const autoApprove = can(role, 'keuangan.approve');
    const id = S.insertLedger(db, {
      ts, type, category, program: v.str(b.program, 'Program', { max: 120, optional: true }) || category, description: v.str(b.desc, 'Keterangan', { max: 200 }),
      amount: v.int(b.amount, 'Nominal', { min: 1, max: 10_000_000_000 }), ref: v.str(b.ref, 'Referensi', { max: 60, optional: true }) || '-', created_by: ctx.user.username,
      approved_by: autoApprove ? ctx.user.username : null, status: autoApprove ? 'Disetujui' : 'Menunggu',
    });
    app.audit(ctx.user.username, 'kas.catat', `${id} ${type} ${category} ${b.amount} ${autoApprove ? 'Disetujui' : 'Menunggu'}`, ctx.ip);
    ctx.status = 201;
    return { id, status: autoApprove ? 'Disetujui' : 'Menunggu' };
  });

  // State machine: Menunggu -> Disetujui | Ditolak ; Disetujui -> Dibatalkan. Selain itu 409.
  router.add('POST', '/admin/ledger/:id/approve', { perm: 'keuangan.approve' }, (ctx) => {
    const l = db.prepare('SELECT * FROM ledger WHERE id = ?').get(ctx.params.id);
    if (!l) throw new HttpError(404, 'Entri tidak ditemukan.');
    if (l.status !== 'Menunggu') throw new HttpError(409, `Entri berstatus ${l.status}.`);
    if (l.created_by === ctx.user.username && ctx.user.role !== 'superadmin') throw new HttpError(403, 'Anda tidak dapat menyetujui entri buatan sendiri.');
    db.prepare("UPDATE ledger SET status = 'Disetujui', approved_by = ? WHERE id = ? AND status = 'Menunggu'").run(ctx.user.username, l.id);
    app.audit(ctx.user.username, 'kas.setujui', `${l.id} ${l.amount}`, ctx.ip);
    return { ok: true };
  });

  router.add('POST', '/admin/ledger/:id/reject', { perm: 'keuangan.approve' }, (ctx) => {
    const reason = v.str(v.obj(ctx.body).reason, 'Alasan', { max: 200 });
    const r = db.prepare("UPDATE ledger SET status = 'Ditolak', reason = ?, approved_by = ? WHERE id = ? AND status = 'Menunggu'").run(reason, ctx.user.username, ctx.params.id);
    if (r.changes === 0) throw new HttpError(409, 'Entri tidak ditemukan atau bukan berstatus Menunggu.');
    app.audit(ctx.user.username, 'kas.ditolak', `${ctx.params.id} ${reason}`, ctx.ip);
    return { ok: true };
  });

  router.add('POST', '/admin/ledger/:id/void', { perm: 'keuangan.manage' }, (ctx) => {
    const reason = v.str(v.obj(ctx.body).reason, 'Alasan', { max: 200 });
    if (db.prepare('SELECT 1 FROM donations WHERE ledger_id = ?').get(ctx.params.id)) throw new HttpError(409, 'Entri ini berasal dari donasi dan tidak dapat dibatalkan langsung.');
    const r = db.prepare("UPDATE ledger SET status = 'Dibatalkan', reason = ? WHERE id = ? AND status = 'Disetujui'").run(reason, ctx.params.id);
    if (r.changes === 0) throw new HttpError(409, 'Entri tidak ditemukan atau bukan berstatus Disetujui.');
    app.audit(ctx.user.username, 'kas.dibatalkan', `${ctx.params.id} ${reason}`, ctx.ip);
    return { ok: true };
  });

  // ================= anggaran =================
  router.add('GET', '/admin/budgets', { perm: 'keuangan.view' }, () => {
    const budgets = Object.fromEntries(db.prepare('SELECT category, amount FROM budgets').all().map((r) => [r.category, r.amount]));
    const spent = Object.fromEntries(db.prepare("SELECT category, SUM(amount) AS n FROM ledger WHERE type = 'out' AND status = 'Disetujui' GROUP BY category").all().map((r) => [r.category, r.n]));
    return { budgets: S.LEDGER_OUT.map((c) => ({ category: c, budget: budgets[c] || 0, spent: spent[c] || 0 })) };
  });

  router.add('PUT', '/admin/budgets/:category', { perm: 'keuangan.manage' }, (ctx) => {
    const category = v.oneOf(ctx.params.category, 'Kategori', S.LEDGER_OUT);
    const amount = v.int(v.obj(ctx.body).amount, 'Anggaran', { min: 0 });
    db.prepare('INSERT INTO budgets (category, amount) VALUES (?, ?) ON CONFLICT(category) DO UPDATE SET amount = excluded.amount').run(category, amount);
    app.audit(ctx.user.username, 'anggaran.ubah', `${category} ${amount}`, ctx.ip);
    return { ok: true };
  });

  // ================= laporan =================
  const REPORTS = {
    keuangan: 'Laporan Keuangan (Arus Kas)', donasi: 'Laporan Donasi Dana', penyaluran: 'Laporan Penyaluran Bantuan',
    barang: 'Laporan Donasi Barang & Pelacakan', program: 'Rekap per Program',
  };
  router.add('GET', '/admin/reports/:type', { perm: 'laporan.view' }, (ctx) => {
    const type = v.oneOf(ctx.params.type, 'Jenis laporan', Object.keys(REPORTS));
    const from = ctx.query.from ? parseDay(ctx.query.from, 'from') - 10 * 3600_000 : 0;
    const to = ctx.query.to ? parseDay(ctx.query.to, 'to') + 14 * 3600_000 : Date.now() + 1;
    if (to <= from) throw new HttpError(400, 'Rentang tanggal tidak valid.');
    const sum = (rows, f) => rows.reduce((s, r) => s + f(r), 0);
    const R = { type, title: REPORTS[type], from, to, summary: [], columns: [], rows: [] };
    const col = (key, label, t = 'text') => ({ key, label, type: t });

    if (type === 'keuangan') {
      const e = db.prepare("SELECT * FROM ledger WHERE status = 'Disetujui' AND ts >= ? AND ts < ? ORDER BY ts, id").all(from, to);
      const inn = sum(e.filter((l) => l.type === 'in'), (l) => l.amount);
      const out = sum(e.filter((l) => l.type === 'out'), (l) => l.amount);
      R.summary = [{ label: 'Total pemasukan', value: inn, type: 'money' }, { label: 'Total pengeluaran', value: out, type: 'money' }, { label: 'Surplus / (defisit)', value: inn - out, type: 'money' }, { label: 'Saldo kas akhir periode', value: sumLedger('in', 0, to) - sumLedger('out', 0, to), type: 'money' }];
      R.columns = [col('ts', 'Tanggal', 'date'), col('jenis', 'Jenis'), col('category', 'Kategori'), col('desc', 'Keterangan'), col('ref', 'Ref'), col('in', 'Masuk', 'money'), col('out', 'Keluar', 'money')];
      R.rows = e.map((l) => [l.ts, l.type === 'in' ? 'Masuk' : 'Keluar', l.category, l.description, l.ref, l.type === 'in' ? l.amount : 0, l.type === 'out' ? l.amount : 0]);
    } else if (type === 'donasi') {
      const t = db.prepare("SELECT * FROM donations WHERE status = 'Berhasil' AND ts >= ? AND ts < ? ORDER BY ts").all(from, to);
      const tot = sum(t, (x) => x.amount);
      R.summary = [{ label: 'Jumlah transaksi', value: t.length }, { label: 'Total donasi', value: tot, type: 'money' }, { label: 'Rata-rata per donasi', value: t.length ? Math.round(tot / t.length) : 0, type: 'money' }];
      R.columns = [col('id', 'ID'), col('ts', 'Tanggal', 'date'), col('name', 'Donatur'), col('campaign', 'Program'), col('method', 'Metode'), col('amount', 'Nominal', 'money')];
      R.rows = t.map((x) => [x.id, x.ts, x.name, x.campaign_title, x.method, x.amount]);
    } else if (type === 'penyaluran') {
      const p = db.prepare('SELECT * FROM disbursements WHERE ts >= ? AND ts < ? ORDER BY ts').all(from, to);
      const byCat = db.prepare("SELECT category, SUM(amount) AS n FROM ledger WHERE type = 'out' AND status = 'Disetujui' AND ts >= ? AND ts < ? GROUP BY category").all(from, to);
      R.summary = [{ label: 'Jumlah penyaluran tercatat', value: p.length }, { label: 'Nilai penyaluran tercatat', value: sum(p, (x) => x.value), type: 'money' }, ...byCat.map((r) => ({ label: 'Pengeluaran: ' + r.category, value: r.n, type: 'money' }))];
      R.columns = [col('ts', 'Tanggal', 'date'), col('beneficiary', 'Penerima'), col('program', 'Program'), col('desc', 'Rincian'), col('value', 'Nilai', 'money')];
      R.rows = p.map((x) => [x.ts, x.beneficiary_name, x.program, x.description, x.value]);
    } else if (type === 'barang') {
      const t = db.prepare('SELECT * FROM trackings WHERE created_at >= ? AND created_at < ? ORDER BY created_at').all(from, to);
      R.summary = [{ label: 'Total resi', value: t.length }, { label: 'Selesai disalurkan', value: t.filter((x) => x.current_step >= 4).length }, { label: 'Masih diproses', value: t.filter((x) => x.current_step < 4).length }];
      R.columns = [col('token', 'Resi'), col('ts', 'Tanggal', 'date'), col('donor', 'Donatur'), col('category', 'Item'), col('quantity', 'Jumlah'), col('status', 'Status')];
      R.rows = t.map((x) => [x.token, x.created_at, x.donor_name, x.category, x.quantity, S.STATUS_LABEL[x.current_step]]);
    } else {
      const camps = db.prepare('SELECT * FROM campaigns ORDER BY id').all();
      const per = Object.fromEntries(db.prepare("SELECT campaign_id AS id, SUM(amount) AS n FROM donations WHERE status = 'Berhasil' AND ts >= ? AND ts < ? GROUP BY campaign_id").all(from, to).map((r) => [r.id, r.n]));
      R.summary = [{ label: 'Program aktif', value: camps.filter((c) => c.active).length }, { label: 'Donasi pada periode', value: sum(Object.values(per), (n) => n), type: 'money' }];
      R.columns = [col('title', 'Program'), col('category', 'Kategori'), col('period', 'Donasi periode ini', 'money'), col('collected', 'Total terkumpul', 'money'), col('target', 'Target', 'money'), col('pct', 'Capaian')];
      R.rows = camps.map((c) => [c.title, c.category, per[c.id] || 0, c.collected, c.target, Math.round((c.collected / c.target) * 100) + '%']);
    }
    app.audit(ctx.user.username, 'laporan.buat', type, ctx.ip);
    return R;
  });
};
