// Fréquentation : pages suivies (partagé par l'appli et le serveur) et page correspondant à une adresse #/….
export const PAGES_FREQUENTATION = [
  { page: 'sorties', libelle: 'Sorties (calendrier)', reservee: false },
  { page: 'sortie', libelle: "Fiche d'une sortie", reservee: false },
  { page: 'proposer', libelle: 'Proposer ou modifier une sortie', reservee: false },
  { page: 'dates', libelle: 'Dates à retenir', reservee: false },
  { page: 'remorque', libelle: 'Remorque', reservee: false },
  { page: 'profil', libelle: 'Profil', reservee: false },
  { page: 'ca', libelle: 'CA', reservee: true },
  { page: 'admin', libelle: 'Admin', reservee: true },
];

// Page suivie pour une adresse de l'appli, ou null (déconnexion…).
export function pageDuHash(hash) {
  const h = hash || '#/';
  if (h === '#/' || h.startsWith('#/jour/')) return 'sorties';
  if (h.startsWith('#/sortie/')) return 'sortie';
  if (h.startsWith('#/creer/') || h.startsWith('#/modifier/')) return 'proposer';
  if (h.startsWith('#/dates')) return 'dates';
  if (h.startsWith('#/remorque')) return 'remorque';
  if (h.startsWith('#/profil') || h.startsWith('#/personnes')) return 'profil';
  if (h === '#/ca') return 'ca';
  if (h.startsWith('#/admin')) return 'admin';
  return null;
}
