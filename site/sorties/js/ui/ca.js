// Conseil d'administration : page des membres du CA et onglet Admin « CA ».
import { echapper } from '../logique/html.js';
import { badgeEcheance } from '../logique/evenements.js';
import { renderFeuille } from './evenements.js';

const lignesCA = (t) => echapper(t).replace(/\r?\n/g, '<br>');
const dateCourteCA = (iso) => { const [a, m, j] = String(iso).split('-'); return `${j}/${m}/${a}`; };

function carteCA(r, aujourdhui) {
  return `<article class="evenement evenement-ca">
    <h3 class="evenement-titre">Conseil d'administration</h3>
    <div class="evenement-corps">
      ${renderFeuille(r.date, '')}
      <div class="evenement-texte">
        <span class="badge-echeance">${echapper(badgeEcheance(r.date, '', aujourdhui))}</span>
        <p><strong>${echapper(r.heure)} · ${echapper(r.lieu)}</strong></p>
        ${r.ordre_du_jour ? `<p class="ordre-du-jour"><span class="meta">Ordre du jour</span><br>${lignesCA(r.ordre_du_jour)}</p>` : ''}
      </div>
    </div>
  </article>`;
}

export function renderCA(d) {
  const liste = d.reunions || [];
  return `<section class="dates-a-retenir">
    <h1>Conseil d'administration</h1>
    ${liste.length ? liste.map((r) => carteCA(r, d.aujourdhui)).join('') : '<p class="mut">Aucun CA prévu pour le moment.</p>'}
  </section>`;
}

// ——— Onglet Admin « CA » ———
const ligneReunion = (r) => `<li class="ligne-evenement">
    <span class="quand">${echapper(`${dateCourteCA(r.date)} · ${r.heure}`)}</span>
    <span class="quoi">${echapper(r.lieu)}${r.ordre_du_jour ? ' <span title="Ordre du jour saisi" aria-label="ordre du jour saisi">📝</span>' : ''}</span>
    <button type="button" data-modifier-reunion="${echapper(r.id)}" title="Modifier" aria-label="Modifier le CA du ${echapper(dateCourteCA(r.date))}">✎</button>
  </li>`;

function formulaireReunion(r) {
  const nouveau = !r.id;
  return `<form class="bloc" id="form-reunion" data-id="${echapper(r.id || '')}">
    <h3>${nouveau ? '+ Nouvelle réunion' : `✎ CA du ${echapper(dateCourteCA(r.date))}`}</h3>
    <div class="ligne2">
      <div><label for="ca-date">Date</label><input id="ca-date" name="date" type="date" value="${echapper(r.date || '')}" required></div>
      <div><label for="ca-heure">Heure</label><input id="ca-heure" name="heure" type="time" value="${echapper(r.heure || '20:30')}" required></div>
    </div>
    <label for="ca-lieu">Lieu</label><input id="ca-lieu" name="lieu" value="${echapper(r.lieu || '')}" maxlength="120" required>
    <label for="ca-odj">Ordre du jour (facultatif)</label><textarea id="ca-odj" name="ordre_du_jour" rows="5" maxlength="3000">${echapper(r.ordre_du_jour || '')}</textarea>
    <p class="meta">Repris dans le rappel par mail ({{ordre_du_jour}}) et sur la page CA ; dans les dates à retenir, seuls les membres du CA le voient.</p>
    <div class="actions">
      <button class="btn p" type="submit">Enregistrer</button>
      <button class="btn o" type="button" data-action="annuler-reunion">Annuler</button>
      ${nouveau ? '' : `<button class="btn o retirer" type="button" data-supprimer-reunion="${echapper(r.id)}">Supprimer</button>`}
    </div>
  </form>`;
}

const REPERES_CA = '<p class="meta">Repères : {{date}} {{heure}} {{lieu}} {{ordre_du_jour}} {{lien}}</p>';

// edition : null (pas de saisie), '' (nouvelle réunion) ou l'id de la réunion à modifier.
export function renderAdminCA(d, { edition = null } = {}) {
  const g = d.reglages || {};
  const membres = d.membres || [];
  const reunions = d.reunions || [];
  const avenir = reunions.filter((r) => r.date >= d.aujourdhui);
  const passees = reunions.filter((r) => r.date < d.aujourdhui).reverse();
  const enCours = edition === null ? null : (reunions.find((r) => r.id === edition) || {});
  const responsables = new Set(g.whatsapp_responsables || []);
  const sansMail = membres.filter((m) => !m.a_email);
  const coche = (nom, actif) => `name="${nom}" value="oui"${actif ? ' checked' : ''}`;
  return `${enCours ? formulaireReunion(enCours) : ''}
    <div class="bloc">
      <div class="entete-bloc"><h3>Réunions à venir</h3><button type="button" class="btn p" data-action="nouvelle-reunion">+ Ajouter</button></div>
      ${avenir.length ? `<ul class="liste-evenements">${avenir.map(ligneReunion).join('')}</ul>` : '<p class="mut">Aucune réunion à venir.</p>'}
      ${passees.length ? `<details class="evenements-passes"><summary>${passees.length} réunion${passees.length > 1 ? 's' : ''} passée${passees.length > 1 ? 's' : ''}</summary><ul class="liste-evenements">${passees.map(ligneReunion).join('')}</ul></details>` : ''}
    </div>
    <form class="bloc" id="form-ca-reglages">
      <h3>Affichage</h3>
      <label class="case"><input type="checkbox" ${coche('dans_dates', g.dans_dates)}> Afficher les CA dans les évènements club (page Dates à retenir)</label>
      <p class="meta">Coché${d.dates_active ? '' : ' (et la page Dates ouverte)'} : le menu CA disparaît, les CA (date, heure, lieu) sont visibles de tous les adhérents ; l'ordre du jour reste réservé aux membres du CA.</p>
      <p class="meta">Membres du CA (à cocher dans l'onglet Adhérents) : ${membres.length ? echapper(membres.map((m) => m.nom).join(', ')) : 'Aucun membre du CA.'}</p>
      ${sansMail.map((m) => `<p class="avertissement">${echapper(m.nom)} n'a pas d'adresse mail : pas de rappel.</p>`).join('')}

      <h3>Rappel par mail aux membres du CA</h3>
      <label class="case"><input type="checkbox" ${coche('rappel_actif', g.rappel_actif)}> Envoyer un rappel (un mail à chaque membre)</label>
      <div class="ligne2">
        <div><label for="ca-jours">Jours avant</label><input id="ca-jours" name="rappel_jours" type="number" min="0" max="30" value="${echapper(g.rappel_jours || '3')}"></div>
        <div><label for="ca-rheure">À</label><input id="ca-rheure" name="rappel_heure" type="time" value="${echapper(g.rappel_heure || '18:00')}"></div>
      </div>
      <label for="ca-objet">Objet</label><input id="ca-objet" name="rappel_objet" value="${echapper(g.rappel_objet || '')}" maxlength="150">
      <label for="ca-texte">Message</label><textarea id="ca-texte" name="rappel_texte" rows="8" maxlength="3000">${echapper(g.rappel_texte || '')}</textarea>
      ${REPERES_CA}

      <h3>Rappel WhatsApp (option)</h3>
      <label class="case"><input type="checkbox" ${coche('whatsapp_actif', g.whatsapp_actif)}> Préparer un message pour le groupe WhatsApp du CA</label>
      <p class="meta">Envoyé par mail, prêt à copier avec un bouton qui ouvre WhatsApp, à :</p>
      <div class="choix-responsables">
        ${membres.map((m) => `<label class="case"><input type="checkbox" name="whatsapp_responsables" value="${echapper(m.telephone)}"${responsables.has(m.telephone) ? ' checked' : ''}> ${echapper(m.nom)}</label>`).join('') || '<p class="mut">Aucun membre du CA.</p>'}
      </div>
      <label for="ca-wa">Message à publier</label><textarea id="ca-wa" name="whatsapp_texte" rows="4" maxlength="1000">${echapper(g.whatsapp_texte || '')}</textarea>
      ${REPERES_CA}
      <div class="actions">
        <button class="btn p" type="submit">Enregistrer les réglages</button>
        <button class="btn o" type="button" data-action="envoyer-ca">Envoyer maintenant</button>
      </div>
      <p class="meta">« Envoyer maintenant » envoie le rappel de la prochaine réunion tout de suite (réglages enregistrés).</p>
    </form>`;
}

export function brancherAdminCA(racine, actions, d, reafficher) {
  racine.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.action === 'nouvelle-reunion') { reafficher({ edition: '' }); window.scrollTo(0, 0); }
    if (b.dataset.action === 'annuler-reunion') reafficher({ edition: null });
    if (b.dataset.modifierReunion) { reafficher({ edition: b.dataset.modifierReunion }); window.scrollTo(0, 0); }
    if (b.dataset.supprimerReunion) {
      if (!window.confirm('Supprimer cette réunion du CA ? C\'est définitif.')) return;
      try {
        await actions.appeler('admin_ca_supprimer', { id: b.dataset.supprimerReunion });
        actions.toast('Réunion supprimée.');
        reafficher({ edition: null });
      } catch (e) { actions.toast(e.message); }
    }
    if (b.dataset.action === 'envoyer-ca') {
      if (!window.confirm('Envoyer maintenant le rappel de la prochaine réunion aux membres du CA ?')) return;
      try {
        const r = await actions.appeler('admin_ca_envoyer_maintenant');
        actions.toast(`Rappel envoyé à ${r.destinataires} membre${r.destinataires > 1 ? 's' : ''} du CA.`);
      } catch (e) { actions.toast(e.message); }
    }
  });
  racine.addEventListener('submit', async (ev) => {
    const f = ev.target;
    if (f.id === 'form-reunion') {
      ev.preventDefault();
      const reunion = { id: f.dataset.id || undefined, date: f.date.value, heure: f.heure.value, lieu: f.lieu.value, ordre_du_jour: f.ordre_du_jour.value };
      try {
        await actions.appeler('admin_ca_enregistrer', { reunion });
        actions.toast('Réunion enregistrée.');
        reafficher({ edition: null });
      } catch (e) { actions.toast(e.message); }
    }
    if (f.id === 'form-ca-reglages') {
      ev.preventDefault();
      const reglages = {
        dans_dates: f.dans_dates.checked, rappel_actif: f.rappel_actif.checked, rappel_jours: f.rappel_jours.value, rappel_heure: f.rappel_heure.value,
        rappel_objet: f.rappel_objet.value, rappel_texte: f.rappel_texte.value, whatsapp_actif: f.whatsapp_actif.checked,
        whatsapp_responsables: [...f.querySelectorAll('[name="whatsapp_responsables"]:checked')].map((c) => c.value), whatsapp_texte: f.whatsapp_texte.value,
      };
      try {
        await actions.appeler('admin_ca_reglages', { reglages });
        actions.toast('Réglages du CA enregistrés.');
        reafficher({});
      } catch (e) { actions.toast(e.message); }
    }
  });
}
