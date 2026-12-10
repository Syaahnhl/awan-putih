'use strict';
const { HttpError } = require('../http');
const { tx } = require('../db');
const { ROLES } = require('../rbac');
const { randomPassword, hashPassword } = require('../security');
const v = require('../validate');
const S = require('../services');

const postDto = (p) => ({ id: p.id, ts: p.ts, title: p.title, tag: p.tag, body: p.body, published: !!p.published });

module.exports = (app) => {
  const { db, cfg, router } = app;

  // ================= pengaturan situs =================
  router.add('GET', '/admin/settings', { perm: 'website.manage' }, () => ({ settings: S.getSettings(db) }));

  router.add('PUT', '/admin/settings', { perm: 'website.manage' }, (ctx) => {
    const b = v.obj(ctx.body);
    const bank = v.str(b.bankNumber, 'Nomor rekening', { max: 24 }).replace(/\s/g, '');
    if (!/^[0-9]{6,24}$/.test(bank)) throw new HttpError(400, 'Nomor rekening harus berupa angka (6–24 digit).');
    const wa = v.str(b.whatsapp, 'WhatsApp', { max: 24 });
    if (!/^\+?[0-9 -]{8,24}$/.test(wa)) throw new HttpError(400, 'Format WhatsApp tidak valid.');
    const ig = v.str(b.instagram, 'Instagram', { max: 30 }).replace(/^@/, '');
    if (!/^[A-Za-z0-9._]{1,30}$/.test(ig)) throw new HttpError(400, 'Username Instagram tidak valid.');
    const announcementOn = v.bool(b.announcementOn);
    const announcementText = v.str(b.announcementText, 'Teks pengumuman', { max: 160, optional: true });
    if (announcementOn && !announcementText) throw new HttpError(400, 'Teks pengumuman wajib diisi bila pengumuman ditampilkan.');
    const patch = {
      heroLine1: v.str(b.heroLine1, 'Judul baris 1', { max: 30 }), heroLine2: v.str(b.heroLine2, 'Judul baris 2', { max: 30 }), heroLine3: v.str(b.heroLine3, 'Judul baris 3', { max: 30 }),
      heroIntro: v.str(b.heroIntro, 'Teks pengantar', { max: 320 }), whatsapp: wa, instagram: ig, address: v.str(b.address, 'Alamat', { max: 160 }),
      bankName: v.str(b.bankName, 'Bank', { max: 30 }), bankNumber: bank, bankHolder: v.str(b.bankHolder, 'Atas nama', { max: 80 }), announcementOn, announcementText,
    };
    const before = S.getSettings(db);
    S.setSettings(db, patch);
    // Perubahan rekening = risiko penipuan (donasi dialihkan); selalu catat nilai lama → baru.
    app.audit(ctx.user.username, 'website.simpan', before.bankNumber !== bank ? `rekening ${before.bankNumber} → ${bank}` : 'pengaturan situs diperbarui', ctx.ip);
    return { ok: true };
  });

  // ================= kabar =================
  router.add('GET', '/admin/posts', { perm: 'website.manage' }, () => ({ posts: db.prepare('SELECT * FROM posts ORDER BY ts DESC').all().map(postDto) }));

  const postFields = (b) => ({
    title: v.str(b.title, 'Judul', { max: 120 }), tag: v.oneOf(b.tag, 'Label', S.POST_TAGS), body: v.str(b.body, 'Isi', { max: 1200 }), published: v.bool(b.published) ? 1 : 0,
  });

  router.add('POST', '/admin/posts', { perm: 'website.manage' }, (ctx) => {
    const f = postFields(v.obj(ctx.body));
    const id = S.uid('POST');
    db.prepare('INSERT INTO posts (id, ts, title, tag, body, published) VALUES (?,?,?,?,?,?)').run(id, Date.now(), f.title, f.tag, f.body, f.published);
    app.audit(ctx.user.username, 'kabar.simpan', `${id} ${f.title}`, ctx.ip);
    ctx.status = 201;
    return { id };
  });

  router.add('PUT', '/admin/posts/:id', { perm: 'website.manage' }, (ctx) => {
    const f = postFields(v.obj(ctx.body));
    const r = db.prepare('UPDATE posts SET title=?, tag=?, body=?, published=? WHERE id = ?').run(f.title, f.tag, f.body, f.published, ctx.params.id);
    if (r.changes === 0) throw new HttpError(404, 'Kabar tidak ditemukan.');
    app.audit(ctx.user.username, 'kabar.simpan', `${ctx.params.id} ${f.title}`, ctx.ip);
    return { ok: true };
  });

  router.add('DELETE', '/admin/posts/:id', { perm: 'website.manage' }, (ctx) => {
    const r = db.prepare('DELETE FROM posts WHERE id = ?').run(ctx.params.id);
    if (r.changes === 0) throw new HttpError(404, 'Kabar tidak ditemukan.');
    app.audit(ctx.user.username, 'kabar.hapus', ctx.params.id, ctx.ip);
    return undefined;
  });

  // ================= staf =================
  const staffDto = (u) => {
    const th = db.prepare('SELECT locked_until FROM login_throttle WHERE username = ?').get(u.username);
    return { id: u.id, name: u.name, username: u.username, role: u.role, roleLabel: ROLES[u.role].label, active: !!u.active, mustChange: !!u.must_change, lastLogin: u.last_login, locked: !!(th && th.locked_until > Date.now()) };
  };
  const getStaff = (id) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!u) throw new HttpError(404, 'Staf tidak ditemukan.');
    return u;
  };
  const notSelf = (ctx, u) => {
    if (u.id === ctx.user.id) throw new HttpError(400, 'Anda tidak dapat mengubah akun Anda sendiri dari sini.');
  };
  const otherActiveSupers = (id) => db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'superadmin' AND active = 1 AND id != ?").get(id).n;

  router.add('GET', '/admin/staff', { perm: 'staff.manage' }, () => ({ staff: db.prepare('SELECT * FROM users ORDER BY created_at').all().map(staffDto), roles: Object.entries(ROLES).map(([k, r]) => ({ key: k, label: r.label, permissions: r.perms })) }));

  router.add('POST', '/admin/staff', { perm: 'staff.manage' }, async (ctx) => {
    const b = v.obj(ctx.body);
    const temp = randomPassword();
    const u = await app.createUser({ name: b.name, username: b.username, role: b.role, password: temp, mustChange: true });
    app.audit(ctx.user.username, 'staf.tambah', `${u.username} ${u.role}`, ctx.ip);
    ctx.status = 201;
    return { id: u.id, username: u.username, temporaryPassword: temp }; // ditampilkan sekali saja
  });

  router.add('PATCH', '/admin/staff/:id', { perm: 'staff.manage' }, (ctx) => {
    const u = getStaff(ctx.params.id);
    notSelf(ctx, u);
    const b = v.obj(ctx.body);
    const role = b.role !== undefined ? v.oneOf(b.role, 'Peran', Object.keys(ROLES)) : u.role;
    const active = b.active !== undefined ? (v.bool(b.active) ? 1 : 0) : u.active;
    if (u.role === 'superadmin' && (role !== 'superadmin' || !active) && otherActiveSupers(u.id) === 0) throw new HttpError(409, 'Minimal harus ada satu Super Admin aktif.');
    tx(db, () => {
      db.prepare('UPDATE users SET role = ?, active = ? WHERE id = ?').run(role, active, u.id);
      if (!active || role !== u.role) app.destroyUserSessions(u.id);
    });
    if (role !== u.role) app.audit(ctx.user.username, 'staf.role', `${u.username} ${u.role} → ${role}`, ctx.ip);
    if (active !== u.active) app.audit(ctx.user.username, active ? 'staf.aktif' : 'staf.nonaktif', u.username, ctx.ip);
    return { ok: true };
  });

  router.add('POST', '/admin/staff/:id/reset-password', { perm: 'staff.manage' }, async (ctx) => {
    const u = getStaff(ctx.params.id);
    notSelf(ctx, u);
    const temp = randomPassword();
    const hash = await hashPassword(temp, cfg.scryptN);
    tx(db, () => {
      db.prepare('UPDATE users SET pass_hash = ?, must_change = 1, password_changed_at = ? WHERE id = ?').run(hash, Date.now(), u.id);
      app.destroyUserSessions(u.id);
      db.prepare('DELETE FROM login_throttle WHERE username = ?').run(u.username);
    });
    app.audit(ctx.user.username, 'staf.reset', u.username, ctx.ip);
    return { temporaryPassword: temp };
  });

  router.add('POST', '/admin/staff/:id/unlock', { perm: 'staff.manage' }, (ctx) => {
    const u = getStaff(ctx.params.id);
    db.prepare('DELETE FROM login_throttle WHERE username = ?').run(u.username);
    app.audit(ctx.user.username, 'staf.buka_kunci', u.username, ctx.ip);
    return { ok: true };
  });

  // ================= audit =================
  router.add('GET', '/admin/audit', { perm: 'audit.view' }, (ctx) => {
    const where = [];
    const args = [];
    if (ctx.query.q) { const like = `%${String(ctx.query.q).slice(0, 50).replace(/[%_]/g, '')}%`; where.push('(actor LIKE ? OR action LIKE ? OR detail LIKE ?)'); args.push(like, like, like); }
    if (ctx.query.before) { where.push('id < ?'); args.push(v.int(ctx.query.before, 'before', { min: 0 })); }
    const limit = v.int(ctx.query.limit, 'limit', { min: 1, max: 500, def: 100 });
    const rows = db.prepare(`SELECT id, ts, actor, action, detail, ip FROM audit_log ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`).all(...args, limit);
    return { audit: rows };
  });

  // ================= cadangan =================
  // Ekspor data tanpa hash kata sandi, sesi, atau data throttle. Untuk cadangan penuh: salin berkas DB (lihat docs).
  router.add('GET', '/admin/system/backup', { perm: 'system.manage' }, (ctx) => {
    const all = (t, cols = '*') => db.prepare(`SELECT ${cols} FROM ${t}`).all();
    app.audit(ctx.user.username, 'sistem.backup', 'Ekspor data JSON', ctx.ip);
    return {
      exportedAt: Date.now(), version: 1,
      users: all('users', 'id, name, username, role, active, created_at, last_login'),
      settings: S.getSettings(db), budgets: all('budgets'), campaigns: all('campaigns'), donations: all('donations'), ledger: all('ledger'),
      trackings: all('trackings'), tracking_steps: all('tracking_steps'), beneficiaries: all('beneficiaries'), disbursements: all('disbursements'), posts: all('posts'),
    };
  });
};
