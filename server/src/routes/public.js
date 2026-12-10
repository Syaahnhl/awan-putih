'use strict';
const { HttpError } = require('../http');
const { tx } = require('../db');
const v = require('../validate');
const S = require('../services');

const campaignDto = (c) => ({ id: c.id, title: c.title, category: c.category, image: c.image, target: c.target, collected: c.collected, donorsCount: c.donors_count, daysLeft: c.days_left, description: c.description });

module.exports = (app) => {
  const { db, cfg, router, limiter } = app;

  // Daftar nilai yang valid — satu sumber kebenaran untuk frontend (form admin & publik).
  router.add('GET', '/meta', () => ({
    ledgerIn: S.LEDGER_IN, ledgerOut: S.LEDGER_OUT, campaignCategories: S.CAMPAIGN_CATEGORIES, publicMethods: S.PUBLIC_METHODS, adminMethods: S.ADMIN_METHODS,
    beneficiaryGroups: S.BENEFICIARY_GROUPS, postTags: S.POST_TAGS, inkindCategories: S.INKIND_CATEGORIES, delivery: S.DELIVERY,
    roles: Object.fromEntries(Object.entries(require('../rbac').ROLES).map(([k, r]) => [k, r.label])),
  }));

  router.add('GET', '/public/campaigns', () => ({ campaigns: db.prepare('SELECT * FROM campaigns WHERE active = 1 ORDER BY id').all().map(campaignDto) }));

  router.add('GET', '/public/stats', () => ({
    totalDana: db.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE type = 'in' AND status = 'Disetujui'").get().n,
    totalDonatur: db.prepare("SELECT COUNT(*) AS n FROM donations WHERE status = 'Berhasil'").get().n,
    totalPaketBarang: db.prepare('SELECT COUNT(*) AS n FROM trackings').get().n,
  }));

  router.add('GET', '/public/settings', () => {
    const all = S.getSettings(db);
    const out = {};
    for (const k of S.PUBLIC_SETTING_KEYS) out[k] = all[k];
    return { settings: out };
  });

  router.add('GET', '/public/posts', () => ({ posts: db.prepare('SELECT id, ts, title, tag, body FROM posts WHERE published = 1 ORDER BY ts DESC LIMIT 20').all() }));

  // Transparansi: hanya agregat dari entri kas yang DISETUJUI
  router.add('GET', '/public/transparency', () => {
    const out = db.prepare("SELECT category, SUM(amount) AS total FROM ledger WHERE type = 'out' AND status = 'Disetujui' GROUP BY category ORDER BY total DESC").all();
    const totalIn = db.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE type = 'in' AND status = 'Disetujui'").get().n;
    const totalOut = out.reduce((s, r) => s + r.total, 0);
    return { totalIn, totalOut, expenseByCategory: out };
  });

  // Pelacakan publik: token acak 8 karakter + rate limit; nama donatur disamarkan, tanpa nomor telepon.
  router.add('GET', '/public/tracking/:token', (ctx) => {
    limiter.hit('track:' + ctx.ip, 30, 60_000);
    const t = db.prepare('SELECT * FROM trackings WHERE token = ?').get(String(ctx.params.token).toUpperCase().slice(0, 40));
    if (!t) throw new HttpError(404, 'Kode resi tidak ditemukan.');
    return { tracking: S.trackingDto(db, t) };
  });

  // ----- donasi dana -----
  router.add('POST', '/public/donations', (ctx) => {
    limiter.hit('donate:' + ctx.ip, 10, 10 * 60_000);
    const b = v.obj(ctx.body);
    const anonymous = v.bool(b.anonymous);
    const name = anonymous ? 'Hamba Allah' : v.str(b.name, 'Nama', { max: 80 });
    const contact = v.str(b.contact, 'Kontak', { max: 80, optional: true });
    const amount = v.int(b.amount, 'Nominal', { min: 10_000, max: 1_000_000_000 });
    const method = v.oneOf(b.method, 'Metode pembayaran', S.PUBLIC_METHODS);
    const campaignId = v.int(b.campaignId, 'Program', { min: 1, max: 1e9, optional: true });
    const id = S.createDonation(db, { name, contact: anonymous ? '' : contact, campaignId, amount, method, createdBy: 'publik' });
    ctx.status = 201;
    // Produksi: di sini membuat transaksi di payment gateway dan mengembalikan instruksi/URL bayar.
    return { donation: { id, status: 'Menunggu', amount, method } };
  });

  router.add('GET', '/public/donations/:id', (ctx) => {
    limiter.hit('donget:' + ctx.ip, 30, 60_000);
    const d = db.prepare('SELECT * FROM donations WHERE id = ?').get(String(ctx.params.id).toUpperCase().slice(0, 40));
    if (!d) throw new HttpError(404, 'Donasi tidak ditemukan.');
    return { donation: { id: d.id, name: S.maskName(d.name), campaign: d.campaign_title, amount: d.amount, method: d.method, status: d.status, ts: d.ts } };
  });

  // HANYA demo: menggantikan webhook payment gateway. Dimatikan secara default.
  router.add('POST', '/public/donations/:id/simulate-payment', (ctx) => {
    if (!cfg.allowSimulatedPayment) throw new HttpError(404, 'Endpoint tidak ditemukan.');
    limiter.hit('sim:' + ctx.ip, 20, 10 * 60_000);
    const id = String(ctx.params.id).toUpperCase().slice(0, 40);
    tx(db, () => S.settleDonation(db, id, 'simulasi'));
    app.audit('simulasi', 'donasi.simulasi_bayar', id, ctx.ip);
    return { ok: true, status: 'Berhasil' };
  });

  // ----- donasi barang -----
  router.add('POST', '/public/inkind', (ctx) => {
    limiter.hit('inkind:' + ctx.ip, 10, 10 * 60_000);
    const b = v.obj(ctx.body);
    const token = tx(db, () =>
      S.createTracking(db, {
        donorName: v.str(b.name, 'Nama', { max: 80 }),
        phone: v.str(b.phone, 'Nomor telepon', { max: 40, optional: true }),
        category: v.oneOf(b.category, 'Kategori barang', S.INKIND_CATEGORIES),
        quantity: v.str(b.quantity, 'Jumlah / volume', { max: 80 }),
        origin: v.oneOf(b.delivery, 'Metode penyerahan', S.DELIVERY),
        notes: v.str(b.notes, 'Catatan', { max: 300, optional: true }),
      }),
    );
    ctx.status = 201;
    return { token };
  });
};
