// Responsables d'une sortie récurrente : les adhérents qui reçoivent le message WhatsApp à poster (rappels,
// annulations) et qui peuvent annuler ses sorties. Choisis pour chaque récurrence ; une récurrence couverte par un
// rappel groupé actif prend ceux du groupe pour le WhatsApp. Stockés en numéros séparés par des virgules ; l'adresse
// mail est cherchée au moment de l'envoi (adhérent actif avec une adresse).
import { estVrai } from './schema.js';

export const telephonesDe = (v) => (Array.isArray(v) ? v : String(v || '').split(','))
  .map((t) => String(t).trim()).filter(Boolean);

const groupeActifDe = (regleId, groupes) => groupes.find((g) => estVrai(g.actif) && telephonesDe(g.regle_ids).includes(regleId));

// Numéros qui reçoivent le WhatsApp d'une récurrence : ceux du groupe actif qui la couvre, sinon les siens.
export function responsablesWhatsApp(regleId, regles, groupes) {
  const g = groupeActifDe(regleId, groupes);
  if (g) return telephonesDe(g.responsables);
  const r = regles.find((x) => x.id === regleId);
  return r ? telephonesDe(r.responsables) : [];
}

// Peut annuler : responsable de la récurrence, ou du rappel groupé actif qui la couvre.
export function estResponsable(regleId, telephone, regles, groupes) {
  if (!regleId || !telephone) return false;
  const r = regles.find((x) => x.id === regleId);
  const g = groupeActifDe(regleId, groupes);
  return (!!r && telephonesDe(r.responsables).includes(telephone)) || (!!g && telephonesDe(g.responsables).includes(telephone));
}

const avecAdresse = (a) => estVrai(a.actif) && String(a.email || '').includes('@');

// Adhérents proposés comme responsables : actifs, avec une adresse mail.
export function responsablesPossibles(ctx) {
  return ctx.adherents.lire().filter(avecAdresse).map((a) => ({ telephone: a.telephone, nom: a.nom, admin: estVrai(a.admin) }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

// Adresses des responsables (sans doublon), dans l'ordre des numéros ; ceux sans adresse ou inactifs sont ignorés.
export function adressesDe(ctx, telephones) {
  const parTel = new Map(ctx.adherents.lire().filter(avecAdresse).map((a) => [a.telephone, a.email]));
  return [...new Set(telephones.map((t) => parTel.get(t)).filter(Boolean))];
}

// Liste enregistrée : numéros d'adhérents connus seulement, sans doublon.
export function responsablesValides(ctx, valeur) {
  const connus = new Set(ctx.adherents.lire().map((a) => a.telephone));
  return [...new Set(telephonesDe(valeur).filter((t) => connus.has(t)))].join(',');
}

// Un numéro change (ou disparaît si nouveau est vide) dans toutes les listes de responsables.
export function reporterResponsable(ctx, ancien, nouveau) {
  for (const onglet of ['Regles', 'Rappels']) {
    for (const l of ctx.depot.lire(onglet)) {
      const liste = telephonesDe(l.responsables);
      if (!liste.includes(ancien)) continue;
      const maj = [...new Set(liste.map((t) => (t === ancien ? nouveau : t)).filter(Boolean))].join(',');
      ctx.depot.modifier(onglet, (x) => x.id === l.id, { responsables: maj });
    }
  }
}
