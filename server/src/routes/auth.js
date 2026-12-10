'use strict';
const { HttpError, parseCookies } = require('../http');
const { hashPassword, verifyPassword, dummyVerify, passwordProblem, sha256, safeEqual } = require('../security');
const { ROLES } = require('../rbac');
const { tx } = require('../db');
const { uid } = require('../services');
const v = require('../validate');

const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;

const userDto = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role, roleLabel: ROLES[u.role].label, mustChange: !!(u.mustChange ?? u.must_change), lastLogin: u.lastLogin ?? u.last_login ?? null });

module.exports = (app) => {
  const { db, cfg, router, limiter } = app;

  /** Membuat akun; dipakai setup awal dan manajemen staf. */
  app.createUser = async ({ name, username, role, password, mustChange, firstOnly }) => {
    const uname = v.str(username, 'Username', { min: 3, max: 30 }).toLowerCase();
    if (!USERNAME_RE.test(uname)) throw new HttpError(400, 'Username 3–30 karakter: huruf kecil, angka, titik, strip, atau garis bawah.');
    const nm = v.str(name, 'Nama lengkap', { max: 80 });
    v.oneOf(role, 'Peran', Object.keys(ROLES));
    const problem = passwordProblem(password);
    if (problem) throw new HttpError(400, problem);
    const pass_hash = await hashPassword(password, cfg.scryptN);
    const id = uid('USR');
    try {
      // firstOnly: sisipkan hanya bila tabel masih kosong (atomik; mencegah dua setup bersamaan)
      const where = firstOnly ? ' WHERE NOT EXISTS (SELECT 1 FROM users)' : '';
      const r = db.prepare(`INSERT INTO users (id, name, username, role, active, pass_hash, must_change, created_at, password_changed_at) SELECT ?,?,?,?,1,?,?,?,?${where}`).run(id, nm, uname, role, pass_hash, mustChange ? 1 : 0, Date.now(), Date.now());
      if (r.changes === 0) throw new HttpError(409, 'Setup sudah dilakukan.');
    } catch (e) {
      if (e instanceof HttpError) throw e;
      if (/UNIQUE/i.test(String(e.message))) throw new HttpError(409, 'Username sudah dipakai.');
      throw e;
    }
    return { id, name: nm, username: uname, role, mustChange: !!mustChange };
  };

  router.add('GET', '/auth/status', (ctx) => ({ needsSetup: app.userCount() === 0 }));

  // ----- setup akun Super Admin pertama -----
  router.add('POST', '/auth/setup', async (ctx) => {
    limiter.hit('setup:' + ctx.ip, 10, 3600_000);
    const b = v.obj(ctx.body);
    if (app.userCount() > 0) throw new HttpError(409, 'Setup sudah dilakukan.');
    if (!app.setupToken || typeof b.token !== 'string' || !safeEqual(b.token, app.setupToken)) {
      app.audit('anonim', 'setup.gagal', 'Token setup salah', ctx.ip);
      throw new HttpError(403, 'Token setup salah. Lihat token di console server.');
    }
    const user = await app.createUser({ name: b.name, username: b.username, role: 'superadmin', password: b.password, mustChange: false, firstOnly: true });
    app.refreshSetupToken();
    app.audit(user.username, 'setup', 'Akun Super Admin pertama dibuat', ctx.ip);
    app.createSession(ctx, user.id);
    ctx.status = 201;
    return { user: userDto({ ...user, lastLogin: null }) };
  });

  // ----- login -----
  router.add('POST', '/auth/login', async (ctx) => {
    limiter.hit('login:' + ctx.ip, cfg.loginPerIp, 10 * 60_000);
    const b = v.obj(ctx.body);
    const uname = String(b.username || '').trim().toLowerCase().slice(0, 50);
    const password = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
    const now = Date.now();

    const th = db.prepare('SELECT fails, locked_until FROM login_throttle WHERE username = ?').get(uname);
    if (th && th.locked_until > now) {
      throw new HttpError(429, `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((th.locked_until - now) / 60000)} menit.`, { retryAfter: Math.ceil((th.locked_until - now) / 1000) });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(uname);
    let ok = false;
    if (user) ok = user.active === 1 && (await verifyPassword(password, user.pass_hash));
    else await dummyVerify(password, cfg.scryptN); // samakan waktu respons

    if (!ok) {
      let fails = (th ? th.fails : 0) + 1;
      let lockedUntil = 0;
      if (fails >= cfg.maxFails) {
        lockedUntil = now + cfg.lockMs;
        fails = 0;
        app.audit(uname, 'login.terkunci', `Dikunci ${cfg.lockMs / 60000} menit setelah ${cfg.maxFails} percobaan gagal`, ctx.ip);
      } else {
        app.audit(uname, 'login.gagal', user ? (user.active ? 'Kata sandi salah' : 'Akun nonaktif') : 'Username tidak dikenal', ctx.ip);
      }
      db.prepare('INSERT INTO login_throttle (username, fails, locked_until) VALUES (?,?,?) ON CONFLICT(username) DO UPDATE SET fails = excluded.fails, locked_until = excluded.locked_until').run(uname, fails, lockedUntil);
      throw new HttpError(401, 'Username atau kata sandi salah.');
    }

    db.prepare('DELETE FROM login_throttle WHERE username = ?').run(uname);
    db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(now, user.id);
    app.audit(user.username, 'login.sukses', '', ctx.ip);
    app.createSession(ctx, user.id);
    return { user: userDto({ ...user, lastLogin: now }) };
  });

  // ----- logout (idempoten, tidak butuh sesi valid) -----
  router.add('POST', '/auth/logout', (ctx) => {
    const tok = parseCookies(ctx.req.headers.cookie)[app.cookieName];
    if (tok) db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(sha256(tok));
    app.clearSessionCookie(ctx);
    return undefined;
  });

  router.add('GET', '/auth/me', { auth: true, allowMustChange: true }, (ctx) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.user.id);
    return { user: userDto(u), permissions: ROLES[u.role].perms };
  });

  router.add('POST', '/auth/change-password', { auth: true, allowMustChange: true }, async (ctx) => {
    limiter.hit('chpw:' + ctx.user.id, 5, 10 * 60_000);
    const b = v.obj(ctx.body);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.user.id);
    if (typeof b.oldPassword !== 'string' || !(await verifyPassword(b.oldPassword, u.pass_hash))) throw new HttpError(400, 'Kata sandi saat ini salah.');
    const problem = passwordProblem(b.newPassword);
    if (problem) throw new HttpError(400, problem);
    if (b.newPassword === b.oldPassword) throw new HttpError(400, 'Kata sandi baru harus berbeda dari yang lama.');
    const hash = await hashPassword(b.newPassword, cfg.scryptN);
    tx(db, () => {
      db.prepare('UPDATE users SET pass_hash = ?, must_change = 0, password_changed_at = ? WHERE id = ?').run(hash, Date.now(), u.id);
      app.destroyUserSessions(u.id, ctx.sessionHash); // keluarkan perangkat lain
    });
    app.audit(u.username, 'akun.ganti_sandi', '', ctx.ip);
    return { ok: true };
  });
};

module.exports.userDto = userDto;
