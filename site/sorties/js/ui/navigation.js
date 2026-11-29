// Règles de navigation partagées par l'appli.
import { idDuCodeCourt } from '../logique/liens.js';

// Au retour dans l'appli, on ne reconstruit que le calendrier : un écran de saisie (formulaire, message,
// administration) verrait sinon ses champs vidés.
export function reaffichageAutomatiquePermis(hash) {
  return !hash || hash === '#/' || /^#\/jour\//.test(hash);
}

// Un lien reçu (mail, WhatsApp) mène à un écran précis : on y arrive après s'être connecté.
export function destinationApresConnexion(hash) {
  return !hash || hash === '#/deconnexion' ? '#/' : hash;
}

// Calendrier à l'écran : relu régulièrement pour suivre les inscriptions faites depuis d'autres appareils.
export const INTERVALLE_CALENDRIER_MS = 30000;

export function doitRelireCalendrier({ visible, connecte, hash, recuIlYa }) {
  return visible && connecte && reaffichageAutomatiquePermis(hash) && recuIlYa >= INTERVALLE_CALENDRIER_MS - 1000;
}

// Le calendrier n'est redessiné que si ses jours ont changé : sinon rien ne bouge à l'écran.
export function calendrierAChange(avant, apres) {
  return !avant || JSON.stringify(avant.jours) !== JSON.stringify(apres.jours);
}

// Lien court des messages (#/s/<code>) : la fiche de la sortie du calendrier, ou null si elle n'y est plus.
export function destinationLienCourt(cal, code) {
  const id = idDuCodeCourt(cal ? cal.jours : [], code);
  return id ? `#/sortie/${encodeURIComponent(id)}` : null;
}

// Présentation du calendrier : la même pour le logo (#/) et pour le retour depuis une sortie (#/jour/<date>) ;
// date : le jour à montrer (agenda : on y fait défiler ; grille : on y fait défiler ; jour : ce jour-là).
// Classique : sur PC comme sur téléphone, le carrousel des jours (avec leur badge) et en dessous le jour sélectionné.
export function vueDuCalendrier({ disposition, date = null }) {
  if (disposition !== 'classique') return { vue: 'variante', date };
  return { vue: 'jour', date };
}
