'use strict';
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const KEYLEN = 32;

/** Format tersimpan: scrypt$N$r$p$salt(b64)$hash(b64) — parameter ikut disimpan agar bisa dinaikkan kelak. */
async function hashPassword(password, N = 32768) {
  const salt = crypto.randomBytes(16);
  const r = 8;
  const p = 1;
  const key = await scrypt(password, salt, KEYLEN, { N, r, p, maxmem: 128 * N * r * 2 });
  return ['scrypt', N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
}

async function verifyPassword(password, stored) {
  const parts = String(stored).split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, 'base64');
  const key = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, { N: +N, r: +r, p: +p, maxmem: 128 * +N * +r * 2 });
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

/** Hash tiruan untuk username yang tidak ada, agar waktu respons tidak membocorkan keberadaan akun. */
let dummy = null;
async function dummyVerify(password, N) {
  if (!dummy) dummy = await hashPassword('dummy-password-Aa1!', N);
  await verifyPassword(password, dummy);
}

function passwordProblem(p) {
  if (typeof p !== 'string' || p.length < 10) return 'Kata sandi minimal 10 karakter.';
  if (p.length > 200) return 'Kata sandi terlalu panjang.';
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p)) return 'Kata sandi harus memuat huruf besar dan huruf kecil.';
  if (!/[0-9]/.test(p)) return 'Kata sandi harus memuat angka.';
  if (!/[^A-Za-z0-9]/.test(p)) return 'Kata sandi harus memuat minimal satu simbol.';
  return null;
}

function randomPassword() {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?'];
  const all = sets.join('');
  const pick = (s) => s[crypto.randomInt(s.length)];
  const chars = sets.map(pick);
  while (chars.length < 14) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/** Token sesi acak 256-bit; yang disimpan di DB hanya hash SHA-256-nya. */
const newSessionToken = () => crypto.randomBytes(32).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomCode(len) {
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHA[crypto.randomInt(ALPHA.length)];
  return s;
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = { hashPassword, verifyPassword, dummyVerify, passwordProblem, randomPassword, newSessionToken, sha256, randomCode, safeEqual };
