/**
 * Awan Putih Foundation — Autentikasi & Otorisasi (portal admin)
 *
 * Yang diterapkan:
 *  - Tidak ada akun/kata sandi bawaan: akun Super Admin pertama dibuat lewat layar "Setup".
 *  - Kata sandi di-hash PBKDF2-SHA256 (150.000 iterasi) + salt acak per pengguna.
 *  - Kebijakan kata sandi (min. 10 karakter, huruf besar/kecil, angka, simbol).
 *  - Pembatasan percobaan login: 5 gagal => kunci 5 menit (berlaku juga untuk username tak dikenal).
 *  - Sesi per-tab (sessionStorage): batas idle 15 menit, batas mutlak 8 jam.
 *  - Role-Based Access Control (RBAC) + log audit setiap aksi sensitif.
 *
 * BATASAN: ini autentikasi sisi-klien untuk prototipe. Siapa pun yang punya akses
 * ke browser/perangkat ini dapat membaca localStorage. Untuk produksi WAJIB
 * memindahkan autentikasi, penyimpanan data, dan otorisasi ke server (HTTPS).
 */
const Auth = (() => {
  const SESSION_KEY = 'awp_session';
  const IDLE_MS = 15 * 60 * 1000;
  const ABS_MS = 8 * 60 * 60 * 1000;
  const MAX_FAILS = 5;
  const LOCK_MS = 5 * 60 * 1000;
  const ITER = 150000;

  const ROLES = {
    superadmin: { label: 'Super Admin', perms: ['*'] },
    bendahara: { label: 'Bendahara', perms: ['dash', 'donasi.view', 'donasi.manage', 'donatur.view', 'keuangan.view', 'keuangan.manage', 'keuangan.approve', 'laporan.view', 'penyaluran.view'] },
    logistik: { label: 'Staf Logistik', perms: ['dash', 'donasi.view', 'tracking.manage', 'penyaluran.view', 'penyaluran.manage'] },
    konten: { label: 'Staf Konten & Program', perms: ['dash', 'program.manage', 'website.manage', 'laporan.view'] },
    staf: { label: 'Staf Lapangan', perms: ['dash', 'tracking.manage', 'penyaluran.view', 'penyaluran.manage', 'keuangan.submit'] },
  };

  const enc = new TextEncoder();
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  function cryptoOk() {
    return !!(window.crypto && crypto.subtle);
  }

  async function hashPassword(password, saltB64) {
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: ITER }, key, 256);
    return b64(bits);
  }

  function newSalt() {
    return b64(crypto.getRandomValues(new Uint8Array(16)));
  }

  function safeEqual(a, b) {
    if (a.length !== b.length) return false;
    let r = 0;
    for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
  }

  function passwordProblem(p) {
    if (typeof p !== 'string' || p.length < 10) return 'Kata sandi minimal 10 karakter.';
    if (!/[a-z]/.test(p) || !/[A-Z]/.test(p)) return 'Kata sandi harus memuat huruf besar dan huruf kecil.';
    if (!/[0-9]/.test(p)) return 'Kata sandi harus memuat angka.';
    if (!/[^A-Za-z0-9]/.test(p)) return 'Kata sandi harus memuat minimal satu simbol.';
    return null;
  }

  function randomPassword() {
    const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?'];
    const all = sets.join('');
    const pick = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
    const chars = sets.map(pick);
    while (chars.length < 14) chars.push(pick(all));
    for (let i = chars.length - 1; i > 0; i--) {
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }

  const db = () => Store.get();
  const norm = (u) => String(u || '').trim().toLowerCase();

  function hasStaff() {
    return db().staff.length > 0;
  }

  async function createUser({ name, username, role, password, mustChange }) {
    const u = norm(username);
    if (!/^[a-z0-9._-]{3,30}$/.test(u)) throw new Error('Username 3–30 karakter: huruf kecil, angka, titik, strip, atau garis bawah.');
    if (!String(name || '').trim()) throw new Error('Nama lengkap wajib diisi.');
    if (!ROLES[role]) throw new Error('Role tidak dikenal.');
    if (db().staff.some((s) => s.username === u)) throw new Error('Username sudah dipakai.');
    const problem = passwordProblem(password);
    if (problem) throw new Error(problem);
    const salt = newSalt();
    const user = { id: Store.uid('USR'), name: String(name).trim(), username: u, role, active: true, salt, hash: await hashPassword(password, salt), mustChange: !!mustChange, createdTs: Date.now(), lastLogin: null };
    db().staff.push(user);
    Store.save();
    return user;
  }

  async function setupFirstAdmin({ name, username, password }) {
    if (hasStaff()) throw new Error('Setup sudah dilakukan.');
    const user = await createUser({ name, username, role: 'superadmin', password, mustChange: false });
    Store.audit(user.username, 'setup', 'Akun Super Admin pertama dibuat');
    return startSession(user);
  }

  function lockState(username) {
    const a = db().attempts[username];
    if (a && a.until && a.until > Date.now()) return Math.ceil((a.until - Date.now()) / 1000);
    return 0;
  }

  async function login(username, password) {
    const u = norm(username);
    const wait = lockState(u);
    if (wait) return { ok: false, error: 'Terlalu banyak percobaan. Coba lagi dalam ' + Math.ceil(wait / 60) + ' menit.' };
    const user = db().staff.find((s) => s.username === u);
    // Selalu lakukan hashing agar waktu respons tidak membocorkan keberadaan username
    const salt = user ? user.salt : newSalt();
    const h = await hashPassword(String(password || ''), salt);
    const ok = user && user.active && safeEqual(h, user.hash);
    if (!ok) {
      const a = db().attempts[u] || { count: 0, until: 0 };
      a.count += 1;
      if (a.count >= MAX_FAILS) {
        a.until = Date.now() + LOCK_MS;
        a.count = 0;
        Store.audit(u, 'login.terkunci', 'Dikunci 5 menit setelah ' + MAX_FAILS + ' percobaan gagal');
      } else {
        Store.audit(u, 'login.gagal', user ? (user.active ? 'Kata sandi salah' : 'Akun nonaktif') : 'Username tidak dikenal');
      }
      db().attempts[u] = a;
      Store.save();
      await new Promise((r) => setTimeout(r, 700));
      return { ok: false, error: 'Username atau kata sandi salah.' };
    }
    delete db().attempts[u];
    user.lastLogin = Date.now();
    Store.save();
    Store.audit(user.username, 'login.sukses', '');
    return { ok: true, user: startSession(user) };
  }

  function startSession(user) {
    const s = { uid: user.id, started: Date.now(), last: Date.now() };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    return user;
  }

  function current() {
    let s;
    try {
      s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    } catch (e) {
      s = null;
    }
    if (!s) return null;
    const now = Date.now();
    if (now - s.last > IDLE_MS || now - s.started > ABS_MS) {
      logout('Sesi berakhir (tidak aktif / melewati batas waktu).');
      return null;
    }
    const user = db().staff.find((x) => x.id === s.uid);
    if (!user || !user.active) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return user;
  }

  let onExpire = null;
  function touch() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (s) {
        s.last = Date.now();
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
      }
    } catch (e) {
      /* abaikan */
    }
  }

  function logout(reason) {
    const u = current_noexpire();
    if (u) Store.audit(u.username, 'logout', reason || '');
    sessionStorage.removeItem(SESSION_KEY);
    if (reason && onExpire) onExpire(reason);
  }
  function current_noexpire() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      return s ? db().staff.find((x) => x.id === s.uid) : null;
    } catch (e) {
      return null;
    }
  }

  function can(perm, user) {
    const u = user || current();
    if (!u) return false;
    const p = ROLES[u.role].perms;
    return p.includes('*') || p.includes(perm);
  }

  async function changePassword(user, oldPw, newPw) {
    const h = await hashPassword(oldPw, user.salt);
    if (!safeEqual(h, user.hash)) throw new Error('Kata sandi saat ini salah.');
    const problem = passwordProblem(newPw);
    if (problem) throw new Error(problem);
    if (oldPw === newPw) throw new Error('Kata sandi baru harus berbeda.');
    user.salt = newSalt();
    user.hash = await hashPassword(newPw, user.salt);
    user.mustChange = false;
    Store.save();
    Store.audit(user.username, 'password.ubah', '');
  }

  async function adminResetPassword(target) {
    const tmp = randomPassword();
    target.salt = newSalt();
    target.hash = await hashPassword(tmp, target.salt);
    target.mustChange = true;
    delete db().attempts[target.username];
    Store.save();
    return tmp;
  }

  function startWatchdog(expireCb) {
    onExpire = expireCb;
    ['click', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, throttledTouch, { passive: true }));
    setInterval(() => {
      if (sessionStorage.getItem(SESSION_KEY)) current();
    }, 30000);
  }
  let lastTouch = 0;
  function throttledTouch() {
    const n = Date.now();
    if (n - lastTouch > 5000) {
      lastTouch = n;
      touch();
    }
  }

  return { ROLES, cryptoOk, hasStaff, createUser, setupFirstAdmin, login, logout, current, can, changePassword, adminResetPassword, passwordProblem, randomPassword, startWatchdog, lockState, IDLE_MS };
})();
