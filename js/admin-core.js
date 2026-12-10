/**
 * Awan Putih Foundation — Portal Admin (inti)
 * Shell, login/setup, helper, dashboard, donasi, donatur, keuangan.
 * Modul lain ada di admin-modules.js.
 *
 * Semua data & autentikasi berasal dari server lewat js/api.js (cookie sesi HttpOnly).
 * Pengecekan izin di sini (can/need) hanya untuk UX — server tetap memeriksa setiap permintaan.
 * Modul memiliki load() (mengambil data) dan render() (membuat HTML dari this.d).
 */
const Admin = (() => {
  const A = { modules: {}, actions: {}, forms: {}, view: 'dashboard', ui: {}, charts: [], user: null, perms: [], meta: null };

  // ---------- helpers ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => formatRupiah(Number(n) || 0);
  const fdate = (t) => (t ? new Date(t).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  const fdt = (t) => (t ? new Date(t).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  const $ = (s, r = document) => r.querySelector(s);
  const ui = (k, d = {}) => (A.ui[k] = A.ui[k] || d);
  const can = (p) => A.perms.includes('*') || A.perms.includes(p);
  const roleLabel = (r) => (A.meta && A.meta.roles && A.meta.roles[r]) || r;
  const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
  const icon = (n, c = 'w-4 h-4') => `<i data-lucide="${n}" class="${c}"></i>`;
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const pubRefresh = () => { if (typeof refreshPublic === 'function') refreshPublic(); };

  A.esc = esc; A.money = money; A.fdate = fdate; A.fdt = fdt; A.$ = $; A.uiGet = ui; A.can = can; A.roleLabel = roleLabel; A.sum = sum; A.icon = icon; A.ymd = ymd; A.pubRefresh = pubRefresh;

  function need(perm) {
    if (!can(perm)) {
      toast('Anda tidak memiliki izin untuk aksi ini.', 'err');
      return false;
    }
    return true;
  }
  A.need = need;

  function toast(msg, type = 'ok') {
    let t = document.getElementById('admin-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'admin-toast';
      t.setAttribute('role', 'status');
      document.body.appendChild(t);
    }
    t.className = 'admin-toast ' + (type === 'err' ? 'err' : 'ok');
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.style.opacity = '0'), 3500);
  }
  A.toast = toast;

  function openModal(title, html, wide) {
    const m = document.getElementById('admin-modal');
    m.innerHTML = `<div class="admin-modal-card ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-100">
        <h3 class="font-display text-xl text-[#141e7a]">${esc(title)}</h3>
        <button data-act="close-modal" class="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center" aria-label="Tutup">${icon('x', 'w-5 h-5')}</button>
      </div>
      <div class="p-6 overflow-y-auto">${html}</div></div>`;
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (window.lucide) lucide.createIcons();
    const first = m.querySelector('input,select,textarea');
    if (first) first.focus();
  }
  function closeModal() {
    const m = document.getElementById('admin-modal');
    m.classList.add('hidden');
    m.classList.remove('flex');
    m.innerHTML = '';
  }
  A.openModal = openModal; A.closeModal = closeModal;

  function confirmBox(message, onYes, label = 'Ya, lanjutkan') {
    A._confirm = onYes;
    openModal('Konfirmasi', `<p class="text-slate-700">${esc(message)}</p><div class="flex gap-2 justify-end mt-6"><button data-act="close-modal" class="a-btn-ghost">Batal</button><button data-act="confirm-yes" class="a-btn">${esc(label)}</button></div>`);
  }
  A.confirmBox = confirmBox;

  function csv(name, rows) {
    const safe = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    download(name, new Blob(['﻿' + rows.map((r) => r.map(safe).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  }
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  A.csv = csv; A.download = download;

  /** Rentang tanggal preset → [dari, sampai] berformat YYYY-MM-DD (sampai = inklusif). */
  function range(key) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const r = {
      bulan_ini: [new Date(y, m, 1), new Date(y, m + 1, 0)],
      bulan_lalu: [new Date(y, m - 1, 1), new Date(y, m, 0)],
      tiga_bulan: [new Date(y, m - 2, 1), new Date(y, m + 1, 0)],
      tahun_ini: [new Date(y, 0, 1), new Date(y, 11, 31)],
    }[key];
    return r ? [ymd(r[0]), ymd(r[1])] : ['', ''];
  }
  A.range = range;

  const statusBadge = (s) => {
    const map = { Berhasil: 'bg-emerald-100 text-emerald-700', Disetujui: 'bg-emerald-100 text-emerald-700', Menunggu: 'bg-amber-100 text-amber-700', Ditolak: 'bg-rose-100 text-rose-700', Dibatalkan: 'bg-slate-200 text-slate-600' };
    return `<span class="a-badge ${map[s] || 'bg-slate-100 text-slate-600'}">${esc(s)}</span>`;
  };
  A.statusBadge = statusBadge;

  const table = (head, rows, empty = 'Belum ada data.') =>
    `<div class="overflow-x-auto"><table class="w-full text-left"><thead><tr>${head.map((h) => `<th class="a-th">${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${head.length}" class="a-td text-center text-slate-400 py-10">${empty}</td></tr>`}</tbody></table></div>`;
  A.table = table;

  const card = (inner, cls = '') => `<div class="bg-white rounded-2xl p-5 sm:p-6 ${cls}">${inner}</div>`;
  A.card = card;
  const pageHead = (title, sub, actions = '') => `<div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5"><div><h2 class="font-display uppercase text-2xl sm:text-3xl text-[#141e7a]">${title}</h2>${sub ? `<p class="text-sm text-slate-500 mt-1">${sub}</p>` : ''}</div><div class="flex flex-wrap gap-2">${actions}</div></div>`;
  A.pageHead = pageHead;
  const field = (label, input, hint = '') => `<label class="block"><span class="block text-xs font-semibold text-slate-600 mb-1">${label}</span>${input}${hint ? `<span class="block text-[11px] text-slate-400 mt-1">${hint}</span>` : ''}</label>`;
  A.field = field;
  const opts = (list, sel) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
  A.opts = opts;
  const loadingBox = '<div class="bg-white rounded-2xl p-10 text-center text-slate-400 text-sm">Memuat data…</div>';

  function destroyCharts() {
    A.charts.forEach((c) => { try { c.destroy(); } catch (e) { /* noop */ } });
    A.charts = [];
  }

  // ---------- penanganan error API ----------
  /** Tampilkan error server sebagai toast; 401 / wajib ganti sandi ditangani khusus. */
  function handle(err) {
    if (err && err.status === 401) return; // sudah ditangani onUnauthorized
    if (err && err.code === 'MUST_CHANGE_PASSWORD') { render(); return; }
    toast((err && err.message) || 'Terjadi kesalahan.', 'err');
  }
  A.handle = handle;
  const safe = (p) => Promise.resolve(p).catch(handle);

  Api.onUnauthorized(() => {
    if (!A.user) return;
    A.user = null; A.perms = [];
    closeModal();
    render('Sesi Anda telah berakhir. Silakan masuk kembali.');
  });

  async function ensureMeta() {
    if (!A.meta) A.meta = await Api.get('/meta');
    return A.meta;
  }

  // ---------- views: auth ----------
  const authShell = (inner) => `<div class="min-h-[70vh] flex items-center justify-center px-2"><div class="w-full max-w-md bg-white rounded-[28px] p-7 sm:p-9">${inner}</div></div>`;

  function setupView() {
    return authShell(`<div class="text-center mb-6"><div class="w-14 h-14 rounded-2xl bg-sky-100 text-sky-600 mx-auto flex items-center justify-center mb-3">${icon('shield-plus', 'w-7 h-7')}</div>
      <h2 class="font-display uppercase text-2xl text-[#141e7a]">Setup Portal Admin</h2><p class="text-sm text-slate-500 mt-1">Buat akun Super Admin pertama. Tidak ada akun bawaan.</p></div>
      <form data-form="setup" class="space-y-3" autocomplete="off">
        ${field('Token setup', '<input name="token" required class="a-input font-mono" autocomplete="off" autocapitalize="none" spellcheck="false">', 'Token sekali pakai yang dicetak di konsol server saat pertama kali dijalankan (atau nilai SETUP_TOKEN).')}
        ${field('Nama lengkap', '<input name="name" required class="a-input" maxlength="80">')}
        ${field('Username', '<input name="username" required class="a-input" maxlength="30" autocapitalize="none" autocomplete="username">', 'Huruf kecil, angka, titik, strip, garis bawah (3–30).')}
        ${field('Kata sandi', '<input name="password" type="password" required class="a-input" autocomplete="new-password">', 'Min. 10 karakter, huruf besar & kecil, angka, dan simbol.')}
        ${field('Ulangi kata sandi', '<input name="password2" type="password" required class="a-input" autocomplete="new-password">')}
        <p class="text-rose-600 text-sm min-h-[1.25rem]" data-error></p>
        <button class="a-btn w-full justify-center py-3">Buat akun & masuk</button>
      </form>`);
  }

  function loginView(msg) {
    return authShell(`<div class="text-center mb-6"><div class="w-14 h-14 rounded-2xl bg-sky-100 text-sky-600 mx-auto flex items-center justify-center mb-3">${icon('lock-keyhole', 'w-7 h-7')}</div>
      <h2 class="font-display uppercase text-2xl text-[#141e7a]">Masuk Portal Admin</h2><p class="text-sm text-slate-500 mt-1">Khusus pengurus & staf Awan Putih Foundation.</p></div>
      ${msg ? `<div class="mb-3 p-3 rounded-xl bg-amber-50 text-amber-800 text-sm">${esc(msg)}</div>` : ''}
      <form data-form="login" class="space-y-3">
        ${field('Username', '<input name="username" required class="a-input" autocapitalize="none" autocomplete="username">')}
        ${field('Kata sandi', '<input name="password" type="password" required class="a-input" autocomplete="current-password">')}
        <p class="text-rose-600 text-sm min-h-[1.25rem]" data-error></p>
        <button class="a-btn w-full justify-center py-3">Masuk</button>
      </form>`);
  }

  function forceChangeView() {
    return authShell(`<div class="text-center mb-6"><div class="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 mx-auto flex items-center justify-center mb-3">${icon('key-round', 'w-7 h-7')}</div>
      <h2 class="font-display uppercase text-2xl text-[#141e7a]">Ganti kata sandi</h2><p class="text-sm text-slate-500 mt-1">Kata sandi sementara harus diganti sebelum melanjutkan.</p></div>
      <form data-form="change-pw" class="space-y-3">
        ${field('Kata sandi saat ini', '<input name="old" type="password" required class="a-input" autocomplete="current-password">')}
        ${field('Kata sandi baru', '<input name="new1" type="password" required class="a-input" autocomplete="new-password">', 'Min. 10 karakter, huruf besar & kecil, angka, dan simbol.')}
        ${field('Ulangi kata sandi baru', '<input name="new2" type="password" required class="a-input" autocomplete="new-password">')}
        <p class="text-rose-600 text-sm min-h-[1.25rem]" data-error></p>
        <div class="flex gap-2"><button class="a-btn flex-1 justify-center py-3">Simpan</button><button type="button" data-act="logout" class="a-btn-ghost">Keluar</button></div>
      </form>`);
  }

  const offlineView = (text) => authShell(`<div class="text-center"><div class="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 mx-auto flex items-center justify-center mb-3">${icon('wifi-off', 'w-7 h-7')}</div><h2 class="font-display uppercase text-2xl text-[#141e7a] mb-2">Server tidak terjangkau</h2><p class="text-sm text-slate-600 mb-5">${esc(text)}</p><button data-act="retry" class="a-btn">Coba lagi</button></div>`);

  // ---------- shell ----------
  const MENU = [
    ['dashboard', 'Dasbor', 'layout-dashboard', 'dash'],
    ['donasi', 'Donasi', 'hand-coins', 'donasi.view'],
    ['donatur', 'Donatur', 'users', 'donatur.view'],
    ['keuangan', 'Keuangan', 'wallet', ['keuangan.view', 'keuangan.submit']],
    ['tracking', 'Pelacakan Donasi', 'map-pin', 'tracking.manage'],
    ['penyaluran', 'Penyaluran & Penerima', 'heart-handshake', 'penyaluran.view'],
    ['program', 'Program / Kampanye', 'megaphone', 'program.manage'],
    ['laporan', 'Pelaporan', 'file-bar-chart', 'laporan.view'],
    ['website', 'Kelola Website', 'globe', 'website.manage'],
    ['staff', 'Staf & Akses', 'user-cog', 'staff.manage'],
    ['audit', 'Log Audit', 'scroll-text', 'audit.view'],
    ['sistem', 'Sistem & Cadangan', 'database', 'system.manage'],
    ['akun', 'Akun Saya', 'user-round', null],
  ];
  const visible = (perm) => perm === null || (Array.isArray(perm) ? perm.some(can) : can(perm));

  function shell() {
    const u = A.user;
    const items = MENU.filter((m) => visible(m[3]));
    if (!items.find((m) => m[0] === A.view)) A.view = 'dashboard';
    const nav = items.map((m) => `<button data-act="nav" data-view="${m[0]}" class="admin-nav shrink-0 whitespace-nowrap ${A.view === m[0] ? 'active' : ''}">${icon(m[2], 'w-5 h-5')}<span>${m[1]}</span></button>`).join('');
    return `<div class="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)] gap-2 items-start">
      <aside class="min-w-0 bg-[#141e7a] text-white rounded-[24px] p-3 lg:p-4 lg:sticky lg:top-24">
        <div class="flex items-center gap-3 p-2 lg:mb-3"><div class="w-11 h-11 rounded-full bg-[#ffc933] text-[#141e7a] font-display text-lg flex items-center justify-center shrink-0">${esc((u.name.trim()[0] || '?').toUpperCase())}</div>
          <div class="min-w-0 flex-1"><p class="font-semibold truncate">${esc(u.name)}</p><p class="text-xs text-white/70">${esc(roleLabel(u.role))}</p></div>
          <button data-act="logout" class="lg:hidden w-10 h-10 rounded-full bg-white/10 flex items-center justify-center shrink-0" aria-label="Keluar">${icon('log-out', 'w-5 h-5')}</button></div>
        <nav class="flex lg:grid lg:grid-cols-1 gap-1 overflow-x-auto pb-1 lg:pb-0" aria-label="Menu admin">${nav}</nav>
        <button data-act="logout" class="admin-nav mt-3 w-full !bg-white/10 !hidden lg:!flex">${icon('log-out', 'w-5 h-5')}<span>Keluar</span></button>
        <p class="text-[11px] text-white/50 mt-3 px-2 hidden lg:block">Sesi berakhir otomatis setelah 15 menit tidak aktif.</p>
      </aside>
      <div id="admin-content" class="min-w-0"></div></div>`;
  }

  let renderSeq = 0;
  let shownView = null;
  async function renderContent() {
    destroyCharts();
    const entry = MENU.find((x) => x[0] === A.view);
    if (!entry || !visible(entry[3])) A.view = 'dashboard';
    const m = A.modules[A.view];
    const el = document.getElementById('admin-content');
    if (!m || !el) return;
    const seq = ++renderSeq;
    if (m.load) {
      if (shownView !== A.view) el.innerHTML = loadingBox; // tampilkan "memuat" hanya saat pindah menu
      try {
        m.d = await m.load();
      } catch (err) {
        if (seq !== renderSeq || (err && err.status === 401)) return;
        el.innerHTML = card(`<p class="text-rose-600 text-sm mb-3">${esc(err.message || 'Gagal memuat data.')}</p><button data-act="retry-content" class="a-btn-ghost">Coba lagi</button>`);
        shownView = null;
        return;
      }
      if (seq !== renderSeq) return; // pengguna sudah pindah menu
    }
    el.innerHTML = m.render();
    shownView = A.view;
    if (m.after) m.after();
    if (window.lucide) lucide.createIcons();
  }
  A.renderContent = renderContent;

  let renderTok = 0;
  async function render(msg) {
    const root = document.getElementById('admin-root');
    if (!root) return;
    const tok = ++renderTok;
    const setRoot = (h) => { root.innerHTML = h; if (window.lucide) lucide.createIcons(); };
    destroyCharts();
    shownView = null;
    setRoot(authShell('<p class="text-center text-sm text-slate-400">Memuat…</p>'));
    let status;
    try {
      status = await Api.get('/auth/status');
    } catch (err) {
      if (tok === renderTok) setRoot(offlineView('Portal admin membutuhkan server backend. Jalankan "npm start" di folder server/ lalu buka situs dari alamat server tersebut (mis. http://localhost:3000).'));
      return;
    }
    if (tok !== renderTok) return;
    if (status.needsSetup) { A.user = null; A.perms = []; setRoot(setupView()); return; }
    let me;
    try {
      me = await Api.get('/auth/me', null, { noAuthHook: true });
    } catch (err) {
      if (tok !== renderTok) return;
      A.user = null; A.perms = [];
      if (err.status === 401) setRoot(loginView(msg));
      else setRoot(offlineView(err.message));
      return;
    }
    if (tok !== renderTok) return;
    A.user = me.user; A.perms = me.permissions || [];
    if (me.user.mustChange) { setRoot(forceChangeView()); return; }
    try {
      await ensureMeta();
    } catch (err) {
      if (tok === renderTok) setRoot(offlineView(err.message));
      return;
    }
    if (tok !== renderTok) return;
    setRoot(shell());
    renderContent();
    if (window.lucide) lucide.createIcons();
  }
  A.render = render;

  A.enter = () => { if (!A.user) render(); else renderContent(); };

  // ---------- global events ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !el.closest('#admin-root, #admin-modal')) return;
    const fn = A.actions[el.dataset.act];
    if (fn) safe(fn(el.dataset, el));
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form]');
    if (!f || !f.closest('#admin-root, #admin-modal')) return;
    e.preventDefault();
    const h = A.forms[f.dataset.form];
    if (!h) return;
    const btn = f.querySelector('button:not([type=button])');
    if (btn) { if (btn.disabled) return; btn.disabled = true; }
    Promise.resolve(h(f, new FormData(f))).catch(handle).finally(() => { if (btn) btn.disabled = false; });
  });
  document.addEventListener('input', filterHandler);
  document.addEventListener('change', filterHandler);
  function filterHandler(e) {
    const el = e.target.closest('[data-filter]');
    if (!el || !el.closest('#admin-root')) return;
    const [mod, key] = el.dataset.filter.split('.');
    ui(mod)[key] = el.value;
    const m = A.modules[mod];
    if (m && m.refresh) safe(m.refresh());
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
  document.addEventListener('click', (e) => {
    if (e.target.id === 'admin-modal') closeModal();
  });

  const setErr = (f, msg) => { const p = f.querySelector('[data-error]'); if (p) p.textContent = msg || ''; };

  A.forms.setup = async (f, fd) => {
    setErr(f, '');
    if (fd.get('password') !== fd.get('password2')) return setErr(f, 'Kata sandi tidak sama.');
    try {
      await Api.post('/auth/setup', { token: fd.get('token'), name: fd.get('name'), username: fd.get('username'), password: fd.get('password') }, { noAuthHook: true });
      A.view = 'dashboard';
      render();
    } catch (err) {
      setErr(f, err.message);
    }
  };
  A.forms.login = async (f, fd) => {
    setErr(f, '');
    try {
      await Api.post('/auth/login', { username: fd.get('username'), password: fd.get('password') }, { noAuthHook: true });
      A.view = 'dashboard';
      A.ui = {};
      render();
    } catch (err) {
      setErr(f, err.message);
    }
  };
  A.forms['change-pw'] = async (f, fd) => {
    setErr(f, '');
    if (fd.get('new1') !== fd.get('new2')) return setErr(f, 'Kata sandi baru tidak sama.');
    try {
      await Api.post('/auth/change-password', { oldPassword: fd.get('old'), newPassword: fd.get('new1') });
    } catch (err) {
      return setErr(f, err.message);
    }
    f.reset();
    const forced = f.closest('#admin-root') && A.user && A.user.mustChange;
    if (forced) render(); else toast('Kata sandi berhasil diubah.');
  };

  A.actions.nav = (d) => { A.view = d.view; renderContent(); window.scrollTo({ top: 0, behavior: 'smooth' }); const nav = document.querySelector('[aria-label="Menu admin"]'); if (nav) nav.querySelectorAll('.admin-nav').forEach((b) => b.classList.toggle('active', b.dataset.view === d.view)); };
  A.actions['close-modal'] = closeModal;
  A.actions['confirm-yes'] = () => { const fn = A._confirm; closeModal(); if (fn) return fn(); };
  A.actions.retry = () => render();
  A.actions['retry-content'] = () => renderContent();
  async function logout(msg) {
    try { await Api.post('/auth/logout', {}, { noAuthHook: true }); } catch { /* sesi mungkin sudah habis */ }
    A.user = null; A.perms = []; A.ui = {};
    closeModal();
    render(typeof msg === 'string' ? msg : undefined);
  }
  A.actions.logout = () => logout();

  // Tutup sesi di sisi klien bila tidak ada aktivitas 15 menit (server menegakkan batas yang sama).
  let lastActive = Date.now();
  ['click', 'keydown', 'input'].forEach((ev) => document.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
  setInterval(() => {
    const sec = document.getElementById('section-admin');
    if (A.user && sec && !sec.classList.contains('hidden') && Date.now() - lastActive > 15 * 60_000) logout('Sesi berakhir karena tidak ada aktivitas.');
  }, 30_000);

  // ================= MODULE: dashboard =================
  A.modules.dashboard = {
    async load() {
      const [dash, extra] = await Promise.all([
        Api.get('/admin/dashboard'),
        can('audit.view') ? Api.get('/admin/audit', { limit: 7 }) : can('donasi.view') ? Api.get('/admin/donations', { limit: 7 }) : Promise.resolve(null),
      ]);
      return { dash, extra };
    },
    render() {
      const { dash: d, extra } = this.d;
      const tile = (label, val, sub, cls) => `<div class="stat-tile-sm ${cls}"><p class="text-xs opacity-80">${label}</p><p class="font-display text-xl min-[420px]:text-2xl sm:text-3xl mt-2 whitespace-nowrap">${val}</p><p class="text-xs opacity-80 mt-1">${sub}</p></div>`;
      const tiles = [];
      if (d.balance !== undefined) {
        tiles.push(tile('Saldo kas', money(d.balance), 'Pemasukan − pengeluaran', 'bg-[#2f46d6] text-white'));
        tiles.push(tile('Pemasukan bulan ini', money(d.monthIn), 'Disetujui', 'bg-[#ffc933] text-[#141e7a]'));
        tiles.push(tile('Pengeluaran bulan ini', money(d.monthOut), 'Disetujui', 'bg-[#bde6fb] text-[#141e7a]'));
      }
      if (d.totalDonors !== undefined) tiles.push(tile('Donatur terdata', Number(d.totalDonors).toLocaleString('id-ID'), d.activeCampaigns + ' program aktif', 'bg-[#fbd0f2] text-[#141e7a]'));
      else tiles.push(tile('Program aktif', d.activeCampaigns, 'Tayang di situs', 'bg-[#fbd0f2] text-[#141e7a]'));
      if (d.openTrackings !== undefined && d.balance === undefined) tiles.unshift(tile('Resi diproses', d.openTrackings, 'Belum selesai', 'bg-[#2f46d6] text-white'));

      const todo = [];
      if (can('donasi.manage') && d.pendingDonations) todo.push(['donasi', `${d.pendingDonations} donasi menunggu verifikasi`]);
      if (can('keuangan.approve') && d.pendingLedger) todo.push(['keuangan', `${d.pendingLedger} entri kas menunggu persetujuan`]);
      if (can('tracking.manage') && d.openTrackings) todo.push(['tracking', `${d.openTrackings} resi masih dalam proses`]);

      let recent = '';
      if (extra && extra.audit) {
        recent = extra.audit.map((a) => `<li class="py-2 border-b border-slate-100 last:border-0 text-sm"><span class="font-semibold">${esc(a.actor)}</span> <span class="text-slate-500">· ${esc(a.action)}</span> <span class="text-slate-400 text-xs block">${fdt(a.ts)} ${esc(a.detail)}</span></li>`).join('');
      } else if (extra && extra.donations) {
        recent = extra.donations.map((t) => `<li class="py-2 border-b border-slate-100 last:border-0 text-sm flex justify-between gap-3"><span>${esc(t.name)} <span class="text-slate-400">· ${esc(t.campaign || 'Umum')}</span></span><span class="font-semibold">${money(t.amount)}</span></li>`).join('');
      }
      const charts = d.cashflow ? `<div class="grid lg:grid-cols-3 gap-2">
          ${card('<h3 class="font-semibold text-slate-800 mb-3">Arus kas 6 bulan terakhir</h3><div class="h-64"><canvas id="ch-cash"></canvas></div>', 'lg:col-span-2')}
          ${card('<h3 class="font-semibold text-slate-800 mb-3">Pengeluaran per kategori</h3><div class="h-64"><canvas id="ch-cat"></canvas></div>')}
        </div>` : '';
      return `${pageHead('Dasbor', 'Ringkasan operasional yayasan.')}
        <div class="grid grid-cols-2 xl:grid-cols-4 gap-2 mb-2">${tiles.join('')}</div>
        ${charts}
        <div class="grid lg:grid-cols-2 gap-2 mt-2">
          ${card(`<h3 class="font-semibold text-slate-800 mb-3">Perlu tindakan</h3>${todo.length ? todo.map((t) => `<button data-act="nav" data-view="${t[0]}" class="w-full flex items-center justify-between p-3 rounded-xl bg-amber-50 text-amber-900 text-sm mb-2 hover:bg-amber-100"><span>${esc(t[1])}</span>${icon('arrow-right')}</button>`).join('') : '<p class="text-sm text-slate-400">Tidak ada tugas tertunda. 🎉</p>'}`)}
          ${extra ? card(`<h3 class="font-semibold text-slate-800 mb-1">${can('audit.view') ? 'Aktivitas terbaru' : 'Donasi terbaru'}</h3><ul>${recent || '<li class="text-sm text-slate-400 py-3">Belum ada aktivitas.</li>'}</ul>`) : ''}
        </div>`;
    },
    after() {
      const d = this.d.dash;
      if (!window.Chart || !d.cashflow) return;
      const labels = d.cashflow.map((c) => new Date(c.monthStart + 10 * 3600_000).toLocaleDateString('id-ID', { month: 'short' }));
      const c1 = $('#ch-cash');
      if (c1) A.charts.push(new Chart(c1, { type: 'bar', data: { labels, datasets: [{ label: 'Pemasukan', data: d.cashflow.map((c) => c.in), backgroundColor: '#2f46d6', borderRadius: 6 }, { label: 'Pengeluaran', data: d.cashflow.map((c) => c.out), backgroundColor: '#ffc933', borderRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, scales: { y: { ticks: { callback: (v) => (v / 1e6) + ' jt' } } }, plugins: { tooltip: { callbacks: { label: (c) => c.dataset.label + ': ' + money(c.parsed.y) } } } } }));
      const c2 = $('#ch-cat');
      const cats = d.expenseByCategory || [];
      if (c2) A.charts.push(new Chart(c2, { type: 'doughnut', data: { labels: cats.length ? cats.map((x) => x.category) : ['Belum ada data'], datasets: [{ data: cats.length ? cats.map((x) => x.total) : [1], backgroundColor: ['#2f46d6', '#ffc933', '#38bdf8', '#fbd0f2', '#141e7a', '#10b981', '#94a3b8'], borderWidth: 2, borderColor: '#fff' }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } } }));
    },
  };

  // ================= MODULE: donasi =================
  A.modules.donasi = {
    async load() {
      const [dana, barang] = await Promise.all([Api.get('/admin/donations', { limit: 1000 }), Api.get('/admin/inkind')]);
      return { donations: dana.donations, inkind: barang.inkind };
    },
    render() {
      const s = ui('donasi', { tab: 'dana', q: '', status: '', program: '' });
      const tabs = `<div class="flex gap-2 mb-4">${[['dana', 'Donasi Dana'], ['barang', 'Donasi Barang']].map(([k, l]) => `<button data-act="donasi-tab" data-tab="${k}" class="a-tab ${s.tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
      const actions = (s.tab === 'dana' ? `${can('donasi.manage') ? `<button data-act="donasi-add" class="a-btn">${icon('plus')}Catat donasi manual</button>` : ''}<button data-act="donasi-csv" class="a-btn-ghost">${icon('download')}Ekspor CSV</button>` : '');
      const progs = [...new Set(this.d.donations.map((t) => t.campaign || 'Umum'))];
      const filters = s.tab === 'dana' ? `<div class="grid sm:grid-cols-3 gap-2 mb-4">
          <input data-filter="donasi.q" value="${esc(s.q)}" placeholder="Cari nama / ID transaksi…" class="a-input" aria-label="Cari">
          <select data-filter="donasi.status" class="a-input" aria-label="Status"><option value="">Semua status</option>${opts(['Berhasil', 'Menunggu', 'Ditolak'], s.status)}</select>
          <select data-filter="donasi.program" class="a-input" aria-label="Program"><option value="">Semua program</option>${opts(progs, s.program)}</select></div>` : '';
      return `${pageHead('Kelola Donasi', 'Verifikasi, catat, dan telusuri seluruh donasi masuk.', actions)}${tabs}${card(`${filters}<div id="donasi-table">${this.table()}</div>`)}`;
    },
    refresh() { const el = $('#donasi-table'); if (el) { el.innerHTML = this.table(); if (window.lucide) lucide.createIcons(); } },
    list() {
      const s = ui('donasi');
      const q = (s.q || '').toLowerCase();
      return this.d.donations.filter((t) => (!s.status || t.status === s.status) && (!s.program || (t.campaign || 'Umum') === s.program) && (!q || (t.name + ' ' + t.id).toLowerCase().includes(q)));
    },
    table() {
      const s = ui('donasi');
      if (s.tab === 'barang') {
        const rows = this.d.inkind.map((t) => `<tr><td class="a-td font-mono font-bold text-sky-600">${esc(t.token)}</td><td class="a-td">${esc(t.donorName)}</td><td class="a-td">${esc(t.category)}</td><td class="a-td">${esc(t.quantity)}</td><td class="a-td"><span class="a-badge ${t.currentStep >= 4 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">${esc(t.statusLabel)}</span></td><td class="a-td">${fdate(t.createdTs)}</td></tr>`).join('');
        return table(['Resi', 'Donatur', 'Kategori', 'Jumlah', 'Status', 'Tanggal'], rows, 'Belum ada donasi barang.') + '<p class="text-xs text-slate-400 mt-3">Perbarui tahap pengiriman di menu “Pelacakan Donasi”.</p>';
      }
      const rows = this.list().map((t) => `<tr><td class="a-td font-mono text-xs font-semibold">${esc(t.id)}</td><td class="a-td text-slate-500">${fdt(t.ts)}</td><td class="a-td font-semibold">${esc(t.name)}</td><td class="a-td">${esc(t.campaign || 'Umum')}</td><td class="a-td font-bold">${money(t.amount)}</td><td class="a-td">${esc(t.method)}</td><td class="a-td">${statusBadge(t.status)}${t.reason ? `<span class="block text-[11px] text-slate-400">${esc(t.reason)}</span>` : ''}</td>
        <td class="a-td whitespace-nowrap">${t.status === 'Menunggu' && can('donasi.manage') ? `<button data-act="don-verify" data-id="${esc(t.id)}" class="a-mini ok">Verifikasi</button> <button data-act="don-reject" data-id="${esc(t.id)}" class="a-mini bad">Tolak</button>` : ''} ${t.status === 'Berhasil' ? `<button data-act="don-receipt" data-id="${esc(t.id)}" class="a-mini">Struk</button>` : ''}</td></tr>`).join('');
      return table(['ID', 'Waktu', 'Donatur', 'Program', 'Nominal', 'Metode', 'Status', 'Aksi'], rows, 'Tidak ada donasi yang cocok.');
    },
  };
  A.actions['donasi-tab'] = (d) => { ui('donasi').tab = d.tab; return renderContent(); };
  A.actions['donasi-csv'] = () => {
    A.csv('donasi-dana.csv', [['ID', 'Waktu', 'Donatur', 'Kontak', 'Program', 'Nominal', 'Metode', 'Status'], ...A.modules.donasi.list().map((t) => [t.id, new Date(t.ts).toISOString(), t.name, t.contact, t.campaign || 'Umum', t.amount, t.method, t.status])]);
  };
  A.actions['donasi-add'] = async () => {
    if (!need('donasi.manage')) return;
    const { campaigns } = await Api.get('/public/campaigns');
    openModal('Catat donasi manual', `<form data-form="donasi-add" class="grid sm:grid-cols-2 gap-3">
      ${field('Nama donatur', '<input name="name" required maxlength="80" class="a-input">')}
      ${field('Kontak (opsional)', '<input name="contact" maxlength="60" class="a-input">')}
      ${field('Program', `<select name="campaign" class="a-input"><option value="">Umum (tanpa program)</option>${opts(campaigns.map((c) => [c.id, c.title]))}</select>`)}
      ${field('Nominal (Rp)', '<input name="amount" type="number" min="1000" max="10000000000" step="1" required class="a-input">')}
      ${field('Metode', `<select name="method" class="a-input">${opts(A.meta.adminMethods)}</select>`)}
      ${field('Status', `<select name="status" class="a-input">${opts(['Menunggu', 'Berhasil'])}</select>`, 'Pilih “Berhasil” jika dana sudah dipastikan masuk.')}
      <div class="sm:col-span-2 flex justify-end gap-2 mt-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['donasi-add'] = async (f, fd) => {
    const amount = Math.round(Number(fd.get('amount')));
    if (!(amount >= 1000)) return toast('Nominal tidak valid.', 'err');
    const r = await Api.post('/admin/donations', { name: String(fd.get('name')).trim(), contact: String(fd.get('contact')).trim(), campaignId: fd.get('campaign') ? Number(fd.get('campaign')) : undefined, amount, method: fd.get('method'), status: fd.get('status') });
    closeModal(); toast('Donasi dicatat: ' + r.id); renderContent(); pubRefresh();
  };
  A.actions['don-verify'] = (d) => {
    if (!need('donasi.manage')) return;
    confirmBox('Verifikasi donasi ini dan masukkan ke buku kas?', async () => {
      await Api.post('/admin/donations/' + encodeURIComponent(d.id) + '/verify');
      toast('Donasi diverifikasi.'); renderContent(); pubRefresh();
    }, 'Verifikasi');
  };
  A.actions['don-reject'] = (d) => {
    if (!need('donasi.manage')) return;
    openModal('Tolak donasi', `<form data-form="don-reject" class="space-y-3"><input type="hidden" name="id" value="${esc(d.id)}">${field('Alasan penolakan', '<textarea name="reason" required maxlength="200" class="a-input" rows="3"></textarea>')}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn !bg-rose-600">Tolak donasi</button></div></form>`);
  };
  A.forms['don-reject'] = async (f, fd) => {
    await Api.post('/admin/donations/' + encodeURIComponent(fd.get('id')) + '/reject', { reason: String(fd.get('reason')).trim() });
    closeModal(); toast('Donasi ditolak.'); renderContent();
  };
  A.actions['don-receipt'] = (d) => {
    const t = A.modules.donasi.d.donations.find((x) => x.id === d.id);
    if (!t) return;
    openModal('Bukti donasi', `<div id="receipt-print" class="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center space-y-2"><img src="img/logo.png" alt="" class="h-10 mx-auto"><p class="text-xs text-slate-500">E-Receipt resmi donasi</p><p class="font-mono font-bold">${esc(t.id)}</p>
      <div class="text-left text-sm border-t border-b border-slate-200 py-3 space-y-1"><p><span class="text-slate-500">Tanggal:</span> ${fdt(t.ts)}</p><p><span class="text-slate-500">Donatur:</span> ${esc(t.name)}</p><p><span class="text-slate-500">Program:</span> ${esc(t.campaign || 'Umum')}</p><p><span class="text-slate-500">Metode:</span> ${esc(t.method)}</p><p class="text-lg font-bold">${money(t.amount)}</p></div>
      <p class="text-xs italic text-slate-500">Terima kasih. Semoga menjadi berkat bagi banyak orang.</p></div>
      <div class="flex justify-end mt-4"><button data-act="print-area" data-sel="#receipt-print" class="a-btn">${icon('printer')}Cetak</button></div>`);
  };
  A.actions['print-area'] = (d) => {
    document.querySelectorAll('.print-area').forEach((x) => x.classList.remove('print-area'));
    const el = $(d.sel);
    if (!el) return;
    el.classList.add('print-area');
    document.body.classList.add('printing-area');
    window.print();
    setTimeout(() => { document.body.classList.remove('printing-area'); el.classList.remove('print-area'); }, 500);
  };

  // ================= MODULE: donatur =================
  A.modules.donatur = {
    load: () => Api.get('/admin/donors'),
    data() {
      const q = (ui('donatur', { q: '' }).q || '').toLowerCase();
      return this.d.donors.filter((g) => !q || g.name.toLowerCase().includes(q));
    },
    render() {
      const s = ui('donatur', { q: '' });
      return `${pageHead('Donatur', 'Rekap donatur dari donasi dana yang berhasil (donasi anonim tidak ditampilkan). Data pribadi — jangan dibagikan.', `<button data-act="donatur-csv" class="a-btn-ghost">${icon('download')}Ekspor CSV</button>`)}${card(`<input data-filter="donatur.q" value="${esc(s.q)}" placeholder="Cari nama donatur…" class="a-input mb-4 max-w-sm" aria-label="Cari donatur"><div id="donatur-table">${this.table()}</div>`)}`;
    },
    refresh() { const el = $('#donatur-table'); if (el) el.innerHTML = this.table(); },
    table() {
      const rows = this.data().map((g) => `<tr><td class="a-td font-semibold">${esc(g.name)}</td><td class="a-td">${esc(g.contact || '—')}</td><td class="a-td">${g.count}×</td><td class="a-td font-bold">${money(g.total)}</td><td class="a-td">${fdate(g.lastTs)}</td></tr>`).join('');
      return table(['Donatur', 'Kontak', 'Donasi', 'Total', 'Terakhir'], rows);
    },
  };
  A.actions['donatur-csv'] = () => {
    if (!need('donatur.view')) return;
    A.csv('donatur.csv', [['Donatur', 'Kontak', 'Jumlah donasi', 'Total', 'Terakhir'], ...A.modules.donatur.data().map((g) => [g.name, g.contact, g.count, g.total, new Date(g.lastTs).toISOString()])]);
  };

  // ================= MODULE: keuangan =================
  A.modules.keuangan = {
    async load() {
      if (!can('keuangan.view')) return { ledger: [], totals: null, budgets: [] };
      const [l, b] = await Promise.all([Api.get('/admin/ledger', { limit: 2000 }), Api.get('/admin/budgets')]);
      return { ledger: l.ledger, totals: l.totals, budgets: b.budgets };
    },
    render() {
      const s = ui('keuangan', { tab: 'kas', q: '', type: '', cat: '', status: '' });
      const addBtn = can('keuangan.manage') || can('keuangan.submit') ? `<button data-act="kas-add" class="a-btn">${icon('plus')}Catat transaksi</button>` : '';
      if (!can('keuangan.view')) {
        return `${pageHead('Keuangan', 'Ajukan pengeluaran untuk disetujui Bendahara.', addBtn)}${card('<p class="text-sm text-slate-600">Peran Anda dapat mengajukan pengeluaran, tetapi tidak melihat buku kas. Transaksi yang Anda catat akan berstatus <b>Menunggu</b> hingga disetujui Bendahara / Super Admin.</p>')}`;
      }
      const t = this.d.totals;
      const tile = (l, v, c) => `<div class="stat-tile-sm ${c}"><p class="text-xs opacity-80">${l}</p><p class="font-display text-xl min-[420px]:text-2xl mt-1 whitespace-nowrap">${v}</p></div>`;
      const acts = `${addBtn}<button data-act="kas-csv" class="a-btn-ghost">${icon('download')}Ekspor CSV</button>`;
      const tabs = `<div class="flex gap-2 mb-4">${[['kas', 'Buku Kas'], ['anggaran', 'Anggaran & Realisasi']].map(([k, l]) => `<button data-act="keu-tab" data-tab="${k}" class="a-tab ${s.tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
      const allCats = [...A.meta.ledgerIn, ...A.meta.ledgerOut.filter((c) => !A.meta.ledgerIn.includes(c))];
      const filters = s.tab === 'kas' ? `<div class="grid sm:grid-cols-4 gap-2 mb-4"><input data-filter="keuangan.q" value="${esc(s.q)}" placeholder="Cari keterangan / ref…" class="a-input" aria-label="Cari">
        <select data-filter="keuangan.type" class="a-input" aria-label="Jenis"><option value="">Masuk & keluar</option>${opts([['in', 'Pemasukan'], ['out', 'Pengeluaran']], s.type)}</select>
        <select data-filter="keuangan.cat" class="a-input" aria-label="Kategori"><option value="">Semua kategori</option>${opts(allCats, s.cat)}</select>
        <select data-filter="keuangan.status" class="a-input" aria-label="Status"><option value="">Semua status</option>${opts(['Disetujui', 'Menunggu', 'Ditolak', 'Dibatalkan'], s.status)}</select></div>` : '';
      return `${pageHead('Keuangan', 'Buku kas, persetujuan pengeluaran, dan anggaran program.', acts)}
        <div class="grid grid-cols-2 xl:grid-cols-4 gap-2 mb-2">${tile('Saldo kas', money(t.balance), 'bg-[#2f46d6] text-white')}${tile('Total pemasukan', money(t.in), 'bg-[#ffc933] text-[#141e7a]')}${tile('Total pengeluaran', money(t.out), 'bg-[#bde6fb] text-[#141e7a]')}${tile('Menunggu persetujuan', t.pending + ' entri', 'bg-[#fbd0f2] text-[#141e7a]')}</div>
        ${card(`${tabs}${filters}<div id="keu-table">${this.table()}</div>`)}`;
    },
    refresh() { const el = $('#keu-table'); if (el) { el.innerHTML = this.table(); if (window.lucide) lucide.createIcons(); } },
    list() {
      const s = ui('keuangan');
      const q = (s.q || '').toLowerCase();
      return this.d.ledger.filter((l) => (!s.type || l.type === s.type) && (!s.cat || l.category === s.cat) && (!s.status || l.status === s.status) && (!q || (l.desc + ' ' + l.ref + ' ' + l.program).toLowerCase().includes(q)));
    },
    table() {
      const s = ui('keuangan');
      if (s.tab === 'anggaran') {
        const rows = this.d.budgets.filter((b) => b.budget > 0 || (b.category !== 'Lain-lain' && b.category !== 'Honor & Transport Relawan')).map(({ category: c, budget: bud, spent: real }) => {
          const pct = bud ? Math.min(100, Math.round((real / bud) * 100)) : 0;
          const over = bud && real > bud;
          return `<tr><td class="a-td font-semibold">${esc(c)}</td><td class="a-td">${money(bud)}</td><td class="a-td">${money(real)}</td><td class="a-td ${over ? 'text-rose-600 font-bold' : ''}">${money(bud - real)}</td><td class="a-td w-48"><div class="h-2.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full ${over ? 'bg-rose-500' : 'bg-[#2f46d6]'}" style="width:${pct}%"></div></div><span class="text-[11px] text-slate-500">${bud ? Math.round((real / bud) * 100) + '%' : '—'}</span></td><td class="a-td">${can('keuangan.manage') ? `<button data-act="budget-edit" data-cat="${esc(c)}" data-amount="${bud}" class="a-mini">Ubah</button>` : ''}</td></tr>`;
        }).join('');
        return table(['Kategori', 'Anggaran', 'Realisasi', 'Sisa', 'Penyerapan', ''], rows);
      }
      const rows = this.list().map((l) => `<tr><td class="a-td whitespace-nowrap text-slate-500">${fdate(l.ts)}</td><td class="a-td"><span class="a-badge ${l.type === 'in' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${l.type === 'in' ? 'Masuk' : 'Keluar'}</span></td><td class="a-td">${esc(l.category)}</td><td class="a-td max-w-[260px]">${esc(l.desc)}${l.reason ? `<span class="block text-[11px] text-slate-400">Alasan: ${esc(l.reason)}</span>` : ''}</td><td class="a-td font-mono text-xs">${esc(l.ref)}</td><td class="a-td font-bold whitespace-nowrap ${l.type === 'in' ? 'text-emerald-600' : 'text-rose-600'}">${l.type === 'in' ? '+' : '−'}${money(l.amount)}</td><td class="a-td">${statusBadge(l.status)}</td><td class="a-td text-xs text-slate-500">${esc(l.by)}</td>
        <td class="a-td whitespace-nowrap">${l.status === 'Menunggu' && can('keuangan.approve') ? `<button data-act="kas-approve" data-id="${esc(l.id)}" class="a-mini ok">Setujui</button> <button data-act="kas-reject" data-id="${esc(l.id)}" class="a-mini bad">Tolak</button>` : ''}${l.status === 'Disetujui' && can('keuangan.manage') && l.by !== 'sistem' ? ` <button data-act="kas-void" data-id="${esc(l.id)}" class="a-mini">Batalkan</button>` : ''}</td></tr>`).join('');
      return table(['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Ref', 'Nominal', 'Status', 'Oleh', 'Aksi'], rows, 'Tidak ada transaksi.');
    },
  };
  A.actions['keu-tab'] = (d) => { ui('keuangan').tab = d.tab; return renderContent(); };
  A.actions['kas-csv'] = () => {
    if (!need('keuangan.view')) return;
    A.csv('buku-kas.csv', [['Tanggal', 'Jenis', 'Kategori', 'Program', 'Keterangan', 'Ref', 'Nominal', 'Status', 'Oleh'], ...A.modules.keuangan.list().map((l) => [new Date(l.ts).toISOString().slice(0, 10), l.type === 'in' ? 'Masuk' : 'Keluar', l.category, l.program, l.desc, l.ref, l.amount, l.status, l.by])]);
  };
  const catOptions = (type) => opts(type === 'in' ? A.meta.ledgerIn : A.meta.ledgerOut);
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'kas-type') return;
    const cat = document.getElementById('kas-cat');
    if (cat) cat.innerHTML = catOptions(e.target.value);
  });
  A.actions['kas-add'] = async () => {
    if (!can('keuangan.manage') && !can('keuangan.submit')) return need('keuangan.manage');
    const onlyOut = !can('keuangan.manage');
    const { campaigns } = await Api.get('/public/campaigns');
    openModal('Catat transaksi kas', `<form data-form="kas-add" class="grid sm:grid-cols-2 gap-3">
      ${field('Jenis', `<select name="type" class="a-input" id="kas-type">${onlyOut ? opts([['out', 'Pengeluaran']]) : opts([['in', 'Pemasukan'], ['out', 'Pengeluaran']], 'out')}</select>`)}
      ${field('Tanggal', `<input name="date" type="date" required class="a-input" value="${ymd(new Date())}">`)}
      ${field('Kategori', `<select name="category" id="kas-cat" class="a-input">${catOptions('out')}</select>`, 'Daftar kategori menyesuaikan jenis transaksi.')}
      ${field('Nominal (Rp)', '<input name="amount" type="number" min="1" max="10000000000" required class="a-input">')}
      <div class="sm:col-span-2">${field('Keterangan', '<input name="desc" required maxlength="160" class="a-input">')}</div>
      ${field('No. bukti / referensi', '<input name="ref" maxlength="40" class="a-input" placeholder="Mis. nota/kuitansi">')}
      ${field('Program terkait (opsional)', `<select name="program" class="a-input"><option value="">—</option>${opts(campaigns.map((c) => c.title))}</select>`)}
      <p class="sm:col-span-2 text-xs text-slate-500">${can('keuangan.approve') ? 'Transaksi Anda langsung berstatus Disetujui.' : 'Transaksi akan berstatus Menunggu hingga disetujui Bendahara / Super Admin.'}</p>
      <div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['kas-add'] = async (f, fd) => {
    const amount = Math.round(Number(fd.get('amount')));
    if (!(amount > 0)) return toast('Nominal tidak valid.', 'err');
    const r = await Api.post('/admin/ledger', { type: fd.get('type'), category: fd.get('category'), date: fd.get('date'), amount, desc: String(fd.get('desc')).trim(), ref: String(fd.get('ref')).trim(), program: fd.get('program') });
    closeModal(); toast('Transaksi dicatat (' + r.status + ').'); renderContent();
  };
  A.actions['kas-approve'] = async (d) => {
    if (!need('keuangan.approve')) return;
    await Api.post('/admin/ledger/' + encodeURIComponent(d.id) + '/approve');
    toast('Disetujui.'); renderContent();
  };
  A.actions['kas-reject'] = (d) => {
    if (!need('keuangan.approve')) return;
    openModal('Tolak entri kas', `<form data-form="kas-status" class="space-y-3"><input type="hidden" name="id" value="${esc(d.id)}"><input type="hidden" name="to" value="reject">${field('Alasan', '<textarea name="reason" required maxlength="200" rows="3" class="a-input"></textarea>')}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn !bg-rose-600">Tolak</button></div></form>`);
  };
  A.actions['kas-void'] = (d) => {
    if (!need('keuangan.manage')) return;
    openModal('Batalkan entri kas', `<form data-form="kas-status" class="space-y-3"><p class="text-sm text-slate-600">Entri tidak dihapus; ditandai Dibatalkan dan dikeluarkan dari saldo, tercatat di log audit.</p><input type="hidden" name="id" value="${esc(d.id)}"><input type="hidden" name="to" value="void">${field('Alasan pembatalan', '<textarea name="reason" required maxlength="200" rows="3" class="a-input"></textarea>')}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn !bg-rose-600">Batalkan entri</button></div></form>`);
  };
  A.forms['kas-status'] = async (f, fd) => {
    const to = fd.get('to') === 'void' ? 'void' : 'reject';
    await Api.post('/admin/ledger/' + encodeURIComponent(fd.get('id')) + '/' + to, { reason: String(fd.get('reason')).trim() });
    closeModal(); toast(to === 'void' ? 'Entri dibatalkan.' : 'Entri ditolak.'); renderContent();
  };
  A.actions['budget-edit'] = (d) => {
    if (!need('keuangan.manage')) return;
    openModal('Ubah anggaran', `<form data-form="budget-edit" class="space-y-3"><input type="hidden" name="cat" value="${esc(d.cat)}"><p class="font-semibold">${esc(d.cat)}</p>${field('Anggaran (Rp)', `<input name="amount" type="number" min="0" max="10000000000" required class="a-input" value="${esc(d.amount || 0)}">`)}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['budget-edit'] = async (f, fd) => {
    await Api.put('/admin/budgets/' + encodeURIComponent(fd.get('cat')), { amount: Math.max(0, Math.round(Number(fd.get('amount')) || 0)) });
    closeModal(); toast('Anggaran disimpan.'); renderContent();
  };

  return A;
})();
