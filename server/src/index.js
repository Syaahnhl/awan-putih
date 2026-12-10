'use strict';
const { createApp } = require('./app');

const app = createApp();
const { cfg } = app;

app.server.listen(cfg.port, cfg.host, () => {
  console.log(`Awan Putih server berjalan di http://${cfg.host}:${cfg.port}`);
  console.log(`Database: ${cfg.dbPath}`);
  if (!cfg.secureCookies) console.warn('PERINGATAN: SECURE_COOKIES=false. Di produksi gunakan HTTPS dan set SECURE_COOKIES=true.');
  if (cfg.allowSimulatedPayment) console.warn('PERINGATAN: ALLOW_SIMULATED_PAYMENT aktif — hanya untuk demo, JANGAN di produksi.');
  if (app.setupToken) {
    console.log('\n=== SETUP AWAL ===');
    console.log('Belum ada akun. Buat Super Admin pertama dengan token berikut (sekali pakai):');
    console.log(`  ${app.setupToken}\n`);
  }
});

const shutdown = (sig) => {
  console.log(`\n${sig} diterima, menutup server…`);
  app.close().then(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
