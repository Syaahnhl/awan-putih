/**
 * Awan Putih Foundation — klien API
 * Semua data & autentikasi kini ada di server (lihat docs/BACKEND.md). Sesi disimpan server dalam
 * cookie HttpOnly sehingga JavaScript di halaman tidak pernah memegang token/kata sandi.
 */
const Api = (() => {
  const BASE = '/api/v1';

  class ApiError extends Error {
    constructor(status, message, code) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  let unauthorizedHandler = null;

  async function request(method, path, body, opts = {}) {
    let res;
    try {
      res = await fetch(BASE + path, {
        method,
        credentials: 'same-origin',
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(0, 'Tidak dapat menghubungi server. Periksa koneksi Anda.');
    }
    let data = null;
    if (res.status !== 204) {
      try {
        data = await res.json();
      } catch {
        data = null;
      }
    }
    if (!res.ok) {
      const err = new ApiError(res.status, (data && data.error) || `Terjadi kesalahan (${res.status}).`, data && data.code);
      if (res.status === 401 && !opts.noAuthHook && unauthorizedHandler) unauthorizedHandler(err);
      throw err;
    }
    return data;
  }

  const qs = (params) => {
    const p = Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '');
    return p.length ? '?' + new URLSearchParams(p).toString() : '';
  };

  return {
    ApiError,
    qs,
    get: (path, params, opts) => request('GET', path + qs(params), undefined, opts),
    post: (path, body, opts) => request('POST', path, body === undefined ? {} : body, opts),
    put: (path, body, opts) => request('PUT', path, body, opts),
    patch: (path, body, opts) => request('PATCH', path, body, opts),
    del: (path, opts) => request('DELETE', path, undefined, opts),
    /** Dipanggil saat server menjawab 401 (sesi habis / belum login) pada endpoint yang butuh login. */
    onUnauthorized: (fn) => (unauthorizedHandler = fn),
  };
})();
