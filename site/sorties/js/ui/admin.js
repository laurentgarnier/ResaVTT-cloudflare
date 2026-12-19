// Page d'administration : code par email, récurrences, fermetures, rappels, paramètres, messages et envois.
import { renderStatsRemorque } from './remorque.js';
import { renderAdminDates } from './evenements.js';
import { renderAdminCA } from './ca.js';
import { renderFrequentation } from './frequentation.js';
import { echapper } from '../logique/html.js';
import { renderAdherents } from './adherents.js';
import { renderBlocDeparts, brancherBlocDeparts, lireBlocDeparts } from './departs-formulaire.js';
import { departsDe } from '../logique/departs.js';
import { libelleDeparts } from '../logique/departs.js';
import { aujourdhuiLocal } from '../logique/dates.js';
import { MODELES_DEFAUT, REPERES, SENS_REPERES } from '../logique/modeles.js';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const ONGLETS_ADMIN = [['parametres', 'Paramètres'], ['recurrences', 'Récurrences'], ['rappels', 'Rappels'], ['messages', 'Messages'], ['fermetures', 'Fermetures'], ['remorque', 'Remorque'], ['dates', 'Dates'], ['ca', 'CA'], ['stats', 'Statistiques'], ['adherents', 'Adhérents']];
// Textes de l'onglet Messages : libellé et liste de repères (REPERES) de chacun.
const LIBELLES_MODELES = {
  partage_whatsapp: ["Nouvelle sortie : message WhatsApp de l'adhérent", 'partage_whatsapp'],
  annulation_partage_whatsapp: ["Annulation par l'adhérent : message WhatsApp", 'annulation_partage_whatsapp'],
  annulation_mail_objet: ['Annulation automatique : objet du mail', 'annulation'],
  annulation_mail_corps: ['Annulation automatique : texte du mail', 'annulation'],
  annulation_whatsapp: ['Annulation automatique : message WhatsApp', 'annulation'],
};

function listeReperes(groupe) {
  return REPERES[groupe].map((r) => `{{${r}}} : ${SENS_REPERES[r]}`).join(' ; ');
}

export function renderCode({ envoye = false, erreur = '', essais_restants: essais } = {}) {
  return `<section class="admin">
    <a class="retour" href="#/">‹ Calendrier</a>
    <h1 style="font-size:20px;margin:0">⚙ Administration</h1>
    <div class="bloc">
      <p>Pour protéger l'administration, un code à 6 chiffres est demandé une fois sur chaque appareil.</p>
      ${envoye ? `<p class="mut">Un code a été envoyé à votre adresse email. Il est valable 15 minutes.</p>
      <form id="form-code">
        <input class="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" required aria-label="Code reçu par email">
        ${erreur ? `<p class="erreur">${echapper(erreur)}${essais != null ? ` (${essais} essai${essais > 1 ? 's' : ''} restant${essais > 1 ? 's' : ''})` : ''}</p>` : ''}
        <button class="btn p" type="submit" style="width:100%;margin-top:10px">Valider</button>
      </form>
      <button class="lien-plus" data-action="demander-code">Renvoyer un code</button>`
    : `${erreur ? `<p class="erreur">${echapper(erreur)}</p>` : ''}<button class="btn p" data-action="demander-code" style="width:100%">Recevoir un code par email</button>`}
    </div>
  </section>`;
}

function frequence(n) {
  const f = Number(n) || 1;
  return f === 1 ? 'Chaque semaine' : `Toutes les ${f} semaines`;
}

function optionsJours(choisi) {
  return JOURS.map((j, i) => `<option value="${i}"${String(i) === String(choisi) ? ' selected' : ''}>${j}</option>`).join('');
}

const REPERES_RAPPEL = `Repères : ${REPERES.rappel.map((r) => `{{${r}}} : ${SENS_REPERES[r]}`).join(' ; ')}. `
  + 'Avec plusieurs sorties, {{titre}}, {{date}}, {{heure}}, {{point_rdv}}, {{departs}}, {{meteo}} et {{lien_sortie}} sont ceux de la première ; avec plusieurs départs, {{heure}} et {{point_rdv}} sont ceux du premier.';

const case_ = (nom, coche, libelle) => `<label class="case"><input name="${nom}" type="checkbox"${coche ? ' checked' : ''}> ${libelle}</label>`;

function canaux(mail, whatsapp) {
  return [mail && 'mail', whatsapp && 'WhatsApp'].filter(Boolean).join(' et ') || 'aucun canal';
}

// ——— Responsables : reçoivent le message WhatsApp à poster et peuvent annuler les sorties ———

const nomResponsable = (d, tel) => ((d.responsables_possibles || []).find((a) => a.telephone === tel) || {}).nom || tel;

// « WhatsApp : Ben, Laurent » ou « WhatsApp : personne ».
function libelleResponsables(d, tels) {
  return `WhatsApp : ${(tels || []).length ? tels.map((t) => echapper(nomResponsable(d, t))).join(', ') : 'personne'}`;
}

// Cases à cocher avec recherche : adhérents actifs avec une adresse ; un responsable choisi qui n'en a plus reste coché.
function blocResponsables(d, choisis = [], aide = '') {
  const possibles = d.responsables_possibles || [];
  const orphelins = choisis.filter((t) => !possibles.some((a) => a.telephone === t)).map((t) => ({ telephone: t, nom: t, sansAdresse: true }));
  // Les administrateurs d'abord ; les autres adhérents sont masqués (sauf s'ils sont déjà choisis) jusqu'au clic sur le bouton.
  const autres = possibles.filter((a) => !a.admin);
  const classe = (a) => ['case', !a.admin && !a.sansAdresse ? 'autre' : '', !a.admin && !a.sansAdresse && choisis.includes(a.telephone) ? 'choisi' : ''].filter(Boolean).join(' ');
  const voirAutres = autres.length
    ? `<button type="button" class="lien-plus voir-autres" data-action="voir-autres-responsables">Voir les autres adhérents (${autres.length})</button>` : '';
  const cases = [...orphelins, ...possibles.filter((a) => a.admin), ...autres].map((a) => `<label class="${classe(a)}" data-nom="${echapper(String(a.nom).toLowerCase())}"><input type="checkbox" name="responsables" value="${echapper(a.telephone)}"${choisis.includes(a.telephone) ? ' checked' : ''}> ${echapper(a.nom)}${a.sansAdresse ? ' <small class="mut">(sans adresse mail : ne reçoit rien)</small>' : ''}</label>`).join('');
  return `<fieldset class="responsables">
    <legend>Responsables</legend>
    <p class="meta">Ils reçoivent par mail le message WhatsApp à poster (rappels, annulations) et peuvent annuler les sorties. Sans responsable, pas de message WhatsApp. ${aide}</p>
    <input type="search" class="recherche-responsables" placeholder="Rechercher un adhérent" aria-label="Rechercher un responsable" autocomplete="off">
    <div class="cases liste-responsables">${cases || '<p class="mut">Aucun adhérent actif avec une adresse mail.</p>'}</div>
    ${voirAutres}
  </fieldset>`;
}

// Nouvelle récurrence : l'administrateur connecté, s'il peut recevoir les messages (adresse mail connue).
const responsableParDefaut = (d) => ((d.responsables_possibles || []).some((a) => a.telephone === d.moi) ? [d.moi] : []);

const responsablesCoches = (f) => [...f.querySelectorAll('input[name="responsables"]:checked')].map((c) => c.value);

// Groupe qui couvre une récurrence (actif ou non), s'il y en a un.
function groupeDe(d, regleId) {
  return (d.rappels || []).find((g) => g.regle_ids.includes(regleId));
}

function sectionRappel(d, regle) {
  if (!regle) return '<div class="rappel-regle"><h3>Rappel</h3><p class="meta">Rappel : 2 jours avant la sortie, à 18 h, par mail et WhatsApp. Modifiable une fois la récurrence créée.</p></div>';
  const g = groupeDe(d, regle.id);
  const bandeau = !g ? ''
    : g.actif ? `<p class="encart">Couverte par le rappel « ${echapper(g.nom)} » : ce rappel individuel ne part pas. <a href="${echapper(lienRappel(g.id))}">Voir ce rappel</a></p>`
      : `<p class="meta">Dans le rappel « ${echapper(g.nom)} », désactivé : ce rappel individuel part. <a href="${echapper(lienRappel(g.id))}">Voir ce rappel</a></p>`;
  return `<div class="rappel-regle">
    <h3>Rappel</h3>
    ${bandeau}
    ${case_('rappel_actif', regle.rappel_actif, 'Envoyer un rappel')}
    <div class="ligne2">
      <div><label>Jour d'envoi</label><select name="rappel_jour">${optionsJours(regle.rappel_jour)}</select></div>
      <div><label>Heure</label><input name="rappel_heure" type="time" value="${echapper(regle.rappel_heure)}"></div>
    </div>
    <div class="cases">${case_('rappel_mail', regle.rappel_mail, 'Mail à la liste')}${case_('rappel_whatsapp', regle.rappel_whatsapp, 'WhatsApp')}</div>
    <label>Objet du mail</label><input name="rappel_objet" value="${echapper(regle.rappel_objet)}" maxlength="150">
    <label>Texte</label><textarea name="rappel_texte">${echapper(regle.rappel_texte)}</textarea>
    <p class="meta">${REPERES_RAPPEL}</p>
    <button class="btn o" type="button" data-envoyer="R:${echapper(regle.id)}">📨 Envoyer maintenant</button>
  </div>`;
}

function formulaireRegle(regle, sorties, d = {}) {
  const r = regle || { nom: '', jour: '1', heure: '18:30', point_rdv: '', frequence_semaines: '1', date_depart: aujourdhuiLocal(), active: true };
  return `<form class="bloc" id="form-regle" data-id="${echapper(regle ? regle.id : '')}">
    <h3>${regle ? `✎ Modifier « ${echapper(regle.nom)} »` : '+ Nouvelle récurrence'}</h3>
    <label>Nom de la récurrence</label><input name="nom" value="${echapper(r.nom)}" required maxlength="60" placeholder="Mardi soir">
    <label>Jour</label><select name="jour">${optionsJours(r.jour)}</select>
    ${renderBlocDeparts(departsDe(r))}
    <div class="ligne2">
      <div><label>Fréquence</label><select name="frequence_semaines">${[1, 2, 3, 4].map((n) => `<option value="${n}"${String(n) === String(r.frequence_semaines) ? ' selected' : ''}>${frequence(n)}</option>`).join('')}</select></div>
      <div><label>À partir du</label><input name="date_depart" type="date" value="${echapper(r.date_depart)}" required></div>
    </div>
    ${blocTitresSorties(sorties.map((s) => s.titre))}
    ${blocResponsables(d, regle ? r.responsables || [] : responsableParDefaut(d), aideResponsablesRegle(d, regle))}
    ${sectionRappel(d, regle)}
    <div class="actions"><button class="btn p" type="submit">Enregistrer</button><a class="btn o" href="#/admin/recurrences">Annuler</a></div>
  </form>`;
}

function aideResponsablesRegle(d, regle) {
  const g = regle && groupeDe(d, regle.id);
  if (!g || !g.actif) return '';
  return `Couverte par le rappel groupé « ${echapper(g.nom)} » : le message WhatsApp va aux responsables de ce rappel, qui peuvent aussi annuler.`;
}

// Responsables affichés dans la liste : ceux du rappel groupé actif qui couvre la récurrence, sinon les siens.
function responsablesListe(d, r) {
  const g = groupeDe(d, r.id);
  return g && g.actif ? `${libelleResponsables(d, g.responsables)} (rappel ${echapper(g.nom)})` : libelleResponsables(d, r.responsables);
}

const lienRegle = (id) => `#/admin/recurrences/${encodeURIComponent(id)}`;

// Écran dédié à une récurrence (création ou modification), comme la création d'une sortie.
function ecranRegle(d, regleEditee) {
  const retour = '<a class="retour" href="#/admin/recurrences">‹ Récurrences</a>';
  if (regleEditee === 'nouvelle') return `${retour}${formulaireRegle(null, [], d)}`;
  const regle = d.regles.find((r) => r.id === regleEditee);
  if (!regle) return `${retour}<p class="mut">Cette récurrence n'existe plus.</p>`;
  const sorties = d.regle_sorties.filter((s) => s.regle_id === regle.id).sort((a, b) => Number(a.ordre) - Number(b.ordre));
  return `${retour}${formulaireRegle(regle, sorties, d)}`;
}

function ongletRecurrences(d) {
  const sortiesDe = (id) => d.regle_sorties.filter((s) => s.regle_id === id).sort((a, b) => Number(a.ordre) - Number(b.ordre));
  return `<a class="btn p nouvelle-regle" href="#/admin/recurrences/nouvelle">+ Nouvelle récurrence</a>`
    + d.regles.map((r) => `<div class="bloc">
      <h3><span>${echapper(r.nom)}</span><label class="interrupteur"><input type="checkbox" data-active="${echapper(r.id)}"${r.active ? ' checked' : ''}> active</label></h3>
      <div class="meta">${frequence(r.frequence_semaines)} · ${JOURS[Number(r.jour)]} · ${echapper(libelleDeparts(r))}</div>
      <div class="meta">${responsablesListe(d, r)}</div>
      <ul>${sortiesDe(r.id).map((s) => `<li>${echapper(s.titre)}</li>`).join('')}</ul>
      <div class="actions"><a class="btn o" href="${echapper(lienRegle(r.id))}">✎ Modifier</a><button class="btn d" data-supprimer-regle="${echapper(r.id)}">Supprimer</button></div>
    </div>`).join('')
    + '<p class="meta">Les sorties apparaissent automatiquement jusqu\'à la fin de la semaine prochaine. Modifier une règle ne change pas les sorties déjà affichées.</p>';
}

const lienRappel = (id) => `#/admin/rappels/${encodeURIComponent(id)}`;

// Message WhatsApp des rappels : envoyé par mail aux responsables, prêt à poster dans le groupe du club.
function blocWhatsAppRappels(d) {
  const p = d.parametres;
  return `<form class="bloc" id="form-whatsapp">
    <h3>Message WhatsApp des rappels</h3>
    <p class="meta">Le message à poster est envoyé par mail aux responsables de chaque récurrence ou rappel groupé.</p>
    <label>Numéro WhatsApp à ouvrir directement (facultatif, sinon choix du groupe)</label><input name="whatsapp_numero" value="${echapper(p.whatsapp_numero)}">
    <button class="btn p" type="submit" style="width:100%;margin-top:12px">Enregistrer</button>
  </form>`;
}

function ongletRemorque(d) {
  const p = d.parametres;
  return `<form class="bloc" id="form-remorque-reglages">
    <h3>Réservation de la remorque</h3>
    <label class="case"><input type="checkbox" name="remorque_active" value="oui"${p.remorque_active === 'oui' ? ' checked' : ''}> Proposer la réservation de la remorque (bouton Remorque pour tous les adhérents)</label>
    <p class="meta">Les gestionnaires de la remorque sont les adhérents qui ont le statut « Admin remorque » dans l'onglet Adhérents : ils reçoivent les demandes par mail et les valident.</p>
    <p class="meta">Décocher ferme la page pour tout le monde ; réservations, demandes et blocages sont gardés et réapparaissent à la réouverture.</p>
    <button class="btn p" type="submit" style="width:100%;margin-top:12px">Enregistrer</button>
  </form>`;
}

function ongletRappels(d) {
  const nomsRegles = (ids) => ids.map((id) => (d.regles.find((r) => r.id === id) || {}).nom).filter(Boolean).map(echapper).join(', ') || 'aucune récurrence';
  return `<a class="btn p nouvelle-regle" href="#/admin/rappels/nouveau">+ Nouveau rappel groupé</a>
    ${(d.rappels || []).length ? d.rappels.map((g) => `<div class="bloc">
      <h3><span>${echapper(g.nom)}</span>${g.actif ? '' : '<span class="badge b-an">Désactivé</span>'}</h3>
      <div class="meta">${JOURS[Number(g.jour)]} · ${echapper(g.heure)} · ${canaux(g.mail, g.whatsapp)}</div>
      <div class="meta">${nomsRegles(g.regle_ids)}</div>
      <div class="meta">${libelleResponsables(d, g.responsables)}</div>
      <div class="actions"><a class="btn o" href="${echapper(lienRappel(g.id))}">✎ Modifier</a><button class="btn o" type="button" data-envoyer="G:${echapper(g.id)}">📨 Envoyer maintenant</button></div>
    </div>`).join('') : '<p class="mut">Aucun rappel groupé : chaque récurrence envoie son propre rappel.</p>'}
    <p class="meta">Un rappel groupé annonce en un seul message les prochaines sorties de plusieurs récurrences, et remplace leurs rappels individuels. ${REPERES_RAPPEL}</p>
    ${blocWhatsAppRappels(d)}`;
}

function ecranRappel(d, rappelEdite) {
  const retour = '<a class="retour" href="#/admin/rappels">‹ Rappels</a>';
  const nouveau = rappelEdite === 'nouveau';
  const g = nouveau
    ? { id: '', nom: '', regle_ids: [], responsables: [], jour: '3', heure: '18:00', mail: true, whatsapp: true, actif: true, objet: MODELES_DEFAUT.rappel_groupe_objet, texte: MODELES_DEFAUT.rappel_groupe_texte }
    : (d.rappels || []).find((x) => x.id === rappelEdite);
  if (!g) return `${retour}<p class="mut">Ce rappel n'existe plus.</p>`;
  const cases = d.regles.map((r) => {
    const autre = (d.rappels || []).find((x) => x.id !== g.id && x.regle_ids.includes(r.id));
    return `<label class="case"><input type="checkbox" name="regle_ids" value="${echapper(r.id)}"${g.regle_ids.includes(r.id) ? ' checked' : ''}${autre ? ' disabled' : ''}> ${echapper(r.nom)}${autre ? ` <small class="mut">(rappel ${echapper(autre.nom)})</small>` : ''}</label>`;
  }).join('');
  return `${retour}<form class="bloc" id="form-rappel" data-id="${echapper(g.id)}">
    <h3>${nouveau ? '+ Nouveau rappel groupé' : `✎ Modifier « ${echapper(g.nom)} »`}</h3>
    <label>Nom</label><input name="nom" value="${echapper(g.nom)}" required maxlength="60" placeholder="Week-end">
    ${case_('actif', g.actif, 'Actif')}
    <label>Récurrences annoncées</label><div class="cases">${cases}</div>
    <div class="ligne2">
      <div><label>Jour d'envoi</label><select name="jour">${optionsJours(g.jour)}</select></div>
      <div><label>Heure</label><input name="heure" type="time" value="${echapper(g.heure)}" required></div>
    </div>
    <div class="cases">${case_('mail', g.mail, 'Mail à la liste')}${case_('whatsapp', g.whatsapp, 'WhatsApp')}</div>
    ${blocResponsables(d, g.responsables || [], 'Tant que ce rappel est actif, ils remplacent ceux des récurrences annoncées.')}
    <label>Objet du mail</label><input name="objet" value="${echapper(g.objet)}" maxlength="150">
    <label>Texte</label><textarea name="texte">${echapper(g.texte)}</textarea>
    <p class="meta">${REPERES_RAPPEL}</p>
    <div class="actions"><button class="btn p" type="submit">Enregistrer</button><a class="btn o" href="#/admin/rappels">Annuler</a></div>
    ${nouveau ? '' : `<div class="actions"><button class="btn o" type="button" data-envoyer="G:${echapper(g.id)}">📨 Envoyer maintenant</button><button class="btn d" type="button" data-supprimer-rappel="${echapper(g.id)}">Supprimer</button></div>`}
  </form>`;
}

function ongletFermetures(d) {
  const nomRegle = (id) => (id ? (d.regles.find((r) => r.id === id) || { nom: 'Règle supprimée' }).nom : 'Toutes les sorties récurrentes');
  return `${d.fermetures.length ? d.fermetures.map((f) => `<div class="bloc">
      <h3><span>${echapper(f.debut)}${f.fin !== f.debut ? ` → ${echapper(f.fin)}` : ''}</span><button class="btn o" data-supprimer-fermeture="${echapper(f.id)}">Retirer</button></h3>
      <div class="meta">${echapper(nomRegle(f.regle_id))} · ${echapper(f.motif)}</div></div>`).join('') : '<p class="mut">Aucune fermeture.</p>'}
    <form class="bloc" id="form-fermeture">
      <h3>+ Fermer une période</h3>
      <div class="ligne2">
        <div><label>Du</label><input name="debut" type="date" required></div>
        <div><label>Au</label><input name="fin" type="date" required></div>
      </div>
      <label>Sorties concernées</label>
      <select name="regle_id"><option value="">Toutes les sorties récurrentes</option>${d.regles.map((r) => `<option value="${echapper(r.id)}">${echapper(r.nom)}</option>`).join('')}</select>
      <label>Motif (affiché aux adhérents)</label><input name="motif" maxlength="200" placeholder="Vacances, arrêté préfectoral…">
      <p class="meta">Les sorties déjà affichées sur la période sont annulées, et les adhérents prévenus par mail et WhatsApp.</p>
      <button class="btn p" type="submit" style="width:100%;margin-top:8px">Fermer la période</button>
    </form>`;
}

function ongletParametres(d) {
  const p = d.parametres;
  const c = (nom, libelle, attributs = '') => `<label>${libelle}</label><input name="${nom}" value="${echapper(p[nom])}" ${attributs}>`;
  return `<form class="bloc" id="form-parametres">
    ${c('nom_appli', "Nom de l'association (onglet du navigateur, bandeau, nom de l'appli installée ; court de préférence)", 'maxlength="40" required')}
    <h3>Commune (pour la météo)</h3>
    <div class="ligne2"><div><input name="commune_nom" value="${echapper(p.commune_nom)}" aria-label="Commune"></div><button class="btn o" type="button" data-action="geocoder">Rechercher</button></div>
    <input type="hidden" name="commune_lat" value="${echapper(p.commune_lat)}"><input type="hidden" name="commune_lon" value="${echapper(p.commune_lon)}">
    <div id="resultats-commune" class="meta">Coordonnées : ${echapper(p.commune_lat)}, ${echapper(p.commune_lon)}</div>
    ${c('point_rdv_defaut', 'Point de rendez-vous par défaut', 'maxlength="120"')}
    ${c('adresse_liste', 'Adresse de la liste de diffusion (Google Groupe)', 'type="email"')}
    ${c('email_alertes', 'Email prévenu en cas d\'échec d\'envoi', 'type="email"')}
    <h3>Envoi des mails</h3>
    <label for="mail-fournisseur">Les mails (codes d'accès, rappels, remorque) partent par</label>
    <select name="mail_fournisseur" id="mail-fournisseur"><option value="google"${p.mail_fournisseur === 'brevo' ? '' : ' selected'}>Google (script Apps Script)</option><option value="brevo"${p.mail_fournisseur === 'brevo' ? ' selected' : ''}>Brevo</option></select>
    ${c('mail_expediteur', "Adresse d'expédition (Brevo : adresse validée dans ton compte Brevo)", 'type="email"')}
    ${c('url_appli', 'Adresse de l\'appli (lien des messages)', 'type="url"')}
    ${c('conservation_mois', 'Durée de conservation des sorties (mois) ; leurs chiffres restent dans les statistiques', 'type="number" min="1" max="36"')}
    <button class="btn p" type="submit" style="width:100%;margin-top:12px">Enregistrer les paramètres</button>
  </form>`;
}

// ✓ réussi, ✗ échoué (l'erreur est affichée), « — sans objet » pour une étape non demandée. Les anciens envois
// notaient une étape sautée par un vide : sans erreur, un vide est donc aussi « sans objet ».
function etape(nom, valeur, e = {}) {
  if (valeur === 'ok') return `<span class="ok">✓ ${nom}</span>`;
  if (valeur === 'sans objet' || (!valeur && !e.derniere_erreur)) return `<span class="mut">— ${nom} (sans objet)</span>`;
  return `<span class="ko">✗ ${nom}</span>`;
}

function ongletMessages(d) {
  return `<div class="bloc"><h3>Rappels</h3><p class="meta">Les rappels se règlent dans chaque récurrence et dans l'onglet Rappels. ${REPERES_RAPPEL}</p></div>
    <div class="bloc"><h3>Derniers envois</h3>
      ${d.envois.length ? d.envois.map((e) => `<div class="envoi"><span>${echapper(e.cle)}<br><small class="mut">${echapper(e.horodatage)}</small>${e.derniere_erreur ? `<br><small class="ko">${echapper(e.derniere_erreur)} (${echapper(e.tentatives)} essai·s)</small>` : ''}</span><span>${etape('mail', e.etape_mail, e)}<br>${etape('WhatsApp', e.etape_whatsapp, e)}</span></div>`).join('') : '<p class="mut">Aucun envoi pour l\'instant.</p>'}
    </div>
    <form class="bloc" id="form-modeles">
      <h3>Textes des messages</h3>
      <p class="meta">Les messages de l'adhérent (nouvelle sortie, annulation) sont envoyés par lui sur WhatsApp ; dans ces deux messages, une ligne dont tous les repères sont vides disparaît (ex. « Motif : {{motif}} » sans motif). Les annulations automatiques partent quand un administrateur annule une sortie ou ferme une période. Les emojis ne passent pas sur WhatsApp : ils y sont retirés.</p>
      ${Object.entries(LIBELLES_MODELES).map(([cle, [libelle, groupe]]) => `<fieldset class="modele"><legend><label for="modele-${cle}">${libelle}</label></legend><textarea id="modele-${cle}" name="${cle}">${echapper(d.modeles[cle])}</textarea>
      <p class="meta reperes">Repères : ${listeReperes(groupe)}.</p></fieldset>`).join('')}
      <button class="btn p" type="submit" style="width:100%;margin-top:12px">Enregistrer les textes</button>
    </form>`;
}

const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

function decimale(n) {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

// Barre proportionnelle au maximum de la série (aucune barre si la série est vide).
function barre(valeur, max) {
  return `<span class="jauge"><i style="width:${max ? Math.round((valeur / max) * 100) : 0}%"></i></span>`;
}

function ongletStats(s) {
  const annees = `<nav class="annees">${s.annees.map((a) => `<a href="#/admin/stats/${a}"${a === s.annee ? ' class="on"' : ''}>${a}</a>`).join('')}</nav>`;
  if (!s.sorties) return `${annees}<div class="bloc"><p class="mut">Aucune sortie passée en ${s.annee}.</p></div>`;
  const maxMois = Math.max(...s.par_mois.map((m) => m.participants));
  const maxDemi = Math.max(...s.par_demi_journee.flatMap((d) => [d.matin, d.apres_midi]));
  return `${annees}
    <div class="chiffres">
      <div><b>${s.sorties}</b> sorties proposées</div>
      <div><b>${s.participants}</b> participants<br><small class="mut">${decimale(s.participants / s.sorties)} par sortie</small></div>
    </div>
    ${s.annulees ? `<p class="meta">${s.annulees} sortie${s.annulees > 1 ? 's' : ''} annulée${s.annulees > 1 ? 's' : ''}, non comptée${s.annulees > 1 ? 's' : ''}.</p>` : ''}
    <div class="bloc stats">
      <h3>Participants par mois</h3>
      ${s.par_mois.map((m) => `<div class="ligne-stat"><span>${MOIS[m.mois - 1]}</span>${barre(m.participants, maxMois)}<small>${m.participants} participants · ${m.sorties} sorties</small></div>`).join('')}
    </div>
    <div class="bloc stats">
      <h3>Participants par demi-journée</h3>
      <table class="demi-journees"><thead><tr><th></th><th>Matin</th><th>Après-midi</th></tr></thead><tbody>
      ${s.par_demi_journee.map((d) => `<tr><th>${JOURS[d.jour]}</th><td>${barre(d.matin, maxDemi)}${d.matin}</td><td>${barre(d.apres_midi, maxDemi)}${d.apres_midi}</td></tr>`).join('')}
      </tbody></table>
      <p class="meta">Matin : départ avant 13 h. Sorties annulées non comptées.</p>
    </div>`;
}

export function renderAdmin(d, onglet, options = {}) {
  const { regleEditee, rappelEdite } = options;
  if (onglet === 'recurrences' && regleEditee) return `<section class="admin">${ecranRegle(d, regleEditee)}</section>`;
  if (onglet === 'rappels' && rappelEdite) return `<section class="admin">${ecranRappel(d, rappelEdite)}</section>`;
  const contenu = { recurrences: () => ongletRecurrences(d), fermetures: () => ongletFermetures(d), remorque: () => ongletRemorque(d), rappels: () => ongletRappels(d), parametres: () => ongletParametres(d), messages: () => ongletMessages(d), stats: () => (d.frequentation ? renderFrequentation(d.frequentation, options) : '') + ongletStats(d) + renderStatsRemorque(d.remorque), adherents: () => renderAdherents(d, options), dates: () => renderAdminDates(d, options), ca: () => renderAdminCA(d, options) }[onglet] || (() => ongletParametres(d));
  return `<section class="admin">
    <a class="retour" href="#/">‹ Calendrier</a>
    <h1 style="font-size:20px;margin:0">⚙ Administration</h1>
    <nav class="menu-admin">${ONGLETS_ADMIN.map(([id, titre]) => `<a href="#/admin/${id}"${id === onglet ? ' class="on"' : ''}>${titre}</a>`).join('')}</nav>
    ${contenu()}
  </section>`;
}

export function brancherCode(racine, actions, rafraichirEcran) {
  racine.addEventListener('click', async (ev) => {
    if (!ev.target.closest('[data-action="demander-code"]')) return;
    try {
      await actions.appeler('admin_code_demander');
      rafraichirEcran({ envoye: true });
    } catch (e) {
      rafraichirEcran({ envoye: false, erreur: e.message });
    }
  });
  racine.addEventListener('submit', async (ev) => {
    if (ev.target.id !== 'form-code') return;
    ev.preventDefault();
    try {
      await actions.appeler('admin_code_verifier', { code: ev.target.code.value.trim() });
      actions.toast('Accès administrateur activé sur cet appareil.');
      await actions.rafraichir();
    } catch (e) {
      rafraichirEcran({ envoye: e.code !== 'trop_essais' && e.code !== 'code_expire', erreur: e.message, essais_restants: e.essais_restants });
    }
  });
}

// Sorties créées par une récurrence (par exemple les groupes de niveau) : une ligne par sortie, « + Ajouter une
// sortie », ✕ sauf sur la première. Leur nom est le titre que les adhérents voient dans l'agenda.
function ligneTitre(titre, i) {
  const n = i + 1;
  return i === 0
    ? `<div class="ligne-titre"><input name="titre_sortie" value="${echapper(titre)}" maxlength="80" required aria-label="Sortie ${n}"><span></span></div>`
    : `<div class="ligne-titre"><input name="titre_sortie" value="${echapper(titre)}" maxlength="80" aria-label="Sortie ${n}"><button type="button" class="retirer-depart" data-action="retirer-titre" title="Retirer cette sortie" aria-label="Retirer cette sortie">✕</button></div>`;
}

function blocTitresSorties(titres) {
  const liste = titres.length ? titres : [''];
  return `<div class="bloc-departs bloc-titres">
    <div class="bloc-departs-titre"><b>Sorties créées : leur nom est celui que les adhérents voient dans l'agenda</b></div>
    <div class="lignes-titres">${liste.map(ligneTitre).join('')}</div>
    <button type="button" class="ajouter-depart" data-action="ajouter-titre">+ Ajouter une sortie</button>
  </div>`;
}

const titresSaisis = (f) => [...f.querySelectorAll('[name="titre_sortie"]')].map((x) => x.value.trim()).filter(Boolean).join('\n');

// Une sortie garde ses détails (lieu, km, trace…) si son nom est inchangé, ou si elle a été renommée à sa place.
export function titresVersSorties(regleId, texte, existantes) {
  const titres = texte.split('\n').map((t) => t.trim()).filter(Boolean);
  return titres.map((titre, i) => {
    const avant = existantes.find((s) => s.titre === titre)
      || existantes.find((s) => Number(s.ordre) === i + 1 && !titres.includes(s.titre)) || {};
    return { ...avant, regle_id: regleId, ordre: String(i + 1), titre };
  });
}

export function brancherAdmin(racine, actions, d, reafficher) {
  brancherBlocDeparts(racine); // écran d'une récurrence : ajouter ou retirer un départ
  racine.addEventListener('click', (ev) => {
    const voir = ev.target.closest('[data-action="voir-autres-responsables"]');
    if (voir) { voir.closest('fieldset').classList.add('tous'); voir.remove(); return; }
    const b = ev.target.closest('[data-action="ajouter-titre"], [data-action="retirer-titre"]');
    if (!b) return;
    if (b.dataset.action === 'retirer-titre') { b.closest('.ligne-titre').remove(); return; }
    const lignes = b.closest('.bloc-titres').querySelector('.lignes-titres');
    lignes.insertAdjacentHTML('beforeend', ligneTitre('', lignes.children.length));
    lignes.lastElementChild.querySelector('input').focus();
  });
  // retour : écran à rouvrir après l'enregistrement (la liste, après l'écran d'une récurrence).
  const enregistrer = async (donnees, message, retour) => {
    try {
      await actions.appeler('admin_enregistrer', donnees);
      actions.toast(message);
      if (retour && location.hash !== retour) location.hash = retour;
      else await actions.rafraichir();
    } catch (e) { actions.toast(e.message); }
  };
  racine.addEventListener('change', (ev) => {
    const id = ev.target.dataset && ev.target.dataset.active;
    if (!id) return;
    const regles = d.regles.map((r) => (r.id === id ? { ...r, active: ev.target.checked } : r));
    enregistrer({ regles, regle_sorties: d.regle_sorties }, ev.target.checked ? 'Récurrence activée.' : 'Récurrence suspendue.');
  });
  racine.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.supprimerRegle && confirm('Supprimer cette récurrence ? Les sorties déjà affichées restent.')) {
      enregistrer({ regles: d.regles.filter((r) => r.id !== b.dataset.supprimerRegle), regle_sorties: d.regle_sorties.filter((s) => s.regle_id !== b.dataset.supprimerRegle) }, 'Récurrence supprimée.');
    }
    if (b.dataset.supprimerRappel && confirm('Supprimer ce rappel groupé ? Ses récurrences retrouvent leur rappel individuel.')) {
      enregistrer({ rappels: d.rappels.filter((g) => g.id !== b.dataset.supprimerRappel) }, 'Rappel supprimé.', '#/admin/rappels');
    }
    if (b.dataset.envoyer) {
      const [type, ...reste] = b.dataset.envoyer.split(':');
      b.disabled = true;
      try {
        const r = await actions.appeler('rappel_envoyer_maintenant', { type, id: reste.join(':') });
        const nb = `${r.nb_sorties} sortie${r.nb_sorties > 1 ? 's' : ''}`;
        actions.toast(r.aucun_canal ? 'Rien n\'est parti : cochez « Mail à la liste » (ou WhatsApp avec un responsable), puis enregistrez.'
          : !r.nb_sorties ?'Aucune sortie à annoncer dans les 7 jours : rien n\'est parti.'
          : r.complet ? `Rappel envoyé (${nb}) : vérifiez vos mails.` : `Envoi incomplet (${nb}) : voir les derniers envois dans Messages.`);
      } catch (e) { actions.toast(e.message); }
      b.disabled = false;
    }
    if (b.dataset.supprimerFermeture) enregistrer({ fermetures: d.fermetures.filter((f) => f.id !== b.dataset.supprimerFermeture) }, 'Fermeture retirée (les sorties déjà annulées le restent).');
    if (b.dataset.action === 'geocoder') {
      const form = racine.querySelector('#form-parametres');
      const zone = racine.querySelector('#resultats-commune');
      try {
        const res = await actions.appeler('admin_geocoder', { nom: form.commune_nom.value });
        zone.innerHTML = res.length ? res.map((c, i) => `<button type="button" class="lien-plus" data-commune="${i}">${echapper(c.nom)} (${echapper(c.departement)})</button>`).join(' · ') : 'Aucune commune trouvée.';
        zone.onclick = (e2) => {
          const cb = e2.target.closest('[data-commune]');
          if (!cb) return;
          const c = res[Number(cb.dataset.commune)];
          form.commune_nom.value = c.nom;
          form.commune_lat.value = String(c.lat);
          form.commune_lon.value = String(c.lon);
          zone.textContent = `Choisie : ${c.nom}, coordonnées ${c.lat}, ${c.lon}. Pensez à enregistrer.`;
        };
      } catch (e) { actions.toast(e.message); }
    }
  });
  // Recherche dans les responsables : masque les adhérents dont le nom ne contient pas le texte saisi.
  racine.addEventListener('input', (ev) => {
    if (!ev.target.matches('.recherche-responsables')) return;
    const texte = ev.target.value.trim().toLowerCase();
    // Une recherche porte sur tous les adhérents, administrateurs ou non.
    if (texte) { ev.target.closest('fieldset').classList.add('tous'); ev.target.closest('fieldset').querySelector('.voir-autres')?.remove(); }
    for (const l of ev.target.closest('fieldset').querySelectorAll('.liste-responsables .case')) l.hidden = !!texte && !l.dataset.nom.includes(texte);
  });
  racine.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.target;
    if (f.id === 'form-regle') {
      const id = f.dataset.id;
      const regle = { nom: f.nom.value, jour: f.jour.value, ...lireBlocDeparts(f), frequence_semaines: f.frequence_semaines.value, date_depart: f.date_depart.value, active: true,
        responsables: responsablesCoches(f) };
      if (f.rappel_jour) {
        Object.assign(regle, { rappel_actif: f.rappel_actif.checked, rappel_jour: f.rappel_jour.value, rappel_heure: f.rappel_heure.value,
          rappel_mail: f.rappel_mail.checked, rappel_whatsapp: f.rappel_whatsapp.checked, rappel_objet: f.rappel_objet.value, rappel_texte: f.rappel_texte.value });
      }
      if (id) {
        const regles = d.regles.map((r) => (r.id === id ? { ...r, ...regle, active: r.active } : r));
        const autres = d.regle_sorties.filter((s) => s.regle_id !== id);
        enregistrer({ regles, regle_sorties: autres.concat(titresVersSorties(id, titresSaisis(f), d.regle_sorties.filter((s) => s.regle_id === id))) }, 'Récurrence modifiée.', '#/admin/recurrences');
      } else {
        enregistrer({ regles: d.regles.concat([regle]), regle_sorties: d.regle_sorties.concat(titresVersSorties('__nouvelle_0', titresSaisis(f), [])) }, 'Récurrence créée.', '#/admin/recurrences');
      }
    }
    if (f.id === 'form-rappel') {
      const id = f.dataset.id;
      const rappel = { id, nom: f.nom.value, actif: f.actif.checked, regle_ids: [...f.querySelectorAll('input[name="regle_ids"]:checked')].map((c) => c.value),
        jour: f.jour.value, heure: f.heure.value, mail: f.mail.checked, whatsapp: f.whatsapp.checked, objet: f.objet.value, texte: f.texte.value,
        responsables: responsablesCoches(f) };
      const rappels = id ? d.rappels.map((g) => (g.id === id ? rappel : g)) : (d.rappels || []).concat([rappel]);
      enregistrer({ rappels }, id ? 'Rappel modifié.' : 'Rappel créé.', '#/admin/rappels');
    }
    if (f.id === 'form-fermeture') {
      const fermeture = { debut: f.debut.value, fin: f.fin.value || f.debut.value, regle_id: f.regle_id.value, motif: f.motif.value };
      enregistrer({ fermetures: d.fermetures.concat([fermeture]) }, 'Période fermée : les adhérents seront prévenus.');
    }
    if (f.id === 'form-parametres') {
      enregistrer({ parametres: Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v)])) }, 'Paramètres enregistrés.');
    }
    if (f.id === 'form-whatsapp') {
      enregistrer({ parametres: { whatsapp_numero: f.whatsapp_numero.value } }, 'Réglages WhatsApp enregistrés.');
    }
    if (f.id === 'form-remorque-reglages') {
      // Case décochée : absente du formulaire, d'où « non » explicite.
      enregistrer({ parametres: { remorque_active: f.remorque_active.checked ? 'oui' : 'non' } }, 'Réglages de la remorque enregistrés.');
    }
    if (f.id === 'form-modeles') {
      enregistrer({ modeles: Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v)])) }, 'Textes enregistrés.');
    }
  });
}
