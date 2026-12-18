// Dates à retenir : écran des adhérents (annonces en cartes, date en feuille d'agenda).
import { echapper } from '../logique/html.js';
import { feuilleAgenda, badgeEcheance } from '../logique/evenements.js';

// Feuille d'agenda : anneaux, bandeau du jour, gros numéro, mois et année.
export function renderFeuille(date, dateFin) {
  const f = feuilleAgenda(date, dateFin);
  return `<div class="feuille-agenda" aria-hidden="true"><span class="anneau"></span><span class="anneau"></span><span class="haut">${echapper(f.haut)}</span><span class="numero${f.numero.length > 2 ? ' long' : ''}">${echapper(f.numero)}</span><span class="bas">${echapper(f.bas)}</span></div>`;
}

const texteAvecLignes = (t) => echapper(t).replace(/\r?\n/g, '<br>');

function carte(e, aujourdhui) {
  const f = feuilleAgenda(e.date, e.date_fin);
  const vignette = e.image
    ? `<button type="button" class="vignette" data-image="${echapper(e.id)}" aria-label="Agrandir l'image : ${echapper(e.titre)}"><img src="${echapper(e.image)}" alt="" loading="lazy"></button>`
    : '';
  return `<article class="evenement${e.ca ? ' evenement-ca' : ''}">
    <h3 class="evenement-titre">${echapper(e.titre)}</h3>
    <div class="evenement-corps">
      ${renderFeuille(e.date, e.date_fin)}
      <div class="evenement-texte">
        <span class="visuellement-cache">${echapper(`${f.haut} ${f.numero} ${f.bas}`)}</span>
        <span class="badge-echeance">${echapper(badgeEcheance(e.date, e.date_fin, aujourdhui))}</span>
        ${e.texte ? `<p>${texteAvecLignes(e.texte)}</p>` : ''}
        ${e.ordre_du_jour ? `<p class="ordre-du-jour"><span class="meta">Ordre du jour</span><br>${texteAvecLignes(e.ordre_du_jour)}</p>` : ''}
      </div>
      ${vignette}
    </div>
  </article>`;
}

export function renderDates(d) {
  const liste = d.evenements || [];
  return `<section class="dates-a-retenir">
    <h1>Dates à retenir</h1>
    ${liste.length ? liste.map((e) => carte(e, d.aujourdhui)).join('') : '<p class="mut">Aucune date à retenir pour le moment.</p>'}
  </section>`;
}

// Toucher une vignette : l'image en grand, fermée par un toucher ou la touche Échap.
export function brancherDates(racine, d) {
  racine.addEventListener('click', (ev) => {
    const b = ev.target.closest('.vignette[data-image]');
    if (!b) return;
    const e = (d.evenements || []).find((x) => x.id === b.dataset.image);
    if (!e || !e.image) return;
    const dlg = document.createElement('dialog');
    dlg.className = 'image-grande';
    dlg.innerHTML = `<img src="${echapper(e.image)}" alt="${echapper(e.titre)}"><button type="button" class="fermer" aria-label="Fermer">✕</button>`;
    dlg.addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => dlg.remove());
    document.body.appendChild(dlg);
    dlg.showModal();
  });
}

// ——— Onglet Admin « Dates » : option, liste, saisie ———
const dateCourte = (iso) => { const [a, m, j] = String(iso).split('-'); return `${j}/${m}/${a}`; };
function periodeCourte(e) {
  if (!e.date_fin) return dateCourte(e.date);
  const [a] = e.date.split('-');
  const [af] = e.date_fin.split('-');
  return a === af ? `${dateCourte(e.date).slice(0, 5)} → ${dateCourte(e.date_fin)}` : `${dateCourte(e.date)} → ${dateCourte(e.date_fin)}`;
}

const ligneAdmin = (e) => `<li class="ligne-evenement">
    <span class="quand">${echapper(periodeCourte(e))}</span>
    <span class="quoi">${echapper(e.titre)}${e.a_image ? ' <span aria-label="avec image" title="Avec image">🖼</span>' : ''}</span>
    <button type="button" data-modifier-evenement="${echapper(e.id)}" title="Modifier" aria-label="Modifier ${echapper(e.titre)}">✎</button>
  </li>`;

function formulaireEvenement(e) {
  const nouveau = !e.id;
  return `<form class="bloc" id="form-evenement" data-id="${echapper(e.id || '')}">
    <h3>${nouveau ? '+ Nouvel évènement' : `✎ Modifier « ${echapper(e.titre)} »`}</h3>
    <label for="ev-titre">Titre</label><input id="ev-titre" name="titre" value="${echapper(e.titre || '')}" maxlength="80" required>
    <div class="ligne2">
      <div><label for="ev-date">Date</label><input id="ev-date" name="date" type="date" value="${echapper(e.date || '')}" required></div>
      <div><label for="ev-fin">Date de fin</label><input id="ev-fin" name="date_fin" type="date" value="${echapper(e.date_fin || '')}"></div>
    </div>
    <p class="meta">Date de fin : seulement si l'évènement dure plusieurs jours (week-end, séjour).</p>
    <label for="ev-texte">Texte</label><textarea id="ev-texte" name="texte" rows="5" maxlength="2000">${echapper(e.texte || '')}</textarea>
    <label for="ev-image">Image (facultative)</label>
    <div class="choix-image">
      <span class="apercu-image"${e.image ? '' : ' hidden'}>${e.image ? `<img src="${echapper(e.image)}" alt="">` : ''}</span>
      <input id="ev-image" type="file" accept="image/*">
      <button type="button" class="btn o" data-action="retirer-image"${e.image ? '' : ' hidden'}>Retirer l'image</button>
    </div>
    <p class="meta">La photo est réduite avant l'envoi ; dans la liste des adhérents, elle apparaît en vignette carrée.</p>
    <div class="actions">
      <button class="btn p" type="submit">Enregistrer</button>
      <button class="btn o" type="button" data-action="annuler-evenement">Annuler</button>
      ${nouveau ? '' : `<button class="btn o retirer" type="button" data-supprimer-evenement="${echapper(e.id)}">Supprimer</button>`}
    </div>
  </form>`;
}

// edition : null (liste seule), '' (nouvel évènement) ou l'id de l'évènement à modifier.
export function renderAdminDates(d, { edition = null } = {}) {
  const liste = d.evenements || [];
  const avenir = liste.filter((e) => (e.date_fin || e.date) >= d.aujourdhui);
  const passes = liste.filter((e) => (e.date_fin || e.date) < d.aujourdhui).reverse();
  const enCours = edition === null ? null : (liste.find((e) => e.id === edition) || {});
  return `${enCours ? formulaireEvenement(enCours) : ''}
    <form class="bloc" id="form-dates-reglages">
      <h3>Dates à retenir</h3>
      <label class="case"><input type="checkbox" name="dates_active" value="oui"${d.active ? ' checked' : ''}> Afficher les dates à retenir (bouton Dates pour tous les adhérents)</label>
      <p class="meta">Vous pouvez préparer les évènements avant d'ouvrir la page aux adhérents.</p>
    </form>
    <div class="bloc">
      <div class="entete-bloc"><h3>Évènements à venir</h3><button type="button" class="btn p" data-action="nouvel-evenement">+ Ajouter</button></div>
      ${avenir.length ? `<ul class="liste-evenements">${avenir.map(ligneAdmin).join('')}</ul>` : '<p class="mut">Aucun évènement à venir.</p>'}
      ${passes.length ? `<details class="evenements-passes"><summary>${passes.length} évènement${passes.length > 1 ? 's' : ''} passé${passes.length > 1 ? 's' : ''}</summary><ul class="liste-evenements">${passes.map(ligneAdmin).join('')}</ul></details>` : ''}
    </div>`;
}

// Photo réduite dans le navigateur (plus grand côté 1000 px, JPEG 0,8), sans la couper.
export function reduireImage(fichier, cote = 1000) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, cote / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * k);
      canvas.height = Math.round(img.naturalHeight * k);
      const c = canvas.getContext('2d');
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible : choisissez une photo JPEG ou PNG.')); };
    img.src = url;
  });
}

export function brancherAdminDates(racine, actions, d, reafficher) {
  // Image du formulaire : undefined = gardée, '' = retirée, data URL = nouvelle.
  let image;
  const apercu = (src) => {
    const a = racine.querySelector('.apercu-image');
    a.hidden = !src;
    a.innerHTML = src ? `<img src="${echapper(src)}" alt="">` : '';
    racine.querySelector('[data-action="retirer-image"]').hidden = !src;
  };
  racine.addEventListener('change', async (ev) => {
    if (ev.target.name === 'dates_active') {
      try {
        await actions.appeler('admin_enregistrer', { parametres: { dates_active: ev.target.checked ? 'oui' : 'non' } });
        actions.toast(ev.target.checked ? 'Dates à retenir affichées aux adhérents.' : 'Dates à retenir masquées.');
      } catch (e) { ev.target.checked = !ev.target.checked; actions.toast(e.message); }
      return;
    }
    if (ev.target.id === 'ev-image' && ev.target.files[0]) {
      try {
        image = await reduireImage(ev.target.files[0]);
        apercu(image);
      } catch (e) { actions.toast(e.message); }
    }
  });
  racine.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.action === 'nouvel-evenement') { reafficher({ edition: '' }); window.scrollTo(0, 0); }
    if (b.dataset.action === 'annuler-evenement') reafficher({ edition: null });
    if (b.dataset.modifierEvenement) { reafficher({ edition: b.dataset.modifierEvenement }); window.scrollTo(0, 0); }
    if (b.dataset.action === 'retirer-image') { image = ''; racine.querySelector('#ev-image').value = ''; apercu(''); }
    if (b.dataset.supprimerEvenement) {
      const e = (d.evenements || []).find((x) => x.id === b.dataset.supprimerEvenement);
      if (!window.confirm(`Supprimer « ${e ? e.titre : ''} » ? C'est définitif.`)) return;
      try {
        await actions.appeler('admin_evenement_supprimer', { id: b.dataset.supprimerEvenement });
        actions.toast('Évènement supprimé.');
        reafficher({ edition: null });
      } catch (err) { actions.toast(err.message); }
    }
  });
  racine.addEventListener('submit', async (ev) => {
    if (ev.target.id === 'form-dates-reglages') { ev.preventDefault(); return; }
    if (ev.target.id !== 'form-evenement') return;
    ev.preventDefault();
    const f = ev.target;
    const evenement = { id: f.dataset.id || undefined, titre: f.titre.value, date: f.date.value, date_fin: f.date_fin.value, texte: f.texte.value };
    if (image !== undefined) evenement.image = image;
    try {
      await actions.appeler('admin_evenement_enregistrer', { evenement });
      actions.toast('Évènement enregistré.');
      reafficher({ edition: null });
    } catch (e) { actions.toast(e.message); }
  });
}
