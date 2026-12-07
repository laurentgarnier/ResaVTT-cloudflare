// Actions d'administration : code par mail, règles, fermetures, paramètres, modèles, géocodage, rappel immédiat.
import { fenetre, aujourdhuiLocal, libelleJour } from '../../site/sorties/js/logique/dates.js';
import { sortiesAAnnulerPourFermeture } from '../../site/sorties/js/logique/recurrences.js';
import { MODELES_DEFAUT } from '../../site/sorties/js/logique/modeles.js';
import { estVrai, lireCleValeur, erreurMetier, PARAMETRES_DEFAUT } from './schema.js';
import { horodatage, completerRecurrences } from './actions-adherent.js';
import { lireDeparts } from '../../site/sorties/js/logique/departs.js';
import { messageSysteme } from './actions-sorties.js';
import { estGestionnaire } from './actions-remorque.js';
import { telephonesDe, responsablesPossibles, responsablesValides } from './responsables.js';
import { migrerRappels, reglagesRappelDefaut, regleIdsDuGroupe, envoyerRappelManuel, heureCourte } from './rappels.js';

const DUREE_CODE_MS = 15 * 60 * 1000;
const ESSAIS_CODE_MAX = 5;

export function exigerAdminVerifie(u) {
  if (!u.est_admin || !u.admin_verifie) throw erreurMetier('admin_non_verifie', 'Saisissez le code reçu par email pour accéder à l’administration.');
}

function ligneJeton(ctx, u) {
  return ctx.depot.lire('Jetons').find((j) => j.jeton_hash === u.jeton_hash);
}

// Le code mail confirme l'identité d'un administrateur ou d'un gestionnaire de la remorque.
function exigerAdminOuGestionnaire(ctx, u) {
  if (!u.est_admin && !estGestionnaire(ctx, u)) throw erreurMetier('interdit', 'Réservé aux administrateurs.');
}

export function actionAdminCodeDemander(ctx, u) {
  exigerAdminOuGestionnaire(ctx, u);
  if (!u.email) throw erreurMetier('email_manquant', "Aucune adresse email n'est renseignée pour ce compte administrateur.");
  const code = String(parseInt(ctx.services.hacher(ctx.services.uuid()).slice(0, 8), 16) % 1000000).padStart(6, '0');
  const expire = new Date(ctx.services.maintenant().getTime() + DUREE_CODE_MS).toISOString();
  ctx.depot.modifier('Jetons', (j) => j.jeton_hash === u.jeton_hash, { code_hash: ctx.services.hacher(code), code_expire: expire, code_essais: '0' });
  ctx.services.mail(u.email, u.est_admin ? "Code d'accès administration" : 'Code de gestion de la remorque', `Votre code : ${code} (valable 15 minutes)`);
  return { envoye: true };
}

export function actionAdminCodeVerifier(ctx, u, req) {
  exigerAdminOuGestionnaire(ctx, u);
  const j = ligneJeton(ctx, u);
  const essais = Number(j.code_essais || 0);
  if (essais >= ESSAIS_CODE_MAX) throw erreurMetier('trop_essais', 'Trop d’essais : demandez un nouveau code.');
  if (!j.code_hash || String(j.code_expire) < ctx.services.maintenant().toISOString()) {
    throw erreurMetier('code_expire', 'Code expiré : demandez un nouveau code.');
  }
  if (ctx.services.hacher(String(req.code || '').trim()) !== j.code_hash) {
    const n = essais + 1;
    ctx.depot.modifier('Jetons', (x) => x.jeton_hash === u.jeton_hash, n >= ESSAIS_CODE_MAX ? { code_essais: String(n), code_hash: '' } : { code_essais: String(n) });
    if (n >= ESSAIS_CODE_MAX) throw erreurMetier('trop_essais', 'Trop d’essais : demandez un nouveau code.');
    throw erreurMetier('code_faux', 'Code incorrect.', { essais_restants: ESSAIS_CODE_MAX - n });
  }
  ctx.depot.modifier('Jetons', (x) => x.jeton_hash === u.jeton_hash, { admin_verifie: true, code_hash: '', code_essais: '0' });
  return { admin_verifie: true };
}

export function actionAdminLire(ctx, u) {
  exigerAdminVerifie(u);
  migrerRappels(ctx, PARAMETRES_DEFAUT);
  const booleens = (o, cles) => ({ ...o, ...Object.fromEntries(cles.map((c) => [c, estVrai(o[c])])) });
  return {
    regles: ctx.depot.lire('Regles').map((r) => ({ ...booleens(r, ['active', 'rappel_actif', 'rappel_mail', 'rappel_whatsapp']),
      rappel_jour: String(r.rappel_jour), rappel_heure: heureCourte(r.rappel_heure), responsables: telephonesDe(r.responsables) })),
    rappels: ctx.depot.lire('Rappels').map((g) => ({ ...booleens(g, ['actif', 'mail', 'whatsapp']), jour: String(g.jour), heure: heureCourte(g.heure),
      regle_ids: regleIdsDuGroupe(g), responsables: telephonesDe(g.responsables) })),
    responsables_possibles: responsablesPossibles(ctx),
    // Numéro de l'administrateur connecté : responsable proposé par défaut d'une nouvelle récurrence.
    moi: u.telephone,
    regle_sorties: ctx.depot.lire('RegleSorties'),
    fermetures: ctx.depot.lire('Fermetures'),
    parametres: { ...PARAMETRES_DEFAUT, ...lireCleValeur(ctx.depot.lire('Parametres')) },
    modeles: { ...MODELES_DEFAUT, ...lireCleValeur(ctx.depot.lire('Modeles')) },
    envois: ctx.depot.lire('Envois').filter((e) => !String(e.cle).startsWith('purge:'))
      .sort((a, b) => String(b.horodatage).localeCompare(String(a.horodatage))).slice(0, 20),
  };
}

function texte(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max);
}

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

// Jour, heure, canaux, objet et texte d'un rappel (individuel ou groupé), validés. nom : pour le message d'erreur.
function reglagesValides(nom, { actif, jour, heure: heureBrute, mail, whatsapp, objet, texte: corps }) {
  const j = Number(jour);
  const heure = heureCourte(heureBrute);
  const canaux = { mail: estVrai(mail) || mail === true, whatsapp: estVrai(whatsapp) || whatsapp === true };
  const estActif = estVrai(actif) || actif === true;
  if (!(j >= 0 && j <= 6) || String(jour) === '' || !HEURE.test(String(heure)) || (estActif && !canaux.mail && !canaux.whatsapp)) {
    throw erreurMetier('champs_invalides', `Rappel « ${nom} » : jour, heure ou canal manquant.`);
  }
  return { actif: estActif, jour: String(j), heure: String(heure), ...canaux, objet: texte(objet, 150), texte: texte(corps, 2000) };
}

// Réglages du rappel individuel d'une règle : ceux reçus, ou ceux par défaut pour une règle qui n'en a pas encore.
function reglagesRappel(r, jourSortie) {
  if (r.rappel_jour === undefined || r.rappel_jour === '' || r.rappel_jour === null) return reglagesRappelDefaut(jourSortie);
  const v = reglagesValides(texte(r.nom, 60), { actif: r.rappel_actif, jour: r.rappel_jour, heure: r.rappel_heure, mail: r.rappel_mail,
    whatsapp: r.rappel_whatsapp, objet: r.rappel_objet, texte: r.rappel_texte });
  return { rappel_actif: v.actif, rappel_jour: v.jour, rappel_heure: v.heure, rappel_mail: v.mail, rappel_whatsapp: v.whatsapp,
    rappel_objet: v.objet, rappel_texte: v.texte };
}

// Les rappels groupés, remplacés en bloc. Une récurrence n'appartient qu'à un groupe ; un id inconnu est ignoré.
function enregistrerRappels(ctx, rappels) {
  const regles = ctx.depot.lire('Regles');
  const prises = new Map();
  const lignes = rappels.map((g) => {
    const nom = texte(g.nom, 60);
    if (!nom) throw erreurMetier('champs_invalides', 'Un rappel groupé doit avoir un nom.');
    const v = reglagesValides(nom, g);
    const ids = (Array.isArray(g.regle_ids) ? g.regle_ids : String(g.regle_ids || '').split(','))
      .map((id) => String(id).trim()).filter((id) => regles.some((r) => r.id === id));
    for (const id of ids) {
      if (prises.has(id)) {
        const regle = regles.find((r) => r.id === id);
        throw erreurMetier('champs_invalides', `La récurrence « ${regle.nom} » est déjà dans le rappel « ${prises.get(id)} ».`);
      }
      prises.set(id, nom);
    }
    return { id: texte(g.id, 60) || ctx.services.uuid(), nom, regle_ids: ids.join(','), jour: v.jour, heure: v.heure,
      mail: v.mail, whatsapp: v.whatsapp, actif: v.actif, objet: v.objet, texte: v.texte, responsables: responsablesValides(ctx, g.responsables) };
  });
  ctx.depot.supprimer('Rappels', () => true);
  ctx.depot.ajouter('Rappels', lignes);
}

// Date de démarrage repoussée : les sorties à venir déjà créées avant la nouvelle date disparaissent du calendrier.
// Sans inscrits, elles sont effacées ; avec des inscrits, elles sont annulées (et l'annulation est annoncée).
// Les sorties passées restent (historique).
function retirerAvantDepart(ctx, u, anciennes, nouvelles) {
  const aujourdhui = aujourdhuiLocal(ctx.services.maintenant());
  const inscrites = new Set(ctx.depot.lire('Inscriptions').map((i) => i.sortie_id));
  for (const r of nouvelles) {
    const avant = anciennes.find((x) => x.id === r.id);
    if (!avant || !(r.date_depart > avant.date_depart)) continue;
    const visees = ctx.depot.lire('Sorties').filter((s) => s.type === 'recurrente' && s.regle_id === r.id
      && s.date >= aujourdhui && s.date < r.date_depart);
    const aEffacer = new Set(visees.filter((s) => !inscrites.has(s.id)).map((s) => s.id));
    if (aEffacer.size) {
      ctx.depot.supprimer('Sorties', (s) => aEffacer.has(s.id));
      ctx.depot.supprimer('Discussions', (m) => aEffacer.has(m.sortie_id));
      for (const t of ctx.depot.lire('Traces').filter((x) => aEffacer.has(x.sortie_id))) {
        if (!String(t.drive_id).startsWith('demo:')) ctx.services.fichiers.supprimer(t.drive_id);
      }
      ctx.depot.supprimer('Traces', (t) => aEffacer.has(t.sortie_id));
    }
    const motif = `La récurrence démarre désormais le ${libelleJour(r.date_depart).toLowerCase()}.`;
    for (const s of visees.filter((x) => inscrites.has(x.id) && x.statut !== 'annulee')) {
      ctx.depot.modifier('Sorties', (x) => x.id === s.id, {
        statut: 'annulee', motif_annulation: motif, a_notifier: true, annulation_notifiee: false, modifie_par: u.nom, modifie_le: horodatage(ctx),
      });
      messageSysteme(ctx, s.id, `Sortie annulée : ${motif}`);
    }
  }
}

function enregistrerRegles(ctx, u, regles, regleSorties) {
  const nouveauxIds = {};
  let n = 0;
  const lignesRegles = regles.map((r) => {
    let id = texte(r.id, 60);
    if (!id) { id = ctx.services.uuid(); nouveauxIds['__nouvelle_' + n] = id; n++; }
    const jour = Number(r.jour);
    if (!(jour >= 0 && jour <= 6) || !HEURE.test(r.heure) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date_depart) || !texte(r.nom, 60)) {
      throw erreurMetier('champs_invalides', `Règle « ${texte(r.nom, 60)} » incomplète.`);
    }
    return {
      id, nom: texte(r.nom, 60), jour: String(jour), heure: r.heure, point_rdv: texte(r.point_rdv, 120),
      frequence_semaines: String(Math.max(1, Number(r.frequence_semaines) || 1)), date_depart: r.date_depart, active: estVrai(r.active) || r.active === true,
      ...reglagesRappel(r, jour),
      // Autres points de départ : une ligne « HH:MM lieu » par départ ; les lignes illisibles sont ignorées.
      autres_departs: lireDeparts(r.autres_departs).map((d) => `${d.heure} ${texte(d.point_rdv, 120)}`).join('\n'),
      responsables: responsablesValides(ctx, r.responsables),
    };
  });
  const lignesRS = (regleSorties || []).map((rs) => ({
    regle_id: nouveauxIds[rs.regle_id] || texte(rs.regle_id, 60), ordre: String(Number(rs.ordre) || 1), titre: texte(rs.titre, 80),
    lieu: texte(rs.lieu, 120), km: texte(rs.km, 6), dplus: texte(rs.dplus, 6), description: texte(rs.description, 1000), trace_id: texte(rs.trace_id, 60),
  })).filter((rs) => rs.titre && lignesRegles.some((r) => r.id === rs.regle_id));
  retirerAvantDepart(ctx, u, ctx.depot.lire('Regles'), lignesRegles);
  // Récurrence renommée : ses sorties qui portaient son ancien nom prennent le nouveau.
  const anciensNoms = new Map(ctx.depot.lire('Regles').map((r) => [r.id, r.nom]));
  for (const r of lignesRegles) {
    const ancien = anciensNoms.get(r.id);
    if (!ancien || ancien === r.nom) continue;
    for (const rs of lignesRS) if (rs.regle_id === r.id && rs.titre === ancien) rs.titre = r.nom;
  }
  ctx.depot.supprimer('Regles', () => true);
  ctx.depot.ajouter('Regles', lignesRegles);
  ctx.depot.supprimer('RegleSorties', () => true);
  ctx.depot.ajouter('RegleSorties', lignesRS);
  reporterTitres(ctx, lignesRS);
}

// Les sorties à venir déjà créées prennent le nom de leur sortie dans la récurrence (ce qui rattrape aussi un
// renommage plus ancien), sauf celles dont le nom a été changé à la main avec ✎ Modifier.
function reporterTitres(ctx, nouvelles) {
  const aujourdhui = aujourdhuiLocal(ctx.services.maintenant());
  for (const n of nouvelles) {
    ctx.depot.modifier('Sorties', (s) => s.type === 'recurrente' && s.regle_id === n.regle_id && String(s.ordre) === n.ordre
      && s.date >= aujourdhui && s.titre !== n.titre && !estVrai(s.titre_modifie), { titre: n.titre });
  }
}

function enregistrerFermetures(ctx, u, fermetures) {
  const existantes = new Set(ctx.depot.lire('Fermetures').map((f) => f.id));
  const lignes = fermetures.map((f) => ({
    id: texte(f.id, 60) || ctx.services.uuid(), debut: f.debut, fin: f.fin || f.debut, regle_id: texte(f.regle_id, 60), motif: texte(f.motif, 200),
    cree_par: texte(f.cree_par, 60) || u.nom,
  }));
  for (const f of lignes) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.debut) || !/^\d{4}-\d{2}-\d{2}$/.test(f.fin) || f.fin < f.debut) throw erreurMetier('champs_invalides', 'Période de fermeture invalide.');
  }
  ctx.depot.supprimer('Fermetures', () => true);
  ctx.depot.ajouter('Fermetures', lignes);
  for (const f of lignes.filter((x) => !existantes.has(x.id))) {
    const ids = sortiesAAnnulerPourFermeture(f, ctx.depot.lire('Sorties'));
    if (!ids.length) continue;
    ctx.depot.modifier('Sorties', (s) => ids.includes(s.id), {
      statut: 'annulee', motif_annulation: f.motif, a_notifier: true, annulation_notifiee: false, modifie_par: u.nom, modifie_le: horodatage(ctx),
    });
    for (const id of ids) messageSysteme(ctx, id, f.motif ? `Sortie annulée : ${f.motif}.` : 'Sortie annulée.');
  }
}

function enregistrerCleValeur(ctx, onglet, valeurs, clesAutorisees) {
  const actuelles = new Set(ctx.depot.lire(onglet).map((l) => l.cle));
  for (const [cle, valeur] of Object.entries(valeurs)) {
    if (!clesAutorisees.includes(cle)) continue;
    const v = texte(valeur, 2000);
    if (actuelles.has(cle)) ctx.depot.modifier(onglet, (l) => l.cle === cle, { valeur: v });
    else ctx.depot.ajouter(onglet, [{ cle, valeur: v }]);
  }
}

export function actionAdminEnregistrer(ctx, u, req) {
  exigerAdminVerifie(u);
  if (req.regles) enregistrerRegles(ctx, u, req.regles, req.regle_sorties);
  if (req.rappels) enregistrerRappels(ctx, req.rappels);
  if (req.fermetures) enregistrerFermetures(ctx, u, req.fermetures);
  if (req.parametres) enregistrerCleValeur(ctx, 'Parametres', req.parametres, Object.keys(PARAMETRES_DEFAUT));
  if (req.modeles) enregistrerCleValeur(ctx, 'Modeles', req.modeles, Object.keys(MODELES_DEFAUT));
  if (req.regles || req.fermetures) completerRecurrences(ctx, fenetre(aujourdhuiLocal(ctx.services.maintenant())));
  return null;
}

export function actionAdminGeocoder(ctx, u, req) {
  exigerAdminVerifie(u);
  const nom = texte(req.nom, 80);
  if (!nom) return [];
  const r = ctx.services.http(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nom)}&count=5&language=fr&country=FR`);
  return (r.results || []).map((x) => ({ nom: x.name, departement: x.admin2 || x.admin1 || '', lat: x.latitude, lon: x.longitude }));
}

export function actionRappelEnvoyerMaintenant(ctx, u, req) {
  exigerAdminVerifie(u);
  const r = envoyerRappelManuel(ctx, req.type, texte(req.id, 60), horodatage(ctx));
  if (!r) throw erreurMetier('introuvable', 'Rappel introuvable.');
  return r;
}
