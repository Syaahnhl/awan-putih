/**
 * Awan Putih Foundation — penerapan pengaturan situs (dikelola dari portal admin, disimpan di server)
 * Semua teks dari pengaturan dimasukkan lewat textContent (aman dari XSS).
 */
let siteSettings = {};
let sitePosts = [];

async function loadSiteSettings() {
  try {
    const [s, p] = await Promise.all([Api.get('/public/settings'), Api.get('/public/posts')]);
    siteSettings = s.settings;
    sitePosts = p.posts;
  } catch (err) {
    console.warn('Gagal memuat pengaturan situs:', err.message);
  }
  applySiteSettings();
}

function applySiteSettings() {
  const s = siteSettings;

  document.querySelectorAll('[data-site]').forEach((el) => {
    const v = s[el.dataset.site];
    if (v !== undefined && v !== null) el.textContent = v;
  });

  const waDigits = String(s.whatsapp || '').replace(/[^0-9]/g, '').replace(/^0/, '62');
  document.querySelectorAll('[data-site-wa]').forEach((el) => (el.href = 'https://wa.me/' + waDigits));
  document.querySelectorAll('[data-site-ig]').forEach((el) => (el.href = 'https://www.instagram.com/' + encodeURIComponent(s.instagram || '')));

  // Pengumuman melayang
  const bar = document.getElementById('announce-bar');
  if (bar) {
    const dismissed = sessionStorage.getItem('awp_announce_off') === s.announcementText;
    const adminSec = document.getElementById('section-admin');
    const inAdmin = adminSec && !adminSec.classList.contains('hidden');
    const show = s.announcementOn && s.announcementText && !dismissed && !inAdmin;
    bar.classList.toggle('hidden', !show);
    bar.classList.toggle('flex', !!show);
    const t = bar.querySelector('[data-announce-text]');
    if (t) t.textContent = s.announcementText || '';
  }

  // Kabar terbaru
  const wrap = document.getElementById('home-posts-wrap');
  const grid = document.getElementById('home-posts-grid');
  if (wrap && grid) {
    const posts = sitePosts.slice(0, 3);
    wrap.classList.toggle('hidden', posts.length === 0);
    grid.replaceChildren(
      ...posts.map((p) => {
        const a = document.createElement('article');
        a.className = 'news-card p-6';
        const tag = document.createElement('span');
        tag.className = 'news-tag';
        tag.textContent = p.tag;
        const d = document.createElement('span');
        d.className = 'text-xs text-slate-400 ml-2';
        d.textContent = new Date(p.ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        const h = document.createElement('h3');
        h.className = 'font-display uppercase text-xl mt-3 text-[#141e7a]';
        h.textContent = p.title;
        const b = document.createElement('p');
        b.className = 'text-sm text-slate-600 mt-2 whitespace-pre-line';
        b.textContent = p.body;
        a.append(tag, d, h, b);
        return a;
      }),
    );
  }
}

function dismissAnnouncement() {
  sessionStorage.setItem('awp_announce_off', siteSettings.announcementText || '');
  applySiteSettings();
}
