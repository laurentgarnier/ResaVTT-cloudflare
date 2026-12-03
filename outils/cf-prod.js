// Mise en service de la production (compte CorbasVTT) : base D1 « mobileapp » initialisée à partir du réglage de l'essai.
//   ADMIN_NOM=… ADMIN_TEL=… ADMIN_EMAIL=… MAIL_EXPEDITEUR=… node outils/cf-prod.js initialiser   (npm run cf:prod:initialiser)
//   Envoi des mails par Brevo par défaut (adresse d'expédition validée dans Brevo) ; MAIL_FOURNISSEUR=google pour la
//   passerelle Apps Script (URL_PASSERELLE de [env.prod.vars]). Posé dès le départ : le premier code de connexion en dépend.
// Recopie l'onglet Paramètres (sauf les adresses, vidées, et l'adresse de l'appli, celle de la prod) et les textes des
// messages (Modeles), et crée le premier administrateur (seul adhérent ; les autres : npm run cf:adherents:importer).
// Rien d'autre : ni sortie, ni récurrence, ni compte. Refuse si la prod contient déjà des sorties, des comptes ou des
// adhérents, et demande de taper « PROD ».
import { writeFileSync, mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sqlDonnees } from './cf-donnees.js';
import { normaliserTelephone } from '../site/sorties/js/logique/telephone.js';

export const BASE_PROD = 'mobileapp';
export const URL_SITE_PROD = 'https://mobileapp.corbasvtt.workers.dev/sorties/';
// Adresses propres au test (testeurs, porteur) : à ressaisir en prod dans ⚙ Admin → Paramètres.
export const PARAMETRES_VIDES_EN_PROD = ['adresse_liste', 'destinataires_whatsapp', 'whatsapp_numero', 'email_alertes', 'mail_expediteur', 'contact_rgpd'];
// Réglages abandonnés (gestionnaires de la remorque : désormais le statut « Admin remorque » des adhérents).
const PARAMETRES_ABANDONNES = ['remorque_gestionnaires'];

export function reglagesMailProd(mail = {}) {
  const fournisseur = mail.fournisseur || 'brevo';
  if (!['brevo', 'google'].includes(fournisseur)) throw new Error('MAIL_FOURNISSEUR : « brevo » ou « google ».');
  const expediteur = String(mail.expediteur || '').trim().toLowerCase();
  if (fournisseur === 'brevo' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(expediteur)) {
    throw new Error("Envoi par Brevo : renseignez MAIL_EXPEDITEUR (adresse d'expédition validée dans Brevo).");
  }
  return [{ cle: 'mail_fournisseur', valeur: fournisseur }, { cle: 'mail_expediteur', valeur: fournisseur === 'brevo' ? expediteur : '' }];
}

export function donneesInitialesProd(parametres, modeles, admin, mail) {
  const telephone = normaliserTelephone(String(admin?.telephone || ''));
  if (!telephone || !admin.nom) throw new Error('Premier administrateur : renseignez ADMIN_NOM, ADMIN_TEL (et ADMIN_EMAIL).');
  const reglagesMail = reglagesMailProd(mail);
  const p = parametres
    .filter((l) => l.cle && !PARAMETRES_ABANDONNES.includes(l.cle))
    .map((l) => ({ cle: l.cle, valeur: PARAMETRES_VIDES_EN_PROD.includes(l.cle) ? '' : String(l.valeur ?? '') }))
    .filter((l) => !['url_appli', 'remorque_active', 'mail_fournisseur', 'mail_expediteur'].includes(l.cle));
  p.push({ cle: 'url_appli', valeur: URL_SITE_PROD }, { cle: 'remorque_active', valeur: 'non' }, ...reglagesMail);
  return {
    tables: {
      Parametres: p,
      Modeles: modeles.filter((l) => l.cle).map((l) => ({ cle: l.cle, valeur: String(l.valeur ?? '') })),
      Adherents: [{ nom: admin.nom, telephone, email: String(admin.email || '').toLowerCase(), actif: true, admin: true, admin_remorque: false }],
    },
  };
}

// Base neuve : sqlDonnees crée les tables, vide tout puis insère paramètres et textes.
export function sqlInitialisationProd(parametres, modeles, admin, mail) {
  return sqlDonnees(donneesInitialesProd(parametres, modeles, admin, mail));
}

const wrangler = (args, options = {}) => spawnSync('npx', ['--yes', 'wrangler@4', ...args], { shell: true, encoding: 'utf8', ...options });

// Lignes d'une requête SELECT (cellules encodées en JSON par le dépôt D1).
function lire(base, sql, env) {
  const r = wrangler(['d1', 'execute', base, '--remote', '--json', '--command', `"${sql}"`, '-c', 'worker/wrangler.toml', ...(env ? ['--env', env] : [])]);
  if (r.status !== 0) {
    if (/no such table/i.test(r.stdout + r.stderr)) return [];
    throw new Error(`Lecture impossible de ${base} :\n${r.stderr || r.stdout}`);
  }
  const lignes = JSON.parse(r.stdout.slice(r.stdout.indexOf('[')))[0].results;
  return lignes.map((l) => Object.fromEntries(Object.entries(l).map(([k, v]) => {
    try { return [k, v == null ? '' : JSON.parse(v)]; } catch (e) { return [k, v]; }
  })));
}

async function initialiser() {
  const admin = { nom: process.env.ADMIN_NOM, telephone: process.env.ADMIN_TEL, email: process.env.ADMIN_EMAIL };
  const mail = { fournisseur: process.env.MAIL_FOURNISSEUR, expediteur: process.env.MAIL_EXPEDITEUR };
  donneesInitialesProd([], [], admin, mail); // vérifie administrateur et envoi des mails avant toute lecture
  const dejaLa = lire(BASE_PROD, 'SELECT (SELECT COUNT(*) FROM Sorties) + (SELECT COUNT(*) FROM Jetons) + (SELECT COUNT(*) FROM Adherents) AS n', 'prod');
  if (dejaLa.length && Number(dejaLa[0].n) > 0) {
    console.log('La base de prod contient déjà des sorties, des comptes ou des adhérents : initialisation refusée, rien n\'a été modifié.');
    return;
  }
  const parametres = lire('resavtt-essai', 'SELECT cle, valeur FROM Parametres');
  const modeles = lire('resavtt-essai', 'SELECT cle, valeur FROM Modeles');
  console.log(`Base de test : ${parametres.length} paramètres, ${modeles.length} textes. Vidés en prod : ${PARAMETRES_VIDES_EN_PROD.join(', ')}.`);
  const question = createInterface({ input: process.stdin, output: process.stdout });
  const reponse = await question.question(`Initialiser la base de PRODUCTION avec ces paramètres, ces textes et ${admin.nom} comme administrateur ? Tapez « PROD » : `);
  question.close();
  if (reponse.trim() !== 'PROD') { console.log("Abandon : rien n'a été modifié."); return; }
  mkdirSync('.wrangler', { recursive: true });
  writeFileSync('.wrangler/init-prod.sql', sqlInitialisationProd(parametres, modeles, admin, mail));
  const r = wrangler(['d1', 'execute', BASE_PROD, '--remote', '--file', '.wrangler/init-prod.sql', '-c', 'worker/wrangler.toml', '--env', 'prod'], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
  console.log('Prod initialisée. Ensuite : importer les adhérents (npm run cf:adherents:importer), puis ressaisir dans ⚙ Admin → Paramètres : liste de diffusion, destinataires WhatsApp, alertes.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv[2] !== 'initialiser') { console.error('Usage : node outils/cf-prod.js initialiser'); process.exit(1); }
  initialiser().catch((e) => { console.error(e.message); process.exit(1); });
}
