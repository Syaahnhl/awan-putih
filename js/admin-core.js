/**
 * Awan Putih Foundation — Portal Admin (inti)
 * Shell, login/setup, helper, dashboard, donasi, donatur, keuangan.
 * Modul lain ada di admin-modules.js.
 */
const Admin = (() => {
  const A = { modules: {}, actions: {}, forms: {}, view: 'dashboard', ui: {}, charts: [], user: null };
  const D = () => Store.get();

  // ---------- helpers ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => formatRupiah(Number(n) || 0);
  const fdate = (t) => (t ? new Date(t).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  const fdt = (t) => (t ? new Date(t).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  const $ = (s, r = document) => r.querySelector(s);
  const ui = (k, d = {}) => (A.ui[k] = A.ui[k] || d);
  const can = (p) => Auth.can(p);
  const roleLabel = (r) => (Auth.ROLES[r] ? Auth.ROLES[r].label : r);
  const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
  const icon = (n, c = 'w-4 h-4') => `<i data-lucide="${n}" class="${c}"></i>`;

  A.esc = esc; A.money = money; A.fdate = fdate; A.fdt = fdt; A.$ = $; A.ui = A.ui; A.uiGet = ui; A.can = can; A.roleLabel = roleLabel; A.sum = sum; A.icon = icon;

  function need(perm) {
    if (!can(perm)) {
      toast('Anda tidak memiliki izin untuk aksi ini.', 'err');
      return false;
    }
    return true;
  }
  A.need = need;

  function log(action, detail) {
    Store.audit(A.user ? A.user.username : 'anonim', action, detail);
  }
  A.log = log;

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
    const blob = new Blob(['﻿' + rows.map((r) => r.map(safe).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  A.csv = csv;

  function range(key) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const r = {
      bulan_ini: [new Date(y, m, 1), new Date(y, m + 1, 1)],
      bulan_lalu: [new Date(y, m - 1, 1), new Date(y, m, 1)],
      tiga_bulan: [new Date(y, m - 2, 1), new Date(y, m + 1, 1)],
      tahun_ini: [new Date(y, 0, 1), new Date(y + 1, 0, 1)],
      semua: [new Date(2000, 0, 1), new Date(2100, 0, 1)],
    }[key];
    return r ? [r[0].getTime(), r[1].getTime()] : [0, 8.64e15];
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

  function destroyCharts() {
    A.charts.forEach((c) => { try { c.destroy(); } catch (e) { /* noop */ } });
    A.charts = [];
  }

  // ---------- finance calculations ----------
  const ledgerOK = () => D().ledger.filter((l) => l.status === 'Disetujui');
  A.fin = () => {
    const ok = ledgerOK();
    const inn = sum(ok.filter((l) => l.type === 'in'), (l) => l.amount);
    const out = sum(ok.filter((l) => l.type === 'out'), (l) => l.amount);
    return { in: inn, out, saldo: inn - out };
  };
  A.finBetween = (from, to) => {
    const ok = ledgerOK().filter((l) => l.ts >= from && l.ts < to);
    return { in: sum(ok.filter((l) => l.type === 'in'), (l) => l.amount), out: sum(ok.filter((l) => l.type === 'out'), (l) => l.amount) };
  };

  // ---------- views: auth ----------
  const authShell = (inner) => `<div class="min-h-[70vh] flex items-center justify-center px-2"><div class="w-full max-w-md bg-white rounded-[28px] p-7 sm:p-9">${inner}</div></div>`;
  const noteDemo = `<p class="text-[11px] text-slate-400 mt-5 leading-relaxed">Mode prototipe: data & akun tersimpan di browser ini (localStorage). Untuk penggunaan nyata, autentikasi dan database harus dipindahkan ke server.</p>`;

  function setupView() {
    return authShell(`<div class="text-center mb-6"><div class="w-14 h-14 rounded-2xl bg-sky-100 text-sky-600 mx-auto flex items-center justify-center mb-3">${icon('shield-plus', 'w-7 h-7')}</div>
      <h2 class="font-display uppercase text-2xl text-[#141e7a]">Setup Portal Admin</h2><p class="text-sm text-slate-500 mt-1">Buat akun Super Admin pertama. Tidak ada akun bawaan.</p></div>
      <form data-form="setup" class="space-y-3" autocomplete="off">
        ${field('Nama lengkap', '<input name="name" required class="a-input" maxlength="80">')}
        ${field('Username', '<input name="username" required class="a-input" maxlength="30" autocapitalize="none" autocomplete="username">', 'Huruf kecil, angka, titik, strip, garis bawah (3–30).')}
        ${field('Kata sandi', '<input name="password" type="password" required class="a-input" autocomplete="new-password">', 'Min. 10 karakter, huruf besar & kecil, angka, dan simbol.')}
        ${field('Ulangi kata sandi', '<input name="password2" type="password" required class="a-input" autocomplete="new-password">')}
        <p class="text-rose-600 text-sm min-h-[1.25rem]" data-error></p>
        <button class="a-btn w-full justify-center py-3">Buat akun & masuk</button>
      </form>${noteDemo}`);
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
      </form>${noteDemo}`);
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
        <div class="flex items-center gap-3 p-2 lg:mb-3"><div class="w-11 h-11 rounded-full bg-[#ffc933] text-[#141e7a] font-display text-lg flex items-center justify-center shrink-0">${esc(u.name.trim()[0].toUpperCase())}</div>
          <div class="min-w-0 flex-1"><p class="font-semibold truncate">${esc(u.name)}</p><p class="text-xs text-white/70">${esc(roleLabel(u.role))}</p></div>
          <button data-act="logout" class="lg:hidden w-10 h-10 rounded-full bg-white/10 flex items-center justify-center shrink-0" aria-label="Keluar">${icon('log-out', 'w-5 h-5')}</button></div>
        <nav class="flex lg:grid lg:grid-cols-1 gap-1 overflow-x-auto pb-1 lg:pb-0" aria-label="Menu admin">${nav}</nav>
        <button data-act="logout" class="admin-nav mt-3 w-full !bg-white/10 !hidden lg:!flex">${icon('log-out', 'w-5 h-5')}<span>Keluar</span></button>
        <p class="text-[11px] text-white/50 mt-3 px-2 hidden lg:block">Sesi berakhir otomatis setelah 15 menit tidak aktif.</p>
      </aside>
      <div id="admin-content" class="min-w-0"></div></div>`;
  }

  function renderContent() {
    destroyCharts();
    const entry = MENU.find((x) => x[0] === A.view);
    if (!entry || !visible(entry[3])) A.view = 'dashboard';
    const m = A.modules[A.view];
    const el = document.getElementById('admin-content');
    if (!m || !el) return;
    el.innerHTML = m.render();
    if (m.after) m.after();
    if (window.lucide) lucide.createIcons();
  }
  A.renderContent = renderContent;

  function render(msg) {
    const root = document.getElementById('admin-root');
    if (!root) return;
    destroyCharts();
    if (!Auth.cryptoOk()) {
      root.innerHTML = authShell('<h2 class="font-display text-xl text-[#141e7a] mb-2">Browser tidak didukung</h2><p class="text-sm text-slate-600">Portal admin membutuhkan Web Crypto (HTTPS atau localhost). Buka situs lewat https:// atau http://localhost.</p>');
      return;
    }
    if (!Auth.hasStaff()) { root.innerHTML = setupView(); return; }
    const user = Auth.current();
    if (!user) { A.user = null; root.innerHTML = loginView(msg); return; }
    A.user = user;
    if (user.mustChange) { root.innerHTML = forceChangeView(); return; }
    root.innerHTML = shell();
    renderContent();
  }
  A.render = render;

  A.enter = () => render();

  // ---------- global events ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !el.closest('#admin-root, #admin-modal')) return;
    const fn = A.actions[el.dataset.act];
    if (fn) fn(el.dataset, el);
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form]');
    if (!f || !f.closest('#admin-root, #admin-modal')) return;
    e.preventDefault();
    const h = A.forms[f.dataset.form];
    if (h) h(f, new FormData(f));
  });
  document.addEventListener('input', filterHandler);
  document.addEventListener('change', filterHandler);
  function filterHandler(e) {
    const el = e.target.closest('[data-filter]');
    if (!el || !el.closest('#admin-root')) return;
    const [mod, key] = el.dataset.filter.split('.');
    ui(mod)[key] = el.value;
    const m = A.modules[mod];
    if (m && m.refresh) m.refresh();
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
  document.addEventListener('click', (e) => {
    if (e.target.id === 'admin-modal') closeModal();
  });

  const setErr = (f, msg) => { const p = f.querySelector('[data-error]'); if (p) p.textContent = msg || ''; };
  const busy = (f, on) => { const b = f.querySelector('button:not([type=button])'); if (b) { b.disabled = on; b.classList.toggle('opacity-60', on); } };

  A.forms.setup = async (f, fd) => {
    setErr(f, '');
    if (fd.get('password') !== fd.get('password2')) return setErr(f, 'Kata sandi tidak sama.');
    busy(f, true);
    try {
      await Auth.setupFirstAdmin({ name: fd.get('name'), username: fd.get('username'), password: fd.get('password') });
      render();
    } catch (err) {
      setErr(f, err.message);
      busy(f, false);
    }
  };
  A.forms.login = async (f, fd) => {
    setErr(f, '');
    busy(f, true);
    const r = await Auth.login(fd.get('username'), fd.get('password'));
    if (r.ok) { A.view = 'dashboard'; render(); } else { setErr(f, r.error); busy(f, false); }
  };
  A.forms['change-pw'] = async (f, fd) => {
    setErr(f, '');
    if (fd.get('new1') !== fd.get('new2')) return setErr(f, 'Kata sandi baru tidak sama.');
    busy(f, true);
    try {
      await Auth.changePassword(A.user, fd.get('old'), fd.get('new1'));
      f.reset();
      if (f.closest('#admin-root') && A.user.mustChange === false && A.view !== 'akun') render();
      else toast('Kata sandi berhasil diubah.');
      busy(f, false);
      render();
    } catch (err) {
      setErr(f, err.message);
      busy(f, false);
    }
  };

  A.actions.nav = (d) => { A.view = d.view; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  A.actions['close-modal'] = closeModal;
  A.actions['confirm-yes'] = () => { const fn = A._confirm; closeModal(); if (fn) fn(); };
  A.actions.logout = () => { Auth.logout(); A.user = null; render(); };

  Auth.startWatchdog((reason) => { A.user = null; closeModal(); if (!document.getElementById('section-admin').classList.contains('hidden')) render(reason); });

  // ================= MODULE: dashboard =================
  A.modules.dashboard = {
    render() {
      const f = A.fin();
      const [m0, m1] = range('bulan_ini');
      const mo = A.finBetween(m0, m1);
      const pendDon = D().transactions.filter((t) => t.status === 'Menunggu').length;
      const pendExp = D().ledger.filter((l) => l.status === 'Menunggu').length;
      const active = Object.values(D().trackings).filter((t) => t.currentStep < 4).length;
      const tile = (label, val, sub, cls) => `<div class="stat-tile-sm ${cls}"><p class="text-xs opacity-80">${label}</p><p class="font-display text-xl min-[420px]:text-2xl sm:text-3xl mt-2 whitespace-nowrap">${val}</p><p class="text-xs opacity-80 mt-1">${sub}</p></div>`;
      const todo = [];
      if (can('donasi.manage') && pendDon) todo.push(['donasi', `${pendDon} donasi menunggu verifikasi`]);
      if (can('keuangan.approve') && pendExp) todo.push(['keuangan', `${pendExp} entri kas menunggu persetujuan`]);
      if (can('tracking.manage') && active) todo.push(['tracking', `${active} resi masih dalam proses`]);
      const recent = can('audit.view')
        ? D().audit.slice(0, 7).map((a) => `<li class="py-2 border-b border-slate-100 last:border-0 text-sm"><span class="font-semibold">${esc(a.user)}</span> <span class="text-slate-500">· ${esc(a.action)}</span> <span class="text-slate-400 text-xs block">${fdt(a.ts)} ${esc(a.detail)}</span></li>`).join('')
        : D().transactions.slice(0, 7).map((t) => `<li class="py-2 border-b border-slate-100 last:border-0 text-sm flex justify-between gap-3"><span>${esc(t.name)} <span class="text-slate-400">· ${esc(t.campaign)}</span></span><span class="font-semibold">${money(t.amount)}</span></li>`).join('');
      return `${pageHead('Dasbor', 'Ringkasan operasional yayasan.')}
        <div class="grid grid-cols-2 xl:grid-cols-4 gap-2 mb-2">
          ${tile('Saldo kas', money(f.saldo), 'Pemasukan − pengeluaran', 'bg-[#2f46d6] text-white')}
          ${tile('Pemasukan bulan ini', money(mo.in), 'Disetujui', 'bg-[#ffc933] text-[#141e7a]')}
          ${tile('Pengeluaran bulan ini', money(mo.out), 'Disetujui', 'bg-[#bde6fb] text-[#141e7a]')}
          ${tile('Donatur terdata', D().stats.totalDonatur.toLocaleString('id-ID'), D().campaigns.filter((c) => c.active !== false).length + ' program aktif', 'bg-[#fbd0f2] text-[#141e7a]')}
        </div>
        <div class="grid lg:grid-cols-3 gap-2">
          ${card('<h3 class="font-semibold text-slate-800 mb-3">Arus kas 6 bulan terakhir</h3><div class="h-64"><canvas id="ch-cash"></canvas></div>', 'lg:col-span-2')}
          ${card('<h3 class="font-semibold text-slate-800 mb-3">Pengeluaran per kategori</h3><div class="h-64"><canvas id="ch-cat"></canvas></div>')}
        </div>
        <div class="grid lg:grid-cols-2 gap-2 mt-2">
          ${card(`<h3 class="font-semibold text-slate-800 mb-3">Perlu tindakan</h3>${todo.length ? todo.map((t) => `<button data-act="nav" data-view="${t[0]}" class="w-full flex items-center justify-between p-3 rounded-xl bg-amber-50 text-amber-900 text-sm mb-2 hover:bg-amber-100"><span>${esc(t[1])}</span>${icon('arrow-right')}</button>`).join('') : '<p class="text-sm text-slate-400">Tidak ada tugas tertunda. 🎉</p>'}`)}
          ${card(`<h3 class="font-semibold text-slate-800 mb-1">${can('audit.view') ? 'Aktivitas terbaru' : 'Donasi terbaru'}</h3><ul>${recent || '<li class="text-sm text-slate-400 py-3">Belum ada aktivitas.</li>'}</ul>`)}
        </div>`;
    },
    after() {
      if (!window.Chart) return;
      const labels = [], inn = [], out = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const e = new Date(d.getFullYear(), d.getMonth() + 1, 1);
        const r = A.finBetween(d.getTime(), e.getTime());
        labels.push(d.toLocaleDateString('id-ID', { month: 'short' }));
        inn.push(r.in); out.push(r.out);
      }
      const c1 = $('#ch-cash');
      if (c1) A.charts.push(new Chart(c1, { type: 'bar', data: { labels, datasets: [{ label: 'Pemasukan', data: inn, backgroundColor: '#2f46d6', borderRadius: 6 }, { label: 'Pengeluaran', data: out, backgroundColor: '#ffc933', borderRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, scales: { y: { ticks: { callback: (v) => (v / 1e6) + ' jt' } } }, plugins: { tooltip: { callbacks: { label: (c) => c.dataset.label + ': ' + money(c.parsed.y) } } } } }));
      const by = {};
      ledgerOK().filter((l) => l.type === 'out').forEach((l) => (by[l.category] = (by[l.category] || 0) + l.amount));
      const c2 = $('#ch-cat');
      if (c2) A.charts.push(new Chart(c2, { type: 'doughnut', data: { labels: Object.keys(by), datasets: [{ data: Object.values(by), backgroundColor: ['#2f46d6', '#ffc933', '#38bdf8', '#fbd0f2', '#141e7a', '#10b981', '#94a3b8'], borderWidth: 2, borderColor: '#fff' }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } } }));
    },
  };

  // ================= MODULE: donasi =================
  A.modules.donasi = {
    render() {
      const s = ui('donasi', { tab: 'dana', q: '', status: '', program: '' });
      const tabs = `<div class="flex gap-2 mb-4">${[['dana', 'Donasi Dana'], ['barang', 'Donasi Barang']].map(([k, l]) => `<button data-act="donasi-tab" data-tab="${k}" class="a-tab ${s.tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
      const actions = (s.tab === 'dana' ? `${can('donasi.manage') ? `<button data-act="donasi-add" class="a-btn">${icon('plus')}Catat donasi manual</button>` : ''}<button data-act="donasi-csv" class="a-btn-ghost">${icon('download')}Ekspor CSV</button>` : '');
      const filters = s.tab === 'dana' ? `<div class="grid sm:grid-cols-3 gap-2 mb-4">
          <input data-filter="donasi.q" value="${esc(s.q)}" placeholder="Cari nama / ID transaksi…" class="a-input" aria-label="Cari">
          <select data-filter="donasi.status" class="a-input" aria-label="Status"><option value="">Semua status</option>${opts(['Berhasil', 'Menunggu', 'Ditolak'], s.status)}</select>
          <select data-filter="donasi.program" class="a-input" aria-label="Program"><option value="">Semua program</option>${opts([...new Set(D().transactions.map((t) => t.campaign))], s.program)}</select></div>` : '';
      return `${pageHead('Kelola Donasi', 'Verifikasi, catat, dan telusuri seluruh donasi masuk.', actions)}${tabs}${card(`${filters}<div id="donasi-table">${this.table()}</div>`)}`;
    },
    refresh() { const el = $('#donasi-table'); if (el) { el.innerHTML = this.table(); if (window.lucide) lucide.createIcons(); } },
    list() {
      const s = ui('donasi');
      const q = (s.q || '').toLowerCase();
      return D().transactions.filter((t) => (!s.status || t.status === s.status) && (!s.program || t.campaign === s.program) && (!q || (t.name + ' ' + t.id).toLowerCase().includes(q)));
    },
    table() {
      const s = ui('donasi');
      if (s.tab === 'barang') {
        const rows = Object.values(D().trackings).filter((t) => /barang/i.test(t.type)).sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0)).map((t) => `<tr><td class="a-td font-mono font-bold text-sky-600">${esc(t.token)}</td><td class="a-td">${esc(t.donorName)}</td><td class="a-td">${esc(t.category)}</td><td class="a-td">${esc(t.quantity)}</td><td class="a-td"><span class="a-badge ${/Selesai/.test(t.statusLabel) ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">${esc(t.statusLabel)}</span></td><td class="a-td">${fdate(t.createdTs)}</td></tr>`).join('');
        return table(['Resi', 'Donatur', 'Kategori', 'Jumlah', 'Status', 'Tanggal'], rows, 'Belum ada donasi barang.') + '<p class="text-xs text-slate-400 mt-3">Perbarui tahap pengiriman di menu “Pelacakan Donasi”.</p>';
      }
      const rows = this.list().map((t) => `<tr><td class="a-td font-mono text-xs font-semibold">${esc(t.id)}</td><td class="a-td text-slate-500">${fdt(t.ts)}</td><td class="a-td font-semibold">${esc(t.name)}</td><td class="a-td">${esc(t.campaign)}</td><td class="a-td font-bold">${money(t.amount)}</td><td class="a-td">${esc(t.method)}</td><td class="a-td">${statusBadge(t.status)}</td>
        <td class="a-td whitespace-nowrap">${t.status === 'Menunggu' && can('donasi.manage') ? `<button data-act="don-verify" data-id="${esc(t.id)}" class="a-mini ok">Verifikasi</button> <button data-act="don-reject" data-id="${esc(t.id)}" class="a-mini bad">Tolak</button>` : ''} ${t.status === 'Berhasil' ? `<button data-act="don-receipt" data-id="${esc(t.id)}" class="a-mini">Struk</button>` : ''}</td></tr>`).join('');
      return table(['ID', 'Waktu', 'Donatur', 'Program', 'Nominal', 'Metode', 'Status', 'Aksi'], rows, 'Tidak ada donasi yang cocok.');
    },
  };
  A.actions['donasi-tab'] = (d) => { ui('donasi').tab = d.tab; renderContent(); };
  A.actions['donasi-csv'] = () => {
    A.csv('donasi-dana.csv', [['ID', 'Waktu', 'Donatur', 'Kontak', 'Program', 'Nominal', 'Metode', 'Status'], ...A.modules.donasi.list().map((t) => [t.id, new Date(t.ts).toISOString(), t.name, t.contact, t.campaign, t.amount, t.method, t.status])]);
    log('donasi.ekspor', 'CSV');
  };
  A.actions['donasi-add'] = () => {
    if (!need('donasi.manage')) return;
    openModal('Catat donasi manual', `<form data-form="donasi-add" class="grid sm:grid-cols-2 gap-3">
      ${field('Nama donatur', '<input name="name" required maxlength="80" class="a-input">')}
      ${field('Kontak (opsional)', '<input name="contact" maxlength="60" class="a-input">')}
      ${field('Program', `<select name="campaign" class="a-input"><option value="">Umum (tanpa program)</option>${opts(D().campaigns.map((c) => [c.id, c.title]))}</select>`)}
      ${field('Nominal (Rp)', '<input name="amount" type="number" min="1000" max="10000000000" step="1" required class="a-input">')}
      ${field('Metode', `<select name="method" class="a-input">${opts(['Transfer Bank', 'Tunai', 'QRIS', 'E-Wallet', 'Lainnya'])}</select>`)}
      ${field('Status', `<select name="status" class="a-input">${opts(['Menunggu', 'Berhasil'])}</select>`, 'Pilih “Berhasil” jika dana sudah dipastikan masuk.')}
      <div class="sm:col-span-2 flex justify-end gap-2 mt-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['donasi-add'] = (f, fd) => {
    if (!need('donasi.manage')) return;
    const amount = Math.round(Number(fd.get('amount')));
    if (!(amount >= 1000)) return toast('Nominal tidak valid.', 'err');
    const campaign = D().campaigns.find((c) => String(c.id) === fd.get('campaign')) || null;
    const t = Store.addDonation({ name: String(fd.get('name')).trim(), contact: String(fd.get('contact')).trim(), campaign, amount, method: fd.get('method'), status: fd.get('status') });
    log('donasi.catat', t.id + ' ' + amount + ' ' + t.status);
    closeModal(); toast('Donasi dicatat: ' + t.id); renderContent();
    if (window.renderCampaigns) renderCampaigns(); if (window.updateHomeStats) updateHomeStats();
  };
  A.actions['don-verify'] = (d) => {
    if (!need('donasi.manage')) return;
    confirmBox('Verifikasi donasi ini dan masukkan ke buku kas?', () => {
      if (Store.verifyDonation(d.id, A.user.username)) { toast('Donasi diverifikasi.'); renderContent(); if (window.renderCampaigns) renderCampaigns(); if (window.updateHomeStats) updateHomeStats(); }
    }, 'Verifikasi');
  };
  A.actions['don-reject'] = (d) => {
    if (!need('donasi.manage')) return;
    openModal('Tolak donasi', `<form data-form="don-reject" class="space-y-3"><input type="hidden" name="id" value="${esc(d.id)}">${field('Alasan penolakan', '<textarea name="reason" required maxlength="200" class="a-input" rows="3"></textarea>')}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn !bg-rose-600">Tolak donasi</button></div></form>`);
  };
  A.forms['don-reject'] = (f, fd) => {
    if (!need('donasi.manage')) return;
    if (Store.rejectDonation(fd.get('id'), A.user.username, String(fd.get('reason')).trim())) { closeModal(); toast('Donasi ditolak.'); renderContent(); }
  };
  A.actions['don-receipt'] = (d) => {
    const t = D().transactions.find((x) => x.id === d.id);
    if (!t) return;
    openModal('Bukti donasi', `<div id="receipt-print" class="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center space-y-2"><img src="img/logo.png" alt="" class="h-10 mx-auto"><p class="text-xs text-slate-500">E-Receipt resmi donasi</p><p class="font-mono font-bold">${esc(t.id)}</p>
      <div class="text-left text-sm border-t border-b border-slate-200 py-3 space-y-1"><p><span class="text-slate-500">Tanggal:</span> ${fdt(t.ts)}</p><p><span class="text-slate-500">Donatur:</span> ${esc(t.name)}</p><p><span class="text-slate-500">Program:</span> ${esc(t.campaign)}</p><p><span class="text-slate-500">Metode:</span> ${esc(t.method)}</p><p class="text-lg font-bold">${money(t.amount)}</p></div>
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
    data() {
      const s = ui('donatur', { q: '' });
      const map = {};
      D().transactions.filter((t) => t.status === 'Berhasil').forEach((t) => {
        const key = t.name.toLowerCase() === 'hamba allah' ? 'anonim' : (t.name + '|' + t.contact).toLowerCase();
        const g = (map[key] = map[key] || { name: key === 'anonim' ? 'Anonim (Hamba Allah)' : t.name, contact: t.contact, count: 0, total: 0, last: 0, progs: {} });
        g.count++; g.total += t.amount; g.last = Math.max(g.last, t.ts); g.progs[t.campaign] = (g.progs[t.campaign] || 0) + 1;
      });
      const q = (s.q || '').toLowerCase();
      return Object.values(map).filter((g) => !q || g.name.toLowerCase().includes(q)).sort((a, b) => b.total - a.total);
    },
    render() {
      const s = ui('donatur', { q: '' });
      return `${pageHead('Donatur', 'Rekap donatur dari donasi dana yang berhasil. Data pribadi — jangan dibagikan.', `<button data-act="donatur-csv" class="a-btn-ghost">${icon('download')}Ekspor CSV</button>`)}${card(`<input data-filter="donatur.q" value="${esc(s.q)}" placeholder="Cari nama donatur…" class="a-input mb-4 max-w-sm" aria-label="Cari donatur"><div id="donatur-table">${this.table()}</div>`)}`;
    },
    refresh() { const el = $('#donatur-table'); if (el) el.innerHTML = this.table(); },
    table() {
      const rows = this.data().map((g) => `<tr><td class="a-td font-semibold">${esc(g.name)}</td><td class="a-td">${esc(g.contact || '—')}</td><td class="a-td">${g.count}×</td><td class="a-td font-bold">${money(g.total)}</td><td class="a-td">${fdate(g.last)}</td><td class="a-td text-xs text-slate-500">${esc(Object.entries(g.progs).sort((a, b) => b[1] - a[1])[0][0])}</td></tr>`).join('');
      return table(['Donatur', 'Kontak', 'Donasi', 'Total', 'Terakhir', 'Program favorit'], rows);
    },
  };
  A.actions['donatur-csv'] = () => {
    if (!need('donatur.view')) return;
    A.csv('donatur.csv', [['Donatur', 'Kontak', 'Jumlah donasi', 'Total', 'Terakhir'], ...A.modules.donatur.data().map((g) => [g.name, g.contact, g.count, g.total, new Date(g.last).toISOString()])]);
    log('donatur.ekspor', 'CSV');
  };

  // ================= MODULE: keuangan =================
  A.modules.keuangan = {
    render() {
      const s = ui('keuangan', { tab: 'kas', q: '', type: '', cat: '', status: '' });
      const f = A.fin();
      const pending = D().ledger.filter((l) => l.status === 'Menunggu').length;
      const tile = (l, v, c) => `<div class="stat-tile-sm ${c}"><p class="text-xs opacity-80">${l}</p><p class="font-display text-xl min-[420px]:text-2xl mt-1 whitespace-nowrap">${v}</p></div>`;
      const acts = `${can('keuangan.manage') || can('keuangan.submit') ? `<button data-act="kas-add" class="a-btn">${icon('plus')}Catat transaksi</button>` : ''}<button data-act="kas-csv" class="a-btn-ghost">${icon('download')}Ekspor CSV</button>`;
      const tabs = `<div class="flex gap-2 mb-4">${[['kas', 'Buku Kas'], ['anggaran', 'Anggaran & Realisasi']].map(([k, l]) => `<button data-act="keu-tab" data-tab="${k}" class="a-tab ${s.tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
      const filters = s.tab === 'kas' ? `<div class="grid sm:grid-cols-4 gap-2 mb-4"><input data-filter="keuangan.q" value="${esc(s.q)}" placeholder="Cari keterangan / ref…" class="a-input" aria-label="Cari">
        <select data-filter="keuangan.type" class="a-input" aria-label="Jenis"><option value="">Masuk & keluar</option>${opts([['in', 'Pemasukan'], ['out', 'Pengeluaran']], s.type)}</select>
        <select data-filter="keuangan.cat" class="a-input" aria-label="Kategori"><option value="">Semua kategori</option>${opts([...Store.LEDGER_IN_CATEGORIES, ...Store.LEDGER_OUT_CATEGORIES.filter((c) => !Store.LEDGER_IN_CATEGORIES.includes(c))], s.cat)}</select>
        <select data-filter="keuangan.status" class="a-input" aria-label="Status"><option value="">Semua status</option>${opts(['Disetujui', 'Menunggu', 'Ditolak', 'Dibatalkan'], s.status)}</select></div>` : '';
      return `${pageHead('Keuangan', 'Buku kas, persetujuan pengeluaran, dan anggaran program.', acts)}
        <div class="grid grid-cols-2 xl:grid-cols-4 gap-2 mb-2">${tile('Saldo kas', money(f.saldo), 'bg-[#2f46d6] text-white')}${tile('Total pemasukan', money(f.in), 'bg-[#ffc933] text-[#141e7a]')}${tile('Total pengeluaran', money(f.out), 'bg-[#bde6fb] text-[#141e7a]')}${tile('Menunggu persetujuan', pending + ' entri', 'bg-[#fbd0f2] text-[#141e7a]')}</div>
        ${card(`${tabs}${filters}<div id="keu-table">${this.table()}</div>`)}`;
    },
    refresh() { const el = $('#keu-table'); if (el) { el.innerHTML = this.table(); if (window.lucide) lucide.createIcons(); } },
    list() {
      const s = ui('keuangan');
      const q = (s.q || '').toLowerCase();
      let rows = D().ledger;
      if (!can('keuangan.view')) rows = rows.filter((l) => l.by === A.user.username);
      return rows.filter((l) => (!s.type || l.type === s.type) && (!s.cat || l.category === s.cat) && (!s.status || l.status === s.status) && (!q || (l.desc + ' ' + l.ref + ' ' + l.program).toLowerCase().includes(q))).sort((a, b) => b.ts - a.ts);
    },
    table() {
      const s = ui('keuangan');
      if (s.tab === 'anggaran') {
        const b = D().settings.budgets;
        const rows = Store.LEDGER_OUT_CATEGORIES.filter((c) => b[c] != null || c !== 'Lain-lain' && c !== 'Honor & Transport Relawan').map((c) => {
          const real = sum(ledgerOK().filter((l) => l.type === 'out' && l.category === c), (l) => l.amount);
          const bud = b[c] || 0;
          const pct = bud ? Math.min(100, Math.round((real / bud) * 100)) : 0;
          const over = bud && real > bud;
          return `<tr><td class="a-td font-semibold">${esc(c)}</td><td class="a-td">${money(bud)}</td><td class="a-td">${money(real)}</td><td class="a-td ${over ? 'text-rose-600 font-bold' : ''}">${money(bud - real)}</td><td class="a-td w-48"><div class="h-2.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full ${over ? 'bg-rose-500' : 'bg-[#2f46d6]'}" style="width:${pct}%"></div></div><span class="text-[11px] text-slate-500">${bud ? Math.round((real / bud) * 100) + '%' : '—'}</span></td><td class="a-td">${can('keuangan.manage') ? `<button data-act="budget-edit" data-cat="${esc(c)}" class="a-mini">Ubah</button>` : ''}</td></tr>`;
        }).join('');
        return table(['Kategori', 'Anggaran', 'Realisasi', 'Sisa', 'Penyerapan', ''], rows);
      }
      const rows = this.list().map((l) => `<tr><td class="a-td whitespace-nowrap text-slate-500">${fdate(l.ts)}</td><td class="a-td"><span class="a-badge ${l.type === 'in' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${l.type === 'in' ? 'Masuk' : 'Keluar'}</span></td><td class="a-td">${esc(l.category)}</td><td class="a-td max-w-[260px]">${esc(l.desc)}${l.reason ? `<span class="block text-[11px] text-slate-400">Alasan: ${esc(l.reason)}</span>` : ''}</td><td class="a-td font-mono text-xs">${esc(l.ref)}</td><td class="a-td font-bold whitespace-nowrap ${l.type === 'in' ? 'text-emerald-600' : 'text-rose-600'}">${l.type === 'in' ? '+' : '−'}${money(l.amount)}</td><td class="a-td">${statusBadge(l.status)}</td><td class="a-td text-xs text-slate-500">${esc(l.by)}</td>
        <td class="a-td whitespace-nowrap">${l.status === 'Menunggu' && can('keuangan.approve') ? `<button data-act="kas-approve" data-id="${esc(l.id)}" class="a-mini ok">Setujui</button> <button data-act="kas-reject" data-id="${esc(l.id)}" class="a-mini bad">Tolak</button>` : ''}${l.status === 'Disetujui' && can('keuangan.manage') && !/^(TRX|AWP-PAY|REKAP)/.test(l.ref) ? ` <button data-act="kas-void" data-id="${esc(l.id)}" class="a-mini">Batalkan</button>` : ''}</td></tr>`).join('');
      return table(['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Ref', 'Nominal', 'Status', 'Oleh', 'Aksi'], rows, 'Tidak ada transaksi.');
    },
  };
  A.actions['keu-tab'] = (d) => { ui('keuangan').tab = d.tab; renderContent(); };
  A.actions['kas-csv'] = () => {
    if (!need('keuangan.view')) return;
    A.csv('buku-kas.csv', [['Tanggal', 'Jenis', 'Kategori', 'Program', 'Keterangan', 'Ref', 'Nominal', 'Status', 'Oleh'], ...A.modules.keuangan.list().map((l) => [new Date(l.ts).toISOString().slice(0, 10), l.type === 'in' ? 'Masuk' : 'Keluar', l.category, l.program, l.desc, l.ref, l.amount, l.status, l.by])]);
    log('keuangan.ekspor', 'CSV buku kas');
  };
  A.actions['kas-add'] = () => {
    if (!can('keuangan.manage') && !can('keuangan.submit')) return need('keuangan.manage');
    const onlyOut = !can('keuangan.manage');
    openModal('Catat transaksi kas', `<form data-form="kas-add" class="grid sm:grid-cols-2 gap-3">
      ${field('Jenis', `<select name="type" class="a-input" id="kas-type">${onlyOut ? opts([['out', 'Pengeluaran']]) : opts([['in', 'Pemasukan'], ['out', 'Pengeluaran']], 'out')}</select>`)}
      ${field('Tanggal', `<input name="date" type="date" required class="a-input" value="${new Date().toISOString().slice(0, 10)}">`)}
      ${field('Kategori', `<select name="category" class="a-input">${opts(onlyOut ? Store.LEDGER_OUT_CATEGORIES : [...Store.LEDGER_OUT_CATEGORIES, ...Store.LEDGER_IN_CATEGORIES.filter((c) => !Store.LEDGER_OUT_CATEGORIES.includes(c))])}</select>`, 'Pilih kategori yang sesuai dengan jenis transaksi.')}
      ${field('Nominal (Rp)', '<input name="amount" type="number" min="1" max="10000000000" required class="a-input">')}
      <div class="sm:col-span-2">${field('Keterangan', '<input name="desc" required maxlength="160" class="a-input">')}</div>
      ${field('No. bukti / referensi', '<input name="ref" maxlength="40" class="a-input" placeholder="Mis. nota/kuitansi">')}
      ${field('Program terkait (opsional)', `<select name="program" class="a-input"><option value="">—</option>${opts(D().campaigns.map((c) => c.title))}</select>`)}
      <p class="sm:col-span-2 text-xs text-slate-500">${can('keuangan.approve') ? 'Transaksi Anda langsung berstatus Disetujui.' : 'Transaksi akan berstatus Menunggu hingga disetujui Bendahara / Super Admin.'}</p>
      <div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['kas-add'] = (f, fd) => {
    if (!can('keuangan.manage') && !can('keuangan.submit')) return need('keuangan.manage');
    const type = fd.get('type');
    if (type === 'in' && !need('keuangan.manage')) return;
    const amount = Math.round(Number(fd.get('amount')));
    if (!(amount > 0)) return toast('Nominal tidak valid.', 'err');
    const cat = fd.get('category');
    const validCats = type === 'in' ? Store.LEDGER_IN_CATEGORIES : Store.LEDGER_OUT_CATEGORIES;
    if (!validCats.includes(cat)) return toast('Kategori tidak sesuai jenis transaksi.', 'err');
    const d = new Date(fd.get('date') + 'T10:00:00');
    if (isNaN(d)) return toast('Tanggal tidak valid.', 'err');
    const status = can('keuangan.approve') ? 'Disetujui' : 'Menunggu';
    const e = { id: Store.uid('KAS'), ts: d.getTime(), type, category: cat, program: fd.get('program') || cat, desc: String(fd.get('desc')).trim(), amount, ref: String(fd.get('ref')).trim() || '-', by: A.user.username, status };
    D().ledger.unshift(e);
    Store.save();
    log('kas.catat', `${type} ${cat} ${amount} ${status}`);
    closeModal(); toast('Transaksi dicatat (' + status + ').'); renderContent();
  };
  A.actions['kas-approve'] = (d) => {
    if (!need('keuangan.approve')) return;
    const l = D().ledger.find((x) => x.id === d.id);
    if (!l || l.status !== 'Menunggu') return;
    if (l.by === A.user.username && A.user.role !== 'superadmin') return toast('Anda tidak dapat menyetujui entri buatan sendiri.', 'err');
    l.status = 'Disetujui'; l.approvedBy = A.user.username; Store.save(); log('kas.setujui', l.id + ' ' + l.amount);
    toast('Disetujui.'); renderContent();
  };
  A.actions['kas-reject'] = (d) => {
    if (!need('keuangan.approve')) return;
    openModal('Tolak entri kas', `<form data-form="kas-status" class="space-y-3"><input type="hidden" name="id" value="${esc(d.id)}"><input type="hidden" name="to" value="Ditolak">${field('Alasan', '<textarea name="reason" required maxlength="200" rows="3" class="a-input"></textarea>')}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn !bg-rose-600">Tolak</button></div></form>`);
  };
  A.actions['kas-void'] = (d) => {
    if (!need('keuangan.manage')) return;
    openModal('Batalkan entri kas', `<form data-form="kas-status" class="space-y-3"><p class="text-sm text-slate-600">Entri tidak dihapus; ditandai Dibatalkan dan dikeluarkan dari saldo, tercatat di log audit.</p><input type="hidden" name="id" value="${esc(d.id)}"><input type="hidden" name="to" value="Dibatalkan">${field('Alasan pembatalan', '<textarea name="reason" required maxlength="200" rows="3" class="a-input"></textarea>')}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn !bg-rose-600">Batalkan entri</button></div></form>`);
  };
  A.forms['kas-status'] = (f, fd) => {
    const to = fd.get('to');
    if (!need(to === 'Ditolak' ? 'keuangan.approve' : 'keuangan.manage')) return;
    const l = D().ledger.find((x) => x.id === fd.get('id'));
    if (!l) return;
    l.status = to; l.reason = String(fd.get('reason')).trim(); Store.save(); log('kas.' + to.toLowerCase(), l.id + ' ' + l.reason);
    closeModal(); toast('Entri ' + to.toLowerCase() + '.'); renderContent();
  };
  A.actions['budget-edit'] = (d) => {
    if (!need('keuangan.manage')) return;
    openModal('Ubah anggaran', `<form data-form="budget-edit" class="space-y-3"><input type="hidden" name="cat" value="${esc(d.cat)}"><p class="font-semibold">${esc(d.cat)}</p>${field('Anggaran (Rp)', `<input name="amount" type="number" min="0" max="10000000000" required class="a-input" value="${D().settings.budgets[d.cat] || 0}">`)}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['budget-edit'] = (f, fd) => {
    if (!need('keuangan.manage')) return;
    const cat = fd.get('cat');
    if (!Store.LEDGER_OUT_CATEGORIES.includes(cat)) return;
    D().settings.budgets[cat] = Math.max(0, Math.round(Number(fd.get('amount')) || 0));
    Store.save(); log('anggaran.ubah', cat + ' ' + D().settings.budgets[cat]);
    closeModal(); toast('Anggaran disimpan.'); renderContent();
  };

  return A;
})();
