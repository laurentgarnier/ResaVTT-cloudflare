// Point d'entrée de l'appli : session, routeur par hash, en-tête, rafraîchissement.
import { CONFIG } from '../config.js';
import { appeler, lireJeton, enregistrerJeton, effacerJeton } from './api.js';
import { echapper } from './logique/html.js';
import { renderConnexion, brancherConnexion } from './ui/connexion.js';
import { renderJour } from './ui/calendrier.js';
import { renderAgenda } from './ui/calendrier-variantes.js';
import { messagePartageSortie, messageAnnulationSortie } from './logique/partage.js';
import { lienWhatsApp } from './logique/modeles.js';
import { surveillerMisesAJour } from './maj-appli.js';
import { lireAffichage, enregistrerAffichage, renderSelecteurAffichage, choixAffichage, THEMES } from './ui/affichage.js';
import { renderMenuBas, renderProfil, renderBlocAffichage } from './ui/profil.js';
import { ICONE_REMORQUE_PETITE, ICONE_DATES_PETITE, ICONE_CA_PETITE } from './logique/icones.js';
import { renderSortie, brancherSortie, arreterDiscussion } from './ui/sortie.js';
import { chargerMeteo, meteoParDate, heuresDuJour } from './ui/meteo-vue.js';
import { valeursParDefaut, sortiesMemeCreneau, renderFormulaire, brancherFormulaire, renderPersonnes, brancherPersonnes } from './ui/formulaire.js';
import { creneau as creneauDe } from './logique/dates.js';
import { renderAdmin, renderCode, brancherAdmin, brancherCode } from './ui/admin.js';
import { brancherAdherents } from './ui/adherents.js';
import { renderRemorque, brancherRemorque } from './ui/remorque.js';
import { renderDates, brancherDates, brancherAdminDates } from './ui/evenements.js';
import { renderCA, brancherAdminCA } from './ui/ca.js';
import { brancherFrequentation, periodeFrequentation } from './ui/frequentation.js';
import { pageDuHash } from './logique/frequentation.js';
import { renderEncartInstallation, plateformeDepuis } from './ui/installation.js';
import { reaffichageAutomatiquePermis, destinationApresConnexion, doitRelireCalendrier, calendrierAChange, INTERVALLE_CALENDRIER_MS, destinationLienCourt, vueDuCalendrier } from './ui/navigation.js';
import { creerAttente } from './ui/attente.js';
import { enregistrerCalendrier, lireCalendrierEnCache, oublierCalendrier } from './cache-calendrier.js';
import { aujourdhuiLocal } from './logique/dates.js';
import { libelleVersion } from './version.js';
import { nomAppliAffiche, logoAppli, CLE_NOM_APPLI } from './ui/nom-appli.js';

const etat = { cal: null, calRecuA: 0 };

// Affichage à l'essai : mise en page du calendrier et thème, propres à l'appareil.
const stockageLocal = (() => {
  try { return window.localStorage; } catch (e) { return { getItem: () => null, setItem: () => {} }; }
})();
let affichage = lireAffichage(stockageLocal);
// Barre de menu fixe en bas et page Profil : selon config.js (front Cloudflare). Pour l'essayer ailleurs :
// localStorage['sorties-vtt-menu-bas'] = '1'.
const menuBas = CONFIG.menuBas === true || stockageLocal.getItem('sorties-vtt-menu-bas') === '1';

function appliquerTheme() {
  document.documentElement.dataset.theme = affichage.theme;
  document.documentElement.dataset.espacement = affichage.espacement;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = THEMES.find((t) => t.id === affichage.theme).couleur;
}
appliquerTheme();
document.getElementById('version-appli').textContent = libelleVersion();

// Nom de l'association : onglet du navigateur, bandeau, appli installée (iPhone : balise apple-mobile-web-app-title ;
// Android : manifeste servi par le service worker avec ce nom, rangé dans le cache sorties-vtt-reglages).
let nomAppli = nomAppliAffiche(null, stockageLocal.getItem(CLE_NOM_APPLI));
function appliquerNomAppli(nom) {
  document.title = nom;
  const meta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (meta) meta.content = nom;
  if (nom === nomAppli && stockageLocal.getItem(CLE_NOM_APPLI) === nom) return;
  nomAppli = nom;
  try { stockageLocal.setItem(CLE_NOM_APPLI, nom); } catch (e) { /* stockage indisponible */ }
  if (typeof caches !== 'undefined') caches.open('sorties-vtt-reglages').then((c) => c.put('nom-appli', new Response(nom))).catch(() => {});
}
appliquerNomAppli(nomAppli);

function changerAffichage(choix) {
  affichage = { ...affichage, ...choix };
  enregistrerAffichage(stockageLocal, affichage);
  appliquerTheme();
}

function basculerSelecteur(ouvrir) {
  const existant = document.querySelector('.selecteur-affichage');
  if (existant) existant.remove();
  if (!ouvrir) return;
  document.getElementById('barre').insertAdjacentHTML('afterend', renderSelecteurAffichage(affichage));
  document.querySelector('.selecteur-affichage').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    const choix = choixAffichage(b);
    changerAffichage(choix);
    basculerSelecteur(true);
    if (b.dataset.disposition && etat.cal) router();
  });
}

document.addEventListener('click', (ev) => {
  if (ev.target.closest('#bouton-affichage')) basculerSelecteur(!document.querySelector('.selecteur-affichage'));
  else if (!ev.target.closest('.selecteur-affichage')) basculerSelecteur(false);
});
const attente = creerAttente();

// Ces écritures demandent le calendrier à jour dans leur réponse : pas de second aller-retour pour réafficher.
const ECRITURES = ['connexion', 'inscription', 'sortie_creer', 'sortie_modifier', 'sortie_horaire', 'sortie_annuler', 'trace_ajouter',
  'trace_supprimer', 'personnes_enregistrer', 'admin_code_verifier', 'admin_enregistrer', 'admin_ca_reglages',
  'remorque_demander', 'remorque_annuler', 'remorque_valider', 'remorque_refuser', 'remorque_bloquer', 'remorque_debloquer'];
// Appels de fond (rafraîchissement de la discussion) : pas d'indicateur d'attente.
const SILENCIEUSES = ['discussion_lire'];
// Période de la fréquentation (Admin Statistiques), gardée d'un affichage à l'autre.
let periodeFreq = null;
// Dernière page signalée pour la fréquentation : un réaffichage dans les 10 s n'est pas recompté.
let derniereVue = { page: null, a: 0 };

// Fréquentation : signale la page ouverte, en silence (ni attente, ni écran de connexion, erreurs ignorées).
function signalerPage(hash) {
  const page = pageDuHash(hash);
  const t = Date.now();
  if (!page || (page === derniereVue.page && t - derniereVue.a < 10000)) return;
  derniereVue = { page, a: t };
  appeler('page_vue', { page }).catch(() => {});
}
const FRAICHEUR = 2000; // ms : un calendrier reçu depuis moins longtemps n'est pas redemandé
const vue = () => document.getElementById('vue');

const modeNavigateur = () => !window.matchMedia('(display-mode: standalone)').matches && !navigator.standalone;

export function toast(texte) {
  const t = document.getElementById('toast');
  t.textContent = texte;
  t.classList.add('visible');
  clearTimeout(toast.minuteur);
  toast.minuteur = setTimeout(() => t.classList.remove('visible'), 3500);
}

function aller(hash) {
  if (location.hash === hash) router();
  else location.hash = hash;
}

const actions = {
  etat,
  toast,
  aller,
  appeler: (action, params = {}) => appeler(action, ECRITURES.includes(action) ? { ...params, avec_calendrier: true } : params, {
    surDeconnexion: () => afficherConnexion('Votre session a expiré, reconnectez-vous.'),
    surCalendrier: recevoirCalendrier,
    ...(SILENCIEUSES.includes(action) ? {} : { surDebut: attente.debut, surFin: attente.fin }),
  }),
  rafraichir: async () => {
    if (Date.now() - etat.calRecuA > FRAICHEUR) await chargerCalendrier();
    router();
  },
  // La réponse de connexion apporte déjà le calendrier : il n'est redemandé que s'il manque.
  connecte: async (jeton) => {
    enregistrerJeton(jeton);
    if (etat.cal && Date.now() - etat.calRecuA <= FRAICHEUR) enregistrerCalendrier(etat.cal, jeton);
    else await chargerCalendrier();
    aller(destinationApresConnexion(location.hash));
  },
  afficherConnexion,
};

// Bouton « Remorque » si la page est ouverte ; pour un gestionnaire, pastille du nombre de demandes en attente.
function boutonRemorque(r) {
  if (!r || !r.active) return '';
  const pastille = r.attente ? `<span class="pastille-attente" aria-label="${r.attente} demande${r.attente > 1 ? 's' : ''} en attente">${r.attente}</span>` : '';
  return `<a class="chip chip-remorque" href="#/remorque">${ICONE_REMORQUE_PETITE}<span class="optionnel"> Remorque</span>${pastille}</a>`;
}

function afficherMenuBas() {
  let nav = document.getElementById('menu-bas');
  if (!menuBas || !etat.cal) {
    if (nav) nav.remove();
    document.body.classList.remove('avec-menu-bas');
    return;
  }
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'menu-bas';
    nav.className = 'menu-bas';
    nav.setAttribute('aria-label', 'Menu');
    document.body.appendChild(nav);
  }
  document.body.classList.add('avec-menu-bas');
  nav.innerHTML = renderMenuBas(etat.cal, location.hash);
}

function afficherBarre() {
  const b = document.getElementById('barre');
  const cal = etat.cal;
  afficherMenuBas();
  if (menuBas && cal) {
    b.innerHTML = `<a class="logo" href="#/">${logoAppli(nomAppli)}</a><span class="sp"></span>`;
    return;
  }
  b.innerHTML = `<a class="logo" href="#/">${logoAppli(nomAppli)}</a><span class="sp"></span>
    <button type="button" class="chip" id="bouton-affichage" aria-label="Affichage">🎨<span class="optionnel"> Affichage</span></button>
    ${cal ? `<span class="chip optionnel">Connecté : ${echapper(cal.moi.nom)}</span>
      <a class="chip" href="#/personnes">👪 Personnes</a>
      ${cal.dates && cal.dates.active ? `<a class="chip chip-dates" href="#/dates">${ICONE_DATES_PETITE}<span class="optionnel"> Dates</span></a>` : ''}
      ${cal.ca && cal.ca.menu ? `<a class="chip chip-dates" href="#/ca">${ICONE_CA_PETITE}<span class="optionnel"> CA</span></a>` : ''}
      ${boutonRemorque(cal.remorque)}
      ${cal.est_admin ? '<a class="chip" href="#/admin">⚙ Admin</a>' : ''}
      <a class="chip optionnel" href="#/deconnexion">Déconnexion</a>` : ''}`;
}

function afficherConnexion(erreur = '') {
  etat.cal = null;
  oublierCalendrier();
  afficherBarre();
  vue().innerHTML = renderConnexion({ modeNavigateur: modeNavigateur(), indiceDemo: CONFIG.indiceDemo, erreur, nom: nomAppli });
  brancherConnexion(vue(), actions);
}

function recevoirCalendrier(cal) {
  etat.cal = cal;
  appliquerNomAppli(nomAppliAffiche(cal, nomAppli));
  etat.calRecuA = Date.now();
  enregistrerCalendrier(cal, lireJeton());
  afficherBarre();
}

async function chargerCalendrier() {
  recevoirCalendrier(await actions.appeler('calendrier'));
}

// À l'ouverture : le dernier calendrier connu s'affiche aussitôt, la version du serveur le remplace dès qu'elle arrive.
function partirDuCache() {
  const enCache = lireCalendrierEnCache(lireJeton(), aujourdhuiLocal(new Date()));
  if (!enCache) return false;
  etat.cal = enCache;
  afficherBarre();
  chargerCalendrier()
    .then(() => { if (reaffichageAutomatiquePermis(location.hash)) router(); })
    .catch(() => {});
  return true;
}


async function meteoCourante() {
  const p = etat.cal.parametres;
  const hourly = await chargerMeteo(p.commune_lat, p.commune_lon);
  return { parDate: meteoParDate(hourly, etat.cal.jours.filter((j) => !j.passe).map((j) => j.date)), hourly };
}

function premierJourUtile() {
  return etat.cal.aujourdhui;
}

// Agenda : un seul écran pour l'accueil et pour un jour donné, qu'on fait défiler jusqu'à ce jour.
function afficherVariante(racine, date, meteo) {
  const heuresDe = (d) => heuresDuJour(meteo.hourly, d);
  racine.innerHTML = renderAgenda(etat.cal, meteo.parDate, heuresDe);
  const cible = racine.querySelector(`#jour-${date}`);
  if (!cible) return;
  if (date !== etat.cal.aujourdhui) {
    cible.scrollIntoView({ block: 'start' });
  }
}

// Logo (#/) et retour depuis une sortie ou un formulaire (#/jour/<date>) : même présentation ; date = jour à montrer.
async function afficherCalendrier(racine, date = null) {
  const meteo = await meteoCourante();
  const v = vueDuCalendrier({ disposition: affichage.disposition, date });
  if (v.vue === 'variante') afficherVariante(racine, date || etat.cal.aujourdhui, meteo);
  else afficherJour(racine, date || premierJourUtile(), meteo);
  afficherEncartInstallation(racine);
  // L'encart d'installation, ajouté en tête, a décalé la page : on revient sur le jour visé.
  if (date && date !== etat.cal.aujourdhui && v.vue !== 'jour') {
    const cible = racine.querySelector(`#jour-${date}, [data-date="${date}"]`);
    if (cible) cible.scrollIntoView({ block: 'start' });
  }
}

// Installation : l'invite Android est conservée pour un bouton « Installer l'appli ».
let inviteInstallation = null;
window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); inviteInstallation = ev; });

function afficherEncartInstallation(racine) {
  let masque = false;
  try { masque = localStorage.getItem('sorties-vtt-installation-plus-tard') === '1'; } catch (e) { /* sans stockage */ }
  if (masque) return;
  const html = renderEncartInstallation({ plateforme: plateformeDepuis(navigator.userAgent), installee: !modeNavigateur(), invitePossible: !!inviteInstallation });
  if (!html) return;
  racine.insertAdjacentHTML('afterbegin', html);
  racine.querySelector('.installer').addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.action === 'installer' && inviteInstallation) {
      inviteInstallation.prompt();
      await inviteInstallation.userChoice;
      inviteInstallation = null;
    }
    try { localStorage.setItem('sorties-vtt-installation-plus-tard', '1'); } catch (e) { /* sans stockage */ }
    b.closest('.installer').remove();
  });
}

function afficherJour(racine, date, meteo) {
  racine.innerHTML = renderJour(etat.cal, date, meteo.parDate, heuresDuJour(meteo.hourly, date));
  const onglet = racine.querySelector('.onglet.on');
  if (onglet) onglet.scrollIntoView({ inline: 'center', block: 'nearest' });
}

async function afficherSortie(racine, id) {
  const sortie = etat.cal.jours.flatMap((j) => j.sorties).find((s) => s.id === id);
  if (!sortie) {
    racine.innerHTML = '<p class="mut">Cette sortie n\'existe plus.</p><a class="btn o" href="#/">Retour au calendrier</a>';
    return;
  }
  // Message de partage : tout de suite sans météo, complété dès que la prévision (souvent déjà en cache) est là.
  const urlAppli = location.href.split('#')[0];
  const nouvelle = etat.sortieCreee === id;
  etat.sortieCreee = null;
  const modele = etat.cal.modele_partage;
  const annulationRecente = etat.sortieAnnulee === id;
  etat.sortieAnnulee = null;
  racine.innerHTML = renderSortie(sortie, [], etat.cal.personnes, {
    partage: { texte: messagePartageSortie(sortie, null, urlAppli, modele) }, nouvelle,
    partageAnnulation: { texte: messageAnnulationSortie(sortie, urlAppli, etat.cal.modele_annulation) }, annulationRecente,
  });
  brancherSortie(racine, actions, sortie);
  window.scrollTo(0, 0);
  const bouton = sortie.statut === 'annulee' ? null : racine.querySelector('a.partage-petit, .encart.partage a.btn.whatsapp');
  if (bouton) {
    meteoCourante().then((m) => {
      const plage = m.parDate && m.parDate[sortie.date] ? m.parDate[sortie.date][creneauDe(sortie.heure)] : null;
      if (plage) bouton.href = lienWhatsApp(messagePartageSortie(sortie, plage, urlAppli, modele));
    }).catch(() => {});
  }
}

function afficherCreation(racine, date) {
  const cal = etat.cal;
  const maintenant = new Date();
  const creneau = date === cal.aujourdhui && maintenant.getHours() >= 11 ? 'apres_midi' : 'matin';
  const valeurs = valeursParDefaut(date, creneau, cal.moi, cal.parametres);
  racine.innerHTML = renderFormulaire({ mode: 'creer', valeurs, personnes: cal.personnes, sortiesMemeCreneau: sortiesMemeCreneau(cal, date, creneau), creneau });
  brancherFormulaire(racine, actions, { mode: 'creer', sortie: { date }, cal });
}

function afficherModification(racine, id) {
  const sortie = etat.cal.jours.flatMap((j) => j.sorties).find((s) => s.id === id);
  if (!sortie || !sortie.peut_modifier) { location.hash = '#/'; return; }
  racine.innerHTML = renderFormulaire({ mode: 'modifier', valeurs: sortie, personnes: [], sortiesMemeCreneau: [], creneau: creneauDe(sortie.heure) });
  brancherFormulaire(racine, actions, { mode: 'modifier', sortie, cal: etat.cal });
}

function afficherProfil(racine) {
  racine.innerHTML = renderProfil(etat.cal, affichage, libelleVersion());
  brancherPersonnes(racine, actions);
  racine.addEventListener('click', (ev) => {
    const choix = choixAffichage(ev.target.closest('.profil-affichage button'));
    if (!choix) return;
    changerAffichage(choix);
    // Seuls les choix d'affichage sont redessinés : une saisie en cours dans les personnes est gardée.
    racine.querySelector('.profil-affichage').outerHTML = renderBlocAffichage(affichage);
  });
}

function afficherPersonnes(racine) {
  racine.innerHTML = renderPersonnes(etat.cal.personnes);
  brancherPersonnes(racine, actions);
}

async function afficherAdmin(racine, onglet, initiales = {}) {
  if (!etat.cal.est_admin) {
    toast('Réservé aux administrateurs.');
    location.hash = '#/';
    return;
  }
  if (!etat.cal.admin_verifie) {
    const ecranCode = (options) => { racine.innerHTML = renderCode(options); };
    ecranCode({ envoye: false });
    brancherCode(racine, actions, ecranCode);
    return;
  }
  if (onglet === 'adherents') {
    let options = { edition: null };
    const afficherListe = async () => {
      try {
        const d = await actions.appeler('adherents_lire');
        racine.innerHTML = renderAdmin(d, 'adherents', options);
      } catch (e) {
        racine.innerHTML = renderAdmin({ adherents: [] }, 'adherents', options).replace(/<div class="outils-adherents">[\s\S]*$/, `<p class="encart">${echapper(e.message)}</p></section>`);
      }
    };
    // Chaque réaffichage repart d'un élément neuf pour ne pas cumuler les écouteurs.
    const reconstruireListe = (o) => {
      options = { ...options, ...o };
      const neuf = racine.cloneNode(false);
      racine.replaceWith(neuf);
      racine = neuf;
      brancherAdherents(racine, actions, reconstruireListe);
      afficherListe().catch((e) => toast(e.message));
    };
    brancherAdherents(racine, actions, reconstruireListe);
    await afficherListe();
    return;
  }
  if (onglet === 'dates') {
    let options = { edition: null };
    // Chaque réaffichage repart d'un élément neuf pour ne pas cumuler les écouteurs.
    const afficherDatesAdmin = async () => {
      const d = await actions.appeler('admin_evenements_lire');
      const neuf = racine.cloneNode(false);
      racine.replaceWith(neuf);
      racine = neuf;
      racine.innerHTML = renderAdmin(d, 'dates', options);
      brancherAdminDates(racine, actions, d, (o) => { options = { ...options, ...o }; afficherDatesAdmin().catch((e) => toast(e.message)); });
    };
    await afficherDatesAdmin();
    return;
  }
  if (onglet === 'ca') {
    let options = { edition: null };
    // Chaque réaffichage repart d'un élément neuf pour ne pas cumuler les écouteurs.
    const afficherCAAdmin = async () => {
      const d = await actions.appeler('admin_ca_lire');
      const neuf = racine.cloneNode(false);
      racine.replaceWith(neuf);
      racine = neuf;
      racine.innerHTML = renderAdmin(d, 'ca', options);
      brancherAdminCA(racine, actions, d, (o) => { options = { ...options, ...o }; afficherCAAdmin().catch((e) => toast(e.message)); });
    };
    await afficherCAAdmin();
    return;
  }
  if (onglet === 'stats') {
    periodeFreq ||= { periode: '30', ...periodeFrequentation('30', etat.cal.aujourdhui) };
    const [stats, remorque, frequentation] = await Promise.all([
      actions.appeler('admin_stats', { annee: initiales.annee }),
      actions.appeler('remorque_stats', { annee: initiales.annee }).catch(() => null),
      actions.appeler('admin_frequentation', { du: periodeFreq.du, au: periodeFreq.au }).catch((e) => { toast(e.message); return null; }),
    ]);
    const montrer = remorque && ((etat.cal.remorque && etat.cal.remorque.active) || remorque.reservations || remorque.refusees || remorque.annulees);
    racine.innerHTML = renderAdmin({ ...stats, remorque: montrer ? remorque : null, frequentation }, 'stats', { periode: periodeFreq.periode });
    // Nouvelle période : l'onglet est réaffiché sur un élément neuf (écouteurs non cumulés), à la même position.
    brancherFrequentation(racine, etat.cal.aujourdhui, (p) => {
      periodeFreq = p;
      const y = window.scrollY;
      const neuf = racine.cloneNode(false);
      racine.replaceWith(neuf);
      afficherAdmin(neuf, 'stats', initiales).then(() => window.scrollTo(0, y)).catch((e) => toast(e.message));
    });
    return;
  }
  let options = initiales;
  const afficher = async () => {
    const d = await actions.appeler('admin_lire');
    racine.innerHTML = renderAdmin(d, onglet, options);
    if (options.regleEditee || options.rappelEdite) window.scrollTo(0, 0);
    brancherAdmin(racine, actions, d, (o) => { options = o; reconstruire(); });
  };
  // Chaque réaffichage repart d'un élément neuf pour ne pas cumuler les écouteurs.
  const reconstruire = () => {
    const neuf = racine.cloneNode(false);
    racine.replaceWith(neuf);
    racine = neuf;
    afficher().catch((e) => toast(e.message));
  };
  await afficher();
}

async function afficherDates(racine) {
  if (!etat.cal.dates || !etat.cal.dates.active) {
    racine.innerHTML = '<p class="mut">Les dates à retenir ne sont pas ouvertes.</p><a class="btn o" href="#/">Retour au calendrier</a>';
    return;
  }
  const d = await actions.appeler('evenements_lire');
  racine.innerHTML = renderDates(d);
  brancherDates(racine, d);
}

async function afficherCA(racine) {
  if (!etat.cal.ca || !etat.cal.ca.membre) {
    racine.innerHTML = '<p class="mut">Page réservée aux membres du CA.</p><a class="btn o" href="#/">Retour au calendrier</a>';
    return;
  }
  const d = await actions.appeler('ca_lire');
  racine.innerHTML = renderCA(d);
}

async function afficherRemorque(racine, mois) {
  if (!etat.cal.remorque || !etat.cal.remorque.active) {
    racine.innerHTML = '<p class="mut">La réservation de la remorque n’est pas ouverte.</p><a class="btn o" href="#/">Retour au calendrier</a>';
    return;
  }
  let options = { mois: mois || etat.cal.aujourdhui.slice(0, 7), choix: {}, code: {} };
  const afficher = async () => {
    const d = await actions.appeler('remorque_lire');
    racine.innerHTML = renderRemorque(d, options);
    brancherRemorque(racine, actions, d, options, (o) => { options = o; reconstruire(); });
  };
  // Chaque réaffichage repart d'un élément neuf pour ne pas cumuler les écouteurs.
  const reconstruire = () => {
    const y = window.scrollY;
    const neuf = racine.cloneNode(false);
    racine.replaceWith(neuf);
    racine = neuf;
    afficher().then(() => window.scrollTo(0, y)).catch((e) => toast(e.message));
  };
  await afficher();
}

const ROUTES = [
  { motif: /^#\/dates$/, afficher: (racine) => afficherDates(racine) },
  { motif: /^#\/ca$/, afficher: (racine) => afficherCA(racine) },
  { motif: /^#\/remorque(?:\/(\d{4}-\d{2}))?$/, afficher: (racine, m) => afficherRemorque(racine, m[1]) },
  { motif: /^#\/admin\/recurrences\/(.+)$/, afficher: (racine, m) => afficherAdmin(racine, 'recurrences', { regleEditee: decodeURIComponent(m[1]) }) },
  { motif: /^#\/admin\/rappels\/(.+)$/, afficher: (racine, m) => afficherAdmin(racine, 'rappels', { rappelEdite: decodeURIComponent(m[1]) }) },
  { motif: /^#\/admin\/stats(?:\/(\d{4}))?$/, afficher: (racine, m) => afficherAdmin(racine, 'stats', { annee: m[1] ? Number(m[1]) : undefined }) },
  { motif: /^#\/admin(?:\/(recurrences|fermetures|rappels|parametres|messages|remorque|adherents|dates|ca))?$/, afficher: (racine, m) => afficherAdmin(racine, m[1] || 'parametres') },
  { motif: /^#\/creer\/(\d{4}-\d{2}-\d{2})$/, afficher: (racine, m) => afficherCreation(racine, m[1]) },
  { motif: /^#\/modifier\/(.+)$/, afficher: (racine, m) => afficherModification(racine, decodeURIComponent(m[1])) },
  { motif: /^#\/personnes$/, afficher: (racine) => afficherPersonnes(racine) },
  { motif: /^#\/profil$/, afficher: (racine) => afficherProfil(racine) },
  { motif: /^#\/$/, afficher: (racine) => afficherCalendrier(racine) },
  { motif: /^#\/jour\/(\d{4}-\d{2}-\d{2})$/, afficher: (racine, m) => afficherCalendrier(racine, m[1]) },
  { motif: /^#\/sortie\/(.+)$/, afficher: (racine, m) => afficherSortie(racine, decodeURIComponent(m[1])) },
  // Lien court des messages : remplacé dans l'historique par l'adresse de la fiche.
  {
    motif: /^#\/s\/([0-9a-z]+)$/,
    afficher: (racine, m) => {
      const destination = destinationLienCourt(etat.cal, m[1]);
      if (destination) location.replace(destination);
      else racine.innerHTML = '<p class="mut">Cette sortie n\'est plus au calendrier.</p><a class="btn o" href="#/">Retour au calendrier</a>';
    },
  },
];

async function router() {
  attente.debut();
  try {
    return await routerSansAttente();
  } finally {
    attente.fin();
  }
}

async function routerSansAttente() {
  if (!lireJeton()) return afficherConnexion();
  const hash = location.hash || '#/';
  if (hash === '#/deconnexion') {
    try { await actions.appeler('deconnexion'); } catch (e) { /* jeton déjà invalide */ }
    effacerJeton();
    location.hash = '#/';
    return afficherConnexion();
  }
  try {
    if (!etat.cal && !partirDuCache()) await chargerCalendrier();
  } catch (e) {
    if (e.code !== 'non_connecte') vue().innerHTML = `<p class="erreur">${echapper(e.message)}</p><button class="btn o" onclick="location.reload()">Réessayer</button>`;
    return undefined;
  }
  arreterDiscussion();
  // Une vue reconstruite repart d'un élément neuf : les écouteurs de la vue précédente disparaissent avec lui.
  const ancienne = vue();
  const neuve = ancienne.cloneNode(false);
  ancienne.replaceWith(neuve);
  for (const r of ROUTES) {
    const m = hash.match(r.motif);
    if (m) {
      signalerPage(hash);
      return r.afficher(neuve, m);
    }
  }
  location.hash = '#/';
  return undefined;
}

// Calendrier à l'écran (toutes mises en page) : relu toutes les 30 s, sans indicateur d'attente, pour suivre les
// inscriptions et désinscriptions faites depuis d'autres appareils. Redessiné seulement s'il a changé, en gardant la
// position de défilement et les sections dépliées.
async function relireCalendrierALEcran() {
  const hash = location.hash;
  if (!etat.cal || !doitRelireCalendrier({ visible: document.visibilityState === 'visible', connecte: !!lireJeton(), hash, recuIlYa: Date.now() - etat.calRecuA })) return;
  const avant = etat.cal;
  recevoirCalendrier(await appeler('calendrier', {}, { surDeconnexion: () => afficherConnexion('Votre session a expiré, reconnectez-vous.') }));
  if (location.hash !== hash || !calendrierAChange(avant, etat.cal) || document.querySelector('.selecteur-affichage')) return;
  await reafficherSansBouger();
}

async function reafficherSansBouger() {
  const y = window.scrollY;
  const ouverts = [...vue().querySelectorAll('details')].map((d) => d.open);
  await routerSansAttente();
  vue().querySelectorAll('details').forEach((d, i) => { if (i < ouverts.length) d.open = ouverts[i]; });
  window.scrollTo(0, y);
}

setInterval(() => { relireCalendrierALEcran().catch(() => {}); }, INTERVALLE_CALENDRIER_MS);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !lireJeton() || !etat.cal) return;
  if (reaffichageAutomatiquePermis(location.hash)) actions.rafraichir().catch(() => {});
  else chargerCalendrier().catch(() => {});
});
window.addEventListener('hashchange', router);
window.addEventListener('hashchange', afficherMenuBas);
if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  surveillerMisesAJour(navigator, document, location);
}
router();

export { actions };
