// Configuration de l'appli. Le même site sert trois environnements, reconnus à l'adresse où il est ouvert :
//   - prod : mobileapp.corbasvtt.workers.dev (compte Cloudflare du club) → API de prod, vrais adhérents, sans indice de démo ;
//   - dev : resavtt-dev-site.lologar69.workers.dev → API de dev (adhérents en base, faux adhérents) ;
//   - essai : toute autre adresse (démo GitHub, resavtt-essai-site) → API d'essai, adhérents du fichier Google.
// En local (localhost), l'appli parle au serveur de développement (outils/serveur-dev.js) sur /api,
// sauf si localStorage['sorties-vtt-api'] contient une autre URL.
export const API_TEST = 'https://resavtt-essai.lologar69.workers.dev/';
export const API_DEV = 'https://resavtt-dev.lologar69.workers.dev/';
export const API_PROD = 'https://mobileapp-api.corbasvtt.workers.dev/';
const HOTES_PROD = [/(^|\.)corbasvtt\.workers\.dev$/, /(^|\.)corbasvtt\.fr$/];
const HOTE_DEV = 'resavtt-dev-site.lologar69.workers.dev';
const INDICE_DEMO = 'Démo : essayez 06 00 00 00 02 (Ben) ou votre propre numéro (administrateur).';

export function reglagesPour(hote) {
  if (/^(localhost|127\.0\.0\.1)$/.test(hote)) return { environnement: 'local', urlApi: '/api', indiceDemo: INDICE_DEMO };
  if (HOTES_PROD.some((m) => m.test(hote))) return { environnement: 'prod', urlApi: API_PROD, indiceDemo: '' };
  if (hote === HOTE_DEV) return { environnement: 'dev', urlApi: API_DEV, indiceDemo: INDICE_DEMO };
  return { environnement: 'test', urlApi: API_TEST, indiceDemo: INDICE_DEMO };
}

function surcharge() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem('sorties-vtt-api') : null;
  } catch (e) {
    return null;
  }
}

const reglages = reglagesPour(typeof location !== 'undefined' ? location.hostname : '');

export const CONFIG = {
  environnement: reglages.environnement,
  urlApi: surcharge() || reglages.urlApi,
  urlAppli: '',
  indiceDemo: reglages.indiceDemo,
  // Barre de menu fixe en bas (Sorties, Remorque, Admin, profil) : activée sur ce front seulement.
  menuBas: true,
};
