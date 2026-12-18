// Barre de menu fixe en bas de l'écran (option CONFIG.menuBas) : entrées selon les droits, initiales vers le profil.
import { initiales } from './html.js';
import { ICONE_VELO, ICONE_REMORQUE, ICONE_REGLAGES, ICONE_DATES, ICONE_CA } from './icones.js';

export function entreesMenuBas(cal) {
  const entrees = [{ id: 'sorties', href: '#/', icone: ICONE_VELO, libelle: 'Sorties', pastille: 0 }];
  if (cal.dates && cal.dates.active) entrees.push({ id: 'dates', href: '#/dates', icone: ICONE_DATES, libelle: 'Dates', pastille: 0 });
  if (cal.ca && cal.ca.menu) entrees.push({ id: 'ca', href: '#/ca', icone: ICONE_CA, libelle: 'CA', pastille: 0 });
  if (cal.remorque && cal.remorque.active) {
    entrees.push({ id: 'remorque', href: '#/remorque', icone: ICONE_REMORQUE, libelle: 'Remorque', pastille: Number(cal.remorque.attente) || 0 });
  }
  if (cal.est_admin) entrees.push({ id: 'admin', href: '#/admin', icone: ICONE_REGLAGES, libelle: 'Admin', pastille: 0 });
  return { entrees, profil: { href: '#/profil', initiales: initiales(cal.moi.nom), nom: cal.moi.nom } };
}

export function entreeActive(hash) {
  const h = hash || '#/';
  if (h.startsWith('#/remorque')) return 'remorque';
  if (h.startsWith('#/dates')) return 'dates';
  if (h.startsWith('#/ca')) return 'ca';
  if (h.startsWith('#/admin')) return 'admin';
  if (h.startsWith('#/profil') || h.startsWith('#/personnes')) return 'profil';
  return 'sorties';
}
