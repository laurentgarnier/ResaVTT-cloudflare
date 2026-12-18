// Onglet « Adhérents » de l'administration (appli autonome) : recherche, liste, création, modification, suppression.
import { echapper } from '../logique/html.js';

export function telephoneAffiche(tel) {
  const m = /^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(tel));
  return m ? `0${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}` : String(tel);
}

const marque = (oui) => (oui ? '<span class="statut-oui" aria-label="oui">✓</span>' : '<span class="statut-non" aria-label="non">—</span>');
const nomReel = (a) => [a.prenom, a.nom_famille].map((x) => String(x || '').trim()).filter(Boolean).join(' ');
const coche = (nom, libelle, oui) => `<label class="case"><input type="checkbox" name="${nom}"${oui ? ' checked' : ''}> ${libelle}</label>`;

function formulaire(a) {
  const nouveau = !a.telephone;
  return `<form class="bloc" id="form-adherent" data-original="${echapper(a.telephone || '')}">
    <h3>${nouveau ? '+ Nouvel adhérent' : `✎ Modifier ${echapper(a.nom)}`}</h3>
    <label for="adh-nom">Pseudo (nom affiché dans l'appli)</label><input id="adh-nom" name="nom" value="${echapper(a.nom || '')}" maxlength="60" required>
    <div class="ligne2">
      <div><label for="adh-prenom">Prénom</label><input id="adh-prenom" name="prenom" value="${echapper(a.prenom || '')}" maxlength="60" autocomplete="off"></div>
      <div><label for="adh-nom-famille">Nom</label><input id="adh-nom-famille" name="nom_famille" value="${echapper(a.nom_famille || '')}" maxlength="60" autocomplete="off"></div>
    </div>
    <p class="meta">Prénom et nom : vus seulement par les administrateurs, pour savoir qui se cache derrière le pseudo. L'adhérent ne les voit pas et ne peut pas les modifier.</p>
    <div class="ligne2">
      <div><label for="adh-tel">Téléphone</label><input id="adh-tel" name="telephone" type="tel" value="${echapper(a.telephone ? telephoneAffiche(a.telephone) : '')}" placeholder="06 12 34 56 78" required></div>
      <div><label for="adh-mail">Email</label><input id="adh-mail" name="email" type="email" value="${echapper(a.email || '')}" placeholder="prenom@exemple.fr"></div>
    </div>
    <div class="statuts-adherent">
      ${coche('actif', 'Actif (peut se connecter)', nouveau ? true : a.actif)}
      ${coche('admin', "Administrateur de l'appli", a.admin)}
      ${coche('admin_remorque', 'Gestionnaire de la remorque', a.admin_remorque)}
      ${coche('membre_ca', 'Membre du CA', a.membre_ca)}
    </div>
    <p class="meta">L'email sert aux codes d'accès des administrateurs et aux mails de la remorque.</p>
    <div class="actions"><button class="btn p" type="submit">Enregistrer</button><button class="btn o" type="button" data-action="annuler-adherent">Annuler</button></div>
  </form>`;
}

// edition : null (liste seule), '' (nouvel adhérent) ou le numéro de l'adhérent à modifier.
export function renderAdherents(d, { edition = null } = {}) {
  const liste = d.adherents || [];
  const actifs = liste.filter((a) => a.actif).length;
  const enCours = edition === null ? null : (liste.find((a) => a.telephone === edition) || {});
  const lignes = liste.map((a) => `<tr class="ligne-adherent${a.actif ? '' : ' inactif'}" data-telephone="${echapper(a.telephone)}" data-recherche="${echapper(`${a.nom} ${nomReel(a)} ${a.telephone} ${telephoneAffiche(a.telephone)} ${a.email}`.toLowerCase())}">
      <td><b>${echapper(a.nom)}</b>${nomReel(a) ? `<span class="nom-reel">${echapper(nomReel(a))}</span>` : ''}</td><td class="tel">${echapper(telephoneAffiche(a.telephone))}</td><td>${echapper(a.email || '')}</td>
      <td>${marque(a.actif)}</td><td>${marque(a.admin)}</td><td>${marque(a.admin_remorque)}</td><td>${marque(a.membre_ca)}</td>
      <td class="actions-ligne"><button type="button" data-modifier="${echapper(a.telephone)}" title="Modifier" aria-label="Modifier ${echapper(a.nom)}">✎</button><button type="button" class="retirer" data-supprimer="${echapper(a.telephone)}" data-nom="${echapper(a.nom)}" title="Supprimer" aria-label="Supprimer ${echapper(a.nom)}">✕</button></td>
    </tr>`).join('');
  return `${enCours ? formulaire(enCours) : ''}
    <div class="outils-adherents">
      <input id="recherche-adherents" type="search" placeholder="Rechercher : pseudo, nom, téléphone, email" aria-label="Rechercher un adhérent">
      <button type="button" class="btn p" data-action="nouvel-adherent">+ Nouvel adhérent</button>
    </div>
    <p class="meta">${liste.length} adhérent${liste.length > 1 ? 's' : ''}, dont ${actifs} actif${actifs > 1 ? 's' : ''}.</p>
    <div class="tableau-adherents"><table>
      <thead><tr><th>Pseudo</th><th>Téléphone</th><th>Email</th><th>Actif</th><th>Admin appli</th><th>Admin remorque</th><th>CA</th><th class="actions-ligne"><span class="masque">Actions</span></th></tr></thead>
      <tbody>${lignes}</tbody>
    </table></div>`;
}

const ouiCase = (f, nom) => f.querySelector(`[name="${nom}"]`).checked;

export function brancherAdherents(racine, actions, reafficher) {
  racine.addEventListener('input', (ev) => {
    if (ev.target.id !== 'recherche-adherents') return;
    const q = ev.target.value.trim().toLowerCase();
    racine.querySelectorAll('.ligne-adherent').forEach((l) => { l.hidden = Boolean(q) && !l.dataset.recherche.includes(q); });
  });
  racine.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.action === 'nouvel-adherent') { reafficher({ edition: '' }); window.scrollTo(0, 0); }
    if (b.dataset.action === 'annuler-adherent') reafficher({ edition: null });
    if (b.dataset.modifier) { reafficher({ edition: b.dataset.modifier }); window.scrollTo(0, 0); }
    if (b.dataset.supprimer && window.confirm(`Supprimer ${b.dataset.nom} ? Ses comptes et ses inscriptions à venir seront effacés. C'est définitif.`)) {
      try {
        await actions.appeler('adherent_supprimer', { telephone: b.dataset.supprimer });
        actions.toast(`${b.dataset.nom} est supprimé.`);
        reafficher({ edition: null });
      } catch (e) { actions.toast(e.message); }
    }
  });
  racine.addEventListener('submit', async (ev) => {
    if (ev.target.id !== 'form-adherent') return;
    ev.preventDefault();
    const f = ev.target;
    try {
      await actions.appeler('adherent_enregistrer', {
        original: f.dataset.original || undefined,
        nom: f.nom.value, prenom: f.prenom.value, nom_famille: f.nom_famille.value, telephone: f.telephone.value, email: f.email.value,
        actif: ouiCase(f, 'actif'), admin: ouiCase(f, 'admin'), admin_remorque: ouiCase(f, 'admin_remorque'), membre_ca: ouiCase(f, 'membre_ca'),
      });
      actions.toast('Adhérent enregistré.');
      reafficher({ edition: null });
    } catch (e) { actions.toast(e.message); }
  });
}
