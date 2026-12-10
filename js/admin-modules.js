/**
 * Awan Putih Foundation — Portal Admin (modul)
 * Pelacakan, penyaluran & penerima, program, pelaporan, website, staf, audit, sistem, akun.
 */
(() => {
  const A = Admin;
  const D = () => Store.get();
  const { esc, money, fdate, fdt, $, can, need, log, toast, openModal, closeModal, confirmBox, field, opts, table, card, pageHead, icon, statusBadge, csv, sum } = A;
  const ui = A.uiGet;
  const renderContent = () => A.renderContent();

  // ================= pelacakan =================
  const STEPS = [
    ['Pengajuan Donasi Barang Didaftarkan', 'Pengajuan dicatat oleh staf yayasan. Menunggu konfirmasi kedatangan logistik.'],
    ['Pemeriksaan Fisik & Sortir di Gudang', 'Pengecekan kualitas, kebersihan, serta masa kedaluwarsa oleh staf logistik.'],
    ['Pengemasan & Penjadwalan Ekspedisi', 'Pemberian label paket dan pemuatan ke armada distribusi relawan.'],
    ['Penyerahan kepada Penerima Manfaat', 'Distribusi langsung ke warga dengan dokumentasi BAST.'],
  ];
  const STATUS = [
    null,
    ['Terdaftar - Menunggu Penyerahan Barang', 'text-sky-700 bg-sky-50 border-sky-200'],
    ['Tahap Sortir & Pengecekan Mutu', 'text-blue-700 bg-blue-50 border-blue-200'],
    ['Dalam Perjalanan Distribusi', 'text-amber-700 bg-amber-50 border-amber-200'],
    ['Selesai Disalurkan ke Penerima', 'text-emerald-700 bg-emerald-50 border-emerald-200'],
  ];
  const stageBadge = (t) => `<span class="a-badge ${t.currentStep >= 4 ? 'bg-emerald-100 text-emerald-700' : t.currentStep === 3 ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'}">Tahap ${t.currentStep}/4 · ${esc(STEPS[t.currentStep - 1][0])}</span>`;

  A.modules.tracking = {
    render() {
      const s = ui('tracking', { q: '', step: '' });
      return `${pageHead('Pelacakan Donasi', 'Perbarui progres pengiriman; donatur melihatnya langsung di halaman “Lacak Bantuan”.', `<button data-act="trk-add" class="a-btn">${icon('plus')}Buat resi baru</button>`)}
        ${card(`<div class="grid sm:grid-cols-3 gap-2 mb-4"><input data-filter="tracking.q" value="${esc(s.q)}" placeholder="Cari resi / donatur…" class="a-input" aria-label="Cari"><select data-filter="tracking.step" class="a-input" aria-label="Tahap"><option value="">Semua tahap</option>${opts([['1', 'Tahap 1'], ['2', 'Tahap 2'], ['3', 'Tahap 3'], ['4', 'Selesai']], s.step)}</select></div><div id="trk-table">${this.table()}</div>`)}`;
    },
    refresh() { const el = $('#trk-table'); if (el) el.innerHTML = this.table(); },
    table() {
      const s = ui('tracking');
      const q = (s.q || '').toLowerCase();
      const rows = Object.values(D().trackings).filter((t) => (!s.step || String(t.currentStep) === s.step) && (!q || (t.token + ' ' + t.donorName).toLowerCase().includes(q))).sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0))
        .map((t) => `<tr><td class="a-td font-mono font-bold text-sky-600">${esc(t.token)}</td><td class="a-td">${esc(t.donorName)}</td><td class="a-td text-xs">${esc(t.type)}</td><td class="a-td">${esc(t.category)}<span class="block text-xs text-slate-400">${esc(t.quantity)}</span></td><td class="a-td">${stageBadge(t)}</td><td class="a-td text-xs">${esc(t.assignee || '—')}</td><td class="a-td"><button data-act="trk-open" data-token="${esc(t.token)}" class="a-mini">Kelola</button></td></tr>`).join('');
      return table(['Resi', 'Donatur', 'Jenis', 'Item', 'Tahap', 'PIC', ''], rows, 'Belum ada resi.');
    },
  };

  A.actions['trk-open'] = (d) => {
    const t = D().trackings[d.token];
    if (!t) return;
    const next = STEPS[t.currentStep];
    const tl = t.timeline.map((x) => `<li class="flex gap-3"><span class="mt-1 w-4 h-4 rounded-full shrink-0 ${x.done ? 'bg-emerald-500' : 'bg-slate-200'}"></span><div><p class="text-sm font-semibold ${x.done ? '' : 'text-slate-400'}">${esc(x.title)}</p><p class="text-xs text-slate-400">${esc(x.time)}</p><p class="text-xs text-slate-500">${esc(x.desc)}</p></div></li>`).join('');
    const canEdit = can('tracking.manage');
    openModal('Resi ' + t.token, `<div class="grid md:grid-cols-2 gap-6"><div><p class="text-sm"><span class="text-slate-500">Donatur:</span> <b>${esc(t.donorName)}</b></p><p class="text-sm"><span class="text-slate-500">Item:</span> ${esc(t.category)} — ${esc(t.quantity)}</p><p class="text-sm mb-4"><span class="text-slate-500">Asal:</span> ${esc(t.origin)}</p><ul class="space-y-3">${tl}</ul></div>
      <div class="space-y-4">${canEdit ? `<form data-form="trk-edit" class="space-y-2 p-4 rounded-2xl bg-slate-50"><input type="hidden" name="token" value="${esc(t.token)}">${field('Tujuan distribusi', `<input name="destination" maxlength="120" class="a-input" value="${esc(t.destination)}">`)}${field('Penanggung jawab (PIC)', `<input name="assignee" maxlength="60" class="a-input" value="${esc(t.assignee || '')}">`)}<button class="a-btn-ghost">Simpan data</button></form>` : ''}
      ${canEdit && next ? `<form data-form="trk-advance" class="space-y-2 p-4 rounded-2xl bg-sky-50"><input type="hidden" name="token" value="${esc(t.token)}"><p class="text-sm font-semibold">Naikkan ke tahap ${t.currentStep + 1}: ${esc(next[0])}</p>${field('Catatan petugas (tampil ke donatur)', '<textarea name="note" maxlength="200" rows="2" class="a-input"></textarea>')}<button class="a-btn">${icon('arrow-up-right')}Perbarui tahap</button></form>` : '<p class="text-sm text-emerald-700 font-semibold">Resi ini sudah selesai.</p>'}</div></div>`, true);
  };
  A.forms['trk-edit'] = (f, fd) => {
    if (!need('tracking.manage')) return;
    const t = D().trackings[fd.get('token')];
    if (!t) return;
    t.destination = String(fd.get('destination')).trim().slice(0, 120);
    t.assignee = String(fd.get('assignee')).trim().slice(0, 60);
    Store.save(); log('tracking.ubah', t.token);
    toast('Data resi disimpan.'); renderContent();
  };
  A.forms['trk-advance'] = (f, fd) => {
    if (!need('tracking.manage')) return;
    const t = D().trackings[fd.get('token')];
    if (!t || t.currentStep >= 4) return;
    t.currentStep += 1;
    const item = t.timeline[t.currentStep - 1];
    item.done = true;
    item.time = fdt(Date.now()) + ' WIB';
    const note = String(fd.get('note')).trim().slice(0, 200);
    if (note) item.desc = (item.desc ? item.desc + ' ' : '') + 'Catatan: ' + note;
    t.statusLabel = STATUS[t.currentStep][0];
    t.statusColor = STATUS[t.currentStep][1];
    Store.save(); log('tracking.tahap', t.token + ' → ' + t.currentStep);
    closeModal(); toast('Resi dinaikkan ke tahap ' + t.currentStep + '.'); renderContent();
  };
  A.actions['trk-add'] = () => {
    if (!need('tracking.manage')) return;
    openModal('Buat resi baru', `<form data-form="trk-add" class="grid sm:grid-cols-2 gap-3">${field('Nama donatur', '<input name="donor" required maxlength="80" class="a-input">')}${field('Kontak', '<input name="phone" maxlength="40" class="a-input">')}${field('Kategori barang', `<select name="category" class="a-input">${opts(['Sembako (Beras & Minyak)', 'Pakaian Layak Pakai', 'Buku & Alat Tulis', 'Obat & Perlengkapan Medis', 'Lainnya'])}</select>`)}${field('Jumlah / volume', '<input name="quantity" required maxlength="80" class="a-input">')}${field('Metode penyerahan', `<select name="origin" class="a-input">${opts(['Antar sendiri ke Drop Point Gudang', 'Layanan Jemput Donasi Relawan'])}</select>`)}${field('Tujuan distribusi', '<input name="destination" maxlength="120" class="a-input" value="Posko Penyaluran Bantuan Yayasan">')}<div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Buat resi</button></div></form>`);
  };
  A.forms['trk-add'] = (f, fd) => {
    if (!need('tracking.manage')) return;
    let token;
    do token = 'AWP-BRG-' + Math.floor(1000 + Math.random() * 9000); while (D().trackings[token]);
    const now = fdt(Date.now()) + ' WIB';
    D().trackings[token] = {
      token, donorName: String(fd.get('donor')).trim(), phone: String(fd.get('phone')).trim(), type: 'Barang / Logistik', category: fd.get('category'), quantity: String(fd.get('quantity')).trim(), origin: fd.get('origin'), destination: String(fd.get('destination')).trim() || 'Posko Penyaluran Bantuan Yayasan',
      currentStep: 1, statusLabel: STATUS[1][0], statusColor: STATUS[1][1], createdTs: Date.now(), assignee: '',
      timeline: STEPS.map((s, i) => ({ title: s[0], desc: s[1], time: i === 0 ? now : 'Menunggu Jadwal', done: i === 0 })),
    };
    D().stats.totalPaketBarang += 1;
    Store.save(); log('tracking.buat', token);
    closeModal(); toast('Resi dibuat: ' + token); renderContent();
    if (window.updateHomeStats) updateHomeStats();
  };

  // ================= penyaluran & penerima =================
  A.modules.penyaluran = {
    render() {
      const s = ui('penyaluran', { tab: 'riwayat' });
      const tabs = `<div class="flex gap-2 mb-4">${[['riwayat', 'Riwayat Penyaluran'], ['penerima', 'Penerima Manfaat']].map(([k, l]) => `<button data-act="peny-tab" data-tab="${k}" class="a-tab ${s.tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
      const acts = can('penyaluran.manage') ? (s.tab === 'riwayat' ? `<button data-act="peny-add" class="a-btn">${icon('plus')}Catat penyaluran</button>` : `<button data-act="pm-edit" class="a-btn">${icon('plus')}Tambah penerima</button>`) : '';
      let body;
      if (s.tab === 'penerima') {
        body = table(['ID', 'Nama', 'Kelompok', 'Alamat', 'Status', ''], D().beneficiaries.map((b) => `<tr><td class="a-td font-mono text-xs">${esc(b.id)}</td><td class="a-td font-semibold">${esc(b.name)}<span class="block text-xs text-slate-400">${esc(b.notes || '')}</span></td><td class="a-td">${esc(b.group)}</td><td class="a-td">${esc(b.address)}</td><td class="a-td">${b.active ? '<span class="a-badge bg-emerald-100 text-emerald-700">Aktif</span>' : '<span class="a-badge bg-slate-200 text-slate-600">Nonaktif</span>'}</td><td class="a-td">${can('penyaluran.manage') ? `<button data-act="pm-edit" data-id="${esc(b.id)}" class="a-mini">Ubah</button>` : ''}</td></tr>`).join(''), 'Belum ada penerima.');
      } else {
        body = table(['Tanggal', 'Penerima', 'Program', 'Rincian', 'Nilai', 'Oleh'], D().disbursements.map((x) => `<tr><td class="a-td">${fdate(x.ts)}</td><td class="a-td font-semibold">${esc(x.beneficiary)}</td><td class="a-td">${esc(x.program)}</td><td class="a-td">${esc(x.desc)}</td><td class="a-td font-bold">${x.value ? money(x.value) : '—'}</td><td class="a-td text-xs">${esc(x.by)}</td></tr>`).join(''), 'Belum ada penyaluran tercatat.');
      }
      return `${pageHead('Penyaluran & Penerima Manfaat', 'Pencatatan siapa menerima bantuan apa — dasar laporan pertanggungjawaban.', acts)}${card(tabs + body)}`;
    },
  };
  A.actions['peny-tab'] = (d) => { ui('penyaluran').tab = d.tab; renderContent(); };
  A.actions['pm-edit'] = (d) => {
    if (!need('penyaluran.manage')) return;
    const b = d.id ? D().beneficiaries.find((x) => x.id === d.id) : null;
    const v = b || { name: '', group: '', address: '', contact: '', notes: '', active: true };
    openModal(b ? 'Ubah penerima' : 'Tambah penerima', `<form data-form="pm-edit" class="grid sm:grid-cols-2 gap-3"><input type="hidden" name="id" value="${esc(b ? b.id : '')}">${field('Nama', `<input name="name" required maxlength="100" class="a-input" value="${esc(v.name)}">`)}${field('Kelompok / program', `<select name="group" class="a-input">${opts(['Shelter & Panti Asuhan', 'Pendampingan Lansia', 'Beasiswa & Pendidikan', 'Pemberdayaan Ekonomi', 'Bantuan Sosial', 'Perawatan Khusus', 'Tanggap Darurat'], v.group)}</select>`)}${field('Alamat', `<input name="address" maxlength="160" class="a-input" value="${esc(v.address)}">`)}${field('Kontak', `<input name="contact" maxlength="60" class="a-input" value="${esc(v.contact)}">`)}<div class="sm:col-span-2">${field('Catatan', `<input name="notes" maxlength="200" class="a-input" value="${esc(v.notes)}">`)}</div><label class="sm:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="active" ${v.active ? 'checked' : ''}> Aktif menerima bantuan</label><div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['pm-edit'] = (f, fd) => {
    if (!need('penyaluran.manage')) return;
    let b = D().beneficiaries.find((x) => x.id === fd.get('id'));
    const isNew = !b;
    if (isNew) { b = { id: 'PM-' + String(D().beneficiaries.length + 1).padStart(3, '0') }; D().beneficiaries.push(b); }
    Object.assign(b, { name: String(fd.get('name')).trim(), group: fd.get('group'), address: String(fd.get('address')).trim(), contact: String(fd.get('contact')).trim(), notes: String(fd.get('notes')).trim(), active: !!fd.get('active') });
    Store.save(); log(isNew ? 'penerima.tambah' : 'penerima.ubah', b.id + ' ' + b.name);
    closeModal(); toast('Penerima disimpan.'); renderContent();
  };
  A.actions['peny-add'] = () => {
    if (!need('penyaluran.manage')) return;
    const canKas = can('keuangan.manage') || can('keuangan.submit');
    openModal('Catat penyaluran', `<form data-form="peny-add" class="grid sm:grid-cols-2 gap-3">${field('Tanggal', `<input name="date" type="date" required class="a-input" value="${new Date().toISOString().slice(0, 10)}">`)}${field('Penerima', `<select name="pm" class="a-input" required>${opts(D().beneficiaries.filter((b) => b.active).map((b) => [b.id, b.name]))}</select>`)}${field('Program', `<select name="program" class="a-input">${opts(Store.LEDGER_OUT_CATEGORIES.filter((c) => c !== 'Lain-lain'))}</select>`)}${field('Nilai (Rp, opsional)', '<input name="value" type="number" min="0" max="10000000000" class="a-input">')}<div class="sm:col-span-2">${field('Rincian bantuan', '<input name="desc" required maxlength="200" class="a-input" placeholder="Mis. 25 paket sembako + 10 selimut">')}</div>${canKas ? '<label class="sm:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="kas"> Catat juga sebagai pengeluaran di buku kas (jika nilai diisi)</label>' : ''}<div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['peny-add'] = (f, fd) => {
    if (!need('penyaluran.manage')) return;
    const pm = D().beneficiaries.find((b) => b.id === fd.get('pm'));
    if (!pm) return toast('Pilih penerima.', 'err');
    const value = Math.max(0, Math.round(Number(fd.get('value')) || 0));
    const ts = new Date(fd.get('date') + 'T10:00:00').getTime();
    const x = { id: Store.uid('PNY'), ts, beneficiaryId: pm.id, beneficiary: pm.name, program: fd.get('program'), desc: String(fd.get('desc')).trim(), value, by: A.user.username };
    D().disbursements.unshift(x);
    if (fd.get('kas') && value > 0 && (can('keuangan.manage') || can('keuangan.submit'))) {
      D().ledger.unshift({ id: Store.uid('KAS'), ts, type: 'out', category: x.program, program: x.program, desc: 'Penyaluran ke ' + pm.name + ': ' + x.desc, amount: value, ref: x.id, by: A.user.username, status: can('keuangan.approve') ? 'Disetujui' : 'Menunggu' });
    }
    Store.save(); log('penyaluran.catat', x.id + ' ' + pm.name + ' ' + value);
    closeModal(); toast('Penyaluran dicatat.'); renderContent();
  };

  // ================= program / kampanye =================
  const BADGE = { Bencana: 'bg-red-100 text-red-700', Pendidikan: 'bg-blue-100 text-blue-700', Kesehatan: 'bg-emerald-100 text-emerald-700', Infrastruktur: 'bg-amber-100 text-amber-700' };
  const IMGS = ['hug', 'orphan1', 'orphan2', 'waste1', 'waste2', 'street1', 'street2', 'family1', 'family2', 'elderly1', 'elderly2'];
  A.modules.program = {
    render() {
      const rows = D().campaigns.map((c) => { const p = Math.min(100, Math.round((c.collected / c.target) * 100)); return `<tr><td class="a-td font-semibold max-w-[280px]">${esc(c.title)}</td><td class="a-td"><span class="a-badge ${BADGE[c.category] || 'bg-slate-100'}">${esc(c.category)}</span></td><td class="a-td">${money(c.collected)}<span class="block text-xs text-slate-400">dari ${money(c.target)} (${p}%)</span></td><td class="a-td">${c.daysLeft} hari</td><td class="a-td">${c.active === false ? '<span class="a-badge bg-slate-200 text-slate-600">Diarsipkan</span>' : '<span class="a-badge bg-emerald-100 text-emerald-700">Tayang</span>'}</td><td class="a-td whitespace-nowrap"><button data-act="prog-edit" data-id="${c.id}" class="a-mini">Ubah</button> <button data-act="prog-toggle" data-id="${c.id}" class="a-mini">${c.active === false ? 'Tayangkan' : 'Arsipkan'}</button></td></tr>`; }).join('');
      return `${pageHead('Program / Kampanye', 'Kelola kampanye donasi yang tampil di situs publik.', `<button data-act="prog-edit" class="a-btn">${icon('plus')}Program baru</button>`)}${card(table(['Program', 'Kategori', 'Terkumpul', 'Sisa waktu', 'Status', ''], rows))}`;
    },
  };
  A.actions['prog-edit'] = (d) => {
    if (!need('program.manage')) return;
    const c = d.id ? D().campaigns.find((x) => String(x.id) === d.id) : null;
    const v = c || { title: '', category: 'Bencana', image: 'img/hug.jpg', target: 10000000, daysLeft: 30, description: '' };
    openModal(c ? 'Ubah program' : 'Program baru', `<form data-form="prog-edit" class="grid sm:grid-cols-2 gap-3"><input type="hidden" name="id" value="${c ? c.id : ''}"><div class="sm:col-span-2">${field('Judul', `<input name="title" required maxlength="120" class="a-input" value="${esc(v.title)}">`)}</div>${field('Kategori', `<select name="category" class="a-input">${opts(Object.keys(BADGE), v.category)}</select>`)}${field('Gambar', `<select name="image" class="a-input">${opts(IMGS.map((i) => ['img/' + i + '.jpg', i]), v.image)}</select>`)}${field('Target (Rp)', `<input name="target" type="number" min="100000" max="10000000000" required class="a-input" value="${v.target}">`)}${field('Sisa hari', `<input name="daysLeft" type="number" min="0" max="3650" required class="a-input" value="${v.daysLeft}">`)}<div class="sm:col-span-2">${field('Deskripsi', `<textarea name="description" required maxlength="400" rows="4" class="a-input">${esc(v.description)}</textarea>`)}</div><div class="sm:col-span-2 flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['prog-edit'] = (f, fd) => {
    if (!need('program.manage')) return;
    const image = IMGS.map((i) => 'img/' + i + '.jpg').includes(fd.get('image')) ? fd.get('image') : 'img/hug.jpg';
    const category = BADGE[fd.get('category')] ? fd.get('category') : 'Bencana';
    let c = D().campaigns.find((x) => String(x.id) === fd.get('id'));
    const isNew = !c;
    if (isNew) { c = { id: Math.max(0, ...D().campaigns.map((x) => x.id)) + 1, collected: 0, donorsCount: 0, active: true }; D().campaigns.push(c); }
    Object.assign(c, { title: String(fd.get('title')).trim(), category, categoryBadge: BADGE[category], image, target: Math.max(100000, Math.round(Number(fd.get('target')))), daysLeft: Math.max(0, Math.round(Number(fd.get('daysLeft')))), description: String(fd.get('description')).trim() });
    Store.save(); log(isNew ? 'program.tambah' : 'program.ubah', c.id + ' ' + c.title);
    closeModal(); toast('Program disimpan.'); renderContent();
    if (window.renderCampaigns) renderCampaigns();
  };
  A.actions['prog-toggle'] = (d) => {
    if (!need('program.manage')) return;
    const c = D().campaigns.find((x) => String(x.id) === d.id);
    if (!c) return;
    c.active = c.active === false;
    Store.save(); log('program.tayang', c.id + ' ' + (c.active ? 'tayang' : 'arsip'));
    renderContent(); if (window.renderCampaigns) renderCampaigns();
  };

  // ================= pelaporan =================
  const REPORTS = { keuangan: 'Laporan Keuangan (Arus Kas)', donasi: 'Laporan Donasi Dana', penyaluran: 'Laporan Penyaluran Bantuan', barang: 'Laporan Donasi Barang & Pelacakan', program: 'Rekap per Program' };
  function build(cfg) {
    let from, to;
    if (cfg.period === 'custom') { from = new Date(cfg.from + 'T00:00:00').getTime(); to = new Date(cfg.to + 'T00:00:00').getTime() + 864e5; if (isNaN(from) || isNaN(to) || to <= from) return null; } else[from, to] = A.range(cfg.period);
    const inR = (t) => t >= from && t < to;
    const ok = D().ledger.filter((l) => l.status === 'Disetujui');
    const R = { title: REPORTS[cfg.type], from, to, summary: [], head: [], rows: [], fmt: [] };
    if (cfg.type === 'keuangan') {
      const e = ok.filter((l) => inR(l.ts)).sort((a, b) => a.ts - b.ts);
      const inn = sum(e.filter((l) => l.type === 'in'), (l) => l.amount), out = sum(e.filter((l) => l.type === 'out'), (l) => l.amount);
      const before = ok.filter((l) => l.ts < to);
      const saldo = sum(before.filter((l) => l.type === 'in'), (l) => l.amount) - sum(before.filter((l) => l.type === 'out'), (l) => l.amount);
      R.summary = [['Total pemasukan', money(inn)], ['Total pengeluaran', money(out)], ['Surplus / (defisit)', money(inn - out)], ['Saldo kas akhir periode', money(saldo)]];
      R.head = ['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Ref', 'Masuk', 'Keluar']; R.fmt = ['date', 't', 't', 't', 't', 'm', 'm'];
      R.rows = e.map((l) => [l.ts, l.type === 'in' ? 'Masuk' : 'Keluar', l.category, l.desc, l.ref, l.type === 'in' ? l.amount : 0, l.type === 'out' ? l.amount : 0]);
    } else if (cfg.type === 'donasi') {
      const t = D().transactions.filter((x) => x.status === 'Berhasil' && inR(x.ts)).sort((a, b) => a.ts - b.ts);
      const tot = sum(t, (x) => x.amount);
      R.summary = [['Jumlah transaksi', t.length], ['Total donasi', money(tot)], ['Rata-rata per donasi', money(t.length ? tot / t.length : 0)]];
      R.head = ['ID', 'Tanggal', 'Donatur', 'Program', 'Metode', 'Nominal']; R.fmt = ['t', 'date', 't', 't', 't', 'm'];
      R.rows = t.map((x) => [x.id, x.ts, x.name, x.campaign, x.method, x.amount]);
    } else if (cfg.type === 'penyaluran') {
      const p = D().disbursements.filter((x) => inR(x.ts)).sort((a, b) => a.ts - b.ts);
      const byCat = {}; ok.filter((l) => l.type === 'out' && inR(l.ts)).forEach((l) => (byCat[l.category] = (byCat[l.category] || 0) + l.amount));
      R.summary = [['Jumlah penyaluran tercatat', p.length], ['Nilai penyaluran tercatat', money(sum(p, (x) => x.value))], ...Object.entries(byCat).map(([k, v]) => ['Pengeluaran: ' + k, money(v)])];
      R.head = ['Tanggal', 'Penerima', 'Program', 'Rincian', 'Nilai']; R.fmt = ['date', 't', 't', 't', 'm'];
      R.rows = p.map((x) => [x.ts, x.beneficiary, x.program, x.desc, x.value]);
    } else if (cfg.type === 'barang') {
      const t = Object.values(D().trackings).filter((x) => /barang/i.test(x.type) && inR(x.createdTs || 0));
      R.summary = [['Total resi', t.length], ['Selesai disalurkan', t.filter((x) => x.currentStep >= 4).length], ['Masih diproses', t.filter((x) => x.currentStep < 4).length]];
      R.head = ['Resi', 'Tanggal', 'Donatur', 'Item', 'Jumlah', 'Status']; R.fmt = ['t', 'date', 't', 't', 't', 't'];
      R.rows = t.map((x) => [x.token, x.createdTs, x.donorName, x.category, x.quantity, x.statusLabel]);
    } else {
      const tx = D().transactions.filter((x) => x.status === 'Berhasil' && inR(x.ts));
      R.summary = [['Program aktif', D().campaigns.filter((c) => c.active !== false).length], ['Donasi pada periode', money(sum(tx, (x) => x.amount))]];
      R.head = ['Program', 'Kategori', 'Donasi periode ini', 'Total terkumpul', 'Target', 'Capaian']; R.fmt = ['t', 't', 'm', 'm', 'm', 't'];
      R.rows = D().campaigns.map((c) => [c.title, c.category, sum(tx.filter((x) => x.campaignId === c.id), (x) => x.amount), c.collected, c.target, Math.round((c.collected / c.target) * 100) + '%']);
    }
    return R;
  }
  const cell = (v, f) => (f === 'm' ? money(v) : f === 'date' ? fdate(v) : esc(v));

  A.modules.laporan = {
    render() {
      const s = ui('laporan', { type: 'keuangan', period: 'bulan_ini', from: '', to: '' });
      return `${pageHead('Pelaporan', 'Susun laporan resmi untuk pengurus, donatur, dan pihak berwenang.')}
        ${card(`<form data-form="laporan" class="grid sm:grid-cols-5 gap-3 items-end">${field('Jenis laporan', `<select name="type" class="a-input">${opts(Object.entries(REPORTS), s.type)}</select>`)}${field('Periode', `<select name="period" class="a-input">${opts([['bulan_ini', 'Bulan ini'], ['bulan_lalu', 'Bulan lalu'], ['tiga_bulan', '3 bulan terakhir'], ['tahun_ini', 'Tahun ini'], ['semua', 'Semua'], ['custom', 'Rentang tanggal…']], s.period)}</select>`)}${field('Dari', `<input type="date" name="from" class="a-input" value="${esc(s.from)}">`)}${field('Sampai', `<input type="date" name="to" class="a-input" value="${esc(s.to)}">`)}<button class="a-btn justify-center">${icon('file-bar-chart')}Tampilkan</button></form>`)}
        <div id="report-out" class="mt-2"></div>`;
    },
  };
  A.forms.laporan = (f, fd) => {
    if (!need('laporan.view')) return;
    const cfg = { type: fd.get('type'), period: fd.get('period'), from: fd.get('from'), to: fd.get('to') };
    if (!REPORTS[cfg.type]) return;
    Object.assign(ui('laporan'), cfg);
    const R = build(cfg);
    if (!R) return toast('Rentang tanggal tidak valid.', 'err');
    A._report = R;
    const out = $('#report-out');
    out.innerHTML = card(`<div class="flex flex-wrap justify-between gap-2 mb-4 no-print"><p class="text-sm text-slate-500">Pratinjau laporan</p><div class="flex gap-2"><button data-act="rep-csv" class="a-btn-ghost">${icon('download')}CSV</button><button data-act="print-area" data-sel="#report-print" class="a-btn">${icon('printer')}Cetak / PDF</button></div></div>
      <div id="report-print"><div class="flex items-center justify-between border-b-2 border-[#141e7a] pb-3 mb-4"><img src="img/logo.png" alt="" class="h-10"><div class="text-right"><p class="font-display text-xl text-[#141e7a]">${esc(R.title)}</p><p class="text-xs text-slate-500">Periode ${fdate(R.from)} – ${fdate(Math.min(R.to - 1, Date.now()))}</p></div></div>
      <div class="grid sm:grid-cols-2 gap-x-8 gap-y-1 mb-4 text-sm">${R.summary.map((s) => `<div class="flex justify-between border-b border-slate-100 py-1"><span class="text-slate-500">${esc(s[0])}</span><b>${esc(s[1])}</b></div>`).join('')}</div>
      ${table(R.head, R.rows.map((r) => `<tr>${r.map((v, i) => `<td class="a-td ${R.fmt[i] === 'm' ? 'text-right whitespace-nowrap' : ''}">${cell(v, R.fmt[i])}</td>`).join('')}</tr>`).join(''), 'Tidak ada data pada periode ini.')}
      <p class="text-[11px] text-slate-400 mt-4">Dicetak oleh ${esc(A.user.name)} pada ${fdt(Date.now())}. Dokumen dihasilkan sistem Awan Putih Foundation.</p></div>`);
    if (window.lucide) lucide.createIcons();
    log('laporan.buat', cfg.type + ' ' + cfg.period);
  };
  A.actions['rep-csv'] = () => {
    const R = A._report; if (!R) return;
    csv('laporan-' + ui('laporan').type + '.csv', [[R.title], ['Periode', new Date(R.from).toISOString().slice(0, 10), new Date(R.to - 1).toISOString().slice(0, 10)], ...R.summary, [], R.head, ...R.rows.map((r) => r.map((v, i) => (R.fmt[i] === 'date' ? new Date(v).toISOString().slice(0, 10) : v)))]);
    log('laporan.ekspor', ui('laporan').type);
  };

  // ================= kelola website =================
  A.modules.website = {
    render() {
      const s = D().settings;
      const tab = ui('website', { tab: 'konten' }).tab;
      const tabs = `<div class="flex gap-2 mb-4">${[['konten', 'Konten & Kontak'], ['kabar', 'Kabar Terbaru']].map(([k, l]) => `<button data-act="web-tab" data-tab="${k}" class="a-tab ${tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
      let body;
      if (tab === 'kabar') {
        const rows = D().posts.map((p) => `<tr><td class="a-td">${fdate(p.ts)}</td><td class="a-td font-semibold">${esc(p.title)}</td><td class="a-td"><span class="a-badge bg-sky-100 text-sky-700">${esc(p.tag)}</span></td><td class="a-td">${p.published ? '<span class="a-badge bg-emerald-100 text-emerald-700">Tayang</span>' : '<span class="a-badge bg-slate-200 text-slate-600">Draf</span>'}</td><td class="a-td whitespace-nowrap"><button data-act="post-edit" data-id="${esc(p.id)}" class="a-mini">Ubah</button> <button data-act="post-del" data-id="${esc(p.id)}" class="a-mini bad">Hapus</button></td></tr>`).join('');
        body = `<div class="flex justify-between items-center mb-3"><p class="text-sm text-slate-500">Kabar yang berstatus “Tayang” muncul di beranda.</p><button data-act="post-edit" class="a-btn">${icon('plus')}Kabar baru</button></div>${table(['Tanggal', 'Judul', 'Label', 'Status', ''], rows, 'Belum ada kabar.')}`;
      } else {
        body = `<form data-form="web-save" class="grid md:grid-cols-2 gap-4"><h4 class="md:col-span-2 font-semibold text-[#141e7a]">Hero beranda</h4>${field('Baris judul 1', `<input name="heroLine1" maxlength="30" class="a-input" value="${esc(s.heroLine1)}">`)}${field('Baris judul 2', `<input name="heroLine2" maxlength="30" class="a-input" value="${esc(s.heroLine2)}">`)}${field('Baris judul 3', `<input name="heroLine3" maxlength="30" class="a-input" value="${esc(s.heroLine3)}">`)}<div class="md:col-span-2">${field('Teks pengantar', `<textarea name="heroIntro" maxlength="320" rows="3" class="a-input">${esc(s.heroIntro)}</textarea>`)}</div>
        <h4 class="md:col-span-2 font-semibold text-[#141e7a] mt-2">Kontak & rekening</h4>${field('WhatsApp', `<input name="whatsapp" maxlength="24" class="a-input" value="${esc(s.whatsapp)}">`)}${field('Instagram (tanpa @)', `<input name="instagram" maxlength="30" class="a-input" value="${esc(s.instagram)}">`)}<div class="md:col-span-2">${field('Alamat kantor', `<input name="address" maxlength="160" class="a-input" value="${esc(s.address)}">`)}</div>${field('Bank', `<input name="bankName" maxlength="30" class="a-input" value="${esc(s.bankName)}">`)}${field('Nomor rekening', `<input name="bankNumber" inputmode="numeric" maxlength="24" class="a-input" value="${esc(s.bankNumber)}">`)}<div class="md:col-span-2">${field('Atas nama', `<input name="bankHolder" maxlength="80" class="a-input" value="${esc(s.bankHolder)}">`)}</div>
        <h4 class="md:col-span-2 font-semibold text-[#141e7a] mt-2">Pengumuman (bilah di atas situs)</h4><label class="md:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="announcementOn" ${s.announcementOn ? 'checked' : ''}> Tampilkan pengumuman</label><div class="md:col-span-2">${field('Teks pengumuman', `<input name="announcementText" maxlength="160" class="a-input" value="${esc(s.announcementText)}">`)}</div>
        <div class="md:col-span-2 flex justify-end"><button class="a-btn">${icon('save')}Simpan & terbitkan</button></div></form>`;
      }
      return `${pageHead('Kelola Website', 'Ubah konten situs publik tanpa menyentuh kode.', `<button data-act="nav-public" class="a-btn-ghost">${icon('external-link')}Lihat situs</button>`)}${card(tabs + body)}`;
    },
  };
  A.actions['web-tab'] = (d) => { ui('website').tab = d.tab; renderContent(); };
  A.actions['nav-public'] = () => navigateTo('section-home');
  A.forms['web-save'] = (f, fd) => {
    if (!need('website.manage')) return;
    const s = D().settings;
    const t = (k, max) => String(fd.get(k) || '').trim().slice(0, max);
    const bank = t('bankNumber', 24).replace(/\s/g, '');
    if (!/^[0-9]{6,24}$/.test(bank)) return toast('Nomor rekening harus berupa angka (6–24 digit).', 'err');
    const wa = t('whatsapp', 24);
    if (!/^\+?[0-9 -]{8,24}$/.test(wa)) return toast('Format WhatsApp tidak valid.', 'err');
    const ig = t('instagram', 30).replace(/^@/, '');
    if (!/^[A-Za-z0-9._]{1,30}$/.test(ig)) return toast('Username Instagram tidak valid.', 'err');
    Object.assign(s, { heroLine1: t('heroLine1', 30), heroLine2: t('heroLine2', 30), heroLine3: t('heroLine3', 30), heroIntro: t('heroIntro', 320), whatsapp: wa, instagram: ig, address: t('address', 160), bankName: t('bankName', 30), bankNumber: bank, bankHolder: t('bankHolder', 80), announcementOn: !!fd.get('announcementOn'), announcementText: t('announcementText', 160) });
    Store.save(); log('website.simpan', 'Pengaturan situs diperbarui');
    if (window.applySiteSettings) applySiteSettings();
    toast('Perubahan diterbitkan ke situs.');
  };
  A.actions['post-edit'] = (d) => {
    if (!need('website.manage')) return;
    const p = d.id ? D().posts.find((x) => x.id === d.id) : null;
    const v = p || { title: '', tag: 'Kegiatan', body: '', published: true };
    openModal(p ? 'Ubah kabar' : 'Kabar baru', `<form data-form="post-edit" class="space-y-3"><input type="hidden" name="id" value="${esc(p ? p.id : '')}">${field('Judul', `<input name="title" required maxlength="120" class="a-input" value="${esc(v.title)}">`)}${field('Label', `<select name="tag" class="a-input">${opts(['Kegiatan', 'Laporan', 'Pengumuman', 'Cerita'], v.tag)}</select>`)}${field('Isi', `<textarea name="body" required maxlength="1200" rows="6" class="a-input">${esc(v.body)}</textarea>`)}<label class="flex items-center gap-2 text-sm"><input type="checkbox" name="published" ${v.published ? 'checked' : ''}> Tayang di beranda</label><div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`, true);
  };
  A.forms['post-edit'] = (f, fd) => {
    if (!need('website.manage')) return;
    let p = D().posts.find((x) => x.id === fd.get('id'));
    if (!p) { p = { id: Store.uid('POST'), ts: Date.now() }; D().posts.unshift(p); }
    Object.assign(p, { title: String(fd.get('title')).trim(), tag: ['Kegiatan', 'Laporan', 'Pengumuman', 'Cerita'].includes(fd.get('tag')) ? fd.get('tag') : 'Kegiatan', body: String(fd.get('body')).trim(), published: !!fd.get('published') });
    Store.save(); log('kabar.simpan', p.id + ' ' + p.title);
    if (window.applySiteSettings) applySiteSettings();
    closeModal(); toast('Kabar disimpan.'); renderContent();
  };
  A.actions['post-del'] = (d) => {
    if (!need('website.manage')) return;
    confirmBox('Hapus kabar ini secara permanen?', () => { D().posts = D().posts.filter((p) => p.id !== d.id); Store.save(); log('kabar.hapus', d.id); if (window.applySiteSettings) applySiteSettings(); renderContent(); }, 'Hapus');
  };

  // ================= staf & akses =================
  const activeSupers = () => D().staff.filter((s) => s.role === 'superadmin' && s.active).length;
  A.modules.staff = {
    render() {
      const rows = D().staff.map((u) => { const locked = Auth.lockState(u.username) > 0; return `<tr><td class="a-td font-semibold">${esc(u.name)}${u.id === A.user.id ? ' <span class="text-xs text-slate-400">(Anda)</span>' : ''}<span class="block text-xs text-slate-400 font-mono">${esc(u.username)}</span></td><td class="a-td">${esc(A.roleLabel(u.role))}</td><td class="a-td">${u.active ? '<span class="a-badge bg-emerald-100 text-emerald-700">Aktif</span>' : '<span class="a-badge bg-slate-200 text-slate-600">Nonaktif</span>'}${locked ? ' <span class="a-badge bg-rose-100 text-rose-700">Terkunci</span>' : ''}${u.mustChange ? ' <span class="a-badge bg-amber-100 text-amber-700">Wajib ganti sandi</span>' : ''}</td><td class="a-td text-xs text-slate-500">${fdt(u.lastLogin)}</td><td class="a-td whitespace-nowrap">${u.id === A.user.id ? '' : `<button data-act="staff-role" data-id="${u.id}" class="a-mini">Role</button> <button data-act="staff-toggle" data-id="${u.id}" class="a-mini">${u.active ? 'Nonaktifkan' : 'Aktifkan'}</button> <button data-act="staff-reset" data-id="${u.id}" class="a-mini">Reset sandi</button>${locked ? ` <button data-act="staff-unlock" data-id="${u.id}" class="a-mini">Buka kunci</button>` : ''}`}</td></tr>`; }).join('');
      const matrix = Object.entries(Auth.ROLES).map(([k, r]) => `<li class="text-sm"><b>${esc(r.label)}</b> — <span class="text-slate-500">${r.perms.includes('*') ? 'akses penuh' : esc(r.perms.map((p) => p.split('.')[0]).filter((v, i, a) => a.indexOf(v) === i).join(', '))}</span></li>`).join('');
      return `${pageHead('Staf & Akses', 'Kelola akun pengurus/staf dan hak akses berdasarkan peran.', `<button data-act="staff-add" class="a-btn">${icon('user-plus')}Tambah staf</button>`)}${card(table(['Nama', 'Peran', 'Status', 'Login terakhir', ''], rows))}<div class="mt-2">${card(`<h3 class="font-semibold mb-2">Matriks peran</h3><ul class="space-y-1">${matrix}</ul>`)}</div>`;
    },
  };
  A.actions['staff-add'] = () => {
    if (!need('staff.manage')) return;
    openModal('Tambah staf', `<form data-form="staff-add" class="space-y-3">${field('Nama lengkap', '<input name="name" required maxlength="80" class="a-input">')}${field('Username', '<input name="username" required maxlength="30" autocapitalize="none" class="a-input">')}${field('Peran', `<select name="role" class="a-input">${opts(Object.entries(Auth.ROLES).map(([k, r]) => [k, r.label]), 'staf')}</select>`)}<p class="text-xs text-slate-500">Kata sandi sementara dibuat otomatis dan hanya ditampilkan sekali. Staf wajib menggantinya saat login pertama.</p><div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Buat akun</button></div></form>`);
  };
  const showTemp = (u, pw) => openModal('Kata sandi sementara', `<p class="text-sm mb-2">Berikan kepada <b>${esc(u.name)}</b> (username <code>${esc(u.username)}</code>) lewat jalur aman. Ini hanya tampil sekali.</p><div class="p-4 rounded-xl bg-slate-100 font-mono text-lg text-center select-all break-all">${esc(pw)}</div><div class="flex justify-end mt-4"><button data-act="close-modal" class="a-btn">Selesai</button></div>`);
  A.forms['staff-add'] = async (f, fd) => {
    if (!need('staff.manage')) return;
    try {
      const pw = Auth.randomPassword();
      const u = await Auth.createUser({ name: fd.get('name'), username: fd.get('username'), role: fd.get('role'), password: pw, mustChange: true });
      log('staf.tambah', u.username + ' ' + u.role);
      showTemp(u, pw); renderContent();
    } catch (e) { toast(e.message, 'err'); }
  };
  A.actions['staff-role'] = (d) => {
    if (!need('staff.manage')) return;
    const u = D().staff.find((x) => x.id === d.id); if (!u) return;
    openModal('Ubah peran', `<form data-form="staff-role" class="space-y-3"><input type="hidden" name="id" value="${u.id}"><p class="font-semibold">${esc(u.name)}</p>${field('Peran', `<select name="role" class="a-input">${opts(Object.entries(Auth.ROLES).map(([k, r]) => [k, r.label]), u.role)}</select>`)}<div class="flex justify-end gap-2"><button type="button" data-act="close-modal" class="a-btn-ghost">Batal</button><button class="a-btn">Simpan</button></div></form>`);
  };
  A.forms['staff-role'] = (f, fd) => {
    if (!need('staff.manage')) return;
    const u = D().staff.find((x) => x.id === fd.get('id')); const role = fd.get('role');
    if (!u || !Auth.ROLES[role] || u.id === A.user.id) return;
    if (u.role === 'superadmin' && role !== 'superadmin' && activeSupers() <= 1) return toast('Minimal harus ada satu Super Admin aktif.', 'err');
    log('staf.role', u.username + ' ' + u.role + ' → ' + role); u.role = role; Store.save();
    closeModal(); toast('Peran diperbarui.'); renderContent();
  };
  A.actions['staff-toggle'] = (d) => {
    if (!need('staff.manage')) return;
    const u = D().staff.find((x) => x.id === d.id); if (!u || u.id === A.user.id) return;
    if (u.active && u.role === 'superadmin' && activeSupers() <= 1) return toast('Minimal harus ada satu Super Admin aktif.', 'err');
    u.active = !u.active; Store.save(); log('staf.' + (u.active ? 'aktif' : 'nonaktif'), u.username);
    toast('Status diperbarui.'); renderContent();
  };
  A.actions['staff-reset'] = (d) => {
    if (!need('staff.manage')) return;
    const u = D().staff.find((x) => x.id === d.id); if (!u || u.id === A.user.id) return;
    confirmBox('Reset kata sandi ' + u.name + '? Kata sandi lama langsung tidak berlaku.', async () => { const pw = await Auth.adminResetPassword(u); log('staf.reset', u.username); showTemp(u, pw); renderContent(); }, 'Reset');
  };
  A.actions['staff-unlock'] = (d) => {
    if (!need('staff.manage')) return;
    const u = D().staff.find((x) => x.id === d.id); if (!u) return;
    delete D().attempts[u.username]; Store.save(); log('staf.buka_kunci', u.username); renderContent();
  };

  // ================= audit =================
  A.modules.audit = {
    render() {
      const s = ui('audit', { q: '' });
      return `${pageHead('Log Audit', 'Jejak seluruh aksi penting (login, perubahan keuangan, data, akses).', `<button data-act="audit-csv" class="a-btn-ghost">${icon('download')}Ekspor CSV</button>`)}${card(`<input data-filter="audit.q" value="${esc(s.q)}" placeholder="Cari pengguna / aksi / detail…" class="a-input mb-4 max-w-md" aria-label="Cari"><div id="audit-table">${this.table()}</div>`)}`;
    },
    list() { const q = (ui('audit').q || '').toLowerCase(); return D().audit.filter((a) => !q || (a.user + ' ' + a.action + ' ' + a.detail).toLowerCase().includes(q)); },
    refresh() { const el = $('#audit-table'); if (el) el.innerHTML = this.table(); },
    table() { return table(['Waktu', 'Pengguna', 'Aksi', 'Detail'], this.list().slice(0, 300).map((a) => `<tr><td class="a-td whitespace-nowrap text-slate-500">${fdt(a.ts)}</td><td class="a-td font-semibold">${esc(a.user)}</td><td class="a-td font-mono text-xs">${esc(a.action)}</td><td class="a-td text-slate-600">${esc(a.detail)}</td></tr>`).join(''), 'Belum ada catatan.') + '<p class="text-xs text-slate-400 mt-3">Menampilkan hingga 300 catatan terbaru.</p>'; },
  };
  A.actions['audit-csv'] = () => {
    if (!need('audit.view')) return;
    csv('log-audit.csv', [['Waktu', 'Pengguna', 'Aksi', 'Detail'], ...A.modules.audit.list().map((a) => [new Date(a.ts).toISOString(), a.user, a.action, a.detail])]);
    log('audit.ekspor', 'CSV');
  };

  // ================= sistem & cadangan =================
  A.modules.sistem = {
    render() {
      return `${pageHead('Sistem & Cadangan', 'Cadangkan, pulihkan, atau atur ulang data prototipe.')}
        <div class="grid md:grid-cols-3 gap-2">
          ${card(`<h3 class="font-semibold mb-1">Cadangkan data</h3><p class="text-sm text-slate-500 mb-4">Unduh seluruh data (termasuk hash kata sandi staf). Simpan di tempat aman.</p><button data-act="sys-backup" class="a-btn">${icon('download')}Unduh cadangan</button>`)}
          ${card(`<h3 class="font-semibold mb-1">Pulihkan dari cadangan</h3><p class="text-sm text-slate-500 mb-4">Mengganti SELURUH data saat ini dengan berkas cadangan.</p><input type="file" id="sys-file" accept="application/json,.json" class="text-sm mb-3 block"><button data-act="sys-restore" class="a-btn-ghost">${icon('upload')}Pulihkan</button>`)}
          ${card(`<h3 class="font-semibold mb-1">Atur ulang data contoh</h3><p class="text-sm text-slate-500 mb-4">Mengembalikan donasi, keuangan, resi, dan program ke data awal. Akun staf & pengaturan situs dipertahankan.</p><button data-act="sys-reset" class="a-btn !bg-rose-600">${icon('rotate-ccw')}Atur ulang</button>`)}
        </div>
        <div class="mt-2">${card('<h3 class="font-semibold mb-1">Catatan keamanan</h3><ul class="list-disc pl-5 text-sm text-slate-600 space-y-1"><li>Data & akun tersimpan di <b>localStorage browser ini</b>, bukan di server. Siapa pun yang menguasai perangkat ini dapat membacanya.</li><li>Untuk operasional sungguhan, pindahkan autentikasi, database, dan otorisasi ke backend dengan HTTPS, lalu ganti isi <code>js/store.js</code> dan <code>js/auth.js</code> dengan panggilan API.</li><li>Kata sandi di-hash PBKDF2 + salt; login dibatasi 5 percobaan; sesi berakhir otomatis; semua aksi penting masuk log audit.</li></ul>')}</div>`;
    },
  };
  A.actions['sys-backup'] = () => {
    if (!need('system.manage')) return;
    const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'awanputih-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    log('sistem.backup', 'Cadangan diunduh');
  };
  A.actions['sys-restore'] = () => {
    if (!need('system.manage')) return;
    const file = $('#sys-file') && $('#sys-file').files[0];
    if (!file) return toast('Pilih berkas cadangan (.json) dahulu.', 'err');
    if (file.size > 10 * 1024 * 1024) return toast('Berkas terlalu besar.', 'err');
    confirmBox('Mengganti SELURUH data (termasuk akun staf) dengan isi berkas ini. Lanjutkan?', () => {
      const r = new FileReader();
      r.onload = () => {
        try { Store.importJSON(String(r.result)); Store.audit(A.user.username, 'sistem.restore', file.name); toast('Data dipulihkan. Silakan login kembali.'); A.actions.logout(); if (window.renderCampaigns) renderCampaigns(); if (window.updateHomeStats) updateHomeStats(); if (window.applySiteSettings) applySiteSettings(); }
        catch (e) { toast('Gagal memulihkan: ' + e.message, 'err'); }
      };
      r.readAsText(file);
    }, 'Pulihkan');
  };
  A.actions['sys-reset'] = () => {
    if (!need('system.manage')) return;
    confirmBox('Atur ulang data contoh? Donasi, kas, resi, dan program yang Anda tambahkan akan hilang.', () => { Store.resetDemo(); log('sistem.reset', 'Data contoh diatur ulang'); toast('Data diatur ulang.'); renderContent(); if (window.renderCampaigns) renderCampaigns(); if (window.updateHomeStats) updateHomeStats(); }, 'Atur ulang');
  };

  // ================= akun saya =================
  A.modules.akun = {
    render() {
      const u = A.user;
      return `${pageHead('Akun Saya', 'Profil dan keamanan akun.')}<div class="grid md:grid-cols-2 gap-2">${card(`<h3 class="font-semibold mb-3">Profil</h3><dl class="text-sm space-y-2"><div class="flex justify-between"><dt class="text-slate-500">Nama</dt><dd>${esc(u.name)}</dd></div><div class="flex justify-between"><dt class="text-slate-500">Username</dt><dd class="font-mono">${esc(u.username)}</dd></div><div class="flex justify-between"><dt class="text-slate-500">Peran</dt><dd>${esc(A.roleLabel(u.role))}</dd></div><div class="flex justify-between"><dt class="text-slate-500">Login terakhir</dt><dd>${fdt(u.lastLogin)}</dd></div></dl>`)}
        ${card(`<h3 class="font-semibold mb-3">Ganti kata sandi</h3><form data-form="change-pw" class="space-y-3">${field('Kata sandi saat ini', '<input name="old" type="password" required class="a-input" autocomplete="current-password">')}${field('Kata sandi baru', '<input name="new1" type="password" required class="a-input" autocomplete="new-password">', 'Min. 10 karakter, huruf besar & kecil, angka, simbol.')}${field('Ulangi kata sandi baru', '<input name="new2" type="password" required class="a-input" autocomplete="new-password">')}<p class="text-rose-600 text-sm min-h-[1.25rem]" data-error></p><button class="a-btn">Simpan kata sandi</button></form>`)}</div>`;
    },
  };
})();
