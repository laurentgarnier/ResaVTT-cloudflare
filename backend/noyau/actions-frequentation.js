// Fréquentation de l'appli : vues de pages et statistiques (docs/superpowers/specs/2026-12-19-frequentation-design.md).
// Une ligne par personne et par jour ; la personne est une empreinte du numéro, jamais le numéro lui-même.
import { aujourdhuiLocal, ajouterJours } from '../../site/sorties/js/logique/dates.js';
import { PAGES_FREQUENTATION } from '../../site/sorties/js/logique/frequentation.js';
import { lireCleValeur, erreurMetier } from './schema.js';
import { exigerAdminVerifie } from './actions-admin.js';

const RESERVEES_FREQ = new Set(PAGES_FREQUENTATION.filter((p) => p.reservee).map((p) => p.page));
const CONNUES_FREQ = new Set(PAGES_FREQUENTATION.map((p) => p.page));
const DATE_FREQ = /^\d{4}-\d{2}-\d{2}$/;

const listeFreq = (v) => String(v || '').split(',').filter(Boolean);
// « sorties:5,admin:2 » ⇄ { sorties: 5, admin: 2 }
const lirePagesFreq = (v) => Object.fromEntries(listeFreq(v).map((x) => { const [p, n] = x.split(':'); return [p, Number(n) || 0]; }));
const ecrirePagesFreq = (o) => Object.entries(o).map(([p, n]) => `${p}:${n}`).join(',');
const ajouterFreq = (v, x) => [...new Set([...listeFreq(v), x])].sort().join(',');

// Clé propre au club, créée au premier usage : l'empreinte d'un numéro n'est pas la même d'un club à l'autre.
function selFreq(ctx) {
  const sel = lireCleValeur(ctx.depot.lire('Parametres')).frequentation_sel;
  if (sel) return sel;
  const nouveau = ctx.services.uuid();
  ctx.depot.ajouter('Parametres', [{ cle: 'frequentation_sel', valeur: nouveau }]);
  return nouveau;
}

export function actionPageVue(ctx, u, req) {
  const page = String(req.page || '');
  if (!CONNUES_FREQ.has(page)) throw erreurMetier('page_inconnue', 'Page inconnue.');
  const maintenant = ctx.services.maintenant();
  const jour = aujourdhuiLocal(maintenant);
  const heure = String(maintenant.getHours()).padStart(2, '0');
  // Les journées terminées quittent la petite table du jour pour l'historique (ajout sans relecture).
  const anciennes = ctx.depot.lire('FreqDuJour').filter((l) => l.jour !== jour);
  if (anciennes.length) {
    ctx.depot.ajouter('FreqHistorique', anciennes.map(({ _rid, ...l }) => l));
    ctx.depot.supprimer('FreqDuJour', (l) => l.jour !== jour);
  }
  const personne = ctx.services.hacher(`${selFreq(ctx)}:${u.telephone}`).slice(0, 16);
  const ligne = ctx.depot.lire('FreqDuJour').find((l) => l.personne === personne);
  const pages = lirePagesFreq(ligne && ligne.pages);
  pages[page] = (pages[page] || 0) + 1;
  const champs = {
    heures: ajouterFreq(ligne && ligne.heures, heure),
    heures_adherent: RESERVEES_FREQ.has(page) ? String((ligne && ligne.heures_adherent) || '') : ajouterFreq(ligne && ligne.heures_adherent, heure),
    pages: ecrirePagesFreq(pages),
  };
  if (ligne) ctx.depot.modifier('FreqDuJour', (l) => l.personne === personne, champs);
  else ctx.depot.ajouter('FreqDuJour', [{ jour, personne, ...champs }]);
  return { ok: true };
}

const dateValideFreq = (d) => { const t = new Date(`${d}T12:00:00Z`); return DATE_FREQ.test(d) && !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };

// Visites adhérent : heures avec au moins une page ouverte à tous ; visites réservées : les autres heures actives.
export function actionAdminFrequentation(ctx, u, req) {
  exigerAdminVerifie(u);
  const du = String(req.du || '');
  const au = String(req.au || '');
  if (!dateValideFreq(du) || !dateValideFreq(au) || du > au || ajouterJours(du, 800) < au) {
    throw erreurMetier('periode_invalide', 'Période invalide.');
  }
  const lignes = [...ctx.depot.lire('FreqHistorique'), ...ctx.depot.lire('FreqDuJour')].filter((l) => l.jour >= du && l.jour <= au);
  const heures = Array.from({ length: 24 }, () => ({ adherents: 0, reserves: 0 }));
  const personnesAdh = new Set();
  const personnesRes = new Set();
  const parPage = Object.fromEntries(PAGES_FREQUENTATION.map((p) => [p.page, { vues: 0, personnes: new Set() }]));
  let visitesAdh = 0;
  let visitesRes = 0;
  for (const l of lignes) {
    const adh = new Set(listeFreq(l.heures_adherent));
    for (const h of listeFreq(l.heures)) {
      const i = Number(h);
      if (!(i >= 0 && i < 24)) continue;
      if (adh.has(h)) { heures[i].adherents++; visitesAdh++; personnesAdh.add(l.personne); } else { heures[i].reserves++; visitesRes++; personnesRes.add(l.personne); }
    }
    for (const [p, n] of Object.entries(lirePagesFreq(l.pages))) {
      if (!parPage[p]) continue;
      parPage[p].vues += n;
      parPage[p].personnes.add(l.personne);
    }
  }
  return {
    du, au,
    adherents: { personnes: personnesAdh.size, visites: visitesAdh },
    reserves: { personnes: personnesRes.size, visites: visitesRes },
    heures,
    pages: PAGES_FREQUENTATION.map((p) => ({ ...p, vues: parPage[p.page].vues, personnes: parPage[p.page].personnes.size })),
  };
}

// Purge : la fréquentation est gardée 13 mois (automate.js), plus longtemps que les sorties : que des totaux et empreintes.
export function purgerFrequentation(ctx, limite) {
  ctx.depot.supprimer('FreqHistorique', (l) => l.jour < limite);
  ctx.depot.supprimer('FreqDuJour', (l) => l.jour < limite);
}
