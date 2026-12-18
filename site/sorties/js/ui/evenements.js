// Dates à retenir : écran des adhérents (annonces en cartes, date en feuille d'agenda).
import { echapper } from '../logique/html.js';
import { feuilleAgenda, badgeEcheance } from '../logique/evenements.js';

// Feuille d'agenda : anneaux, bandeau du jour, gros numéro, mois et année.
export function renderFeuille(date, dateFin) {
  const f = feuilleAgenda(date, dateFin);
  return `<div class="feuille-agenda" aria-hidden="true"><span class="anneau"></span><span class="anneau"></span><span class="haut">${echapper(f.haut)}</span><span class="numero">${echapper(f.numero)}</span><span class="bas">${echapper(f.bas)}</span></div>`;
}

const texteAvecLignes = (t) => echapper(t).replace(/\r?\n/g, '<br>');

function carte(e, aujourdhui) {
  const f = feuilleAgenda(e.date, e.date_fin);
  const vignette = e.image
    ? `<button type="button" class="vignette" data-image="${echapper(e.id)}" aria-label="Agrandir l'image : ${echapper(e.titre)}"><img src="${echapper(e.image)}" alt="" loading="lazy"></button>`
    : '';
  return `<article class="evenement">
    <h3 class="evenement-titre">${echapper(e.titre)}</h3>
    <div class="evenement-corps">
      ${renderFeuille(e.date, e.date_fin)}
      <div class="evenement-texte">
        <span class="visuellement-cache">${echapper(`${f.haut} ${f.numero} ${f.bas}`)}</span>
        <span class="badge-echeance">${echapper(badgeEcheance(e.date, e.date_fin, aujourdhui))}</span>
        ${e.texte ? `<p>${texteAvecLignes(e.texte)}</p>` : ''}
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
