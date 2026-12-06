// Détail d'une sortie, dans cet ordre : en-tête (nom, départs, distances), inscrits, inscription (gros bouton, ou
// bandeau « inscrit » une fois inscrit), discussion, traces GPX, puis les actions du créateur.
import { echapper, initiales, couleurAvatar } from '../logique/html.js';
import { lireFichiers } from './formulaire.js';
import { libelleJour } from '../logique/dates.js';
import { lienWhatsApp } from '../logique/modeles.js';
import { lirePoints } from '../logique/gpx.js';
import { badgeSortie } from './calendrier.js';
import { afficherCarte } from './carte.js';

const MESSAGES_VISIBLES = 2;
const INTERVALLE_DISCUSSION_MS = 30000;
let minuteurDiscussion = null;

// Un seul rafraîchissement de discussion à la fois, arrêté à chaque changement d'écran.
export function arreterDiscussion() {
  clearInterval(minuteurDiscussion);
  minuteurDiscussion = null;
}

function heureMessage(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
}

function renderMessage(m) {
  if (m.systeme) return `<div class="msg systeme">${echapper(m.texte)}</div>`;
  return `<div class="msg${m.a_moi ? ' moi' : ''}" data-id="${echapper(m.id)}">${m.a_moi ? `<button class="suppr" data-supprimer="${echapper(m.id)}" title="Supprimer">✕</button>` : ''}<div class="auteur">${echapper(m.auteur_nom)} · ${echapper(heureMessage(m.horodatage))}</div>${echapper(m.texte)}${m.trace_id ? `<div><button class="lien-plus" data-telecharger="${echapper(m.trace_id)}">⬇ Trace jointe</button></div>` : ''}</div>`;
}

export function renderDiscussion(messages, tousMessages) {
  const caches = tousMessages ? 0 : Math.max(0, messages.length - MESSAGES_VISIBLES);
  const visibles = messages.slice(caches);
  const lienPlus = caches === 1 ? 'Voir le message précédent' : `Voir les ${caches} messages précédents`;
  return `<div class="section">💬 Discussion <span>${messages.length} message${messages.length > 1 ? 's' : ''}</span></div>
    ${caches ? `<button class="lien-plus" data-action="tous-messages">${lienPlus}</button>` : ''}
    ${visibles.map(renderMessage).join('')}
    <form class="saisie" id="form-message">
      <input name="texte" maxlength="1000" placeholder="Écrire un message…" autocomplete="off" aria-label="Message">
      <button class="btn p" type="submit">➤</button>
    </form>`;
}

// Proposer une trace : tout inscrit (une de ses personnes), le créateur ou un administrateur, sauf sortie annulée.
function peutProposerTrace(sortie) {
  return sortie.statut !== 'annulee' && (sortie.peut_modifier || sortie.inscrits.some((i) => i.a_moi));
}

// Une trace par carte, en deux colonnes : à gauche le nom, qui l'a proposée et les distances ; à droite les boutons
// empilés (Voir, Télécharger, et Retirer pour son auteur, le créateur de la sortie ou un administrateur).
function auteurTrace(t) {
  if (t.a_moi) return 'Proposée par vous';
  return t.ajoute_par_nom ? `Proposée par ${echapper(t.ajoute_par_nom)}` : 'Trace de la récurrence';
}

function renderTraces(sortie) {
  const proposer = peutProposerTrace(sortie);
  if (!sortie.traces.length && !proposer) return '';
  const chiffres = (t) => [t.km && `${echapper(t.km)} km`, t.dplus && `${echapper(t.dplus)} m D+`].filter(Boolean).join(' · ');
  return `<div class="section">🗺 Traces GPX${sortie.traces.length ? ` <span>${sortie.traces.length}</span>` : ''}</div>${sortie.traces.map((t) => `
    <div class="trace" data-trace="${echapper(t.id)}"><div class="trace-infos"><div class="trace-nom">${echapper(t.nom_fichier)}</div><div class="meta">${auteurTrace(t)}</div>${chiffres(t) ? `<div class="trace-chiffres">${chiffres(t)}</div>` : ''}</div><div class="trace-boutons"><button data-carte="${echapper(t.id)}">▸ Voir</button><button data-telecharger="${echapper(t.id)}">⬇ Télécharger</button>${sortie.peut_modifier || t.a_moi ? `<button class="retirer" data-supprimer-trace="${echapper(t.id)}">✕ Retirer</button>` : ''}</div><div class="carte-trace" hidden></div></div>`).join('')}${proposer ? `
    <label class="btn o proposer-trace">🗺 Proposer une trace<input type="file" accept=".gpx,application/gpx+xml" multiple hidden data-proposer-trace></label>
    <p class="avertissement">⚠ Évitez les traces qui partent de votre domicile.</p>` : ''}`;
}

// Départs (sortie récurrente à plusieurs points de départ) : départ de mes inscrits, sinon le premier.
const departsSortie = (sortie) => sortie.departs || [{ id: 'd1', heure: sortie.heure, point_rdv: sortie.point_rdv }];
const monDepart = (sortie) => (sortie.inscrits.find((i) => i.a_moi) || {}).depart_id || 'd1';

const libelleDepart = (d) => `${echapper(d.heure)} — ${echapper(d.point_rdv)}`;

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// Texte du gros bouton. seul : compte d'une seule personne ; deja : quelqu'un du compte est déjà inscrit (modification).
export function libelleBoutonInscription({ n, deja, seul }) {
  if (deja) return n ? `Enregistrer : ${pluriel(n, 'personne')}` : 'Me désinscrire';
  return seul ? "Je m'inscris" : `Je m'inscris : ${pluriel(n, 'personne')}`;
}

// Bandeau une fois inscrit : qui (« Vous » pour un compte d'une personne, sinon les prénoms) et, s'il y a plusieurs
// départs, d'où.
function bandeauInscrit(sortie, personnes, inscrites) {
  const noms = personnes.filter((p) => inscrites.has(p.id)).map((p) => echapper(p.nom_affiche));
  let phrase;
  if (personnes.length === 1) phrase = 'Vous êtes inscrit';
  else if (noms.length === 1) phrase = `${noms[0]} est inscrit`;
  else phrase = `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]} sont inscrits`;
  const departs = departsSortie(sortie);
  const depart = departs.length > 1 ? departs.find((d) => d.id === monDepart(sortie)) || departs[0] : null;
  return `<div class="inscrit-ok"><b>✓ ${phrase}</b>${depart ? `<span>Départ ${libelleDepart(depart)}</span>` : ''}</div>`;
}

// modifier : rouvrir le choix (départ, personnes) alors que quelqu'un du compte est déjà inscrit.
export function renderInscription(sortie, personnes, { modifier = false } = {}) {
  if (sortie.statut === 'annulee') return '';
  if (!sortie.inscriptions_ouvertes) return '<p class="mut">Inscriptions closes : l\'heure du rendez-vous est passée.</p>';
  const inscrites = new Set(sortie.inscrits.filter((i) => i.a_moi).map((i) => i.personne_id));
  const departs = departsSortie(sortie);
  const seul = personnes.length <= 1;
  if (inscrites.size && !modifier) {
    const bouton = seul && departs.length < 2
      ? `<form id="form-inscription" data-inscrit="1"><input type="hidden" name="personne" value="${echapper(personnes[0] ? personnes[0].id : '')}"><button class="btn o bouton-discret" type="submit" name="choix" value="desinscrire">Me désinscrire</button></form>`
      : '<button type="button" class="btn o bouton-discret" data-action="modifier-inscription">Modifier mon inscription</button>';
    return `<div class="inscrit-ligne">${bandeauInscrit(sortie, personnes, inscrites)}${bouton}</div>`;
  }
  const deuxQuestions = departs.length > 1 && !seul;
  const titre = (n, texte) => `<div class="question">${deuxQuestions ? `${n}. ` : ''}${texte}</div>`;
  const actuel = monDepart(sortie);
  const choixDepart = departs.length > 1
    ? `${titre(1, "D'où partez-vous ?")}${departs.map((d) => `<label class="grande-case"><input type="radio" name="depart" value="${echapper(d.id)}"${d.id === actuel ? ' checked' : ''}> ${libelleDepart(d)}</label>`).join('')}`
    : '';
  // Personne encore inscrite : le titulaire (première personne du compte) est proposé coché.
  const coche = (p, i) => (inscrites.size ? inscrites.has(p.id) : i === 0);
  const choixPersonnes = seul
    ? `<input type="hidden" name="personne" value="${echapper(personnes[0] ? personnes[0].id : '')}">`
    : `${titre(2, 'Qui vient ?')}${personnes.map((p, i) => `<label class="grande-case"><input type="checkbox" name="personne" value="${echapper(p.id)}"${coche(p, i) ? ' checked' : ''}> ${echapper(p.nom_affiche)}</label>`).join('')}`;
  const deja = inscrites.size > 0;
  let boutons;
  if (seul && deja) {
    boutons = `<button class="btn p gros-bouton" type="submit" name="choix" value="changer">Changer de départ</button>
    <button class="btn o bouton-discret" type="submit" name="choix" value="desinscrire">Me désinscrire</button>`;
  } else {
    const n = seul ? 1 : personnes.filter(coche).length;
    boutons = `<button class="btn p gros-bouton" type="submit" data-seul="${seul ? 1 : 0}" data-deja="${deja ? 1 : 0}">${libelleBoutonInscription({ n, deja, seul })}</button>`;
  }
  return `<form id="form-inscription" data-inscrit="${deja ? '1' : '0'}">
    ${choixDepart}
    ${choixPersonnes}
    ${boutons}
    ${modifier ? '<button type="button" class="lien-plus" data-action="fermer-modification">Ne rien changer</button>' : ''}
  </form>`;
}

// Ce qui change quand les inscrits d'une fiche ouverte sont relus : la liste, et mes propres inscriptions (dont dépend
// le formulaire : pour un compte d'une seule personne, son bouton inscrit ou désinscrit selon cette liste).
export function changementInscrits(avant, apres) {
  const cle = (liste) => JSON.stringify(liste);
  const miennes = (liste) => liste.filter((i) => i.a_moi).map((i) => `${i.personne_id}@${i.depart_id || 'd1'}`).sort().join(',');
  return { liste: cle(avant) !== cle(apres), miennes: miennes(avant) !== miennes(apres) };
}

const noms = (liste) => `<div class="noms">${liste.map((i) => `<div class="nm${i.a_moi ? ' moi' : ''}"><span class="av" style="background:${couleurAvatar(i.nom_affiche)}">${echapper(initiales(i.nom_affiche))}</span><span class="n">${echapper(i.nom_affiche)}</span></div>`).join('')}</div>`;

export function renderInscrits(sortie) {
  const n = sortie.inscrits.length;
  const tete = `<div class="section">Inscrits <span>${n} · ordre alphabétique</span></div>`;
  const departs = departsSortie(sortie);
  if (departs.length < 2) return tete + noms(sortie.inscrits);
  return `${tete}<div class="inscrits-departs">${departs.map((d) => {
    const liste = sortie.inscrits.filter((i) => (i.depart_id || 'd1') === d.id);
    return `<div class="inscrits-depart"><div class="sous-section">${libelleDepart(d)} · ${liste.length}</div>${noms(liste)}</div>`;
  }).join('')}</div>`;
}

// Sortie libre, pour qui peut la modifier (son créateur, ou un admin) : la faire connaître sur WhatsApp, par un petit
// bouton sur sa ligne sous le badge « Proposée par … ». nouvelle : juste après la création, l'encart invite à prévenir le club.
function renderPartage(sortie, partage, nouvelle) {
  if (!partage || sortie.type !== 'libre' || !sortie.peut_modifier || sortie.statut === 'annulee') return '';
  const bouton = `<a class="btn whatsapp" href="${echapper(lienWhatsApp(partage.texte))}" target="_blank" rel="noopener">📲 Partager sur WhatsApp</a>`;
  return nouvelle
    ? `<div class="encart partage"><b>Prévenir le club</b><br>Le message est prêt, avec la météo et le lien d'inscription : choisissez le groupe du club dans WhatsApp, puis Envoyer.${bouton}</div>`
    : `<div class="ligne-partage"><a class="partage-petit" href="${echapper(lienWhatsApp(partage.texte))}" target="_blank" rel="noopener">📲 Partager sur WhatsApp</a></div>`;
}

// Sa propre sortie libre, une fois annulée : prévenir le club sur WhatsApp. Pas pour l'admin qui annule la sortie
// d'un autre : le club est alors prévenu automatiquement par mail et WhatsApp.
function renderPartageAnnulation(sortie, partageAnnulation, recente) {
  if (!partageAnnulation || sortie.type !== 'libre' || !sortie.mienne || sortie.statut !== 'annulee') return '';
  const bouton = `<a class="btn whatsapp" href="${echapper(lienWhatsApp(partageAnnulation.texte))}" target="_blank" rel="noopener">📲 Prévenir de l'annulation sur WhatsApp</a>`;
  return recente
    ? `<div class="encart partage"><b>Prévenir le club de l'annulation</b><br>Le message est prêt : choisissez le groupe du club dans WhatsApp, puis Envoyer.${bouton}</div>`
    : `<div class="partage">${bouton}</div>`;
}

const ICONE_HORLOGE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICONE_PARCOURS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M12 19h4.5a3.5 3.5 0 0 0 0-7h-8a3.5 3.5 0 0 1 0-7H12"/></svg>';
const ligneInfo = (icone, contenu) => `<div class="ligne-info"><span class="ico" aria-hidden="true">${icone}</span>${contenu}</div>`;

// Un départ par ligne : icône d'horloge, heure en gras, tiret, lieu ; l'heure se change depuis la fiche (✎).
function lignesDeparts(sortie, annulee) {
  const departs = departsSortie(sortie);
  const peutChanger = sortie.peut_changer_horaire && !annulee;
  return departs.map((d) => {
    let modifier = '';
    if (peutChanger) {
      modifier = departs.length < 2
        ? ` <button class="lien-plus" data-action="horaire" data-depart="${echapper(d.id)}">✎ changer l'heure</button>`
        : ` <button class="lien-plus" data-action="horaire" data-depart="${echapper(d.id)}" title="Changer l'heure">✎</button>`;
    }
    return ligneInfo(ICONE_HORLOGE, `<b>${echapper(d.heure)}</b> — ${echapper(d.point_rdv)}${modifier}`);
  }).join('');
}

export function renderSortie(sortie, messages, personnes, { tousMessages = false, partage = null, nouvelle = false, partageAnnulation = null, annulationRecente = false } = {}) {
  const annulee = sortie.statut === 'annulee';
  const distances = [sortie.km && `${echapper(sortie.km)} km`, sortie.dplus && `${echapper(sortie.dplus)} m D+`].filter(Boolean).join(' · ');
  return `<article class="detail">
    <a class="retour" href="#/jour/${sortie.date}">‹ ${echapper(libelleJour(sortie.date))}</a>
    <div class="srow"><h1>${echapper(sortie.titre)}${sortie.lieu ? ` · ${echapper(sortie.lieu)}` : ''}</h1>${badgeSortie(sortie)}</div>
    ${nouvelle ? '' : renderPartage(sortie, partage, false)}
    ${lignesDeparts(sortie, annulee)}
    ${sortie.modifie_par && sortie.type === 'recurrente' ? `<div class="meta modifie">Heure modifiée par ${echapper(sortie.modifie_par)}</div>` : ''}
    ${distances ? ligneInfo(ICONE_PARCOURS, distances) : ''}
    ${sortie.description ? `<p class="meta" style="white-space:pre-wrap">${echapper(sortie.description)}</p>` : ''}
    ${nouvelle ? renderPartage(sortie, partage, true) : ''}
    ${renderPartageAnnulation(sortie, partageAnnulation, annulationRecente)}
    ${annulee ? `<p class="encart">Sortie annulée. Motif : ${echapper(sortie.motif_annulation || 'non précisé')}</p>` : ''}
    <div id="inscrits">${renderInscrits(sortie)}</div>
    <div id="zone-inscription">${renderInscription(sortie, personnes)}</div>
    <div class="discussion" id="discussion">${renderDiscussion(messages, tousMessages)}</div>
    ${renderTraces(sortie)}
    ${(sortie.peut_modifier || sortie.peut_annuler) && !annulee ? `<div class="actions">${sortie.peut_modifier ? `<a class="btn o" href="#/modifier/${encodeURIComponent(sortie.id)}">✎ Modifier</a>` : ''}<button class="btn d" data-action="annuler">Annuler la sortie</button></div>` : ''}
  </article>`;
}

function telecharger(nom, contenu) {
  const url = URL.createObjectURL(new Blob([contenu], { type: 'application/gpx+xml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Appels à envoyer pour passer des inscriptions actuelles (deja : personne → départ) aux personnes voulues, toutes
// au départ choisi : ajout et changement de départ en un appel, puis retrait des personnes décochées.
export function planInscription({ deja, voulues, depart }) {
  const appels = [];
  if (voulues.some((p) => !deja.has(p) || deja.get(p) !== depart)) appels.push({ personne_ids: voulues, inscrit: true, depart_id: depart });
  const retirer = [...deja.keys()].filter((p) => !voulues.includes(p));
  if (retirer.length) appels.push({ personne_ids: retirer, inscrit: false });
  return appels;
}

export function brancherSortie(racine, actions, sortie) {
  let messages = [];
  let tousMessages = false;
  const id = sortie.id;
  const zoneDiscussion = () => racine.querySelector('#discussion');

  const afficherDiscussion = () => {
    zoneDiscussion().innerHTML = renderDiscussion(messages, tousMessages);
    brancherSaisie();
  };
  // Inscrits relus avec la discussion : la liste suit les inscriptions faites depuis d'autres appareils.
  const mettreAJourInscrits = (inscrits) => {
    if (!Array.isArray(inscrits)) return;
    const change = changementInscrits(sortie.inscrits, inscrits);
    if (!change.liste) return;
    sortie.inscrits = inscrits; // la sortie est celle du calendrier en mémoire : il en profite aussi
    const zone = racine.querySelector('#inscrits');
    if (zone) zone.innerHTML = renderInscrits(sortie);
    const zoneForm = racine.querySelector('#zone-inscription');
    if (change.miennes && zoneForm) zoneForm.innerHTML = renderInscription(sortie, actions.etat.cal ? actions.etat.cal.personnes : []);
  };
  const chargerMessages = async () => {
    const depuis = messages.length ? messages[messages.length - 1].horodatage : '';
    const r = await actions.appeler('discussion_lire', { sortie_id: id, depuis, avec_inscrits: true });
    const nouveaux = Array.isArray(r) ? r : r.messages;
    mettreAJourInscrits(Array.isArray(r) ? null : r.inscrits);
    if (nouveaux.length || !messages.length) {
      messages = messages.concat(nouveaux);
      afficherDiscussion();
    }
  };
  const brancherSaisie = () => {
    const form = racine.querySelector('#form-message');
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const texte = form.texte.value.trim();
      if (!texte) return;
      try {
        await actions.appeler('discussion_ecrire', { sortie_id: id, texte });
        form.texte.value = '';
        await chargerMessages();
      } catch (e) { actions.toast(e.message); }
    });
  };

  racine.addEventListener('click', async (ev) => {
    const cible = ev.target.closest('button');
    if (!cible) return;
    try {
      if (cible.dataset.action === 'tous-messages') { tousMessages = true; afficherDiscussion(); }
      if (cible.dataset.action === 'modifier-inscription' || cible.dataset.action === 'fermer-modification') {
        const zone = racine.querySelector('#zone-inscription');
        zone.innerHTML = renderInscription(sortie, actions.etat.cal ? actions.etat.cal.personnes : [], { modifier: cible.dataset.action === 'modifier-inscription' });
        zone.scrollIntoView({ block: 'nearest' });
      }
      if (cible.dataset.action === 'horaire') {
        const depart = departsSortie(sortie).find((d) => d.id === (cible.dataset.depart || 'd1')) || departsSortie(sortie)[0];
        const heure = prompt(`Nouvelle heure de rendez-vous${departsSortie(sortie).length > 1 ? ` (${depart.point_rdv})` : ''} (HH:MM) :`, depart.heure);
        if (heure) { await actions.appeler('sortie_horaire', { sortie_id: id, depart_id: depart.id, heure: heure.trim() }); actions.toast('Horaire modifié.'); await actions.rafraichir(); }
      }
      if (cible.dataset.action === 'annuler') {
        const motif = prompt('Motif de l\'annulation (affiché aux adhérents) :');
        if (motif !== null) {
          await actions.appeler('sortie_annuler', { sortie_id: id, motif });
          actions.toast('Sortie annulée.');
          actions.etat.sortieAnnulee = id; // la fiche propose alors de prévenir le club sur WhatsApp
          await actions.rafraichir();
        }
      }
      if (cible.dataset.supprimer) {
        await actions.appeler('discussion_supprimer', { message_id: cible.dataset.supprimer });
        messages = messages.filter((m) => m.id !== cible.dataset.supprimer);
        afficherDiscussion();
      }
      if (cible.dataset.telecharger) {
        const t = await actions.appeler('trace_lire', { trace_id: cible.dataset.telecharger });
        telecharger(t.nom_fichier, t.contenu);
      }
      if (cible.dataset.supprimerTrace && confirm('Retirer cette trace de la sortie ?')) {
        await actions.appeler('trace_supprimer', { sortie_id: id, trace_id: cible.dataset.supprimerTrace });
        await actions.rafraichir();
      }
      if (cible.dataset.carte) {
        const boite = cible.closest('.trace').querySelector('.carte-trace');
        if (!boite.hidden) { boite.hidden = true; cible.textContent = '▸ Voir'; return; }
        boite.hidden = false;
        cible.textContent = '▾ Masquer';
        if (!boite.dataset.chargee) {
          const t = await actions.appeler('trace_lire', { trace_id: cible.dataset.carte });
          afficherCarte(boite, lirePoints(t.contenu));
          boite.dataset.chargee = '1';
        }
      }
    } catch (e) {
      actions.toast(e.message);
    }
  });

  // Le gros bouton dit combien de personnes seront inscrites, au fil des cases cochées.
  racine.addEventListener('change', (ev) => {
    const form = ev.target.closest && ev.target.closest('#form-inscription');
    const bouton = form && form.querySelector('.gros-bouton[data-seul]');
    if (!bouton || ev.target.name !== 'personne') return;
    const n = form.querySelectorAll('[name="personne"]:checked').length;
    bouton.textContent = libelleBoutonInscription({ n, deja: bouton.dataset.deja === '1', seul: bouton.dataset.seul === '1' });
  });

  // Proposer une ou plusieurs traces GPX : lues et mesurées dans le navigateur, puis envoyées une à une.
  racine.addEventListener('change', async (ev) => {
    if (!ev.target.matches || !ev.target.matches('[data-proposer-trace]')) return;
    const fichiers = [...ev.target.files];
    ev.target.value = '';
    if (!fichiers.length) return;
    try {
      const traces = await lireFichiers(fichiers);
      for (const t of traces) {
        await actions.appeler('trace_ajouter', { sortie_id: id, nom_fichier: t.nom, contenu: t.contenu, km: String(t.km), dplus: String(t.dplus) });
      }
      actions.toast(traces.length > 1 ? `${traces.length} traces ajoutées.` : 'Trace ajoutée.');
      await actions.rafraichir();
    } catch (e) { actions.toast(e.message); }
  });

  // Écoute sur la racine : le formulaire peut apparaître (« Modifier mon inscription ») ou être remplacé quand mes
  // inscriptions changent ailleurs.
  if (racine.querySelector('#zone-inscription')) {
    racine.addEventListener('submit', async (ev) => {
      if (ev.target.id !== 'form-inscription') return;
      ev.preventDefault();
      const formInscription = ev.target;
      const champs = [...formInscription.querySelectorAll('[name="personne"]')];
      const deja = new Map(sortie.inscrits.filter((i) => i.a_moi).map((i) => [i.personne_id, i.depart_id || 'd1']));
      const choixDepart = formInscription.querySelector('[name="depart"]:checked');
      const depart = choixDepart ? choixDepart.value : 'd1';
      const bouton = ev.submitter && ev.submitter.value;
      let voulues;
      if (champs.length === 1 && champs[0].type === 'hidden') {
        if (bouton === 'changer') voulues = [champs[0].value];
        else voulues = deja.size ? [] : [champs[0].value];
      } else voulues = champs.filter((c) => c.checked).map((c) => c.value);
      if (!deja.size && !voulues.length) { actions.toast('Cochez au moins une personne.'); return; }
      const appels = planInscription({ deja, voulues, depart });
      try {
        for (const a of appels) await actions.appeler('inscription', { sortie_id: id, ...a });
        actions.toast(appels.length ? 'Inscription enregistrée.' : 'Rien à changer.');
        await actions.rafraichir();
      } catch (e) {
        actions.toast(e.message);
        if (e.code === 'inscriptions_closes') await actions.rafraichir();
      }
    });
  }

  chargerMessages().catch((e) => actions.toast(e.message));
  arreterDiscussion();
  minuteurDiscussion = setInterval(() => {
    if (document.visibilityState === 'visible') chargerMessages().catch(() => {});
  }, INTERVALLE_DISCUSSION_MS);
}
