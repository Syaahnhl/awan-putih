'use strict';
const { HttpError } = require('./http');

/**
 * Validator kecil tanpa dependensi. Setiap helper melempar HttpError(400) berisi pesan Indonesia.
 * Selalu mengembalikan nilai yang sudah dinormalisasi (trim, tipe tepat).
 */
const label = (name) => name;

function str(v, name, { min = 1, max = 200, pattern, optional = false } = {}) {
  if (v === undefined || v === null || v === '') {
    if (optional) return '';
    throw new HttpError(400, `${label(name)} wajib diisi.`);
  }
  if (typeof v !== 'string') throw new HttpError(400, `${label(name)} harus berupa teks.`);
  const s = v.trim();
  if (s.length < min) throw new HttpError(400, `${label(name)} wajib diisi.`);
  if (s.length > max) throw new HttpError(400, `${label(name)} maksimal ${max} karakter.`);
  // buang karakter kontrol (kecuali baris baru & tab)
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(s)) throw new HttpError(400, `${label(name)} memuat karakter tidak valid.`);
  if (pattern && !pattern.test(s)) throw new HttpError(400, `${label(name)} tidak valid.`);
  return s;
}

function int(v, name, { min = 0, max = 10_000_000_000, optional = false, def } = {}) {
  if (v === undefined || v === null || v === '') {
    if (def !== undefined) return def;
    if (optional) return undefined;
    throw new HttpError(400, `${label(name)} wajib diisi.`);
  }
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isInteger(n)) throw new HttpError(400, `${label(name)} harus berupa bilangan bulat.`);
  if (n < min || n > max) throw new HttpError(400, `${label(name)} harus antara ${min} dan ${max}.`);
  return n;
}

function oneOf(v, name, list, { optional = false } = {}) {
  if ((v === undefined || v === null || v === '') && optional) return undefined;
  if (!list.includes(v)) throw new HttpError(400, `${label(name)} tidak valid.`);
  return v;
}

function bool(v) {
  return v === true || v === 1 || v === 'true' || v === '1' || v === 'on';
}

function obj(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new HttpError(400, 'Body harus berupa objek JSON.');
  return v;
}

module.exports = { str, int, oneOf, bool, obj };
