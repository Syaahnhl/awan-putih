/**
 * Awan Putih Foundation — Portal Admin (modul)
 * Pelacakan, penyaluran & penerima, program, pelaporan, website, staf, audit, sistem, akun.
 * Semua data dari API server (lihat js/api.js); validasi & otorisasi final ada di server.
 */
(() => {
  const A = Admin;
  const { esc, money, fdate, fdt, $, can, need, toast, openModal, closeModal, confirmBox, field, opts, table, card, pageHead, icon, csv, sum } = A;
  const ui = A.uiGet;
  const renderContent = () => A.renderContent();
  const enc = encodeURIComponent;

  // ================= pelacakan =================
  const stageBadge = (t) => `<span class="a-badge ${t.currentStep >= 4 ? 'bg-emerald-100 text-emerald-700' : t.currentStep === 3 ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'}">Tahap ${t.currentStep}/4 · ${esc(t.timeline[t.currentStep - 1] ? t.timeline[t.currentStep - 1].title : t.statusLabel)}</span>`;

  A.modules.tracking = {
    load: async () => (await Api.get('/admin/trackings')).trackings,
    render() {
      const s = ui('tracking', { q: '', step: '' });
      return `${pageHead('Pelacakan Donasi', 'Perbarui progres pengiriman; donatur melihatnya langsung di halaman “Lacak Bantuan”.', `<button data-act="trk-add" class="a-btn">${icon('plus')}Buat resi baru</button>`)}
        ${card(`<div class="grid sm:grid-cols-3 gap-2 mb-4"><input data-filter="tracking.q" value="${esc(s.q)}" placeholder="Cari resi / donatur…" class="a-input" aria-label="Cari"><select data-filter="tracking.step" class="a-input" aria-label="Tahap"><option value="">Semua tahap</option>${opts([['1', 'Tahap 1'], ['2', 'Tahap 2'], ['3', 'Tahap 3'], ['4', 'Selesai']], s.step)}</select></div><div id="trk-table">${this.table()}</div>`)}`;
    },
    refresh() { const el = $('#trk-table'); if (el) el.innerHTML = this.table(); },
    table() {
      const s = ui('tracking');
      const q = (s.q || '').toLowerCase();
      const rows = this.d.filter((t) => (!s.step || String(t.currentStep) === s.step) && (!q || (t.token + ' ' + t.donorName).toLowerCase().includes(q)))
        .map((t) => `<tr><td class="a-td font-mono font-bold text-sky-600">${esc(t.token)}</td><td class="a-td">${esc(t.donorName)}</td><td class="a-td text-xs">${esc(t.type)}</td><td class="a-td">${esc(t.category)}<span class="block text-xs text-slate-400">${esc(t.quantity)}</span></td><td class="a-td">${stageBadge(t)}</td><td class="a-td text-xs">${esc(t.assignee || '—')}</td><td class="a-td"><button data-act="trk-open" data-token="${esc(t.token)}" class="a-mini">Kelola</button></td></tr>`).join('');
      return table(['Resi', 'Donatur', 'Jenis', 'Item', 'Tahap', 'PIC', ''], rows, 'Belum ada resi.');
    },
  };

  A.actions['trk-open'] = async (d) => {
    const { tracking: t } = await Api.get('/admin/trackings/' + enc(d.token));
    const next = t.timeline[t.currentStep];
    const tl = t.timeline.map((x) => `<li class="flex gap-3"><span class="mt-1 w-4 h-4 rounded-full shrink-0 ${x.done ? 'bg-emerald-500' : 'bg-slate-200'}"></span><div><p class="text-sm font-semibold ${x.done ? '' : 'text-slate-400'}">${esc(x.title)}</p><p class="text-xs text-slate-400">${x.done && x.ts ? fdt(x.ts) : 'Menunggu jadwal'}</p><p class="text-xs text-slate-500">${esc(x.desc)}</p></div></li>`).join('');
    openModal('Resi ' + t.token, `<div class="grid md:grid-cols-2 gap-6"><div><p class="text-sm"><span class="text-slate-500">Donatur:</span> <b>${esc(t.donorName)}</b></p>${t.phone ? `<p class="text-sm"><span class="text-slate-500">Kontak:</span> ${esc(t.phone)}</p>` : ''}<p class="text-sm"><span class="text-slate-500">Item:</span> ${esc(t.category)} — ${esc(t.quantity)}</p><p class="text-sm"><span class="text-slate-500">Asal:</span> ${esc(t.origin)}</p>${t.notes ? `<p class="text-sm"><span class="text-slate-500">Catatan donatur:</span> ${esc(t.notes)}</p>` : ''}<ul class="space-y-3 mt-4">${tl}</ul></div>
      <div class="space-y-4"><form data-form="trk-edit" class="space-y-2 p-4 rounded-2xl bg-slate-50"><input type="hidden" name="token" value="${esc(t.token)}">${field('Tujuan distribusi', `<input name="destination" maxlength="120" class="a-input" value="${esc(t.destination)}">`)}${field('Penanggung jawab (PIC)', `<input name="assignee" maxlength="60" class="a-input" value="${esc(t.assignee || '')}">`)}<button class="a-btn-ghost">Simpan data</button></form>
      ${next ? `<form data-form="trk-advance" class="space-y-2 p-4 rounded-2xl bg-sky-50"><input type="hidden" name="token" value="${esc(t.token)}"><p class="text-sm font-semibold">Naikkan ke tahap ${t.currentStep + 1}: ${esc(next.title)}</p>${field('Catatan petugas (tampil ke donatur)', '<textarea name="note" maxlength="200" rows="2" class="a-input"></textarea>')}<button class="a-btn">${icon('arrow-up-right')}Perbarui tahap</button></form>` : '<p class="text-sm text-emerald-700 font-semibold">Resi ini sudah selesai.</p>'}</div></div>`, true);
  };
  A.forms['trk-edit'] = async (f, fd) => {
    await Api.patch('/admin/trackings/' + enc(fd.get('token')), { destination: String(fd.get('destination')).trim(), assignee: String(fd.get('assignee')).trim() });
    toast('Data resi disimpan.'); renderContent();
  };
  A.forms['trk-advance'] = async (f, fd) => {
    const r = await Api.post('/admin/trackings/' + enc(fd.get('token')) + '/advance', { note: String(fd.get('note')).trim() });
    closeModal(); toast('Resi dinaikkan ke tahap ' + r.currentStep + '.'); renderContent(); A.pubRefresh();
  };
  A.actions['trk-add'] = () => {
    if (!need('tracking.manage')) return;
    const m = A.meta;
    openModal('Buat resi baru', `<form data-form="trk-add" class="grid sm:grid-cols-2 gap-3">${field('Nama donatur', '<input name="donor" required maxlength="80" class="a-input">')}${field('Kontak', '<input name="phone" maxlength="40" class="a-input">')}${field('Kategori barang', `<select name="category" class="a-input">${opts(m.inkindCategories)}</select>`)}${field('Jumlah / volume', '<input name="quantity" required maxlength="80" class="a-input">')}${field('Metode penyerahan', `<select name="origin" class="a-input">${opts(m.delivery)}</select>`)}${field('Tujuan distribusi', '<input name="destination" maxlength="120" class="a-input" value="Posko Penyaluran Bantuan Yayasan">')}<div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Buat resi</button></div></form>`);
  };
  A.forms['trk-add'] = async (f, fd) => {
    const r = await Api.post('/admin/trackings', { donor: String(fd.get('donor')).trim(), phone: String(fd.get('phone')).trim(), category: fd.get('category'), quantity: String(fd.get('quantity')).trim(), origin: fd.get('origin'), destination: String(fd.get('destination')).trim() });
    closeModal(); toast('Resi dibuat: ' + r.token); renderContent(); A.pubRefresh();
  };

  // ================= penyaluran & penerima =================
  A.modules.penyaluran = {
    async load() {
      const [b, d] = await Promise.all([Api.get('/admin/beneficiaries'), Api.get('/admin/disbursements')]);
      return { beneficiaries: b.beneficiaries, disbursements: d.disbursements };
    },
    render() {
      const s = ui('penyaluran', { tab: 'riwayat' });
      const tabs = `<div class="flex gap-2 mb-4">${[['riwayat', 'Riwayat Penyaluran'], ['penerima', 'Penerima Manfaat']].map(([k, l]) => `<button data-act="peny-tab" data-tab="${k}" class="a-tab ${s.tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
      const acts = can('penyaluran.manage') ? (s.tab === 'riwayat' ? `<button data-act="peny-add" class="a-btn">${icon('plus')}Catat penyaluran</button>` : `<button data-act="pm-edit" class="a-btn">${icon('plus')}Tambah penerima</button>`) : '';
      let body;
      if (s.tab === 'penerima') {
        body = table(['ID', 'Nama', 'Kelompok', 'Alamat', 'Status', ''], this.d.beneficiaries.map((b) => `<tr><td class="a-td font-mono text-xs">${esc(b.id)}</td><td class="a-td font-semibold">${esc(b.name)}<span class="block text-xs text-slate-400">${esc(b.notes || '')}</span></td><td class="a-td">${esc(b.group)}</td><td class="a-td">${esc(b.address)}</td><td class="a-td">${b.active ? '<span class="a-badge bg-emerald-100 text-emerald-700">Aktif</span>' : '<span class="a-badge bg-slate-200 text-slate-600">Nonaktif</span>'}</td><td class="a-td">${can('penyaluran.manage') ? `<button data-act="pm-edit" data-id="${esc(b.id)}" class="a-mini">Ubah</button>` : ''}</td></tr>`).join(''), 'Belum ada penerima.');
      } else {
        body = table(['Tanggal', 'Penerima', 'Program', 'Rincian', 'Nilai', 'Oleh'], this.d.disbursements.map((x) => `<tr><td class="a-td">${fdate(x.ts)}</td><td class="a-td font-semibold">${esc(x.beneficiary)}</td><td class="a-td">${esc(x.program)}</td><td class="a-td">${esc(x.desc)}</td><td class="a-td font-bold">${x.value ? money(x.value) : '—'}</td><td class="a-td text-xs">${esc(x.by)}</td></tr>`).join(''), 'Belum ada penyaluran tercatat.');
      }
      return `${pageHead('Penyaluran & Penerima Manfaat', 'Pencatatan siapa menerima bantuan apa — dasar laporan pertanggungjawaban.', acts)}${card(tabs + body)}`;
    },
  };
  A.actions['peny-tab'] = (d) => { ui('penyaluran').tab = d.tab; return renderContent(); };
  A.actions['pm-edit'] = (d) => {
    if (!need('penyaluran.manage')) return;
    const b = d.id ? A.modules.penyaluran.d.beneficiaries.find((x) => x.id === d.id) : null;
    const v = b || { name: '', group: A.meta.beneficiaryGroups[0], address: '', contact: '', notes: '', active: true };
    openModal(b ? 'Ubah penerima' : 'Tambah penerima', `<form data-form="pm-edit" class="grid sm:grid-cols-2 gap-3"><input type="hidden" name="id" value="${esc(b ? b.id : '')}">${field('Nama', `<input name="name" required maxlength="100" class="a-input" value="${esc(v.name)}">`)}${field('Kelompok / program', `<select name="group" class="a-input">${opts(A.meta.beneficiaryGroups, v.group)}</select>`)}${field('Alamat', `<input name="address" maxlength="160" class="a-input" value="${esc(v.address)}">`)}${field('Kontak', `<input name="contact" maxlength="60" class="a-input" value="${esc(v.contact)}">`)}<div class="sm:col-span-2">${field('Catatan', `<input name="notes" maxlength="200" class="a-input" value="${esc(v.notes)}">`)}</div><label class="sm:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="active" ${v.active ? 'checked' : ''}> Aktif menerima bantuan</label><div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['pm-edit'] = async (f, fd) => {
    const body = { name: String(fd.get('name')).trim(), group: fd.get('group'), address: String(fd.get('address')).trim(), contact: String(fd.get('contact')).trim(), notes: String(fd.get('notes')).trim(), active: !!fd.get('active') };
    if (fd.get('id')) await Api.put('/admin/beneficiaries/' + enc(fd.get('id')), body); else await Api.post('/admin/beneficiaries', body);
    closeModal(); toast('Penerima disimpan.'); renderContent();
  };
  A.actions['peny-add'] = () => {
    if (!need('penyaluran.manage')) return;
    const canKas = can('keuangan.manage') || can('keuangan.submit');
    const act = A.modules.penyaluran.d.beneficiaries.filter((b) => b.active);
    openModal('Catat penyaluran', `<form data-form="peny-add" class="grid sm:grid-cols-2 gap-3">${field('Tanggal', `<input name="date" type="date" required class="a-input" value="${A.ymd(new Date())}">`)}${field('Penerima', `<select name="pm" class="a-input" required>${opts(act.map((b) => [b.id, b.name]))}</select>`)}${field('Program', `<select name="program" class="a-input">${opts(A.meta.ledgerOut.filter((c) => c !== 'Lain-lain'))}</select>`)}${field('Nilai (Rp, opsional)', '<input name="value" type="number" min="0" max="10000000000" class="a-input">')}<div class="sm:col-span-2">${field('Rincian bantuan', '<input name="desc" required maxlength="200" class="a-input" placeholder="Mis. 25 paket sembako + 10 selimut">')}</div>${canKas ? '<label class="sm:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="kas"> Catat juga sebagai pengeluaran di buku kas (jika nilai diisi)</label>' : ''}<div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['peny-add'] = async (f, fd) => {
    if (!fd.get('pm')) return toast('Pilih penerima.', 'err');
    await Api.post('/admin/disbursements', { date: fd.get('date'), beneficiaryId: fd.get('pm'), program: fd.get('program'), desc: String(fd.get('desc')).trim(), value: Math.max(0, Math.round(Number(fd.get('value')) || 0)), recordExpense: !!fd.get('kas') });
    closeModal(); toast('Penyaluran dicatat.'); renderContent();
  };

  // ================= program / kampanye =================
  const BADGE = { Bencana: 'bg-red-100 text-red-700', Pendidikan: 'bg-blue-100 text-blue-700', Kesehatan: 'bg-emerald-100 text-emerald-700', Infrastruktur: 'bg-amber-100 text-amber-700' };
  const IMGS = ['hug', 'orphan1', 'orphan2', 'waste1', 'waste2', 'street1', 'street2', 'family1', 'family2', 'elderly1', 'elderly2'];
  A.modules.program = {
    load: async () => (await Api.get('/admin/campaigns')).campaigns,
    render() {
      const rows = this.d.map((c) => { const p = c.target ? Math.min(100, Math.round((c.collected / c.target) * 100)) : 0; return `<tr><td class="a-td font-semibold max-w-[280px]">${esc(c.title)}</td><td class="a-td"><span class="a-badge ${BADGE[c.category] || 'bg-slate-100'}">${esc(c.category)}</span></td><td class="a-td">${money(c.collected)}<span class="block text-xs text-slate-400">dari ${money(c.target)} (${p}%)</span></td><td class="a-td">${c.daysLeft} hari</td><td class="a-td">${!c.active ? '<span class="a-badge bg-slate-200 text-slate-600">Diarsipkan</span>' : '<span class="a-badge bg-emerald-100 text-emerald-700">Tayang</span>'}</td><td class="a-td whitespace-nowrap"><button data-act="prog-edit" data-id="${c.id}" class="a-mini">Ubah</button> <button data-act="prog-toggle" data-id="${c.id}" class="a-mini">${!c.active ? 'Tayangkan' : 'Arsipkan'}</button></td></tr>`; }).join('');
      return `${pageHead('Program / Kampanye', 'Kelola kampanye donasi yang tampil di situs publik.', `<button data-act="prog-edit" class="a-btn">${icon('plus')}Program baru</button>`)}${card(table(['Program', 'Kategori', 'Terkumpul', 'Sisa waktu', 'Status', ''], rows))}`;
    },
  };
  A.actions['prog-edit'] = (d) => {
    if (!need('program.manage')) return;
    const c = d.id ? A.modules.program.d.find((x) => String(x.id) === d.id) : null;
    const v = c || { title: '', category: 'Bencana', image: 'img/hug.jpg', target: 10000000, daysLeft: 30, description: '' };
    const imgList = IMGS.map((i) => ['img/' + i + '.jpg', i]);
    if (!imgList.some(([p]) => p === v.image)) imgList.unshift([v.image, v.image]);
    openModal(c ? 'Ubah program' : 'Program baru', `<form data-form="prog-edit" class="grid sm:grid-cols-2 gap-3"><input type="hidden" name="id" value="${c ? c.id : ''}"><div class="sm:col-span-2">${field('Judul', `<input name="title" required maxlength="120" class="a-input" value="${esc(v.title)}">`)}</div>${field('Kategori', `<select name="category" class="a-input">${opts(A.meta.campaignCategories, v.category)}</select>`)}${field('Gambar', `<select name="image" class="a-input">${opts(imgList, v.image)}</select>`)}${field('Target (Rp)', `<input name="target" type="number" min="100000" max="10000000000" required class="a-input" value="${v.target}">`)}${field('Sisa hari', `<input name="daysLeft" type="number" min="0" max="3650" required class="a-input" value="${v.daysLeft}">`)}<div class="sm:col-span-2">${field('Deskripsi', `<textarea name="description" required maxlength="400" rows="4" class="a-input">${esc(v.description)}</textarea>`)}</div><div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['prog-edit'] = async (f, fd) => {
    const body = { title: String(fd.get('title')).trim(), category: fd.get('category'), image: fd.get('image'), target: Math.round(Number(fd.get('target'))), daysLeft: Math.round(Number(fd.get('daysLeft'))), description: String(fd.get('description')).trim() };
    if (fd.get('id')) await Api.put('/admin/campaigns/' + enc(fd.get('id')), body); else await Api.post('/admin/campaigns', body);
    closeModal(); toast('Program disimpan.'); renderContent(); A.pubRefresh();
  };
  A.actions['prog-toggle'] = async (d) => {
    if (!need('program.manage')) return;
    const c = A.modules.program.d.find((x) => String(x.id) === d.id);
    if (!c) return;
    await Api.post('/admin/campaigns/' + enc(d.id) + '/active', { active: !c.active });
    renderContent(); A.pubRefresh();
  };

  // ================= pelaporan =================
  const REPORTS = { keuangan: 'Laporan Keuangan (Arus Kas)', donasi: 'Laporan Donasi Dana', penyaluran: 'Laporan Penyaluran Bantuan', barang: 'Laporan Donasi Barang & Pelacakan', program: 'Rekap per Program' };
  const cell = (v, t) => (t === 'money' ? money(v) : t === 'date' ? fdate(v) : esc(v));

  A.modules.laporan = {
    render() {
      const s = ui('laporan', { type: 'keuangan', period: 'bulan_ini', from: '', to: '' });
      return `${pageHead('Pelaporan', 'Susun laporan resmi untuk pengurus, donatur, dan pihak berwenang.')}
        ${card(`<form data-form="laporan" class="grid sm:grid-cols-5 gap-3 items-end">${field('Jenis laporan', `<select name="type" class="a-input">${opts(Object.entries(REPORTS), s.type)}</select>`)}${field('Periode', `<select name="period" class="a-input">${opts([['bulan_ini', 'Bulan ini'], ['bulan_lalu', 'Bulan lalu'], ['tiga_bulan', '3 bulan terakhir'], ['tahun_ini', 'Tahun ini'], ['semua', 'Semua'], ['custom', 'Rentang tanggal…']], s.period)}</select>`)}${field('Dari', `<input type="date" name="from" class="a-input" value="${esc(s.from)}">`)}${field('Sampai', `<input type="date" name="to" class="a-input" value="${esc(s.to)}">`)}<button class="a-btn justify-center">${icon('file-bar-chart')}Tampilkan</button></form>`)}
        <div id="report-out" class="mt-2"></div>`;
    },
  };
  A.forms.laporan = async (f, fd) => {
    const cfg = { type: fd.get('type'), period: fd.get('period'), from: fd.get('from'), to: fd.get('to') };
    if (!REPORTS[cfg.type]) return;
    Object.assign(ui('laporan'), cfg);
    let from, to;
    if (cfg.period === 'custom') {
      from = cfg.from; to = cfg.to;
      if (!from || !to || to < from) return toast('Rentang tanggal tidak valid.', 'err');
    } else [from, to] = A.range(cfg.period);
    const R = await Api.get('/admin/reports/' + enc(cfg.type), { from, to });
    A._report = R;
    const periodTxt = R.from ? `${fdate(R.from)} – ${fdate(Math.min(R.to - 1, Date.now()))}` : `Semua periode – ${fdate(Math.min(R.to - 1, Date.now()))}`;
    const out = $('#report-out');
    out.innerHTML = card(`<div class="flex flex-wrap justify-between gap-2 mb-4 no-print"><p class="text-sm text-slate-500">Pratinjau laporan</p><div class="flex gap-2"><button data-act="rep-csv" class="a-btn-ghost">${icon('download')}CSV</button><button data-act="print-area" data-sel="#report-print" class="a-btn">${icon('printer')}Cetak / PDF</button></div></div>
      <div id="report-print"><div class="flex items-center justify-between border-b-2 border-[#141e7a] pb-3 mb-4"><img src="img/logo.png" alt="" class="h-10"><div class="text-right"><p class="font-display text-xl text-[#141e7a]">${esc(R.title)}</p><p class="text-xs text-slate-500">Periode ${periodTxt}</p></div></div>
      <div class="grid sm:grid-cols-2 gap-x-8 gap-y-1 mb-4 text-sm">${R.summary.map((s) => `<div class="flex justify-between border-b border-slate-100 py-1"><span class="text-slate-500">${esc(s.label)}</span><b>${s.type === 'money' ? money(s.value) : esc(s.value)}</b></div>`).join('')}</div>
      ${table(R.columns.map((c) => esc(c.label)), R.rows.map((r) => `<tr>${r.map((v, i) => `<td class="a-td ${R.columns[i].type === 'money' ? 'text-right whitespace-nowrap' : ''}">${cell(v, R.columns[i].type)}</td>`).join('')}</tr>`).join(''), 'Tidak ada data pada periode ini.')}
      <p class="text-[11px] text-slate-400 mt-4">Dicetak oleh ${esc(A.user.name)} pada ${fdt(Date.now())}. Dokumen dihasilkan sistem Awan Putih Foundation.</p></div>`);
    if (window.lucide) lucide.createIcons();
  };
  A.actions['rep-csv'] = () => {
    const R = A._report; if (!R) return;
    const iso = (v) => new Date(v).toISOString().slice(0, 10);
    csv('laporan-' + R.type + '.csv', [[R.title], ['Periode', R.from ? iso(R.from) : 'awal', iso(R.to - 1)], ...R.summary.map((s) => [s.label, s.value]), [], R.columns.map((c) => c.label), ...R.rows.map((r) => r.map((v, i) => (R.columns[i].type === 'date' ? iso(v) : v)))]);
  };

  // ================= kelola website =================
  A.modules.website = {
    async load() {
      const [s, p] = await Promise.all([Api.get('/admin/settings'), Api.get('/admin/posts')]);
      return { settings: s.settings, posts: p.posts };
    },
    render() {
      const s = this.d.settings;
      const tab = ui('website', { tab: 'konten' }).tab;
      const tabs = `<div class="flex gap-2 mb-4">${[['konten', 'Konten & Kontak'], ['kabar', 'Kabar Terbaru']].map(([k, l]) => `<button data-act="web-tab" data-tab="${k}" class="a-tab ${tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
      let body;
      if (tab === 'kabar') {
        const rows = this.d.posts.map((p) => `<tr><td class="a-td">${fdate(p.ts)}</td><td class="a-td font-semibold">${esc(p.title)}</td><td class="a-td"><span class="a-badge bg-sky-100 text-sky-700">${esc(p.tag)}</span></td><td class="a-td">${p.published ? '<span class="a-badge bg-emerald-100 text-emerald-700">Tayang</span>' : '<span class="a-badge bg-slate-200 text-slate-600">Draf</span>'}</td><td class="a-td whitespace-nowrap"><button data-act="post-edit" data-id="${esc(p.id)}" class="a-mini">Ubah</button> <button data-act="post-del" data-id="${esc(p.id)}" class="a-mini bad">Hapus</button></td></tr>`).join('');
        body = `<div class="flex justify-between items-center mb-3"><p class="text-sm text-slate-500">Kabar yang berstatus “Tayang” muncul di beranda.</p><button data-act="post-edit" class="a-btn">${icon('plus')}Kabar baru</button></div>${table(['Tanggal', 'Judul', 'Label', 'Status', ''], rows, 'Belum ada kabar.')}`;
      } else {
        body = `<form data-form="web-save" class="grid md:grid-cols-2 gap-4"><h4 class="md:col-span-2 font-semibold text-[#141e7a]">Hero beranda</h4>${field('Baris judul 1', `<input name="heroLine1" maxlength="30" class="a-input" value="${esc(s.heroLine1)}">`)}${field('Baris judul 2', `<input name="heroLine2" maxlength="30" class="a-input" value="${esc(s.heroLine2)}">`)}${field('Baris judul 3', `<input name="heroLine3" maxlength="30" class="a-input" value="${esc(s.heroLine3)}">`)}<div class="md:col-span-2">${field('Teks pengantar', `<textarea name="heroIntro" maxlength="320" rows="3" class="a-input">${esc(s.heroIntro)}</textarea>`)}</div>
        <h4 class="md:col-span-2 font-semibold text-[#141e7a] mt-2">Kontak & rekening</h4>${field('WhatsApp', `<input name="whatsapp" maxlength="24" class="a-input" value="${esc(s.whatsapp)}">`)}${field('Instagram (tanpa @)', `<input name="instagram" maxlength="30" class="a-input" value="${esc(s.instagram)}">`)}<div class="md:col-span-2">${field('Alamat kantor', `<input name="address" maxlength="160" class="a-input" value="${esc(s.address)}">`)}</div>${field('Bank', `<input name="bankName" maxlength="30" class="a-input" value="${esc(s.bankName)}">`)}${field('Nomor rekening', `<input name="bankNumber" inputmode="numeric" maxlength="24" class="a-input" value="${esc(s.bankNumber)}">`, 'Perubahan rekening dicatat di log audit.')}<div class="md:col-span-2">${field('Atas nama', `<input name="bankHolder" maxlength="80" class="a-input" value="${esc(s.bankHolder)}">`)}</div>
        <h4 class="md:col-span-2 font-semibold text-[#141e7a] mt-2">Pengumuman (bilah di atas situs)</h4><label class="md:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="announcementOn" ${s.announcementOn ? 'checked' : ''}> Tampilkan pengumuman</label><div class="md:col-span-2">${field('Teks pengumuman', `<input name="announcementText" maxlength="160" class="a-input" value="${esc(s.announcementText)}">`)}</div>
        <div class="md:col-span-2 flex justify-end"><button class="a-btn">${icon('save')}Simpan & terbitkan</button></div></form>`;
      }
      return `${pageHead('Kelola Website', 'Ubah konten situs publik tanpa menyentuh kode.', `<button data-act="nav-public" class="a-btn-ghost">${icon('external-link')}Lihat situs</button>`)}${card(tabs + body)}`;
    },
  };
  A.actions['web-tab'] = (d) => { ui('website').tab = d.tab; return renderContent(); };
  A.actions['nav-public'] = () => navigateTo('section-home');
  A.forms['web-save'] = async (f, fd) => {
    const t = (k) => String(fd.get(k) || '').trim();
    await Api.put('/admin/settings', { heroLine1: t('heroLine1'), heroLine2: t('heroLine2'), heroLine3: t('heroLine3'), heroIntro: t('heroIntro'), whatsapp: t('whatsapp'), instagram: t('instagram'), address: t('address'), bankName: t('bankName'), bankNumber: t('bankNumber'), bankHolder: t('bankHolder'), announcementOn: !!fd.get('announcementOn'), announcementText: t('announcementText') });
    toast('Perubahan diterbitkan ke situs.'); A.pubRefresh(); renderContent();
  };
  A.actions['post-edit'] = (d) => {
    if (!need('website.manage')) return;
    const p = d.id ? A.modules.website.d.posts.find((x) => x.id === d.id) : null;
    const v = p || { title: '', tag: 'Kegiatan', body: '', published: true };
    openModal(p ? 'Ubah kabar' : 'Kabar baru', `<form data-form="post-edit" class="space-y-3"><input type="hidden" name="id" value="${esc(p ? p.id : '')}">${field('Judul', `<input name="title" required maxlength="120" class="a-input" value="${esc(v.title)}">`)}${field('Label', `<select name="tag" class="a-input">${opts(A.meta.postTags, v.tag)}</select>`)}${field('Isi', `<textarea name="body" required maxlength="1200" rows="6" class="a-input">${esc(v.body)}</textarea>`)}<label class="flex items-center gap-2 text-sm"><input type="checkbox" name="published" ${v.published ? 'checked' : ''}> Tayang di beranda</label><div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`, true);
  };
  A.forms['post-edit'] = async (f, fd) => {
    const body = { title: String(fd.get('title')).trim(), tag: fd.get('tag'), body: String(fd.get('body')).trim(), published: !!fd.get('published') };
    if (fd.get('id')) await Api.put('/admin/posts/' + enc(fd.get('id')), body); else await Api.post('/admin/posts', body);
    closeModal(); toast('Kabar disimpan.'); A.pubRefresh(); renderContent();
  };
  A.actions['post-del'] = (d) => {
    if (!need('website.manage')) return;
    confirmBox('Hapus kabar ini secara permanen?', async () => { await Api.del('/admin/posts/' + enc(d.id)); A.pubRefresh(); renderContent(); }, 'Hapus');
  };

  // ================= staf & akses =================
  A.modules.staff = {
    load: () => Api.get('/admin/staff'),
    render() {
      const rows = this.d.staff.map((u) => `<tr><td class="a-td font-semibold">${esc(u.name)}${u.id === A.user.id ? ' <span class="text-xs text-slate-400">(Anda)</span>' : ''}<span class="block text-xs text-slate-400 font-mono">${esc(u.username)}</span></td><td class="a-td">${esc(u.roleLabel)}</td><td class="a-td">${u.active ? '<span class="a-badge bg-emerald-100 text-emerald-700">Aktif</span>' : '<span class="a-badge bg-slate-200 text-slate-600">Nonaktif</span>'}${u.locked ? ' <span class="a-badge bg-rose-100 text-rose-700">Terkunci</span>' : ''}${u.mustChange ? ' <span class="a-badge bg-amber-100 text-amber-700">Wajib ganti sandi</span>' : ''}</td><td class="a-td text-xs text-slate-500">${fdt(u.lastLogin)}</td><td class="a-td whitespace-nowrap">${u.id === A.user.id ? '' : `<button data-act="staff-role" data-id="${u.id}" class="a-mini">Role</button> <button data-act="staff-toggle" data-id="${u.id}" class="a-mini">${u.active ? 'Nonaktifkan' : 'Aktifkan'}</button> <button data-act="staff-reset" data-id="${u.id}" class="a-mini">Reset sandi</button>${u.locked ? ` <button data-act="staff-unlock" data-id="${u.id}" class="a-mini">Buka kunci</button>` : ''}`}</td></tr>`).join('');
      const matrix = this.d.roles.map((r) => `<li class="text-sm"><b>${esc(r.label)}</b> — <span class="text-slate-500">${r.permissions.includes('*') ? 'akses penuh' : esc(r.permissions.map((p) => p.split('.')[0]).filter((v, i, a) => a.indexOf(v) === i).join(', '))}</span></li>`).join('');
      return `${pageHead('Staf & Akses', 'Kelola akun pengurus/staf dan hak akses berdasarkan peran.', `<button data-act="staff-add" class="a-btn">${icon('user-plus')}Tambah staf</button>`)}${card(table(['Nama', 'Peran', 'Status', 'Login terakhir', ''], rows))}<div class="mt-2">${card(`<h3 class="font-semibold mb-2">Matriks peran</h3><ul class="space-y-1">${matrix}</ul>`)}</div>`;
    },
  };
  const staffById = (id) => A.modules.staff.d.staff.find((x) => String(x.id) === String(id));
  const roleOpts = (sel) => opts(A.modules.staff.d.roles.map((r) => [r.key, r.label]), sel);
  A.actions['staff-add'] = () => {
    if (!need('staff.manage')) return;
    openModal('Tambah staf', `<form data-form="staff-add" class="space-y-3">${field('Nama lengkap', '<input name="name" required maxlength="80" class="a-input">')}${field('Username', '<input name="username" required maxlength="30" autocapitalize="none" class="a-input">')}${field('Peran', `<select name="role" class="a-input">${roleOpts('staf')}</select>`)}<p class="text-xs text-slate-500">Kata sandi sementara dibuat otomatis oleh server dan hanya ditampilkan sekali. Staf wajib menggantinya saat login pertama.</p><div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Buat akun</button></div></form>`);
  };
  const showTemp = (name, username, pw) => openModal('Kata sandi sementara', `<p class="text-sm mb-2">Berikan kepada <b>${esc(name)}</b> (username <code>${esc(username)}</code>) lewat jalur aman. Ini hanya tampil sekali.</p><div class="p-4 rounded-xl bg-slate-100 font-mono text-lg text-center select-all break-all">${esc(pw)}</div><div class="flex justify-end mt-4"><button data-act="close-modal" class="a-btn">Selesai</button></div>`);
  A.forms['staff-add'] = async (f, fd) => {
    const name = String(fd.get('name')).trim();
    const r = await Api.post('/admin/staff', { name, username: String(fd.get('username')).trim(), role: fd.get('role') });
    showTemp(name, r.username, r.temporaryPassword); renderContent();
  };
  A.actions['staff-role'] = (d) => {
    if (!need('staff.manage')) return;
    const u = staffById(d.id); if (!u) return;
    openModal('Ubah peran', `<form data-form="staff-role" class="space-y-3"><input type="hidden" name="id" value="${u.id}"><p class="font-semibold">${esc(u.name)}</p>${field('Peran', `<select name="role" class="a-input">${roleOpts(u.role)}</select>`)}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['staff-role'] = async (f, fd) => {
    await Api.patch('/admin/staff/' + enc(fd.get('id')), { role: fd.get('role') });
    closeModal(); toast('Peran diperbarui.'); renderContent();
  };
  A.actions['staff-toggle'] = async (d) => {
    if (!need('staff.manage')) return;
    const u = staffById(d.id); if (!u) return;
    await Api.patch('/admin/staff/' + enc(d.id), { active: !u.active });
    toast('Status diperbarui.'); renderContent();
  };
  A.actions['staff-reset'] = (d) => {
    if (!need('staff.manage')) return;
    const u = staffById(d.id); if (!u) return;
    confirmBox('Reset kata sandi ' + u.name + '? Kata sandi lama langsung tidak berlaku dan sesinya diakhiri.', async () => {
      const r = await Api.post('/admin/staff/' + enc(d.id) + '/reset-password');
      showTemp(u.name, u.username, r.temporaryPassword); renderContent();
    }, 'Reset');
  };
  A.actions['staff-unlock'] = async (d) => {
    if (!need('staff.manage')) return;
    await Api.post('/admin/staff/' + enc(d.id) + '/unlock');
    toast('Akun dibuka kuncinya.'); renderContent();
  };

  // ================= audit =================
  let auditTimer = null;
  A.modules.audit = {
    load: async () => (await Api.get('/admin/audit', { q: ui('audit', { q: '' }).q, limit: 300 })).audit,
    render() {
      const s = ui('audit', { q: '' });
      return `${pageHead('Log Audit', 'Jejak seluruh aksi penting (login, perubahan keuangan, data, akses). Catatan tidak dapat diubah atau dihapus.', `<button data-act="audit-csv" class="a-btn-ghost">${icon('download')}Ekspor CSV</button>`)}${card(`<input data-filter="audit.q" value="${esc(s.q)}" placeholder="Cari pengguna / aksi / detail…" class="a-input mb-4 max-w-md" aria-label="Cari"><div id="audit-table">${this.table()}</div>`)}`;
    },
    // pencarian dijalankan di server (dengan jeda ketik)
    refresh() {
      clearTimeout(auditTimer);
      auditTimer = setTimeout(async () => {
        try { this.d = await this.load(); } catch (e) { return A.handle(e); }
        const el = $('#audit-table'); if (el) el.innerHTML = this.table();
      }, 300);
    },
    table() { return table(['Waktu', 'Pengguna', 'Aksi', 'Detail', 'IP'], this.d.map((a) => `<tr><td class="a-td whitespace-nowrap text-slate-500">${fdt(a.ts)}</td><td class="a-td font-semibold">${esc(a.actor)}</td><td class="a-td font-mono text-xs">${esc(a.action)}</td><td class="a-td text-slate-600">${esc(a.detail)}</td><td class="a-td font-mono text-xs text-slate-400">${esc(a.ip || '')}</td></tr>`).join(''), 'Belum ada catatan.') + '<p class="text-xs text-slate-400 mt-3">Menampilkan hingga 300 catatan terbaru.</p>'; },
  };
  A.actions['audit-csv'] = () => {
    if (!need('audit.view')) return;
    csv('log-audit.csv', [['Waktu', 'Pengguna', 'Aksi', 'Detail', 'IP'], ...A.modules.audit.d.map((a) => [new Date(a.ts).toISOString(), a.actor, a.action, a.detail, a.ip])]);
  };

  // ================= sistem & cadangan =================
  A.modules.sistem = {
    render() {
      return `${pageHead('Sistem & Cadangan', 'Ekspor data dan catatan operasional server.')}
        <div class="grid md:grid-cols-2 gap-2">
          ${card(`<h3 class="font-semibold mb-1">Ekspor data (JSON)</h3><p class="text-sm text-slate-500 mb-4">Unduh salinan donasi, kas, resi, program, dan pengaturan. Hash kata sandi, sesi, dan data login <b>tidak</b> disertakan. Aksi ini tercatat di log audit.</p><button data-act="sys-backup" class="a-btn">${icon('download')}Unduh ekspor</button>`)}
          ${card('<h3 class="font-semibold mb-1">Cadangan penuh</h3><p class="text-sm text-slate-500">Untuk pemulihan bencana, cadangkan berkas database SQLite server secara terjadwal (salin <code>data/awanputih.db</code> beserta berkas <code>-wal</code>) ke penyimpanan terpisah dan terenkripsi. Lihat <code>docs/BACKEND.md</code>.</p>')}
        </div>
        <div class="mt-2">${card('<h3 class="font-semibold mb-1">Catatan keamanan</h3><ul class="list-disc pl-5 text-sm text-slate-600 space-y-1"><li>Autentikasi, otorisasi, dan data berada di server; browser hanya memegang cookie sesi HttpOnly.</li><li>Kata sandi di-hash dengan scrypt + salt; login dibatasi 5 percobaan (kunci 5 menit); sesi berakhir setelah 15 menit tidak aktif.</li><li>Semua aksi penting masuk log audit yang tidak dapat diubah.</li><li>Di produksi wajib HTTPS (<code>SECURE_COOKIES=true</code>) dan <code>ALLOW_SIMULATED_PAYMENT=false</code>.</li></ul>')}</div>`;
    },
  };
  A.actions['sys-backup'] = async () => {
    if (!need('system.manage')) return;
    const data = await Api.get('/admin/system/backup');
    A.download('awanputih-ekspor-' + A.ymd(new Date()) + '.json', new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    toast('Ekspor diunduh.');
  };

  // ================= akun saya =================
  A.modules.akun = {
    render() {
      const u = A.user;
      return `${pageHead('Akun Saya', 'Profil dan keamanan akun.')}<div class="grid md:grid-cols-2 gap-2">${card(`<h3 class="font-semibold mb-3">Profil</h3><dl class="text-sm space-y-2"><div class="flex justify-between"><dt class="text-slate-500">Nama</dt><dd>${esc(u.name)}</dd></div><div class="flex justify-between"><dt class="text-slate-500">Username</dt><dd class="font-mono">${esc(u.username)}</dd></div><div class="flex justify-between"><dt class="text-slate-500">Peran</dt><dd>${esc(A.roleLabel(u.role))}</dd></div></dl>`)}
        ${card(`<h3 class="font-semibold mb-3">Ganti kata sandi</h3><form data-form="change-pw" class="space-y-3">${field('Kata sandi saat ini', '<input name="old" type="password" required class="a-input" autocomplete="current-password">')}${field('Kata sandi baru', '<input name="new1" type="password" required class="a-input" autocomplete="new-password">', 'Min. 10 karakter, huruf besar & kecil, angka, simbol. Perangkat lain akan dikeluarkan.')}${field('Ulangi kata sandi baru', '<input name="new2" type="password" required class="a-input" autocomplete="new-password">')}<p class="text-rose-600 text-sm min-h-[1.25rem]" data-error></p><button class="a-btn">Simpan kata sandi</button></form>`)}</div>`;
    },
  };
})();
