// Bloc « Départs » commun aux formulaires d'une sortie libre et d'une récurrence : une ligne heure + lieu par départ,
// « + Ajouter un départ », ✕ pour retirer (sauf la première ligne). La première ligne garde les champs heure et
// point_rdv de la sortie ; les suivantes deviennent autres_departs (« HH:MM lieu » par ligne). Aucun contrôle : plusieurs
// départs au même horaire sont permis.
import { echapper } from '../logique/html.js';
import { lignesVersDeparts } from '../logique/departs.js';

function ligne(d, i) {
  const n = i + 1;
  if (i === 0) {
    return `<div class="ligne-depart"><input name="heure" type="time" value="${echapper(d.heure || '')}" required aria-label="Heure du départ ${n}"><input name="point_rdv" value="${echapper(d.point_rdv || '')}" maxlength="120" required aria-label="Lieu du départ ${n}" placeholder="Lieu de rendez-vous"><span></span></div>`;
  }
  return `<div class="ligne-depart"><input name="autre_heure" type="time" value="${echapper(d.heure || '')}" aria-label="Heure du départ ${n}"><input name="autre_lieu" value="${echapper(d.point_rdv || '')}" maxlength="120" aria-label="Lieu du départ ${n}" placeholder="Lieu de rendez-vous"><button type="button" class="retirer-depart" data-action="retirer-depart" title="Retirer ce départ" aria-label="Retirer ce départ">✕</button></div>`;
}

// departs : [{ heure, point_rdv }], au moins un (le premier peut être vide).
export function renderBlocDeparts(departs) {
  const liste = departs.length ? departs : [{ heure: '', point_rdv: '' }];
  return `<div class="bloc-departs">
    <div class="bloc-departs-titre"><b>Départs</b><span>heure et lieu de rendez-vous</span></div>
    <div class="lignes-departs">${liste.map(ligne).join('')}</div>
    <button type="button" class="ajouter-depart" data-action="ajouter-depart">+ Ajouter un départ</button>
  </div>`;
}

// Écoute sur la racine du formulaire : ajouter une ligne (heure du dernier départ proposée), retirer une ligne.
export function brancherBlocDeparts(racine) {
  racine.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-action="ajouter-depart"], [data-action="retirer-depart"]');
    if (!b) return;
    if (b.dataset.action === 'retirer-depart') { b.closest('.ligne-depart').remove(); return; }
    const lignes = b.closest('.bloc-departs').querySelector('.lignes-departs');
    const heures = [...lignes.querySelectorAll('input[type="time"]')].map((x) => x.value).filter(Boolean);
    lignes.insertAdjacentHTML('beforeend', ligne({ heure: heures[heures.length - 1] || '', point_rdv: '' }, lignes.children.length));
    lignes.lastElementChild.querySelector('[name="autre_lieu"]').focus();
  });
}

// Départs saisis : { heure, point_rdv, autres_departs }.
export function lireBlocDeparts(form) {
  const lignes = [...form.querySelectorAll('.bloc-departs .ligne-depart')].map((l) => {
    const [heure, lieu] = l.querySelectorAll('input');
    return { heure: heure.value, point_rdv: lieu.value };
  });
  return lignesVersDeparts(lignes);
}
