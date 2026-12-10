'use strict';
const http = require('node:http');
const { createApp } = require('../src/app');

const PASS = 'Sandi-Uji#2026x';

/** Menjalankan server sungguhan di port acak dengan DB in-memory. */
async function startApp(overrides = {}) {
  const app = createApp({ dbPath: ':memory:', logRequests: false, scryptN: 1024, loginPerIp: 1000, setupToken: 'TOKEN-SETUP-UJI', host: '127.0.0.1', port: 0, ...overrides });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  app.base = `http://127.0.0.1:${app.server.address().port}`;
  return app;
}

/** Klien HTTP dengan cookie jar sederhana. */
class Client {
  constructor(base) {
    this.base = base;
    this.cookies = {};
  }

  async req(method, path, body, { headers = {}, raw } = {}) {
    const h = { ...headers };
    if (body !== undefined && !raw) h['Content-Type'] = 'application/json';
    const cookie = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    if (cookie) h.Cookie = cookie;
    const res = await fetch(this.base + path, { method, headers: h, body: raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i);
      const val = pair.slice(i + 1);
      if (/Max-Age=0/i.test(c) || val === '') delete this.cookies[name];
      else this.cookies[name] = val;
    }
    const text = await res.text();
    let json;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      /* bukan JSON */
    }
    return { status: res.status, json, text, headers: res.headers, setCookie: res.headers.getSetCookie() };
  }

  get = (p, o) => this.req('GET', p, undefined, o);
  post = (p, b, o) => this.req('POST', p, b ?? {}, o);
  put = (p, b, o) => this.req('PUT', p, b, o);
  patch = (p, b, o) => this.req('PATCH', p, b, o);
  del = (p, o) => this.req('DELETE', p, undefined, o);
}

/** GET dengan path mentah (tanpa normalisasi URL oleh fetch) — untuk uji path traversal. */
function rawGet(base, rawPath) {
  const u = new URL(base);
  return new Promise((resolve, reject) => {
    const r = http.request({ host: u.hostname, port: u.port, method: 'GET', path: rawPath }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, text: data, headers: res.headers }));
    });
    r.on('error', reject);
    r.end();
  });
}

/** Setup Super Admin + kembalikan klien yang sudah login. */
async function setupAdmin(app, username = 'admin') {
  const c = new Client(app.base);
  const r = await c.post('/api/v1/auth/setup', { token: 'TOKEN-SETUP-UJI', name: 'Admin Uji', username, password: PASS });
  if (r.status !== 201) throw new Error('setup gagal: ' + r.text);
  return c;
}

/** Buat staf lewat API admin, ganti sandi sementaranya, kembalikan klien staf yang siap pakai. */
async function makeStaff(app, admin, username, role) {
  const r = await admin.post('/api/v1/admin/staff', { name: 'Staf ' + username, username, role });
  if (r.status !== 201) throw new Error('buat staf gagal: ' + r.text);
  const c = new Client(app.base);
  const l = await c.post('/api/v1/auth/login', { username, password: r.json.temporaryPassword });
  if (l.status !== 200) throw new Error('login staf gagal: ' + l.text);
  const ch = await c.post('/api/v1/auth/change-password', { oldPassword: r.json.temporaryPassword, newPassword: PASS });
  if (ch.status !== 200) throw new Error('ganti sandi gagal: ' + ch.text);
  return c;
}

module.exports = { startApp, Client, rawGet, setupAdmin, makeStaff, PASS };
