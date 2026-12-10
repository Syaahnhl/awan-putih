/**
 * Awan Putih Foundation - Main Application Logic
 * Integrasi Sistem Informasi & Manajemen Donasi Terpadu
 */

// Data publik diambil dari API (lihat js/api.js & docs/BACKEND.md)
const AppData = {
  stats: { totalDana: 0, totalPaketBarang: 0, totalDonatur: 0 },
  campaigns: [],
};

// Escape teks sebelum disisipkan ke innerHTML
function escHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const CATEGORY_BADGE = {
  Bencana: 'bg-red-100 text-red-700',
  Pendidikan: 'bg-sky-100 text-sky-700',
  Kesehatan: 'bg-emerald-100 text-emerald-700',
  Infrastruktur: 'bg-amber-100 text-amber-800',
};
const categoryBadge = (cat) => CATEGORY_BADGE[cat] || 'bg-slate-100 text-slate-700';

const fmtWib = (ts) => new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB';

// Muat data publik (program, statistik, pengaturan situs) dari server
async function refreshPublic() {
  try {
    const [c, st] = await Promise.all([Api.get('/public/campaigns'), Api.get('/public/stats')]);
    AppData.campaigns = c.campaigns;
    AppData.stats = st;
  } catch (err) {
    console.warn('Gagal memuat data publik:', err.message);
  }
  renderCampaigns();
  updateHomeStats();
  if (typeof loadSiteSettings === 'function') await loadSiteSettings();
}

// State Controllers
let currentSelectedCampaign = null;
let currentDonationAmount = 100000;
let currentPaymentMethod = 'QRIS';
let transparencyChartInstance = null;

// Helper: Format Rupiah
function formatRupiah(number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(number);
}

// Switch Active Section (SPA Navigation)
function navigateTo(sectionId) {
  const sections = ['section-home', 'section-campaigns', 'section-in-kind', 'section-tracking', 'section-transparency', 'section-admin', 'section-about'];
  sections.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      if (id === sectionId) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    }
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Update active state in desktop navbar
  document.querySelectorAll('.nav-link').forEach((link) => {
    if (link.getAttribute('data-target') === sectionId) {
      link.classList.add('text-sky-600', 'bg-white', 'shadow-xs', 'font-semibold');
      link.classList.remove('text-slate-600', 'hover:bg-white/60');
    } else {
      link.classList.remove('text-sky-600', 'bg-white', 'shadow-xs', 'font-semibold');
      link.classList.add('text-slate-600', 'hover:bg-white/60');
    }
  });

  setTimeout(observeReveals, 50);
  setTimeout(() => { if (window.lucide) lucide.createIcons(); }, 60);

  if (sectionId === 'section-admin' && typeof Admin !== 'undefined') Admin.enter();
  if (typeof applySiteSettings === 'function') applySiteSettings();

  // Render chart if navigating to transparency
  if (sectionId === 'section-transparency') {
    setTimeout(initTransparencyChart, 100);
  }
}

// Mobile Hamburger Menu Toggle
function toggleMobileMenu(forceClose = false) {
  const drawer = document.getElementById('mobile-nav-drawer');
  const iconBars = document.getElementById('menu-icon-bars');
  const iconCross = document.getElementById('menu-icon-cross');
  if (!drawer) return;

  if (forceClose || !drawer.classList.contains('hidden')) {
    drawer.classList.add('hidden');
    if (iconBars) iconBars.classList.remove('hidden');
    if (iconCross) iconCross.classList.add('hidden');
  } else {
    drawer.classList.remove('hidden');
    if (iconBars) iconBars.classList.add('hidden');
    if (iconCross) iconCross.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
  }
}

// Render Campaigns Cards
function renderCampaigns(filterCategory = 'Semua') {
  const container = document.getElementById('campaigns-grid');
  const homeContainer = document.getElementById('home-campaigns-grid');
  if (!container && !homeContainer) return;

  const activeStyle = 'bg-sky-600 text-white shadow-sm border-sky-600';
  const inactiveStyle = 'bg-white text-slate-600 border-slate-200 hover:bg-sky-50 hover:text-sky-600 hover:border-sky-200';

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    const key = btn.dataset.filter;
    const isActive = key.toLowerCase() === filterCategory.toLowerCase();
    btn.className = `filter-btn px-5 py-2.5 rounded-full text-sm border-2 transition-all ${isActive ? 'font-semibold ' + activeStyle : 'font-medium ' + inactiveStyle}`;
  });

  const live = AppData.campaigns;
  const filtered = filterCategory === 'Semua' ? live : live.filter((c) => c.category.toLowerCase() === filterCategory.toLowerCase());

  const generateCardHtml = (c) => {
    const percentage = c.target > 0 ? Math.min(100, Math.round((c.collected / c.target) * 100)) : 0;
    return `
      <article class="reveal group bg-white rounded-[24px] overflow-hidden hover:-translate-y-1 transition-all duration-300 flex flex-col h-full">
        <div class="relative h-52 w-full overflow-hidden">
          <img src="${escHtml(c.image)}" alt="${escHtml(c.title)}" class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" loading="lazy">
          <span class="absolute top-3 left-3 text-xs font-semibold px-3 py-1 rounded-full ${categoryBadge(c.category)}">${escHtml(c.category)}</span>
          <span class="absolute bottom-3 right-3 text-xs font-semibold px-3 py-1 rounded-full bg-white text-[#141e7a]">${c.daysLeft} hari lagi</span>
        </div>
        <div class="p-6 flex-1 flex flex-col justify-between">
          <div>
            <h3 class="font-display font-semibold uppercase text-[#141e7a] text-xl leading-snug line-clamp-2 mb-2">${escHtml(c.title)}</h3>
            <p class="text-sm text-slate-500 line-clamp-2 mb-5">${escHtml(c.description)}</p>
          </div>
          <div>
            <div class="space-y-2 mb-5">
              <div class="w-full bg-sky-100 rounded-full h-3 overflow-hidden">
                <div class="bg-gradient-to-r from-[#38bdf8] to-[#2236b0] h-3 rounded-full transition-all duration-700" style="width: ${percentage}%"></div>
              </div>
              <div class="flex justify-between items-baseline text-xs">
                <span><strong class="text-base text-slate-900">${formatRupiah(c.collected)}</strong> <span class="text-slate-400">terkumpul</span></span>
                <span class="font-bold text-sky-600">${percentage}%</span>
              </div>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-xs text-slate-500 flex items-center gap-1.5"><i data-lucide="users" class="w-4 h-4 text-slate-400"></i>${c.donorsCount} donatur</span>
              <button onclick="openDonationModal(${c.id})" class="btn-sun px-5 py-2.5 text-sm flex items-center gap-1.5"><i data-lucide="heart" class="w-4 h-4 fill-current"></i>Donasi</button>
            </div>
          </div>
        </div>
      </article>
    `;
  };

  if (container) {
    container.innerHTML = filtered.length ? filtered.map(generateCardHtml).join('') : '<p class="col-span-full text-center text-slate-500 py-10">Belum ada program pada kategori ini.</p>';
  }
  if (homeContainer) {
    homeContainer.innerHTML = AppData.campaigns.slice(0, 3).map(generateCardHtml).join('');
  }

  // Refresh icons
  if (window.lucide) {
    window.lucide.createIcons();
  }
  observeReveals();
}

// Donation Modal Flow
function openDonationModal(campaignId = null) {
  const modal = document.getElementById('donation-modal');
  if (!modal) return;

  const campaign = (campaignId ? AppData.campaigns.find((c) => c.id === campaignId) : AppData.campaigns[0]) || null;
  if (!campaign) { alert('Program belum tersedia. Muat ulang halaman dan coba lagi.'); return; }

  currentSelectedCampaign = campaign;
  document.getElementById('modal-campaign-title').textContent = campaign.title;
  document.getElementById('modal-campaign-category').textContent = campaign.category;

  const categoryThemes = {
    Bencana: {
      header: 'bg-gradient-to-br from-red-600 via-red-700 to-red-800 border-red-800',
      badge: 'bg-white/20 text-white',
    },
    Pendidikan: {
      header: 'bg-gradient-to-br from-sky-600 via-sky-700 to-sky-800 border-sky-800',
      badge: 'bg-white/20 text-white',
    },
    Kesehatan: {
      header: 'bg-gradient-to-br from-emerald-600 via-emerald-700 to-emerald-800 border-emerald-800',
      badge: 'bg-white/20 text-white',
    },
    Infrastruktur: {
      header: 'bg-gradient-to-br from-amber-600 via-amber-700 to-amber-800 border-amber-800',
      badge: 'bg-white/20 text-white',
    },
  };

  const currentCategory = document.getElementById('modal-campaign-category').textContent.trim();
  const theme = categoryThemes[currentCategory] || {
    header: 'bg-sky-50 border-sky-100',
    badge: 'bg-sky-100 text-sky-700',
  };

  document.getElementById('modal-header').className = `${theme.header} border-b px-6 py-5 sm:px-8 flex items-start justify-between gap-4 shrink-0 transition-colors`;
  document.getElementById('modal-campaign-category').className = `${theme.badge} inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider mb-1.5`;

  // Reset steps
  showModalStep(1);
  modal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

function closeDonationModal() {
  const modal = document.getElementById('donation-modal');
  if (modal) {
    modal.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
  }
}

function showModalStep(stepNumber) {
  document.querySelectorAll('.modal-step').forEach((el) => el.classList.add('hidden'));
  const targetStep = document.getElementById(`modal-step-${stepNumber}`);
  if (targetStep) {
    targetStep.classList.remove('hidden');
  }
}

function selectNominal(amount) {
  currentDonationAmount = amount;
  document.querySelectorAll('.nominal-btn').forEach((btn) => {
    if (parseInt(btn.getAttribute('data-amount')) === amount) {
      btn.classList.add('border-sky-600', 'bg-sky-50', 'text-sky-700', 'font-bold');
      btn.classList.remove('border-slate-200', 'text-slate-700');
    } else {
      btn.classList.remove('border-sky-600', 'bg-sky-50', 'text-sky-700', 'font-bold');
      btn.classList.add('border-slate-200', 'text-slate-700');
    }
  });

  const customInput = document.getElementById('custom-nominal-input');
  if (customInput) customInput.value = '';
}

function handleCustomNominal(val) {
  const cleanVal = parseInt(val.replace(/\D/g, '')) || 0;
  currentDonationAmount = cleanVal;
  document.querySelectorAll('.nominal-btn').forEach((btn) => {
    btn.classList.remove('border-sky-600', 'bg-sky-50', 'text-sky-700', 'font-bold');
    btn.classList.add('border-slate-200', 'text-slate-700');
  });
}

function selectPaymentMethod(methodName) {
  currentPaymentMethod = methodName;
  document.querySelectorAll('.payment-method-card').forEach((card) => {
    if (card.getAttribute('data-method') === methodName) {
      card.classList.add('border-sky-600', 'bg-sky-50/50', 'ring-2', 'ring-sky-500/20');
      card.classList.remove('border-slate-200');
    } else {
      card.classList.remove('border-sky-600', 'bg-sky-50/50', 'ring-2', 'ring-sky-500/20');
      card.classList.add('border-slate-200');
    }
  });
}

// Proceed to payment confirmation
function proceedToPayment() {
  if (currentDonationAmount < 10000) {
    alert('Minimal donasi adalah Rp 10.000');
    return;
  }

  const isAnon = document.getElementById('donor-anon-check')?.checked;
  const donorName = isAnon ? 'Hamba Allah' : document.getElementById('donor-name-input')?.value.trim() || 'Donatur Baik';
  const donorPhone = document.getElementById('donor-phone-input')?.value.trim() || '-';
  const donorPrayer = document.getElementById('donor-prayer-input')?.value.trim() || 'Semoga bermanfaat dan berkah.';

  // Update Step 2 views
  document.getElementById('pay-summary-amount').textContent = formatRupiah(currentDonationAmount);
  document.getElementById('pay-summary-method').textContent = currentPaymentMethod;
  document.getElementById('pay-summary-donor').textContent = donorName;
  document.getElementById('pay-summary-campaign').textContent = currentSelectedCampaign.title;

  showModalStep(2);
}

// Kirim donasi ke server. Donasi selalu berstatus "Menunggu" sampai pembayaran diverifikasi
// (webhook gateway di produksi / verifikasi admin). Server demo dapat mengaktifkan
// ALLOW_SIMULATED_PAYMENT agar tombol ini langsung melunasi donasi.
let paymentBusy = false;
async function executePaymentSimulation() {
  if (paymentBusy) return;
  const isAnon = document.getElementById('donor-anon-check')?.checked;
  const donorName = isAnon ? 'Hamba Allah' : document.getElementById('donor-name-input')?.value.trim() || 'Donatur Baik';
  const donorContact = document.getElementById('donor-phone-input')?.value.trim() || document.getElementById('donor-email-input')?.value.trim() || '';
  const btn = document.querySelector('#modal-step-2 button[onclick^="executePaymentSimulation"]');
  paymentBusy = true;
  if (btn) btn.disabled = true;
  try {
    const { donation } = await Api.post('/public/donations', {
      name: donorName,
      contact: isAnon ? '' : donorContact,
      anonymous: !!isAnon,
      amount: currentDonationAmount,
      method: currentPaymentMethod,
      campaignId: currentSelectedCampaign ? currentSelectedCampaign.id : undefined,
    });
    let settled = false;
    try {
      await Api.post('/public/donations/' + encodeURIComponent(donation.id) + '/simulate-payment');
      settled = true;
    } catch {
      /* endpoint demo nonaktif (produksi) -> donasi menunggu verifikasi */
    }

    document.getElementById('receipt-trx-id').textContent = donation.id;
    document.getElementById('receipt-date').textContent = fmtWib(Date.now());
    document.getElementById('receipt-donor').textContent = donorName;
    document.getElementById('receipt-campaign').textContent = currentSelectedCampaign ? currentSelectedCampaign.title : 'Umum';
    document.getElementById('receipt-method').textContent = currentPaymentMethod;
    document.getElementById('receipt-amount').textContent = formatRupiah(currentDonationAmount);
    const st = document.getElementById('receipt-status');
    if (st) st.textContent = settled ? 'Pembayaran Diterima' : 'Menunggu Verifikasi Pembayaran';
    const note = document.getElementById('receipt-note');
    if (note) note.textContent = settled ? '"Terima kasih atas kebaikan Anda. Semoga menjadi amal jariyah yang membawa keberkahan melimpah."' : 'Donasi Anda tercatat. Selesaikan pembayaran sesuai metode yang dipilih; donasi akan berstatus berhasil setelah diverifikasi tim kami. Simpan nomor transaksi di atas.';

    showModalStep(3);
    if (settled) {
      refreshPublic();
      if (window.confetti) window.confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
    }
  } catch (err) {
    alert('Donasi gagal diproses: ' + err.message);
  } finally {
    paymentBusy = false;
    if (btn) btn.disabled = false;
  }
}

// Update Home Statistics
function updateHomeStats() {
  const danaEl = document.getElementById('stat-total-dana');
  const barangEl = document.getElementById('stat-total-barang');
  const donaturEl = document.getElementById('stat-total-donatur');

  if (danaEl) danaEl.textContent = formatRupiah(AppData.stats.totalDana);
  if (barangEl) barangEl.textContent = AppData.stats.totalPaketBarang.toLocaleString('id-ID') + ' Paket';
  if (donaturEl) donaturEl.textContent = AppData.stats.totalDonatur.toLocaleString('id-ID') + ' Orang';
}

// In-Kind (Barang) Donation Submission
async function submitInKindDonation(e) {
  e.preventDefault();
  const form = document.getElementById('inkind-form');
  const btn = form.querySelector('button[type="submit"]');
  const body = {
    name: document.getElementById('inkind-name').value.trim(),
    phone: document.getElementById('inkind-phone').value.trim(),
    category: document.getElementById('inkind-category').value,
    quantity: document.getElementById('inkind-quantity').value.trim(),
    delivery: document.querySelector('input[name="delivery-method"]:checked')?.value || 'Drop-off Gudang Utama (Ungaran)',
    notes: document.getElementById('inkind-notes').value.trim(),
  };
  if (btn) btn.disabled = true;
  try {
    const { token } = await Api.post('/public/inkind', body);
    form.reset();
    alert(`Permohonan donasi logistik berhasil dibuat!\n\nNomor Token Resi Anda: ${token}\nSilakan simpan token ini untuk melacak status bantuan Anda.`);
    document.getElementById('tracking-input').value = token;
    navigateTo('section-tracking');
    executeTrackingSearch(token);
    refreshPublic();
  } catch (err) {
    alert('Gagal mengirim permohonan: ' + err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}

// Tracking Search Logic
const TRACK_COLORS = ['', 'text-sky-700 bg-sky-50 border-sky-200', 'text-amber-700 bg-amber-50 border-amber-200', 'text-indigo-700 bg-indigo-50 border-indigo-200', 'text-emerald-700 bg-emerald-50 border-emerald-200'];

function showTrackingMessage(title, text) {
  const resultCard = document.getElementById('tracking-result-card');
  const emptyState = document.getElementById('tracking-empty-state');
  if (resultCard) resultCard.classList.add('hidden');
  if (!emptyState) return;
  emptyState.classList.remove('hidden');
  emptyState.innerHTML = `
    <div class="text-center py-12 px-4 bg-white rounded-2xl border border-slate-200 shadow-soft">
      <i data-lucide="alert-circle" class="w-12 h-12 text-slate-400 mx-auto mb-3"></i>
      <h4 class="font-bold text-slate-800 text-base mb-1">${escHtml(title)}</h4>
      <p class="text-xs text-slate-500 max-w-sm mx-auto">${escHtml(text)}</p>
    </div>`;
  if (window.lucide) window.lucide.createIcons();
}

async function executeTrackingSearch(tokenOverride = null) {
  const input = (typeof tokenOverride === 'string' && tokenOverride) || document.getElementById('tracking-input')?.value.trim();
  const resultCard = document.getElementById('tracking-result-card');
  const emptyState = document.getElementById('tracking-empty-state');

  if (!input) {
    alert('Masukkan nomor token resi donasi Anda.');
    return;
  }

  let tracking;
  try {
    ({ tracking } = await Api.get('/public/tracking/' + encodeURIComponent(input.toUpperCase())));
  } catch (err) {
    if (err.status === 404) showTrackingMessage('Nomor Token Resi Tidak Ditemukan', 'Pastikan Anda memasukkan nomor resi yang sesuai, contoh format: AWP-BRG-XXXXXXXX. Resi diterima saat Anda mengirim donasi barang.');
    else showTrackingMessage('Pelacakan tidak tersedia', err.status === 429 ? 'Terlalu banyak percobaan. Coba lagi sebentar lagi.' : err.message);
    return;
  }

  if (emptyState) emptyState.classList.add('hidden');
  if (resultCard) {
    resultCard.classList.remove('hidden');

    document.getElementById('res-token').textContent = tracking.token;
    document.getElementById('res-donor').textContent = tracking.donorName;
    document.getElementById('res-type').textContent = tracking.type;
    document.getElementById('res-category').textContent = tracking.category;
    document.getElementById('res-quantity').textContent = tracking.quantity;
    document.getElementById('res-dest').textContent = tracking.destination;

    const badge = document.getElementById('res-status-badge');
    badge.textContent = tracking.statusLabel;
    badge.className = `inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${TRACK_COLORS[tracking.currentStep] || TRACK_COLORS[1]}`;

    const timelineEl = document.getElementById('res-timeline-container');
    timelineEl.innerHTML = tracking.timeline
      .map((step, idx) => {
        const isDone = step.done;
        const dotBg = isDone ? 'bg-emerald-500 text-white shadow-sm' : 'bg-slate-200 text-slate-400';
        const textTitle = isDone ? 'text-slate-800 font-bold' : 'text-slate-400 font-medium';
        const textDesc = isDone ? 'text-slate-600' : 'text-slate-400';
        const time = step.done && step.ts ? fmtWib(step.ts) : 'Menunggu Jadwal';
        return `
        <div class="relative pl-10 pb-8 timeline-item">
          <div class="absolute left-2.5 top-0.5 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${dotBg}">
            ${isDone ? '✓' : idx + 1}
          </div>
          <div>
            <div class="flex items-center justify-between">
              <h5 class="text-sm ${textTitle}">${escHtml(step.title)}</h5>
              <span class="text-xs text-slate-400">${escHtml(time)}</span>
            </div>
            <p class="text-xs ${textDesc} mt-1">${escHtml(step.desc)}</p>
          </div>
        </div>`;
      })
      .join('');
  }
}

// Chart.js Transparency Analytics
async function initTransparencyChart() {
  const canvas = document.getElementById('transparencyChart');
  if (!canvas) return;

  if (transparencyChartInstance) {
    transparencyChartInstance.destroy();
  }

  let tr = { totalIn: 0, totalOut: 0, expenseByCategory: [] };
  try {
    tr = await Api.get('/public/transparency');
  } catch (err) {
    console.warn('Gagal memuat transparansi:', err.message);
  }
  if (transparencyChartInstance) transparencyChartInstance.destroy();
  const hasData = tr.expenseByCategory.length > 0;
  const chartLabels = hasData ? tr.expenseByCategory.map((r) => r.category) : ['Belum ada data'];
  const chartData = hasData ? tr.expenseByCategory.map((r) => r.total) : [1];
  const effEl = document.getElementById('trans-eff');
  if (effEl) effEl.textContent = tr.totalIn > 0 ? Math.round((tr.totalOut / tr.totalIn) * 100) + '% dana terhimpun telah disalurkan' : 'Belum ada data penyaluran';

  transparencyChartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: chartLabels,
      datasets: [
        {
          data: chartData,
          backgroundColor: [
            '#0284c7', // Sky
            '#3b82f6', // Blue
            '#10b981', // Emerald
            '#f59e0b', // Amber
            '#64748b', // Slate
            '#8b5cf6',
            '#ec4899',
          ],
          borderWidth: 2,
          borderColor: '#ffffff',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            boxWidth: 12,
            font: { family: 'Poppins', size: 11 },
          },
        },
      },
      cutout: '70%',
    },
  });
}

// Export Simulated Report
function exportReport() {
  alert('Unduhan laporan publik akan tersedia setelah audit periode berjalan diterbitkan. Untuk permintaan laporan, hubungi yayasan lewat kontak di bagian bawah halaman.');
}

// DOM Ready Init
document.addEventListener('DOMContentLoaded', () => {
  refreshPublic();

  // Attach in-kind form listener
  const inKindForm = document.getElementById('inkind-form');
  if (inKindForm) {
    inKindForm.addEventListener('submit', submitInKindDonation);
  }


  if (window.lucide) {
    window.lucide.createIcons();
  }
});


// ===== Playful UI layer: scroll reveal, hero slider, back-to-top =====
let revealObserver = null;
function observeReveals() {
  const els = document.querySelectorAll('.reveal:not(.in)');
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); revealObserver.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  }
  els.forEach((e) => revealObserver.observe(e));
}

function initHeroSlider() {
  const hero = document.getElementById('hero');
  if (!hero || !hero.querySelector('.hero-slide')) return;
  const slides = [...hero.querySelectorAll('.hero-slide')];
  const dotsWrap = document.getElementById('hero-dots');
  let idx = 0, timer = null;
  slides.forEach((_, i) => {
    const b = document.createElement('button');
    b.className = 'hero-dot' + (i === 0 ? ' active' : '');
    b.setAttribute('aria-label', 'Slide ' + (i + 1));
    b.onclick = () => { go(i); restart(); };
    dotsWrap.appendChild(b);
  });
  const dots = [...dotsWrap.children];
  function go(n) {
    idx = (n + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('active', i === idx));
    dots.forEach((d, i) => d.classList.toggle('active', i === idx));
  }
  function restart() {
    clearInterval(timer);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    timer = setInterval(() => go(idx + 1), 6500);
  }
  document.getElementById('hero-prev').onclick = () => { go(idx - 1); restart(); };
  document.getElementById('hero-next').onclick = () => { go(idx + 1); restart(); };
  hero.addEventListener('mouseenter', () => clearInterval(timer));
  hero.addEventListener('mouseleave', restart);
  restart();
}

document.addEventListener('DOMContentLoaded', () => {
  initHeroSlider();
  observeReveals();
  const toTop = document.getElementById('to-top');
  window.addEventListener('scroll', () => {
    if (!toTop) return;
    const show = window.scrollY > 600;
    toTop.classList.toggle('hidden', !show);
    toTop.classList.toggle('flex', show);
  }, { passive: true });
});


// Copy bank account number (How-to-help card)
function copyRekening(card) {
  const num = (typeof siteSettings !== 'undefined' && siteSettings.bankNumber) || '';
  if (!num) return;
  const hint = card.querySelector('[data-copy-hint]');
  const done = () => { if (hint) { hint.textContent = 'Nomor rekening tersalin ✓'; setTimeout(() => (hint.textContent = 'Klik untuk menyalin nomor'), 2500); } };
  if (navigator.clipboard) navigator.clipboard.writeText(num).then(done).catch(done); else done();
}
