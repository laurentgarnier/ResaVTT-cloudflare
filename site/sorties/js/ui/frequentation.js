// Bloc « Fréquentation » de l'onglet Admin Statistiques : période, compteurs, tranches horaires, pages consultées.
import { echapper } from '../logique/html.js';
import { ajouterJours } from '../logique/dates.js';

const RACCOURCIS_FREQ = [['7', '7 jours'], ['30', '30 jours'], ['365', '12 mois']];

// Raccourci de période : les N derniers jours, aujourd'hui compris.
export function periodeFrequentation(n, aujourdhui) {
  return { du: ajouterJours(aujourdhui, -(Number(n) - 1)), au: aujourdhui };
}

const plurielFreq = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

function graphiqueFreq(heures) {
  const max = Math.max(1, ...heures.map((h) => h.adherents + h.reserves));
  const barres = heures.map((h, i) => `<div class="tranche" title="${i} h : ${h.adherents} adhérents, ${h.reserves} accès réservés">`
    + `<i class="res" style="height:${Math.round((h.reserves / max) * 100)}%"></i><i class="adh" style="height:${Math.round((h.adherents / max) * 100)}%"></i></div>`).join('');
  const pic = heures.reduce((m, h, i) => (h.adherents + h.reserves > m.n ? { i, n: h.adherents + h.reserves } : m), { i: -1, n: 0 });
  return `<div class="legende-freq"><span><i class="adh"></i>Adhérents</span><span><i class="res"></i>Accès réservés</span></div>
    <div class="graphique-freq" role="img" aria-label="Visites par tranche horaire">${barres}</div>
    <div class="axe-freq"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>23 h</span></div>
    ${pic.n ? `<p class="meta">Pic : ${pic.i} h – ${pic.i + 1} h (${plurielFreq(pic.n, 'visite')}). Une visite = une personne active pendant une heure.</p>` : ''}`;
}

const lignesPagesFreq = (pages) => pages.map((p) => `<tr><td>${echapper(p.libelle)}</td><td>${p.vues}</td><td>${p.personnes}</td></tr>`).join('');

// options.periode : '7', '30', '365' ou 'choix' (dates saisies).
export function renderFrequentation(f, { periode = '30' } = {}) {
  const vide = !f.adherents.visites && !f.reserves.visites;
  return `<div class="bloc frequentation" id="bloc-frequentation">
    <h3>Fréquentation</h3>
    <nav class="annees">${RACCOURCIS_FREQ.map(([n, l]) => `<a href="#" data-periode="${n}"${periode === n ? ' class="on"' : ''}>${l}</a>`).join('')}</nav>
    <form class="periode-freq" id="form-periode-freq">
      <label>Du <input name="du" type="date" value="${echapper(f.du)}"></label>
      <label>au <input name="au" type="date" value="${echapper(f.au)}"></label>
      <button class="btn o" type="submit">Afficher</button>
    </form>
    <div class="chiffres">
      <div><small>Adhérents</small><b>${f.adherents.personnes}</b> ${f.adherents.personnes > 1 ? 'personnes' : 'personne'}<br><small class="mut">${plurielFreq(f.adherents.visites, 'visite')}</small></div>
      <div><small>Accès réservés (admin, CA)</small><b>${f.reserves.personnes}</b> ${f.reserves.personnes > 1 ? 'personnes' : 'personne'}<br><small class="mut">${plurielFreq(f.reserves.visites, 'visite')}</small></div>
    </div>
    ${vide ? '<p class="mut">Aucune visite sur cette période.</p>' : `<h4>Par tranche horaire</h4>${graphiqueFreq(f.heures)}`}
    <h4>Pages consultées</h4>
    <table class="pages-freq"><thead><tr><th>Page</th><th>Vues</th><th>Personnes</th></tr></thead>
      <tbody><tr class="groupe"><th colspan="3">Pages des adhérents</th></tr>${lignesPagesFreq(f.pages.filter((p) => !p.reservee))}
      <tr class="groupe"><th colspan="3">Pages soumises à autorisation</th></tr>${lignesPagesFreq(f.pages.filter((p) => p.reservee))}</tbody>
    </table>
    <p class="meta">Les personnes sont comptées une seule fois, quel que soit l'appareil. Les visites qui ne touchent que les pages CA ou Admin sont comptées à part.</p>
  </div>`;
}

// changer({ periode, du, au }) : réaffiche le bloc pour la nouvelle période.
export function brancherFrequentation(racine, aujourdhui, changer) {
  racine.addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-periode]');
    if (!a) return;
    ev.preventDefault();
    changer({ periode: a.dataset.periode, ...periodeFrequentation(a.dataset.periode, aujourdhui) });
  });
  racine.addEventListener('submit', (ev) => {
    if (ev.target.id !== 'form-periode-freq') return;
    ev.preventDefault();
    changer({ periode: 'choix', du: ev.target.du.value, au: ev.target.au.value });
  });
}
