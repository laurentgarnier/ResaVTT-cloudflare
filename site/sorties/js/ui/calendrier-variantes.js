// Mise en page « Agenda », à côté de la mise en page classique (la frise a été retirée le 28/11/2026) :
// - agenda : une liste qui part d'aujourd'hui, mes sorties en tête, l'heure en premier, les jours vides sur une ligne.
import { echapper } from '../logique/html.js';
import { libelleJour, jourSemaine } from '../logique/dates.js';
import { mm, vent, heuresRepliables, inscritsSortie, ligneLieu, badgeSortie, lienSortie } from './calendrier.js';

const JOURS_COURTS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function libelleCourt(date) {
  return `${JOURS_COURTS[jourSemaine(date)]} ${Number(date.slice(8, 10))}`;
}

function resumeJour(jour) {
  const actives = jour.sorties.filter((s) => s.statut !== 'annulee');
  const n = actives.reduce((t, s) => t + s.inscrits.length, 0);
  if (!jour.sorties.length) return 'Aucune sortie';
  return `${actives.length} sortie${actives.length > 1 ? 's' : ''} · ${n} inscrit${n > 1 ? 's' : ''}`;
}

// ——— Agenda ———

function meteoMini(meteoParDate, jour) {
  const m = meteoParDate && meteoParDate[jour.date];
  if (!m) return '';
  const plage = (p) => (p ? `${p.emoji} ${p.tmin === p.tmax ? p.tmin : `${p.tmin}–${p.tmax}`}° · 💧${mm(p.pluie_mm)} · ${vent(p.vent_max, p.vent_dir, p.vent_cardinal)}` : '—');
  return `<span class="meteo-mini"><span class="plage"><small>Matin</small> ${plage(m.matin)}</span><span class="plage"><small>Ap.-midi</small> ${plage(m.apres_midi)}</span></span>`;
}

function ligneSortie(s) {
  const moi = s.inscrits.some((i) => i.a_moi);
  const details = [s.km && `${echapper(s.km)} km`, s.dplus && `${echapper(s.dplus)} m D+`].filter(Boolean).join(' · ');
  return `<a class="ligne-sortie${moi ? ' moi' : ''}${s.statut === 'annulee' ? ' annulee' : ''}" href="${lienSortie(s.id)}">
    <span class="heure${s.modifie_par && s.type === 'recurrente' ? ' modifie' : ''}"${s.modifie_par && s.type === 'recurrente' ? ` title="modifié par ${echapper(s.modifie_par)}"` : ''}>${echapper(s.heure)}</span>
    <span class="corps">
      <span class="srow"><span class="st">${echapper(s.titre)}</span>${badgeSortie(s)}</span>
      ${ligneLieu(s, [details, s.nb_messages ? `💬 ${s.nb_messages}` : ''])}
      ${s.statut === 'annulee'
    ? `<span class="meta">Motif : ${echapper(s.motif_annulation || 'non précisé')}</span>`
    : inscritsSortie(s)}
    </span>
  </a>`;
}

// Chaque jour à venir, avec ou sans sortie, a sa météo heure par heure, dépliée pour aujourd'hui.
function blocJourAgenda(cal, jour, meteoParDate, heuresDe) {
  const aujourdhui = jour.date === cal.aujourdhui;
  const creer = jour.passe ? '' : `<a class="creer-mini" href="#/creer/${jour.date}">+ Créer</a>`;
  const heures = jour.passe ? '' : heuresRepliables(heuresDe(jour.date), aujourdhui);
  if (!jour.sorties.length) {
    return `<div id="jour-${jour.date}" class="jour-vide"><span><b>${echapper(libelleJour(jour.date))}</b>${aujourdhui ? ' · aujourd\'hui' : ''}</span><span class="mut">Aucune sortie</span>${creer}${jour.passe ? '' : meteoMini(meteoParDate, jour)}${heures}</div>`;
  }
  return `<section id="jour-${jour.date}" class="agenda-jour${aujourdhui ? ' aujourdhui' : ''}${jour.passe ? ' passe' : ''}">
    <header class="agenda-tete">
      <span class="date">${echapper(libelleJour(jour.date))}${aujourdhui ? ' <span class="pastille-jour">Aujourd\'hui</span>' : ''}</span>
      ${jour.passe ? '' : meteoMini(meteoParDate, jour)}
    </header>
    ${heures}
    <div class="petit mut">${resumeJour(jour)}</div>
    ${jour.sorties.map(ligneSortie).join('')}
    ${creer}
  </section>`;
}

// Heure de ma sortie ; avec plusieurs départs, l'heure et le lieu de mon départ.
function monDepartCourt(s) {
  if (!s.departs || s.departs.length < 2) return echapper(s.heure);
  const id = (s.inscrits.find((i) => i.a_moi) || {}).depart_id || 'd1';
  const d = s.departs.find((x) => x.id === id) || s.departs[0];
  return `${echapper(d.heure)} ${echapper(d.point_rdv)}`;
}

function mesSorties(cal) {
  const miennes = cal.jours.filter((j) => !j.passe)
    .flatMap((j) => j.sorties.map((s) => ({ ...s, date: j.date })))
    .filter((s) => s.statut !== 'annulee' && s.inscrits.some((i) => i.a_moi));
  if (!miennes.length) return '';
  return `<div class="mes-sorties"><div class="titre-bloc">Mes prochaines sorties</div>
    <div class="mes-sorties-liste">${miennes.map((s) => `<a class="ma-sortie" href="${lienSortie(s.id)}"><b>${libelleCourt(s.date)} · ${monDepartCourt(s)}</b>${echapper(s.titre)}</a>`).join('')}</div>
  </div>`;
}

export function renderAgenda(cal, meteoParDate, heuresDe = () => null) {
  const passes = cal.jours.filter((j) => j.passe);
  const aVenir = cal.jours.filter((j) => !j.passe);
  return `<section class="agenda">
    ${mesSorties(cal)}
    ${passes.length ? `<details class="jours-passes"><summary>Jours passés (${passes.length})</summary>${passes.map((j) => blocJourAgenda(cal, j, meteoParDate, heuresDe)).join('')}</details>` : ''}
    <div class="agenda-jours">${aVenir.map((j) => blocJourAgenda(cal, j, meteoParDate, heuresDe)).join('')}</div>
  </section>`;
}
