'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

/**
 * Migrasi berurutan; versi tersimpan di PRAGMA user_version.
 * Jangan ubah migrasi yang sudah dirilis — tambahkan yang baru di akhir.
 */
const MIGRATIONS = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    role TEXT NOT NULL CHECK (role IN ('superadmin','bendahara','logistik','konten','staf')),
    active INTEGER NOT NULL DEFAULT 1,
    pass_hash TEXT NOT NULL,
    must_change INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    last_login INTEGER,
    password_changed_at INTEGER
  );

  CREATE TABLE sessions (
    id_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    last_seen INTEGER NOT NULL,
    ip TEXT,
    ua TEXT
  );
  CREATE INDEX idx_sessions_user ON sessions(user_id);

  CREATE TABLE login_throttle (
    username TEXT PRIMARY KEY,
    fails INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    ip TEXT
  );
  CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log bersifat append-only'); END;
  CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log bersifat append-only'); END;

  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE budgets (category TEXT PRIMARY KEY, amount INTEGER NOT NULL CHECK (amount >= 0));

  CREATE TABLE campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    image TEXT NOT NULL,
    target INTEGER NOT NULL CHECK (target > 0),
    collected INTEGER NOT NULL DEFAULT 0 CHECK (collected >= 0),
    donors_count INTEGER NOT NULL DEFAULT 0,
    days_left INTEGER NOT NULL DEFAULT 30,
    description TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE ledger (
    id TEXT PRIMARY KEY,
    ts INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('in','out')),
    category TEXT NOT NULL,
    program TEXT NOT NULL,
    description TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    ref TEXT NOT NULL DEFAULT '-',
    created_by TEXT NOT NULL,
    approved_by TEXT,
    status TEXT NOT NULL CHECK (status IN ('Menunggu','Disetujui','Ditolak','Dibatalkan')),
    reason TEXT
  );
  CREATE INDEX idx_ledger_ts ON ledger(ts);

  CREATE TABLE donations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    contact TEXT NOT NULL DEFAULT '',
    campaign_id INTEGER REFERENCES campaigns(id),
    campaign_title TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    method TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Menunggu','Berhasil','Ditolak')),
    reason TEXT,
    ts INTEGER NOT NULL,
    created_by TEXT NOT NULL DEFAULT 'publik',
    verified_by TEXT,
    ledger_id TEXT REFERENCES ledger(id)
  );
  CREATE INDEX idx_donations_ts ON donations(ts);

  CREATE TABLE trackings (
    token TEXT PRIMARY KEY,
    donor_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'Barang / Logistik',
    category TEXT NOT NULL,
    quantity TEXT NOT NULL,
    origin TEXT NOT NULL,
    destination TEXT NOT NULL,
    current_step INTEGER NOT NULL DEFAULT 1 CHECK (current_step BETWEEN 1 AND 4),
    assignee TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE tracking_steps (
    token TEXT NOT NULL REFERENCES trackings(token) ON DELETE CASCADE,
    step INTEGER NOT NULL CHECK (step BETWEEN 1 AND 4),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    ts INTEGER,
    PRIMARY KEY (token, step)
  );

  CREATE TABLE beneficiaries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    grp TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    contact TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE disbursements (
    id TEXT PRIMARY KEY,
    ts INTEGER NOT NULL,
    beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id),
    beneficiary_name TEXT NOT NULL,
    program TEXT NOT NULL,
    description TEXT NOT NULL,
    value INTEGER NOT NULL DEFAULT 0 CHECK (value >= 0),
    created_by TEXT NOT NULL,
    ledger_id TEXT REFERENCES ledger(id)
  );

  CREATE TABLE posts (
    id TEXT PRIMARY KEY,
    ts INTEGER NOT NULL,
    title TEXT NOT NULL,
    tag TEXT NOT NULL,
    body TEXT NOT NULL,
    published INTEGER NOT NULL DEFAULT 1
  );
  `,
  // 2: catatan donatur pada donasi barang
  `ALTER TABLE trackings ADD COLUMN notes TEXT NOT NULL DEFAULT '';`,
];

const DEFAULT_SETTINGS = {
  heroLine1: 'Jadilah',
  heroLine2: 'perpanjangan',
  heroLine3: 'tangan kasih',
  heroIntro: 'Sejak 2026, Awan Putih Foundation (Yayasan Awan Putih Peduli) membantu keluarga prasejahtera di Kabupaten Semarang.',
  whatsapp: '+62 811-2911-181',
  instagram: 'awanputihfoundation',
  address: 'Jl. S. Parman No. 21, Genuk Barat, Kabupaten Semarang',
  bankName: 'BRI',
  bankNumber: '032701566566564',
  bankHolder: 'Yayasan Awan Putih Peduli',
  announcementOn: false,
  announcementText: '',
};

function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

function migrate(db) {
  const current = db.prepare('PRAGMA user_version').get().user_version;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]);
      if (v === 0) {
        const ins = db.prepare('INSERT INTO settings(key, value) VALUES (?, ?)');
        for (const [k, val] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, JSON.stringify(val));
      }
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}

/**
 * Transaksi sinkron. node:sqlite bersifat sinkron, jadi selama `fn` tidak memakai await,
 * tidak ada request lain yang menyela di antara BEGIN dan COMMIT.
 */
function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

module.exports = { openDb, tx, DEFAULT_SETTINGS };
