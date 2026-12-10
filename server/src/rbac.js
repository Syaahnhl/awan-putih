'use strict';

/** Sama persis dengan matriks peran di frontend (js/auth.js) — server adalah sumber kebenarannya. */
const ROLES = {
  superadmin: { label: 'Super Admin', perms: ['*'] },
  bendahara: { label: 'Bendahara', perms: ['dash', 'donasi.view', 'donasi.manage', 'donatur.view', 'keuangan.view', 'keuangan.manage', 'keuangan.approve', 'laporan.view', 'penyaluran.view'] },
  logistik: { label: 'Staf Logistik', perms: ['dash', 'donasi.view', 'tracking.manage', 'penyaluran.view', 'penyaluran.manage'] },
  konten: { label: 'Staf Konten & Program', perms: ['dash', 'program.manage', 'website.manage', 'laporan.view'] },
  staf: { label: 'Staf Lapangan', perms: ['dash', 'tracking.manage', 'penyaluran.view', 'penyaluran.manage', 'keuangan.submit'] },
};

const can = (role, perm) => {
  const r = ROLES[role];
  return !!r && (r.perms.includes('*') || r.perms.includes(perm));
};

module.exports = { ROLES, can };
