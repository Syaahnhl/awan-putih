'use strict';
const path = require('node:path');

const bool = (v, d) => (v === undefined || v === '' ? d : ['1', 'true', 'yes'].includes(String(v).toLowerCase()));
const int = (v, d) => (Number.isFinite(Number(v)) && v !== undefined && v !== '' ? Number(v) : d);

/**
 * Semua konfigurasi dari environment variable (lihat .env.example).
 * `overrides` dipakai oleh test.
 */
function loadConfig(overrides = {}) {
  const env = process.env;
  const cfg = {
    port: int(env.PORT, 3000),
    host: env.HOST || '127.0.0.1',
    dbPath: env.DB_PATH || path.join(__dirname, '..', 'data', 'awanputih.db'),
    staticDir: env.STATIC_DIR || path.join(__dirname, '..', '..'),
    // true bila situs diakses lewat HTTPS (wajib di produksi): cookie Secure + HSTS
    secureCookies: bool(env.SECURE_COOKIES, false),
    // true bila berjalan di belakang reverse proxy tepercaya (nginx/Caddy) yang mengisi X-Forwarded-For
    trustProxy: bool(env.TRUST_PROXY, false),
    // origin tambahan yang boleh melakukan request ubah-data (selain origin server ini)
    allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
    // token setup awal; bila kosong dibuat acak dan dicetak ke console saat belum ada akun
    setupToken: env.SETUP_TOKEN || '',
    // HANYA untuk demo/pengembangan: izinkan endpoint simulasi pembayaran (tanpa payment gateway)
    allowSimulatedPayment: bool(env.ALLOW_SIMULATED_PAYMENT, false),
    sessionIdleMs: int(env.SESSION_IDLE_MIN, 15) * 60 * 1000,
    sessionAbsMs: int(env.SESSION_ABS_HOURS, 8) * 3600 * 1000,
    loginPerIp: int(env.LOGIN_PER_IP, 30), // percobaan login per IP per 10 menit
    maxFails: 5,
    lockMs: 5 * 60 * 1000,
    scryptN: int(env.SCRYPT_N, 32768),
    maxBodyBytes: 100 * 1024,
    logRequests: bool(env.LOG_REQUESTS, true),
  };
  return Object.assign(cfg, overrides);
}

module.exports = { loadConfig };
