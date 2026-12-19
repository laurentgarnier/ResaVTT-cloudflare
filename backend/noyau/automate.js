// Tâches automatiques (spec technique §7) : génération, annulations à notifier, rappel hebdomadaire, purge.
import { fenetre, aujourdhuiLocal } from '../../site/sorties/js/logique/dates.js';
import { remplirModele, listeAnnulations, MODELES_DEFAUT } from '../../site/sorties/js/logique/modeles.js';
import { estVrai, lireCleValeur, PARAMETRES_DEFAUT } from './schema.js';
import { completerRecurrences, horodatage } from './actions-adherent.js';
import { courrierListe, courrierWhatsApp } from './courriers.js';
import { migrerRappels, rappelsDuTic } from './rappels.js';
import { rappelsCADuTic } from './actions-ca.js';
import { purgerFrequentation } from './actions-frequentation.js';
import { archiverSorties } from './statistiques.js';
import { anonymiserRemorque } from './actions-remorque.js';
import { responsablesWhatsApp, adressesDe } from './responsables.js';

const SEUIL_ALERTE_ENVOI = 3;

function heureLocale(d) {
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

export function reglagesEnvoi(ctx) {
  return {
    parametres: lireCleValeur(ctx.depot.lire('Parametres')),
    modeles: { ...MODELES_DEFAUT, ...lireCleValeur(ctx.depot.lire('Modeles')) },
  };
}

// Exécute les étapes d'un envoi ; une étape réussie n'est jamais refaite. Renvoie l'état final.
export function envoyerEtapes(ctx, cle, etapes) {
  let ligne = ctx.depot.lire('Envois').find((e) => e.cle === cle);
  if (!ligne) {
    // Une étape absente (WhatsApp sans responsable, mail décoché…) est notée « sans objet » : ce n'est pas un échec.
    const prevue = (nom) => (etapes.some((e) => e.nom === nom) ? '' : 'sans objet');
    ligne = { cle, etape_mail: prevue('mail'), etape_whatsapp: prevue('whatsapp'), tentatives: '0', derniere_erreur: '', horodatage: horodatage(ctx) };
    ctx.depot.ajouter('Envois', [ligne]);
  }
  for (const etape of etapes) {
    const champ = 'etape_' + etape.nom;
    if (ligne[champ] === 'ok') continue;
    try {
      etape.faire();
      ligne[champ] = 'ok';
      ctx.depot.modifier('Envois', (e) => e.cle === cle, { [champ]: 'ok' });
    } catch (e) {
      const tentatives = Number(ligne.tentatives || 0) + 1;
      ligne.tentatives = String(tentatives);
      ligne.derniere_erreur = String(e && e.message ? e.message : e).slice(0, 300);
      ctx.depot.modifier('Envois', (x) => x.cle === cle, { tentatives: ligne.tentatives, derniere_erreur: ligne.derniere_erreur });
      ctx.journal('envoi', `${cle} ${etape.nom} : ${ligne.derniere_erreur}`);
      if (tentatives === SEUIL_ALERTE_ENVOI) alerterEchec(ctx, cle, ligne.derniere_erreur);
    }
  }
  return { etape_mail: ligne.etape_mail, etape_whatsapp: ligne.etape_whatsapp };
}

function alerterEchec(ctx, cle, erreur) {
  const { parametres } = reglagesEnvoi(ctx);
  if (!parametres.email_alertes) return;
  try {
    ctx.services.mail(parametres.email_alertes, `Sorties VTT : échec d'envoi (${cle})`,
      `L'envoi « ${cle} » a échoué ${SEUIL_ALERTE_ENVOI} fois.\nDernière erreur : ${erreur}\nIl sera retenté automatiquement chaque heure.`);
  } catch (e) {
    ctx.journal('alerte', String(e));
  }
}

// canaux.mail : mail à la liste ; canaux.whatsapp : adresses des responsables qui posteront le message WhatsApp.
// Sans adresse, pas d'étape WhatsApp (ni erreur, ni reprise).
export function etapesMessage(ctx, objet, texteMail, texteWhatsApp, { mail = true, whatsapp = [] } = {}) {
  const { parametres } = reglagesEnvoi(ctx);
  return [
    {
      nom: 'mail',
      faire: () => {
        if (!parametres.adresse_liste) throw new Error('adresse_liste non renseignée');
        const c = courrierListe(objet, texteMail, { urlAppli: parametres.url_appli, nomAppli: parametres.nom_appli });
        ctx.services.mail(parametres.adresse_liste, c.objet, c.texte, c.html);
      },
    },
    {
      nom: 'whatsapp',
      faire: () => {
        const c = courrierWhatsApp(texteWhatsApp, parametres.whatsapp_numero);
        ctx.services.mail(whatsapp.join(','), c.objet, c.texte, c.html);
      },
    },
  ].filter((e) => (e.nom === 'mail' ? !!mail : whatsapp.length > 0));
}

function notifierAnnulations(ctx, aujourdhui) {
  const aNotifier = ctx.depot.lire('Sorties')
    .filter((s) => s.statut === 'annulee' && estVrai(s.a_notifier) && !estVrai(s.annulation_notifiee) && s.date >= aujourdhui)
    .sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  if (!aNotifier.length) return;
  const ids = aNotifier.map((s) => s.id);
  // Clé stable pour un même lot : une étape échouée est reprise au tic suivant sans renvoyer l'autre.
  const cle = 'annulation:' + ctx.services.hacher(ids.join(',')).slice(0, 12);
  const { parametres, modeles } = reglagesEnvoi(ctx);
  const valeurs = { lien: parametres.url_appli, liste_annulations: listeAnnulations(aNotifier) };
  // WhatsApp : aux responsables des récurrences annulées (une sortie libre n'en a pas).
  const regles = ctx.depot.lire('Regles');
  const groupes = ctx.depot.lire('Rappels');
  const adresses = adressesDe(ctx, aNotifier.filter((s) => s.regle_id).flatMap((s) => responsablesWhatsApp(s.regle_id, regles, groupes)));
  const etat = envoyerEtapes(ctx, cle, etapesMessage(ctx, remplirModele(modeles.annulation_mail_objet, valeurs),
    remplirModele(modeles.annulation_mail_corps, valeurs), remplirModele(modeles.annulation_whatsapp, valeurs), { mail: true, whatsapp: adresses }));
  if (etat.etape_mail === 'ok' && (!adresses.length || etat.etape_whatsapp === 'ok')) {
    ctx.depot.modifier('Sorties', (s) => ids.includes(s.id), { annulation_notifiee: true });
  }
}

function dateMoinsMois(date, mois) {
  const [a, m, j] = date.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 - mois, j));
  return d.toISOString().slice(0, 10);
}

export function purger(ctx, aujourdhui) {
  const { parametres } = reglagesEnvoi(ctx);
  const limite = dateMoinsMois(aujourdhui, Number(parametres.conservation_mois) || 12);
  const limiteJetons = dateMoinsMois(aujourdhui, 12);
  const aSupprimer = ctx.depot.lire('Sorties').filter((s) => s.date < limite);
  const anciennes = new Set(aSupprimer.map((s) => s.id));
  if (anciennes.size) {
    archiverSorties(ctx, aSupprimer);
    ctx.depot.supprimer('Sorties', (s) => anciennes.has(s.id));
    ctx.depot.supprimer('Inscriptions', (i) => anciennes.has(i.sortie_id));
    ctx.depot.supprimer('Discussions', (m) => anciennes.has(m.sortie_id));
    for (const t of ctx.depot.lire('Traces').filter((x) => anciennes.has(x.sortie_id))) {
      if (!String(t.drive_id).startsWith('demo:')) ctx.services.fichiers.supprimer(t.drive_id);
    }
    ctx.depot.supprimer('Traces', (t) => anciennes.has(t.sortie_id));
  }
  anonymiserRemorque(ctx, limite);
  purgerFrequentation(ctx, dateMoinsMois(aujourdhui, 13)); // 13 mois : de quoi afficher une année complète
  ctx.depot.supprimer('Envois', (e) => String(e.horodatage).slice(0, 10) < limite);
  ctx.depot.supprimer('Jetons', (j) => String(j.derniere_utilisation).slice(0, 10) < limiteJetons);

  const actifs = new Set(ctx.adherents.lire().filter((a) => estVrai(a.actif)).map((a) => a.telephone));
  const connus = new Set(ctx.depot.lire('Personnes').map((p) => p.telephone).filter(Boolean));
  const departs = [...connus].filter((tel) => !actifs.has(tel));
  // Garde-fou : une liste d'adhérents vide ou amputée d'un coup (en-tête renommé, mauvais onglet…) ne doit rien effacer.
  if (!actifs.size || departs.length > Math.max(3, connus.size * 0.2)) {
    ctx.journal('purge', `Purge des départs suspendue : ${departs.length} numéros absents sur ${connus.size}. Vérifiez le fichier Adhérents.`);
    alerterPurgeSuspendue(ctx, departs.length, connus.size);
    return;
  }
  const partis = (tel) => tel && !actifs.has(tel);
  ctx.depot.supprimer('Jetons', (j) => partis(j.telephone));
  ctx.depot.supprimer('Personnes', (p) => partis(p.telephone));
  ctx.depot.modifier('Inscriptions', (i) => partis(i.telephone), { telephone: '' });
  ctx.depot.modifier('Discussions', (m) => partis(m.telephone), { telephone: '' });
  ctx.depot.modifier('Traces', (t) => partis(t.ajoute_par_tel), { ajoute_par_tel: '' });
  ctx.depot.modifier('Sorties', (s) => partis(s.createur_tel), { createur_tel: '' });
}

function alerterPurgeSuspendue(ctx, nbDeparts, nbConnus) {
  const { parametres } = reglagesEnvoi(ctx);
  if (!parametres.email_alertes) return;
  try {
    ctx.services.mail(parametres.email_alertes, 'Sorties VTT : purge suspendue',
      `${nbDeparts} numéros sur ${nbConnus} n'apparaissent plus comme adhérents actifs. Par précaution, rien n'a été effacé.\nVérifiez le fichier Adhérents (onglet, en-têtes nom / telephone / actif).`);
  } catch (e) {
    ctx.journal('alerte', String(e));
  }
}

function purgeDue(ctx, maintenant, aujourdhui) {
  if (heureLocale(maintenant) < '03:00') return;
  const cle = 'purge:' + aujourdhui;
  if (ctx.depot.lire('Envois').some((e) => e.cle === cle)) return;
  purger(ctx, aujourdhui);
  ctx.depot.ajouter('Envois', [{ cle, etape_mail: 'sans objet', etape_whatsapp: 'sans objet', tentatives: '0', derniere_erreur: '', horodatage: horodatage(ctx) }]);
}

export function ticNoyau(ctx) {
  const maintenant = ctx.services.maintenant();
  const aujourdhui = aujourdhuiLocal(maintenant);
  completerRecurrences(ctx, fenetre(aujourdhui));
  notifierAnnulations(ctx, aujourdhui);
  migrerRappels(ctx, PARAMETRES_DEFAUT);
  rappelsDuTic(ctx, maintenant);
  rappelsCADuTic(ctx, maintenant);
  purgeDue(ctx, maintenant, aujourdhui);
}
