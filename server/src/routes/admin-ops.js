'use strict';
const { HttpError } = require('../http');
const { tx } = require('../db');
const { can } = require('../rbac');
const v = require('../validate');
const S = require('../services');

const IMAGE_RE = /^img\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i;
const campaignDto = (c) => ({ id: c.id, title: c.title, category: c.category, image: c.image, target: c.target, collected: c.collected, donorsCount: c.donors_count, daysLeft: c.days_left, description: c.description, active: !!c.active });
const benDto = (b) => ({ id: b.id, name: b.name, group: b.grp, address: b.address, contact: b.contact, notes: b.notes, active: !!b.active });
const disDto = (d) => ({ id: d.id, ts: d.ts, beneficiaryId: d.beneficiary_id, beneficiary: d.beneficiary_name, program: d.program, desc: d.description, value: d.value, by: d.created_by, ledgerId: d.ledger_id });

module.exports = (app) => {
  const { db, router } = app;
  const sqlLike = (s) => `%${String(s).slice(0, 50).replace(/[%_]/g, '')}%`;

  // ================= pelacakan =================
  router.add('GET', '/admin/trackings', { perm: 'tracking.manage' }, (ctx) => {
    const where = [];
    const args = [];
    if (ctx.query.step) { where.push('current_step = ?'); args.push(v.int(ctx.query.step, 'step', { min: 1, max: 4 })); }
    if (ctx.query.q) { where.push('(token LIKE ? OR donor_name LIKE ?)'); args.push(sqlLike(ctx.query.q), sqlLike(ctx.query.q)); }
    const rows = db.prepare(`SELECT * FROM trackings ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT 500`).all(...args);
    return { trackings: rows.map((t) => S.trackingDto(db, t, { admin: true })) };
  });

  router.add('POST', '/admin/trackings', { perm: 'tracking.manage' }, (ctx) => {
    const b = v.obj(ctx.body);
    const token = tx(db, () =>
      S.createTracking(db, {
        donorName: v.str(b.donor, 'Nama donatur', { max: 80 }),
        phone: v.str(b.phone, 'Kontak', { max: 40, optional: true }),
        category: v.oneOf(b.category, 'Kategori', S.INKIND_CATEGORIES),
        quantity: v.str(b.quantity, 'Jumlah / volume', { max: 80 }),
        origin: v.oneOf(b.origin, 'Metode penyerahan', S.DELIVERY),
        destination: v.str(b.destination, 'Tujuan', { max: 120, optional: true }),
        notes: v.str(b.notes, 'Catatan', { max: 300, optional: true }),
      }),
    );
    app.audit(ctx.user.username, 'tracking.buat', token, ctx.ip);
    ctx.status = 201;
    return { token };
  });

  // Daftar donasi barang untuk peran yang boleh melihat donasi (mis. Bendahara) — hanya baca.
  router.add('GET', '/admin/inkind', { perm: 'donasi.view' }, () => ({
    inkind: db.prepare('SELECT * FROM trackings ORDER BY created_at DESC LIMIT 500').all().map((t) => ({ token: t.token, donorName: t.donor_name, category: t.category, quantity: t.quantity, currentStep: t.current_step, statusLabel: S.STATUS_LABEL[t.current_step], createdTs: t.created_at })),
  }));

  const getTracking = (token) => {
    const t = db.prepare('SELECT * FROM trackings WHERE token = ?').get(String(token).toUpperCase());
    if (!t) throw new HttpError(404, 'Resi tidak ditemukan.');
    return t;
  };

  router.add('GET', '/admin/trackings/:token', { perm: 'tracking.manage' }, (ctx) => ({ tracking: S.trackingDto(db, getTracking(ctx.params.token), { admin: true }) }));

  router.add('PATCH', '/admin/trackings/:token', { perm: 'tracking.manage' }, (ctx) => {
    const t = getTracking(ctx.params.token);
    const b = v.obj(ctx.body);
    const destination = v.str(b.destination, 'Tujuan', { max: 120, optional: true }) || t.destination;
    const assignee = v.str(b.assignee, 'PIC', { max: 60, optional: true });
    db.prepare('UPDATE trackings SET destination = ?, assignee = ? WHERE token = ?').run(destination, assignee, t.token);
    app.audit(ctx.user.username, 'tracking.ubah', t.token, ctx.ip);
    return { ok: true };
  });

  router.add('POST', '/admin/trackings/:token/advance', { perm: 'tracking.manage' }, (ctx) => {
    const note = v.str((ctx.body || {}).note, 'Catatan', { max: 200, optional: true });
    const step = tx(db, () => {
      const t = getTracking(ctx.params.token);
      if (t.current_step >= 4) throw new HttpError(409, 'Resi ini sudah selesai.');
      const next = t.current_step + 1;
      const row = db.prepare('SELECT description FROM tracking_steps WHERE token = ? AND step = ?').get(t.token, next);
      db.prepare('UPDATE tracking_steps SET done = 1, ts = ?, description = ? WHERE token = ? AND step = ?').run(Date.now(), note ? `${row.description} Catatan: ${note}` : row.description, t.token, next);
      db.prepare('UPDATE trackings SET current_step = ? WHERE token = ?').run(next, t.token);
      return next;
    });
    app.audit(ctx.user.username, 'tracking.tahap', `${ctx.params.token} → ${step}`, ctx.ip);
    return { currentStep: step, statusLabel: S.STATUS_LABEL[step] };
  });

  // ================= penerima manfaat =================
  router.add('GET', '/admin/beneficiaries', { perm: 'penyaluran.view' }, () => ({ beneficiaries: db.prepare('SELECT * FROM beneficiaries ORDER BY id').all().map(benDto) }));

  const benFields = (b) => ({
    name: v.str(b.name, 'Nama', { max: 100 }),
    grp: v.oneOf(b.group, 'Kelompok', S.BENEFICIARY_GROUPS),
    address: v.str(b.address, 'Alamat', { max: 160, optional: true }),
    contact: v.str(b.contact, 'Kontak', { max: 60, optional: true }),
    notes: v.str(b.notes, 'Catatan', { max: 200, optional: true }),
    active: v.bool(b.active ?? true) ? 1 : 0,
  });

  router.add('POST', '/admin/beneficiaries', { perm: 'penyaluran.manage' }, (ctx) => {
    const f = benFields(v.obj(ctx.body));
    let id;
    let n = db.prepare('SELECT COUNT(*) AS n FROM beneficiaries').get().n + 1;
    do id = 'PM-' + String(n++).padStart(3, '0');
    while (db.prepare('SELECT 1 FROM beneficiaries WHERE id = ?').get(id));
    db.prepare('INSERT INTO beneficiaries (id, name, grp, address, contact, notes, active) VALUES (?,?,?,?,?,?,?)').run(id, f.name, f.grp, f.address, f.contact, f.notes, f.active);
    app.audit(ctx.user.username, 'penerima.tambah', `${id} ${f.name}`, ctx.ip);
    ctx.status = 201;
    return { id };
  });

  router.add('PUT', '/admin/beneficiaries/:id', { perm: 'penyaluran.manage' }, (ctx) => {
    const f = benFields(v.obj(ctx.body));
    const r = db.prepare('UPDATE beneficiaries SET name=?, grp=?, address=?, contact=?, notes=?, active=? WHERE id = ?').run(f.name, f.grp, f.address, f.contact, f.notes, f.active, ctx.params.id);
    if (r.changes === 0) throw new HttpError(404, 'Penerima tidak ditemukan.');
    app.audit(ctx.user.username, 'penerima.ubah', `${ctx.params.id} ${f.name}`, ctx.ip);
    return { ok: true };
  });

  // ================= penyaluran =================
  router.add('GET', '/admin/disbursements', { perm: 'penyaluran.view' }, () => ({ disbursements: db.prepare('SELECT * FROM disbursements ORDER BY ts DESC, id DESC LIMIT 500').all().map(disDto) }));

  router.add('POST', '/admin/disbursements', { perm: 'penyaluran.manage' }, (ctx) => {
    const b = v.obj(ctx.body);
    const ben = db.prepare('SELECT * FROM beneficiaries WHERE id = ? AND active = 1').get(String(b.beneficiaryId || ''));
    if (!ben) throw new HttpError(400, 'Penerima tidak ditemukan atau nonaktif.');
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b.date || ''));
    if (!m) throw new HttpError(400, 'Tanggal harus berformat YYYY-MM-DD.');
    const ts = Date.UTC(+m[1], +m[2] - 1, +m[3], 3, 0, 0);
    if (Number.isNaN(ts) || ts > Date.now() + 36 * 3600_000) throw new HttpError(400, 'Tanggal tidak valid.');
    const program = v.oneOf(b.program, 'Program', S.LEDGER_OUT.filter((c) => c !== 'Lain-lain'));
    const desc = v.str(b.desc, 'Rincian', { max: 200 });
    const value = v.int(b.value, 'Nilai', { min: 0, def: 0 });
    const wantsLedger = v.bool(b.recordExpense) && value > 0;
    if (wantsLedger && !can(ctx.user.role, 'keuangan.manage') && !can(ctx.user.role, 'keuangan.submit')) throw new HttpError(403, 'Anda tidak berhak mencatat pengeluaran kas.');

    const id = S.uid('PNY');
    tx(db, () => {
      let ledgerId = null;
      if (wantsLedger) {
        const auto = can(ctx.user.role, 'keuangan.approve');
        ledgerId = S.insertLedger(db, { ts, type: 'out', category: program, program, description: `Penyaluran ke ${ben.name}: ${desc}`, amount: value, ref: id, created_by: ctx.user.username, approved_by: auto ? ctx.user.username : null, status: auto ? 'Disetujui' : 'Menunggu' });
      }
      db.prepare('INSERT INTO disbursements (id, ts, beneficiary_id, beneficiary_name, program, description, value, created_by, ledger_id) VALUES (?,?,?,?,?,?,?,?,?)').run(id, ts, ben.id, ben.name, program, desc, value, ctx.user.username, ledgerId);
    });
    app.audit(ctx.user.username, 'penyaluran.catat', `${id} ${ben.name} ${value}`, ctx.ip);
    ctx.status = 201;
    return { id };
  });

  // ================= program / kampanye =================
  router.add('GET', '/admin/campaigns', { perm: 'program.manage' }, () => ({ campaigns: db.prepare('SELECT * FROM campaigns ORDER BY id').all().map(campaignDto) }));

  const campFields = (b) => ({
    title: v.str(b.title, 'Judul', { max: 120 }),
    category: v.oneOf(b.category, 'Kategori', S.CAMPAIGN_CATEGORIES),
    image: v.str(b.image, 'Gambar', { max: 80, pattern: IMAGE_RE }),
    target: v.int(b.target, 'Target', { min: 100_000 }),
    daysLeft: v.int(b.daysLeft, 'Sisa hari', { min: 0, max: 3650 }),
    description: v.str(b.description, 'Deskripsi', { max: 400 }),
  });

  router.add('POST', '/admin/campaigns', { perm: 'program.manage' }, (ctx) => {
    const f = campFields(v.obj(ctx.body));
    const r = db.prepare('INSERT INTO campaigns (title, category, image, target, days_left, description, active, created_at) VALUES (?,?,?,?,?,?,1,?)').run(f.title, f.category, f.image, f.target, f.daysLeft, f.description, Date.now());
    app.audit(ctx.user.username, 'program.tambah', `${r.lastInsertRowid} ${f.title}`, ctx.ip);
    ctx.status = 201;
    return { id: Number(r.lastInsertRowid) };
  });

  router.add('PUT', '/admin/campaigns/:id', { perm: 'program.manage' }, (ctx) => {
    const f = campFields(v.obj(ctx.body));
    const r = db.prepare('UPDATE campaigns SET title=?, category=?, image=?, target=?, days_left=?, description=? WHERE id = ?').run(f.title, f.category, f.image, f.target, f.daysLeft, f.description, ctx.params.id);
    if (r.changes === 0) throw new HttpError(404, 'Program tidak ditemukan.');
    app.audit(ctx.user.username, 'program.ubah', `${ctx.params.id} ${f.title}`, ctx.ip);
    return { ok: true };
  });

  router.add('POST', '/admin/campaigns/:id/active', { perm: 'program.manage' }, (ctx) => {
    const active = v.bool(v.obj(ctx.body).active) ? 1 : 0;
    const r = db.prepare('UPDATE campaigns SET active = ? WHERE id = ?').run(active, ctx.params.id);
    if (r.changes === 0) throw new HttpError(404, 'Program tidak ditemukan.');
    app.audit(ctx.user.username, 'program.tayang', `${ctx.params.id} ${active ? 'tayang' : 'arsip'}`, ctx.ip);
    return { ok: true };
  });
};
