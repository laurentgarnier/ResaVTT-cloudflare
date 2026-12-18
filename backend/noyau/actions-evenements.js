// Dates à retenir : annonces des grands rendez-vous du club (docs/superpowers/specs/2026-12-18-dates-a-retenir-design.md).
// Lecture par tout adhérent connecté quand l'option est ouverte ; saisie par un administrateur vérifié.
import { aujourdhuiLocal } from '../../site/sorties/js/logique/dates.js';
import { lireCleValeur, erreurMetier, PARAMETRES_DEFAUT } from './schema.js';
import { exigerAdminVerifie } from './actions-admin.js';
import { evenementsCA } from './actions-ca.js';

const DATE_EV = /^\d{4}-\d{2}-\d{2}$/;
const IMAGE_EV = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const TAILLE_MAX_IMAGE = 600000; // caractères de la data URL

export function datesActives(ctx) {
  const p = { ...PARAMETRES_DEFAUT, ...lireCleValeur(ctx.depot.lire('Parametres')) };
  return String(p.dates_active).trim().toLowerCase() === 'oui';
}

const dateValideEv = (d) => DATE_EV.test(d) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
const texteEv = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const finEv = (e) => e.date_fin || e.date;
const parDateEv = (a, b) => String(a.date).localeCompare(String(b.date)) || String(a.titre).localeCompare(String(b.titre));
// Image absente du stockage : l'évènement s'affiche sans elle. (Sur Cloudflare, un fichier pas encore lu est noté
// comme besoin avant l'exception : la passe suivante le relit, l'attraper ici ne le perd pas.)
function imageEv(ctx, e) {
  if (!e.image_id) return '';
  try { return ctx.services.fichiers.lire(e.image_id) || ''; } catch (err) { return ''; }
}
const vueEv = (ctx, e) => ({ id: e.id, titre: e.titre, date: e.date, date_fin: e.date_fin || '', texte: e.texte || '', image: imageEv(ctx, e) });

export function actionEvenementsLire(ctx, u) {
  if (!datesActives(ctx)) throw erreurMetier('dates_fermees', "Les dates à retenir ne sont pas ouvertes.");
  const aujourdhui = aujourdhuiLocal(ctx.services.maintenant());
  const evenements = ctx.depot.lire('Evenements').filter((e) => finEv(e) >= aujourdhui).map((e) => vueEv(ctx, e))
    .concat(evenementsCA(ctx, u)).sort(parDateEv);
  return { aujourdhui, evenements };
}

export function actionAdminEvenementsLire(ctx, u) {
  exigerAdminVerifie(u);
  const evenements = ctx.depot.lire('Evenements').sort(parDateEv).map((e) => ({ ...vueEv(ctx, e), a_image: Boolean(e.image_id) }));
  return { aujourdhui: aujourdhuiLocal(ctx.services.maintenant()), active: datesActives(ctx), evenements };
}

// image : absente = gardée ; '' = retirée ; data URL = remplacée.
export function actionAdminEvenementEnregistrer(ctx, u, req) {
  exigerAdminVerifie(u);
  const v = req.evenement || {};
  const titre = texteEv(v.titre, 80);
  if (!titre) throw erreurMetier('titre_requis', 'Donnez un titre à l\'évènement.');
  const date = String(v.date || '');
  const dateFin = String(v.date_fin || '');
  if (!dateValideEv(date) || (dateFin && (!dateValideEv(dateFin) || dateFin < date))) {
    throw erreurMetier('date_invalide', 'Date invalide : la date de fin doit suivre la date de début.');
  }
  const image = v.image;
  if (image !== undefined && image !== '' && (typeof image !== 'string' || image.length > TAILLE_MAX_IMAGE || !IMAGE_EV.test(image))) {
    throw erreurMetier('image_invalide', 'Image refusée : choisissez une photo JPEG ou PNG (600 Ko au plus).');
  }
  const avant = v.id ? ctx.depot.lire('Evenements').find((e) => e.id === v.id) : null;
  if (v.id && !avant) throw erreurMetier('introuvable', 'Cet évènement n\'existe plus.');
  let imageId = avant ? avant.image_id || '' : '';
  if (image !== undefined) {
    // Nouveau fichier écrit avant d'effacer l'ancien : la ligne ne désigne jamais un fichier absent.
    const ancien = imageId;
    imageId = image ? ctx.services.fichiers.enregistrer('evenement.img', image) : '';
    if (ancien) ctx.services.fichiers.supprimer(ancien);
  }
  const champs = {
    titre, date, date_fin: dateFin === date ? '' : dateFin, texte: texteEv(v.texte, 2000), image_id: imageId,
    modifie_le: ctx.services.maintenant().toISOString(),
  };
  if (avant) {
    ctx.depot.modifier('Evenements', (e) => e.id === avant.id, champs);
    return { id: avant.id };
  }
  const id = ctx.services.uuid();
  ctx.depot.ajouter('Evenements', [{ id, ...champs, cree_par: u.nom }]);
  return { id };
}

export function actionAdminEvenementSupprimer(ctx, u, req) {
  exigerAdminVerifie(u);
  const e = ctx.depot.lire('Evenements').find((x) => x.id === req.id);
  if (!e) throw erreurMetier('introuvable', 'Cet évènement n\'existe plus.');
  ctx.depot.supprimer('Evenements', (x) => x.id === e.id);
  if (e.image_id) ctx.services.fichiers.supprimer(e.image_id);
  return { ok: true };
}
