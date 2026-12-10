'use strict';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, Client, rawGet, setupAdmin } = require('./helpers');

describe('keamanan HTTP', () => {
  let app, admin;
  before(async () => {
    app = await startApp({ allowSimulatedPayment: true });
    admin = await setupAdmin(app);
  });
  after(() => app.close());

  test('CSRF: request ubah-data dari origin asing ditolak, origin sendiri diterima', async () => {
    const evil = await admin.post('/api/v1/admin/posts', { title: 'x', tag: 'Kegiatan', body: 'x' }, { headers: { Origin: 'http://evil.example' } });
    assert.equal(evil.status, 403);
    const own = await admin.post('/api/v1/admin/posts', { title: 'x', tag: 'Kegiatan', body: 'x' }, { headers: { Origin: app.base } });
    assert.equal(own.status, 201);
    assert.equal(app.db.prepare('SELECT COUNT(*) n FROM posts').get().n, 1, 'permintaan asing tidak boleh menulis data');
  });

  test('body harus JSON (415), terlalu besar (413), rusak (400)', async () => {
    assert.equal((await admin.req('POST', '/api/v1/admin/posts', undefined, { raw: 'title=x', headers: { 'Content-Type': 'text/plain' } })).status, 415);
    assert.equal((await admin.req('POST', '/api/v1/admin/posts', undefined, { raw: '{"a":"' + 'x'.repeat(200_000) + '"}', headers: { 'Content-Type': 'application/json' } })).status, 413);
    assert.equal((await admin.req('POST', '/api/v1/admin/posts', undefined, { raw: '{rusak', headers: { 'Content-Type': 'application/json' } })).status, 400);
    assert.equal((await admin.post('/api/v1/admin/posts', [1, 2, 3])).status, 400, 'body array ditolak');
  });

  test('injeksi SQL: parameter tidak mengubah query', async () => {
    const pub = new Client(app.base);
    const r = await pub.get("/api/v1/public/tracking/' OR '1'='1");
    assert.equal(r.status, 404);
    const l = await admin.get('/api/v1/admin/donations?q=' + encodeURIComponent("' OR 1=1 --"));
    assert.equal(l.status, 200);
    assert.equal(l.json.donations.length, 0);
    const u = await new Client(app.base).post('/api/v1/auth/login', { username: "admin' --", password: 'x' });
    assert.equal(u.status, 401);
  });

  test('header keamanan pada API dan halaman', async () => {
    const api = await admin.get('/api/v1/public/stats');
    assert.equal(api.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(api.headers.get('cache-control'), 'no-store');
    assert.match(api.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal(api.headers.get('x-frame-options'), 'DENY');
    const home = await admin.get('/');
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.match(home.text, /Awan Putih/);
  });

  test('berkas statis: hanya index.html, /css, /js, /img; path traversal ditolak', async () => {
    assert.equal((await admin.get('/js/app.js')).status, 200);
    assert.equal((await admin.get('/css/style.css')).status, 200);
    for (const p of ['/server/package.json', '/server/src/app.js', '/.git/config', '/README.md', '/LICENSE', '/server/data/awanputih.db']) {
      assert.equal((await rawGet(app.base, p)).status, 404, p);
    }
    for (const p of ['/img/%2e%2e/server/package.json', '/img/..%2fserver%2fpackage.json', '/js/%2e%2e/%2e%2e/server/package.json', '/img/../server/package.json', '/js/..%5cserver%5cpackage.json', '/img/%00.jpg']) {
      const r = await rawGet(app.base, p);
      assert.ok(r.status === 404 || r.status === 400, `${p} -> ${r.status}`);
      assert.ok(!r.text.includes('awan-putih-server'), p);
    }
  });

  test('metode & endpoint: 404 untuk path tak dikenal, 405 untuk metode salah', async () => {
    assert.equal((await admin.get('/api/v1/tidak-ada')).status, 404);
    assert.equal((await admin.del('/api/v1/auth/login')).status, 405);
    assert.equal((await admin.req('OPTIONS', '/api/v1/public/stats')).status, 405);
  });

  test('rate limit: donasi publik dibatasi per IP', async () => {
    const pub = new Client(app.base);
    let last;
    for (let i = 0; i < 12; i++) last = await pub.post('/api/v1/public/donations', { name: 'Spam', amount: 20000, method: 'QRIS' });
    assert.equal(last.status, 429);
    assert.ok(Number(last.headers.get('retry-after')) > 0);
  });

  test('kesalahan server tidak membocorkan detail', async () => {
    // paksa error internal: tabel dihapus sementara
    app.db.exec('ALTER TABLE posts RENAME TO posts_x');
    const r = await new Client(app.base).get('/api/v1/public/posts');
    app.db.exec('ALTER TABLE posts_x RENAME TO posts');
    assert.equal(r.status, 500);
    assert.deepEqual(r.json, { error: 'Terjadi kesalahan pada server.' });
  });

  test('simulasi pembayaran (hanya bila diaktifkan): donasi menjadi Berhasil sekali saja', async () => {
    app.limiter.reset();
    const pub = new Client(app.base);
    const d = (await pub.post('/api/v1/public/donations', { name: 'Simulasi', amount: 30000, method: 'GoPay / ShopeePay' })).json.donation;
    assert.equal((await pub.post(`/api/v1/public/donations/${d.id}/simulate-payment`)).status, 200);
    assert.equal((await pub.post(`/api/v1/public/donations/${d.id}/simulate-payment`)).status, 409);
    assert.equal((await pub.get(`/api/v1/public/donations/${d.id}`)).json.donation.status, 'Berhasil');
    assert.equal((await pub.get('/api/v1/public/stats')).json.totalDana, 30000);
  });
});

describe('cookie produksi', () => {
  test('SECURE_COOKIES: cookie __Host- + Secure + HSTS', async () => {
    const app = await startApp({ secureCookies: true });
    try {
      const c = new Client(app.base);
      const r = await c.post('/api/v1/auth/setup', { token: 'TOKEN-SETUP-UJI', name: 'A', username: 'admin', password: 'Sandi-Uji#2026x' });
      assert.match(r.setCookie[0], /^__Host-awp_sid=/);
      assert.match(r.setCookie[0], /; Secure/);
      assert.match(r.headers.get('strict-transport-security'), /max-age=31536000/);
    } finally {
      await app.close();
    }
  });
});
