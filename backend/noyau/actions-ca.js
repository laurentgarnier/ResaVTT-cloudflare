// Conseil d'administration : réunions, réglages, rappels individuels aux membres du CA
// (docs/superpowers/specs/2026-12-18-conseil-administration-design.md).
import { aujourdhuiLocal, ajouterJours, libelleJour } from '../../site/sorties/js/logique/dates.js';
import { remplirModele } from '../../site/sorties/js/logique/modeles.js';
import { estVrai, lireCleValeur, erreurMetier, PARAMETRES_DEFAUT } from './schema.js';
import { exigerAdminVerifie } from './actions-admin.js';
import { envoyerEtapes } from './automate.js';
import { courrierListe, courrierWhatsApp } from './courriers.js';
import { telephonesDe } from './responsables.js';
import { datesActives } from './actions-evenements.js';

const DATE_CA = /^\d{4}-\d{2}-\d{2}$/;
const HEURE_CA = /^([01]\d|2[0-3]):[0-5]\d$/;
const ouiCA = (v) => v === true || estVrai(v) || String(v).trim().toLowerCase() === 'oui';
const texteCA = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const dateValideCA = (d) => { const t = new Date(`${d}T12:00:00Z`); return DATE_CA.test(d) && !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };
const parDateCA = (a, b) => (a.date + a.heure).localeCompare(b.date + b.heure);
const hhmmCA = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

function parametresCA(ctx) {
  return { ...PARAMETRES_DEFAUT, ...lireCleValeur(ctx.depot.lire('Parametres')) };
}

// Membres effectifs du CA : actifs et cochés « membre du CA ».
function membresCA(ctx) {
  return ctx.adherents.lire().filter((a) => ouiCA(a.actif) && ouiCA(a.membre_ca));
}

function reglagesCA(ctx) {
  const p = parametresCA(ctx);
  const membres = new Set(membresCA(ctx).map((a) => a.telephone));
  return {
    dans_dates: ouiCA(p.ca_dans_dates),
    rappel_actif: ouiCA(p.ca_rappel_actif),
    rappel_jours: String(p.ca_rappel_jours),
    rappel_heure: String(p.ca_rappel_heure),
    rappel_objet: String(p.ca_rappel_objet),
    rappel_texte: String(p.ca_rappel_texte),
    whatsapp_actif: ouiCA(p.ca_whatsapp_actif),
    // Un adhérent qui a quitté le CA n'est plus responsable.
    whatsapp_responsables: telephonesDe(p.ca_whatsapp_responsables).filter((t) => membres.has(t)),
    whatsapp_texte: String(p.ca_whatsapp_texte),
  };
}

// Pour le menu : membre du CA, et page CA visible tant que les CA ne sont pas montrés dans une page Dates ouverte.
export function etatCA(ctx, u) {
  const membre = Boolean(u && u.membre_ca);
  const dansDates = ouiCA(parametresCA(ctx).ca_dans_dates) && datesActives(ctx);
  return { membre, menu: membre && !dansDates };
}

const aVenirCA = (ctx) => {
  const aujourdhui = aujourdhuiLocal(ctx.services.maintenant());
  return ctx.depot.lire('ReunionsCA').filter((r) => r.date >= aujourdhui).sort(parDateCA);
};
const vueReunion = (r) => ({ id: r.id, date: r.date, heure: r.heure, lieu: r.lieu, ordre_du_jour: r.ordre_du_jour || '' });

// Cartes « Conseil d'administration » de la page Dates à retenir (option cochée) : heure et lieu ;
// l'ordre du jour seulement pour les membres du CA.
export function evenementsCA(ctx, u) {
  if (!ouiCA(parametresCA(ctx).ca_dans_dates)) return [];
  return aVenirCA(ctx).map((r) => ({ id: `ca:${r.id}`, titre: "Conseil d'administration", date: r.date, date_fin: '',
    texte: `${r.heure} · ${r.lieu}`, image: '', ca: true, ...(u && u.membre_ca ? { ordre_du_jour: r.ordre_du_jour || '' } : {}) }));
}

export function actionCALire(ctx, u) {
  if (!u.membre_ca) throw erreurMetier('interdit', 'Réservé aux membres du CA.');
  return { aujourdhui: aujourdhuiLocal(ctx.services.maintenant()), reunions: aVenirCA(ctx).map(vueReunion) };
}

export function actionAdminCALire(ctx, u) {
  exigerAdminVerifie(u);
  return {
    aujourdhui: aujourdhuiLocal(ctx.services.maintenant()),
    dates_active: datesActives(ctx),
    reunions: ctx.depot.lire('ReunionsCA').sort(parDateCA).map(vueReunion),
    reglages: reglagesCA(ctx),
    membres: membresCA(ctx).map((a) => ({ telephone: a.telephone, nom: a.nom, a_email: String(a.email || '').includes('@') }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
  };
}

export function actionAdminCAEnregistrer(ctx, u, req) {
  exigerAdminVerifie(u);
  const v = req.reunion || {};
  const date = String(v.date || '');
  const heure = String(v.heure || '');
  const lieu = texteCA(v.lieu, 120);
  if (!dateValideCA(date)) throw erreurMetier('date_invalide', 'Date invalide.');
  if (!HEURE_CA.test(heure)) throw erreurMetier('heure_invalide', 'Heure invalide (ex. 20:30).');
  if (!lieu) throw erreurMetier('lieu_requis', 'Indiquez le lieu de la réunion.');
  const champs = { date, heure, lieu, ordre_du_jour: texteCA(v.ordre_du_jour, 3000), modifie_le: ctx.services.maintenant().toISOString() };
  if (v.id) {
    if (!ctx.depot.lire('ReunionsCA').some((r) => r.id === v.id)) throw erreurMetier('introuvable', 'Cette réunion n\'existe plus.');
    ctx.depot.modifier('ReunionsCA', (r) => r.id === v.id, champs);
    return { id: v.id };
  }
  const id = ctx.services.uuid();
  ctx.depot.ajouter('ReunionsCA', [{ id, ...champs }]);
  return { id };
}

export function actionAdminCASupprimer(ctx, u, req) {
  exigerAdminVerifie(u);
  if (!ctx.depot.lire('ReunionsCA').some((r) => r.id === req.id)) throw erreurMetier('introuvable', 'Cette réunion n\'existe plus.');
  ctx.depot.supprimer('ReunionsCA', (r) => r.id === req.id);
  return { ok: true };
}

// Réglages : seuls les champs présents sont changés.
export function actionAdminCAReglages(ctx, u, req) {
  exigerAdminVerifie(u);
  const g = req.reglages || {};
  const valeurs = {};
  const ouiNon = (v) => (ouiCA(v) ? 'oui' : 'non');
  if (g.dans_dates !== undefined) valeurs.ca_dans_dates = ouiNon(g.dans_dates);
  if (g.rappel_actif !== undefined) valeurs.ca_rappel_actif = ouiNon(g.rappel_actif);
  if (g.whatsapp_actif !== undefined) valeurs.ca_whatsapp_actif = ouiNon(g.whatsapp_actif);
  if (g.rappel_jours !== undefined) {
    const n = String(g.rappel_jours).trim();
    if (!/^\d{1,2}$/.test(n) || Number(n) > 30) throw erreurMetier('reglages_invalides', 'Le rappel part de 0 à 30 jours avant le CA.');
    valeurs.ca_rappel_jours = String(Number(n));
  }
  if (g.rappel_heure !== undefined) {
    if (!HEURE_CA.test(String(g.rappel_heure))) throw erreurMetier('reglages_invalides', 'Heure du rappel invalide (ex. 18:00).');
    valeurs.ca_rappel_heure = String(g.rappel_heure);
  }
  if (g.rappel_objet !== undefined) valeurs.ca_rappel_objet = texteCA(g.rappel_objet, 150) || PARAMETRES_DEFAUT.ca_rappel_objet;
  if (g.rappel_texte !== undefined) valeurs.ca_rappel_texte = texteCA(g.rappel_texte, 3000) || PARAMETRES_DEFAUT.ca_rappel_texte;
  if (g.whatsapp_texte !== undefined) valeurs.ca_whatsapp_texte = texteCA(g.whatsapp_texte, 1000) || PARAMETRES_DEFAUT.ca_whatsapp_texte;
  if (g.whatsapp_responsables !== undefined) {
    const membres = new Set(membresCA(ctx).map((a) => a.telephone));
    valeurs.ca_whatsapp_responsables = telephonesDe([].concat(g.whatsapp_responsables).join(',')).filter((t) => membres.has(t)).join(',');
  }
  for (const [cle, valeur] of Object.entries(valeurs)) {
    if (!ctx.depot.modifier('Parametres', (l) => l.cle === cle, { valeur })) ctx.depot.ajouter('Parametres', [{ cle, valeur }]);
  }
  return { ok: true };
}

// ——— Rappels ———

function valeursCA(ctx, r) {
  const url = String(parametresCA(ctx).url_appli || '').trim().replace(/#.*$/, '');
  const jour = libelleJour(r.date);
  return { date: jour.charAt(0).toLowerCase() + jour.slice(1), heure: r.heure, lieu: r.lieu,
    ordre_du_jour: r.ordre_du_jour || 'à préciser', lien: url ? `${url}#/ca` : '' };
}

// Un mail individuel par membre du CA joignable ; les responsables WhatsApp reçoivent en plus le message à publier.
// Une ligne Envois par membre : un échec n'est repris que pour lui. Renvoie le nombre de membres concernés.
function envoyerRappelCA(ctx, r, suffixe, reglages) {
  const valeurs = valeursCA(ctx, r);
  const p = parametresCA(ctx);
  const responsables = new Set(reglages.whatsapp_actif ? reglages.whatsapp_responsables : []);
  let n = 0;
  for (const m of membresCA(ctx)) {
    const email = String(m.email || '').trim();
    if (!email.includes('@')) continue;
    const etapes = [];
    if (reglages.rappel_actif) {
      etapes.push({ nom: 'mail', faire: () => {
        const c = courrierListe(remplirModele(reglages.rappel_objet, valeurs), remplirModele(reglages.rappel_texte, valeurs),
          { urlAppli: p.url_appli, nomAppli: p.nom_appli });
        ctx.services.mail(email, c.objet, c.texte, c.html);
      } });
    }
    if (responsables.has(m.telephone)) {
      etapes.push({ nom: 'whatsapp', faire: () => {
        const c = courrierWhatsApp(remplirModele(reglages.whatsapp_texte, valeurs), '');
        ctx.services.mail(email, 'À poster sur le groupe WhatsApp du CA', c.texte, c.html);
      } });
    }
    if (!etapes.length) continue;
    envoyerEtapes(ctx, `ca:${suffixe}:${m.telephone}`, etapes);
    n++;
  }
  return n;
}

// Tâche horaire : rappel dû à partir de (date − X jours) à l'heure réglée, tant que la réunion n'a pas commencé.
// La clé reprend date et heure : les changer relance le rappel ; envoyerEtapes saute les étapes déjà réussies.
export function rappelsCADuTic(ctx, maintenant) {
  const reglages = reglagesCA(ctx);
  if (!reglages.rappel_actif && !(reglages.whatsapp_actif && reglages.whatsapp_responsables.length)) return;
  const aujourdhui = aujourdhuiLocal(maintenant);
  const heure = hhmmCA(maintenant);
  for (const r of ctx.depot.lire('ReunionsCA')) {
    if (r.date < aujourdhui || (r.date === aujourdhui && r.heure <= heure)) continue;
    const echeance = ajouterJours(r.date, -Number(reglages.rappel_jours || 0));
    if (aujourdhui < echeance || (aujourdhui === echeance && heure < reglages.rappel_heure)) continue;
    envoyerRappelCA(ctx, r, `${r.id}:${r.date}:${r.heure}`, reglages);
  }
}

export function actionAdminCAEnvoyerMaintenant(ctx, u) {
  exigerAdminVerifie(u);
  const [r] = aVenirCA(ctx);
  if (!r) throw erreurMetier('aucune_reunion', 'Aucune réunion du CA à venir.');
  const reglages = reglagesCA(ctx);
  if (!reglages.rappel_actif && !(reglages.whatsapp_actif && reglages.whatsapp_responsables.length)) {
    throw erreurMetier('aucun_canal', 'Cochez le rappel par mail ou le rappel WhatsApp (avec un responsable).');
  }
  const destinataires = envoyerRappelCA(ctx, r, `manuel:${r.id}:${ctx.services.maintenant().toISOString()}`, reglages);
  return { date: r.date, destinataires };
}
