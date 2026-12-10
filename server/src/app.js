'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const { loadConfig } = require('./config');
const { openDb } = require('./db');
const { HttpError, createRouter, parseCookies, serializeCookie, readJson, createRateLimiter, clientIp, baseHeaders, serveStatic } = require('./http');
const { sha256 } = require('./security');
const { can } = require('./rbac');

const API_PREFIX = '/api/v1';
const SESSION_TOUCH_MS = 30_000;

function createApp(overrides = {}) {
  const cfg = loadConfig(overrides);
  const db = openDb(cfg.dbPath);
  const limiter = createRateLimiter();
  const router = createRouter();
  const cookieName = cfg.secureCookies ? '__Host-awp_sid' : 'awp_sid';

  const app = { cfg, db, limiter, router, cookieName, setupToken: null };

  app.audit = (actor, action, detail = '', ip = null) => {
    db.prepare('INSERT INTO audit_log (ts, actor, action, detail, ip) VALUES (?,?,?,?,?)').run(Date.now(), actor || 'anonim', action, String(detail).slice(0, 500), ip);
  };
  app.userCount = () => db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  app.refreshSetupToken = () => {
    app.setupToken = app.userCount() === 0 ? cfg.setupToken || crypto.randomBytes(18).toString('base64url') : null;
    return app.setupToken;
  };
  app.refreshSetupToken();

  // ---------- sesi ----------
  app.createSession = (ctx, userId) => {
    const token = require('./security').newSessionToken();
    const now = Date.now();
    db.prepare('INSERT INTO sessions (id_hash, user_id, created_at, last_seen, ip, ua) VALUES (?,?,?,?,?,?)').run(sha256(token), userId, now, now, ctx.ip, String(ctx.req.headers['user-agent'] || '').slice(0, 200));
    ctx.setCookie(serializeCookie(cookieName, token, { maxAgeSec: Math.floor(cfg.sessionAbsMs / 1000), secure: cfg.secureCookies }));
  };
  app.clearSessionCookie = (ctx) => ctx.setCookie(serializeCookie(cookieName, '', { maxAgeSec: 0, secure: cfg.secureCookies }));
  app.destroyUserSessions = (userId, exceptHash) => {
    if (exceptHash) db.prepare('DELETE FROM sessions WHERE user_id = ? AND id_hash != ?').run(userId, exceptHash);
    else db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  };

  function loadSession(ctx) {
    const tok = parseCookies(ctx.req.headers.cookie)[cookieName];
    if (!tok) return null;
    const hash = sha256(tok);
    const row = db
      .prepare('SELECT s.created_at AS s_created, s.last_seen AS s_seen, u.id, u.name, u.username, u.role, u.active, u.must_change, u.last_login FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ?')
      .get(hash);
    if (!row) return null;
    const now = Date.now();
    if (!row.active || now - row.s_seen > cfg.sessionIdleMs || now - row.s_created > cfg.sessionAbsMs) {
      db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(hash);
      return null;
    }
    if (now - row.s_seen > SESSION_TOUCH_MS) db.prepare('UPDATE sessions SET last_seen = ? WHERE id_hash = ?').run(now, hash);
    ctx.sessionHash = hash;
    return { id: row.id, name: row.name, username: row.username, role: row.role, mustChange: !!row.must_change, lastLogin: row.last_login };
  }

  // ---------- origin check (lapisan CSRF tambahan di atas SameSite=Strict) ----------
  function checkOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return;
    let host;
    try {
      host = new URL(origin).host;
    } catch {
      throw new HttpError(403, 'Origin tidak valid.');
    }
    if (host === req.headers.host || cfg.allowedOrigins.includes(origin)) return;
    throw new HttpError(403, 'Origin tidak diizinkan.');
  }

  // ---------- dispatch ----------
  async function handle(req, res) {
    const started = Date.now();
    baseHeaders(res, cfg.secureCookies);
    const url = new URL(req.url, 'http://localhost');
    const ip = clientIp(req, cfg.trustProxy);

    if (!url.pathname.startsWith(API_PREFIX + '/') && url.pathname !== API_PREFIX) return serveStatic(req, res, url.pathname, cfg.staticDir);

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    const cookiesOut = [];
    const ctx = {
      app, req, res, ip, query: Object.fromEntries(url.searchParams), params: {}, body: undefined, user: null, sessionHash: null, status: 200,
      setCookie: (c) => cookiesOut.push(c),
    };
    let status = 500;
    try {
      limiter.hit('api:' + ip, 600, 60_000);
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) checkOrigin(req);
      if (req.method === 'OPTIONS') throw new HttpError(405, 'Metode tidak didukung.');

      const { route, params, pathMatched } = router.match(req.method, url.pathname.slice(API_PREFIX.length) || '/');
      if (!route) throw new HttpError(pathMatched ? 405 : 404, pathMatched ? 'Metode tidak diizinkan.' : 'Endpoint tidak ditemukan.');
      ctx.params = params;
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) ctx.body = await readJson(req, cfg.maxBodyBytes);

      const { perm, auth, allowMustChange } = route.opts;
      if (perm || auth) {
        ctx.user = loadSession(ctx);
        if (!ctx.user) throw new HttpError(401, 'Silakan login terlebih dahulu.');
        if (ctx.user.mustChange && !allowMustChange) throw new HttpError(403, 'Anda wajib mengganti kata sandi terlebih dahulu.', { code: 'MUST_CHANGE_PASSWORD' });
        if (perm && !can(ctx.user.role, perm)) {
          app.audit(ctx.user.username, 'akses.ditolak', `${req.method} ${url.pathname} (butuh ${perm})`, ip);
          throw new HttpError(403, 'Anda tidak memiliki hak akses untuk aksi ini.');
        }
      }

      const result = await route.handler(ctx);
      status = ctx.status;
      if (cookiesOut.length) res.setHeader('Set-Cookie', cookiesOut);
      if (result === undefined) {
        res.writeHead(status === 200 ? 204 : status);
        return res.end();
      }
      const payload = JSON.stringify(result);
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(payload) });
      res.end(req.method === 'HEAD' ? undefined : payload);
    } catch (e) {
      let body;
      if (e instanceof HttpError) {
        status = e.status;
        body = { error: e.message, ...(e.extra && e.extra.code ? { code: e.extra.code } : {}) };
        if (e.extra && e.extra.retryAfter) res.setHeader('Retry-After', String(e.extra.retryAfter));
      } else {
        status = 500;
        body = { error: 'Terjadi kesalahan pada server.' };
        console.error('[error]', req.method, url.pathname, e);
      }
      if (cookiesOut.length) res.setHeader('Set-Cookie', cookiesOut);
      if (!res.headersSent) {
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
      }
    } finally {
      if (cfg.logRequests) console.log(`${new Date().toISOString()} ${ip} ${req.method} ${url.pathname} ${status} ${Date.now() - started}ms`);
    }
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      console.error('[fatal]', e);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;

  // daftar route
  require('./routes/auth')(app);
  require('./routes/public')(app);
  require('./routes/admin-money')(app);
  require('./routes/admin-ops')(app);
  require('./routes/admin-site')(app);

  app.server = server;
  app.close = () =>
    new Promise((resolve) => {
      limiter.stop();
      server.close(() => {
        try {
          db.close();
        } catch {
          /* sudah tertutup */
        }
        resolve();
      });
      server.closeAllConnections?.();
    });
  return app;
}

module.exports = { createApp, API_PREFIX };
