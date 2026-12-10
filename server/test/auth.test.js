'use strict';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, Client, setupAdmin, makeStaff, PASS } = require('./helpers');

describe('autentikasi', () => {
  let app;
  before(async () => {
    app = await startApp();
  });
  after(() => app.close());

  test('setup awal: butuh token, kebijakan sandi, hanya sekali', async () => {
    const c = new Client(app.base);
    assert.equal((await c.get('/api/v1/auth/status')).json.needsSetup, true);

    let r = await c.post('/api/v1/auth/setup', { token: 'SALAH', name: 'A', username: 'admin', password: PASS });
    assert.equal(r.status, 403);

    r = await c.post('/api/v1/auth/setup', { token: 'TOKEN-SETUP-UJI', name: 'Admin', username: 'admin', password: 'lemah' });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /minimal 10/);

    r = await c.post('/api/v1/auth/setup', { token: 'TOKEN-SETUP-UJI', name: 'Admin', username: 'admin', password: PASS });
    assert.equal(r.status, 201);
    assert.equal(r.json.user.role, 'superadmin');
    assert.equal(app.db.prepare('SELECT COUNT(*) n FROM users').get().n, 1);

    r = await new Client(app.base).post('/api/v1/auth/setup', { token: 'TOKEN-SETUP-UJI', name: 'Dua', username: 'admin2', password: PASS });
    assert.equal(r.status, 409, 'setup kedua harus ditolak');
    assert.equal((await c.get('/api/v1/auth/status')).json.needsSetup, false);
  });

  test('cookie sesi: HttpOnly + SameSite=Strict, kata sandi tidak tersimpan polos', async () => {
    const c = new Client(app.base);
    const r = await c.post('/api/v1/auth/login', { username: 'admin', password: PASS });
    assert.equal(r.status, 200);
    const cookie = r.setCookie[0];
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    const row = app.db.prepare('SELECT pass_hash FROM users WHERE username = ?').get('admin');
    assert.match(row.pass_hash, /^scrypt\$/);
    assert.ok(!row.pass_hash.includes(PASS));
    // token sesi mentah tidak boleh ada di DB (hanya hash)
    const raw = decodeURIComponent(cookie.split(';')[0].split('=')[1]);
    assert.equal(app.db.prepare('SELECT COUNT(*) n FROM sessions WHERE id_hash = ?').get(raw).n, 0);
  });

  test('endpoint admin tanpa sesi => 401; dengan sesi => 200', async () => {
    assert.equal((await new Client(app.base).get('/api/v1/admin/dashboard')).status, 401);
    const c = await (async () => {
      const x = new Client(app.base);
      await x.post('/api/v1/auth/login', { username: 'admin', password: PASS });
      return x;
    })();
    assert.equal((await c.get('/api/v1/admin/dashboard')).status, 200);
    const me = await c.get('/api/v1/auth/me');
    assert.equal(me.json.user.username, 'admin');
    assert.ok(me.json.permissions.includes('*'));
  });

  test('logout menghapus sesi di server (token lama tidak bisa dipakai lagi)', async () => {
    const c = new Client(app.base);
    await c.post('/api/v1/auth/login', { username: 'admin', password: PASS });
    const saved = { ...c.cookies };
    assert.equal((await c.post('/api/v1/auth/logout')).status, 204);
    const replay = new Client(app.base);
    replay.cookies = saved;
    assert.equal((await replay.get('/api/v1/admin/dashboard')).status, 401);
  });

  test('login gagal: pesan generik, username tak dikenal tidak terbedakan', async () => {
    const a = await new Client(app.base).post('/api/v1/auth/login', { username: 'admin', password: 'Salah#12345x' });
    const b = await new Client(app.base).post('/api/v1/auth/login', { username: 'tidakada', password: 'Salah#12345x' });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.json.error, b.json.error);
  });

  test('lockout setelah 5 gagal (juga untuk username tak dikenal), sandi benar pun ditolak', async () => {
    const staff = await setupAdminStaff();
    for (let i = 0; i < 5; i++) await new Client(app.base).post('/api/v1/auth/login', { username: staff, password: 'Salah#12345x' });
    const locked = await new Client(app.base).post('/api/v1/auth/login', { username: staff, password: PASS });
    assert.equal(locked.status, 429);
    assert.ok(Number(locked.headers.get('retry-after')) > 0);

    for (let i = 0; i < 5; i++) await new Client(app.base).post('/api/v1/auth/login', { username: 'hantu', password: 'x' });
    assert.equal((await new Client(app.base).post('/api/v1/auth/login', { username: 'hantu', password: 'x' })).status, 429);

    const actions = app.db.prepare("SELECT action FROM audit_log WHERE actor IN (?, 'hantu')").all(staff).map((r) => r.action);
    assert.ok(actions.includes('login.terkunci'));
    assert.ok(actions.includes('login.gagal'));
  });

  async function setupAdminStaff() {
    const admin = new Client(app.base);
    await admin.post('/api/v1/auth/login', { username: 'admin', password: PASS });
    await makeStaff(app, admin, 'target.kunci', 'staf');
    return 'target.kunci';
  }

  test('superadmin bisa membuka kunci akun', async () => {
    const admin = new Client(app.base);
    await admin.post('/api/v1/auth/login', { username: 'admin', password: PASS });
    const list = (await admin.get('/api/v1/admin/staff')).json.staff;
    const target = list.find((s) => s.username === 'target.kunci');
    assert.equal(target.locked, true);
    assert.equal((await admin.post(`/api/v1/admin/staff/${target.id}/unlock`)).status, 200);
    assert.equal((await new Client(app.base).post('/api/v1/auth/login', { username: 'target.kunci', password: PASS })).status, 200);
  });

  test('sesi kedaluwarsa karena idle dan karena batas mutlak', async () => {
    const c = new Client(app.base);
    await c.post('/api/v1/auth/login', { username: 'admin', password: PASS });
    assert.equal((await c.get('/api/v1/admin/dashboard')).status, 200);
    app.db.prepare('UPDATE sessions SET last_seen = last_seen - ?').run(app.cfg.sessionIdleMs + 1000);
    assert.equal((await c.get('/api/v1/admin/dashboard')).status, 401, 'idle');

    const d = new Client(app.base);
    await d.post('/api/v1/auth/login', { username: 'admin', password: PASS });
    app.db.prepare('UPDATE sessions SET created_at = created_at - ?').run(app.cfg.sessionAbsMs + 1000);
    assert.equal((await d.get('/api/v1/admin/dashboard')).status, 401, 'batas mutlak');
  });

  test('ganti sandi: wajib sandi lama, kebijakan, dan mengeluarkan sesi lain', async () => {
    const admin = new Client(app.base);
    await admin.post('/api/v1/auth/login', { username: 'admin', password: PASS });
    const staff = await makeStaff(app, admin, 'ganti.sandi', 'staf');
    const other = new Client(app.base);
    await other.post('/api/v1/auth/login', { username: 'ganti.sandi', password: PASS });

    assert.equal((await staff.post('/api/v1/auth/change-password', { oldPassword: 'salah', newPassword: 'Baru-Sandi#2027x' })).status, 400);
    assert.equal((await staff.post('/api/v1/auth/change-password', { oldPassword: PASS, newPassword: 'pendek' })).status, 400);
    assert.equal((await staff.post('/api/v1/auth/change-password', { oldPassword: PASS, newPassword: PASS })).status, 400);
    assert.equal((await staff.post('/api/v1/auth/change-password', { oldPassword: PASS, newPassword: 'Baru-Sandi#2027x' })).status, 200);

    assert.equal((await staff.get('/api/v1/auth/me')).status, 200, 'sesi saat ini tetap aktif');
    assert.equal((await other.get('/api/v1/auth/me')).status, 401, 'sesi lain dikeluarkan');
    assert.equal((await new Client(app.base).post('/api/v1/auth/login', { username: 'ganti.sandi', password: PASS })).status, 401);
    assert.equal((await new Client(app.base).post('/api/v1/auth/login', { username: 'ganti.sandi', password: 'Baru-Sandi#2027x' })).status, 200);
  });

  test('sandi sementara: akun wajib ganti sandi sebelum memakai API lain', async () => {
    const admin = new Client(app.base);
    await admin.post('/api/v1/auth/login', { username: 'admin', password: PASS });
    const r = await admin.post('/api/v1/admin/staff', { name: 'Baru', username: 'wajib.ganti', role: 'bendahara' });
    assert.equal(r.status, 201);
    const c = new Client(app.base);
    await c.post('/api/v1/auth/login', { username: 'wajib.ganti', password: r.json.temporaryPassword });
    const blocked = await c.get('/api/v1/admin/dashboard');
    assert.equal(blocked.status, 403);
    assert.equal(blocked.json.code, 'MUST_CHANGE_PASSWORD');
    assert.equal((await c.get('/api/v1/auth/me')).status, 200);
  });

  test('manajemen staf: tidak bisa ubah diri sendiri; reset sandi mengeluarkan sesi; nonaktif mengunci', async () => {
    const admin = new Client(app.base);
    await admin.post('/api/v1/auth/login', { username: 'admin', password: PASS });
    const me = (await admin.get('/api/v1/auth/me')).json.user;
    assert.equal((await admin.patch(`/api/v1/admin/staff/${me.id}`, { active: false })).status, 400);
    assert.equal((await admin.patch(`/api/v1/admin/staff/${me.id}`, { role: 'staf' })).status, 400);

    const staff = await makeStaff(app, admin, 'korban.reset', 'staf');
    const id = (await admin.get('/api/v1/admin/staff')).json.staff.find((s) => s.username === 'korban.reset').id;
    const reset = await admin.post(`/api/v1/admin/staff/${id}/reset-password`);
    assert.equal(reset.status, 200);
    assert.equal((await staff.get('/api/v1/auth/me')).status, 401);
    assert.equal((await new Client(app.base).post('/api/v1/auth/login', { username: 'korban.reset', password: PASS })).status, 401);

    assert.equal((await admin.patch(`/api/v1/admin/staff/${id}`, { active: false })).status, 200);
    assert.equal((await new Client(app.base).post('/api/v1/auth/login', { username: 'korban.reset', password: reset.json.temporaryPassword })).status, 401);
  });
});
