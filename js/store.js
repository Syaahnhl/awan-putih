/**
 * Awan Putih Foundation — Data Store
 * Lapisan data tunggal yang dipakai situs publik DAN portal admin.
 *
 * CATATAN PENTING: data disimpan di localStorage browser ini (mode demo /
 * prototipe). Untuk produksi, ganti isi modul ini dengan panggilan ke API
 * backend + database; antarmuka (Store.*) sengaja dibuat tetap sama.
 */
const Store = (() => {
  const KEY = 'awp_db_v1';
  let db = null;
  // Salinan murni data awal dari app.js (sebelum AppData diarahkan ke db) — sumber seed/reset.
  const BASE = JSON.parse(JSON.stringify({ campaigns: AppData.campaigns, trackings: AppData.trackings, stats: AppData.stats }));

  const uid = (p) => p + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  const ts = (y, m, d) => new Date(y, m - 1, d, 10, 0, 0).getTime();

  const LEDGER_OUT_CATEGORIES = ['Bantuan Pangan & Sembako', 'Beasiswa & Pendidikan', 'Layanan Medis & Kesehatan', 'Infrastruktur Air Bersih', 'Operasional & Logistik', 'Honor & Transport Relawan', 'Lain-lain'];
  const LEDGER_IN_CATEGORIES = ['Donasi Dana', 'Donasi Tunai / Langsung', 'Hibah / CSR', 'Lain-lain'];

  function seed() {
    const now = Date.now();
    const campaigns = JSON.parse(JSON.stringify(BASE.campaigns)).map((c) => ({ ...c, active: true }));
    const trackings = JSON.parse(JSON.stringify(BASE.trackings));
    Object.values(trackings).forEach((t, i) => {
      t.createdTs = ts(2026, 9, 24 + i);
      t.assignee = '';
      t.notes = '';
    });

    const mins = (m) => now - m * 60000;
    const transactions = [
      { id: 'TRX-2026-901', name: 'Ahmad Fauzi', contact: '', campaignId: 1, campaign: 'Tanggap Darurat Sembako', amount: 150000, method: 'QRIS', status: 'Berhasil', ts: mins(10) },
      { id: 'TRX-2026-902', name: 'Hamba Allah', contact: '', campaignId: 2, campaign: 'Beasiswa Perlengkapan Belajar', amount: 500000, method: 'BCA VA', status: 'Berhasil', ts: mins(25) },
      { id: 'TRX-2026-903', name: 'Rina Wijaya', contact: '', campaignId: 4, campaign: 'Sumur Bor Air Bersih', amount: 1000000, method: 'Mandiri VA', status: 'Berhasil', ts: mins(60) },
      { id: 'TRX-2026-904', name: 'Dedi Kurniawan', contact: '', campaignId: 3, campaign: 'Layanan Medis Keliling', amount: 75000, method: 'GoPay', status: 'Berhasil', ts: mins(120) },
      { id: 'TRX-2026-905', name: 'Hamba Allah', contact: '', campaignId: 1, campaign: 'Tanggap Darurat Sembako', amount: 250000, method: 'ShopeePay', status: 'Berhasil', ts: mins(180) },
    ];

    const ledger = [];
    transactions.forEach((t) => ledger.push({ id: uid('KAS'), ts: t.ts, type: 'in', category: 'Donasi Dana', program: t.campaign, desc: 'Donasi ' + t.id, amount: t.amount, ref: t.id, by: 'sistem', status: 'Disetujui' }));
    const sumTx = transactions.reduce((s, t) => s + t.amount, 0);
    const remainder = 284500000 - sumTx;
    const weights = [0.04, 0.06, 0.08, 0.09, 0.1, 0.12, 0.14, 0.17, 0.2];
    let used = 0;
    weights.forEach((w, i) => {
      const amt = i === weights.length - 1 ? remainder - used : Math.round((remainder * w) / 1000) * 1000;
      used += amt;
      ledger.push({ id: uid('KAS'), ts: ts(2026, 3 + i, 28), type: 'in', category: 'Donasi Dana', program: 'Umum', desc: 'Rekap donasi online bulan ' + (3 + i) + '/2026 (data contoh)', amount: amt, ref: 'REKAP-2026-' + String(3 + i).padStart(2, '0'), by: 'sistem', status: 'Disetujui' });
    });
    const outPlan = [
      ['Bantuan Pangan & Sembako', 100000000],
      ['Beasiswa & Pendidikan', 60000000],
      ['Layanan Medis & Kesehatan', 36000000],
      ['Infrastruktur Air Bersih', 28000000],
      ['Operasional & Logistik', 14000000],
    ];
    const split = [0.2, 0.25, 0.25, 0.3];
    const months = [5, 7, 9, 11];
    outPlan.forEach(([cat, total]) => {
      let u = 0;
      split.forEach((p, i) => {
        const amt = i === split.length - 1 ? total - u : Math.round((total * p) / 1000) * 1000;
        u += amt;
        ledger.push({ id: uid('KAS'), ts: ts(2026, months[i], 14), type: 'out', category: cat, program: cat, desc: 'Penyaluran ' + cat + ' (data contoh)', amount: amt, ref: 'BKK-2026-' + months[i], by: 'sistem', status: 'Disetujui' });
      });
    });

    return {
      v: 1,
      stats: { ...BASE.stats },
      settings: {
        heroLine1: 'Jadilah',
        heroLine2: 'perpanjangan',
        heroLine3: 'tangan kasih',
        heroIntro: 'Sejak 2026, Awan Putih Foundation (Yayasan Awan Putih Peduli) membantu keluarga prasejahtera di Kabupaten Semarang — dari anak panti, lansia, hingga keluarga pemulung.',
        whatsapp: '+62 811-2911-181',
        instagram: 'awanputihfoundation',
        address: 'Jl. S. Parman No. 21, Genuk Barat, Kabupaten Semarang',
        bankName: 'BRI',
        bankNumber: '032701566566564',
        bankHolder: 'Yayasan Awan Putih Peduli',
        announcementOn: false,
        announcementText: '',
        budgets: { 'Bantuan Pangan & Sembako': 110000000, 'Beasiswa & Pendidikan': 65000000, 'Layanan Medis & Kesehatan': 40000000, 'Infrastruktur Air Bersih': 30000000, 'Operasional & Logistik': 20000000 },
      },
      campaigns,
      transactions,
      trackings,
      ledger,
      beneficiaries: [
        { id: 'PM-001', name: 'Panti Asuhan Bina Siwi', group: 'Shelter & Panti Asuhan', address: 'Salatiga', contact: '', notes: 'Data contoh', active: true },
        { id: 'PM-002', name: 'Keluarga Bapak Slamet', group: 'Bantuan Sosial', address: 'Kab. Semarang', contact: '', notes: 'Keluarga pemulung — data contoh', active: true },
        { id: 'PM-003', name: 'Posko Pengungsian Balai Desa', group: 'Tanggap Darurat', address: 'Sayung, Demak', contact: '', notes: 'Data contoh', active: true },
      ],
      disbursements: [],
      posts: [],
      staff: [],
      attempts: {},
      audit: [],
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.v === 1) {
          db = parsed;
          return;
        }
      }
    } catch (e) {
      console.warn('Store: gagal membaca data tersimpan, memakai data awal.', e);
    }
    db = seed();
    save();
  }

  function hydrate() {
    AppData.campaigns = db.campaigns;
    AppData.trackings = db.trackings;
    AppData.transactions = db.transactions;
    AppData.stats = db.stats;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
    } catch (e) {
      console.warn('Store: gagal menyimpan (penyimpanan penuh / diblokir).', e);
    }
  }

  function audit(user, action, detail) {
    db.audit.unshift({ ts: Date.now(), user: user || 'anonim', action, detail: detail || '' });
    if (db.audit.length > 1000) db.audit.length = 1000;
    save();
  }

  // Dipanggil situs publik saat donasi dana berhasil
  function addDonation({ name, contact, campaign, amount, method, status }) {
    const id = 'AWP-PAY-' + Math.floor(100000 + Math.random() * 900000);
    const t = { id, name, contact: contact || '', campaignId: campaign ? campaign.id : null, campaign: campaign ? campaign.title : 'Umum', amount, method, status: status || 'Berhasil', ts: Date.now() };
    db.transactions.unshift(t);
    if (t.status === 'Berhasil') applyDonationEffects(t);
    save();
    return t;
  }

  function applyDonationEffects(t) {
    const c = db.campaigns.find((x) => x.id === t.campaignId);
    if (c) {
      c.collected += t.amount;
      c.donorsCount += 1;
    }
    db.stats.totalDana += t.amount;
    db.stats.totalDonatur += 1;
    db.ledger.unshift({ id: uid('KAS'), ts: t.ts, type: 'in', category: t.method === 'Tunai' ? 'Donasi Tunai / Langsung' : 'Donasi Dana', program: t.campaign, desc: 'Donasi ' + t.id, amount: t.amount, ref: t.id, by: 'sistem', status: 'Disetujui' });
  }

  function verifyDonation(id, user) {
    const t = db.transactions.find((x) => x.id === id);
    if (!t || t.status === 'Berhasil') return false;
    t.status = 'Berhasil';
    applyDonationEffects(t);
    audit(user, 'donasi.verifikasi', id + ' ' + t.amount);
    return true;
  }

  function rejectDonation(id, user, reason) {
    const t = db.transactions.find((x) => x.id === id);
    if (!t || t.status !== 'Menunggu') return false;
    t.status = 'Ditolak';
    t.reason = reason || '';
    audit(user, 'donasi.tolak', id + ' ' + (reason || ''));
    return true;
  }

  function exportJSON() {
    const copy = JSON.parse(JSON.stringify(db));
    return JSON.stringify(copy, null, 2);
  }

  function importJSON(text) {
    const parsed = JSON.parse(text);
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.ledger) || !Array.isArray(parsed.staff)) throw new Error('Format cadangan tidak valid.');
    db = parsed;
    save();
    hydrate();
  }

  function resetDemo() {
    const staff = db.staff;
    const settings = db.settings;
    db = seed();
    db.staff = staff;
    db.settings = settings;
    save();
    hydrate();
  }

  load();
  hydrate();

  return {
    get: () => db,
    save,
    uid,
    audit,
    addDonation,
    verifyDonation,
    rejectDonation,
    exportJSON,
    importJSON,
    resetDemo,
    hydrate,
    LEDGER_OUT_CATEGORIES,
    LEDGER_IN_CATEGORIES,
  };
})();
