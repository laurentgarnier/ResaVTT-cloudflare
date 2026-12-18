// Dates à retenir : textes de la feuille d'agenda et du badge d'échéance (dates AAAA-MM-JJ).
import { jourSemaine } from './dates.js';

const JOURS_EV = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const JOURS_COURTS_EV = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const MOIS_EV = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const partiesEv = (d) => { const [a, m, j] = d.split('-').map(Number); return { a, m, j }; };
const majusculeEv = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const ecartJoursEv = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

// Feuille d'agenda : nom du jour (ou « Week-end », « Sam. → lun. »), numéro(s) du jour, mois et année.
export function feuilleAgenda(date, dateFin = '') {
  const d = partiesEv(date);
  if (!dateFin || dateFin === date) return { haut: JOURS_EV[jourSemaine(date)], numero: String(d.j), bas: `${MOIS_EV[d.m - 1]} ${d.a}` };
  const f = partiesEv(dateFin);
  const weekEnd = jourSemaine(date) === 5 && ecartJoursEv(date, dateFin) <= 2;
  const haut = weekEnd ? 'Week-end' : `${majusculeEv(JOURS_COURTS_EV[jourSemaine(date)])} → ${JOURS_COURTS_EV[jourSemaine(dateFin)]}`;
  let bas;
  if (d.a !== f.a) bas = `${MOIS_EV[d.m - 1]} ${d.a}-${MOIS_EV[f.m - 1]} ${f.a}`;
  else if (d.m !== f.m) bas = `${MOIS_EV[d.m - 1]}-${MOIS_EV[f.m - 1]} ${d.a}`;
  else bas = `${MOIS_EV[d.m - 1]} ${d.a}`;
  return { haut, numero: `${d.j}-${f.j}`, bas };
}

// Badge : « en cours », « aujourd'hui », « demain », « dans N jours » (jusqu'à 60), puis « dans N mois ».
export function badgeEcheance(date, dateFin, aujourdhui) {
  if (date < aujourdhui && (dateFin || date) >= aujourdhui) return 'en cours';
  const n = ecartJoursEv(aujourdhui, date);
  if (n <= 0) return "aujourd'hui";
  if (n === 1) return 'demain';
  if (n <= 60) return `dans ${n} jours`;
  return `dans ${Math.round(n / 30.44)} mois`;
}
