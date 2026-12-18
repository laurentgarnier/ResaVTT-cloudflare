// Gestion des adhérents dans l'appli (Cloudflare autonome : table Adherents, docs/superpowers/specs/2026-12-03-appli-autonome-design.md).
// Réservée à un administrateur à l'identité vérifiée. Hors mode base (adhérents tenus dans le fichier Google), refusée.
import { normaliserTelephone } from '../../site/sorties/js/logique/telephone.js';
import { aujourdhuiLocal } from '../../site/sorties/js/logique/dates.js';
import { estVrai, erreurMetier } from './schema.js';
import { exigerAdminVerifie } from './actions-admin.js';
import { reporterResponsable } from './responsables.js';

const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const oui = (v) => v === true || estVrai(v);

function exigerGestionAdherents(ctx, u) {
  exigerAdminVerifie(u);
  if (!ctx.adherents.enBase) throw erreurMetier('adherents_externes', 'La liste des adhérents est tenue dans le fichier Google des adhérents.');
}

// prenom et nom_famille : nom réel de l'adhérent, connu des seuls administrateurs (jamais envoyé côté adhérent).
const vueAdherent = (a) => ({
  telephone: a.telephone, nom: a.nom, prenom: a.prenom || '', nom_famille: a.nom_famille || '', email: a.email || '',
  actif: oui(a.actif), admin: oui(a.admin), admin_remorque: oui(a.admin_remorque), membre_ca: oui(a.membre_ca),
});
// Champ facultatif : absent de la requête, la valeur enregistrée est gardée.
const texteLibre = (valeur, avant) => (valeur === undefined ? String(avant || '') : String(valeur || '').trim().slice(0, 60));

export function actionAdherentsLire(ctx, u) {
  exigerGestionAdherents(ctx, u);
  return { adherents: ctx.depot.lire('Adherents').map(vueAdherent).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')) };
}

// Report d'un changement de numéro (ou de son effacement, nouveau = '') dans tout l'historique.
function reporterTelephone(ctx, ancien, nouveau) {
  const pour = (onglet, champ) => ctx.depot.modifier(onglet, (l) => l[champ] === ancien, { [champ]: nouveau });
  pour('Inscriptions', 'telephone');
  pour('Discussions', 'telephone');
  pour('Traces', 'ajoute_par_tel');
  pour('Sorties', 'createur_tel');
  pour('Remorque', 'demandeur_tel');
  reporterResponsable(ctx, ancien, nouveau);
}

export function actionAdherentEnregistrer(ctx, u, req) {
  exigerGestionAdherents(ctx, u);
  const telephone = normaliserTelephone(String(req.telephone || ''));
  const nom = String(req.nom || '').trim().slice(0, 60);
  const email = String(req.email || '').trim().toLowerCase().slice(0, 120);
  if (!telephone) throw erreurMetier('adherent_invalide', 'Numéro de téléphone invalide (ex. 06 12 34 56 78).');
  if (!nom) throw erreurMetier('adherent_invalide', 'Le pseudo est obligatoire.');
  if (email && !EMAIL_VALIDE.test(email)) throw erreurMetier('adherent_invalide', 'Adresse email invalide.');
  const original = req.original ? normaliserTelephone(String(req.original)) : null;
  const liste = ctx.depot.lire('Adherents');
  const avant = original ? liste.find((a) => a.telephone === original) : null;
  if (original && !avant) throw erreurMetier('introuvable', 'Adhérent introuvable.');
  if (liste.some((a) => a.telephone === telephone && a.telephone !== original)) throw erreurMetier('telephone_existant', 'Ce numéro est déjà celui d\'un autre adhérent.');
  const fiche = {
    telephone, nom,
    prenom: texteLibre(req.prenom, avant && avant.prenom),
    nom_famille: texteLibre(req.nom_famille, avant && avant.nom_famille),
    email,
    actif: req.actif === undefined ? true : oui(req.actif),
    admin: oui(req.admin),
    admin_remorque: oui(req.admin_remorque),
    membre_ca: req.membre_ca === undefined ? oui(avant && avant.membre_ca) : oui(req.membre_ca),
  };
  if (original === u.telephone && (!fiche.actif || !fiche.admin)) {
    throw erreurMetier('interdit_soi', 'Tu ne peux pas te désactiver ni te retirer le statut administrateur.');
  }
  if (!avant) {
    ctx.depot.ajouter('Adherents', [fiche]);
    return { telephone };
  }
  ctx.depot.modifier('Adherents', (a) => a.telephone === original, fiche);
  if (telephone !== original) {
    ctx.depot.modifier('Jetons', (j) => j.telephone === original, { telephone });
    ctx.depot.modifier('Personnes', (p) => p.telephone === original, { telephone });
    reporterTelephone(ctx, original, telephone);
  }
  if (nom !== avant.nom) {
    ctx.depot.modifier('Personnes', (p) => p.telephone === telephone && p.nom_affiche === avant.nom, { nom_affiche: nom });
  }
  return { telephone };
}

// Suppression : comme le départ d'un adhérent à la purge ; ses inscriptions à venir sont retirées.
export function actionAdherentSupprimer(ctx, u, req) {
  exigerGestionAdherents(ctx, u);
  const telephone = normaliserTelephone(String(req.telephone || ''));
  if (telephone && telephone === u.telephone) throw erreurMetier('interdit_soi', 'Tu ne peux pas te supprimer toi-même.');
  if (!telephone || !ctx.depot.lire('Adherents').some((a) => a.telephone === telephone)) throw erreurMetier('introuvable', 'Adhérent introuvable.');
  const aujourdhui = aujourdhuiLocal(ctx.services.maintenant());
  const aVenir = new Set(ctx.depot.lire('Sorties').filter((s) => s.date >= aujourdhui).map((s) => s.id));
  ctx.depot.supprimer('Inscriptions', (i) => i.telephone === telephone && aVenir.has(i.sortie_id));
  ctx.depot.supprimer('Jetons', (j) => j.telephone === telephone);
  ctx.depot.supprimer('Personnes', (p) => p.telephone === telephone);
  reporterTelephone(ctx, telephone, '');
  ctx.depot.supprimer('Adherents', (a) => a.telephone === telephone);
  return { supprime: true };
}
