// Mise en service de la production : base D1 de prod initialisée à partir du réglage de la base de test.
//   node outils/cf-prod.js initialiser      (npm run cf:prod:initialiser)
// Recopie l'onglet Paramètres (sauf les adresses, vidées, et l'adresse de l'appli, celle de la prod) et les textes des
// messages (Modeles). Rien d'autre : ni sortie, ni récurrence, ni compte. Refuse si la prod contient déjà des sorties
// ou des comptes, et demande de taper « PROD ».
import { writeFileSync, mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sqlDonnees } from './cf-donnees.js';

export const URL_SITE_PROD = 'https://sorties.corbasvtt.workers.dev/sorties/';
// Adresses propres au test (testeurs, porteur) : à ressaisir en prod dans ⚙ Admin → Paramètres.
export const PARAMETRES_VIDES_EN_PROD = ['adresse_liste', 'destinataires_whatsapp', 'whatsapp_numero', 'email_alertes', 'remorque_gestionnaires', 'contact_rgpd'];

export function donneesInitialesProd(parametres, modeles) {
  const p = parametres
    .filter((l) => l.cle)
    .map((l) => ({ cle: l.cle, valeur: PARAMETRES_VIDES_EN_PROD.includes(l.cle) ? '' : String(l.valeur ?? '') }))
    .filter((l) => !['url_appli', 'remorque_active'].includes(l.cle));
  p.push({ cle: 'url_appli', valeur: URL_SITE_PROD }, { cle: 'remorque_active', valeur: 'non' });
  return { tables: { Parametres: p, Modeles: modeles.filter((l) => l.cle).map((l) => ({ cle: l.cle, valeur: String(l.valeur ?? '') })) } };
}

// Base neuve : sqlDonnees crée les tables, vide tout puis insère paramètres et textes.
export function sqlInitialisationProd(parametres, modeles) {
  return sqlDonnees(donneesInitialesProd(parametres, modeles));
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
  const dejaLa = lire('sorties-prod', 'SELECT (SELECT COUNT(*) FROM Sorties) + (SELECT COUNT(*) FROM Jetons) AS n', 'prod');
  if (dejaLa.length && Number(dejaLa[0].n) > 0) {
    console.log('La base de prod contient déjà des sorties ou des comptes : initialisation refusée, rien n\'a été modifié.');
    return;
  }
  const parametres = lire('resavtt-essai', 'SELECT cle, valeur FROM Parametres');
  const modeles = lire('resavtt-essai', 'SELECT cle, valeur FROM Modeles');
  console.log(`Base de test : ${parametres.length} paramètres, ${modeles.length} textes. Vidés en prod : ${PARAMETRES_VIDES_EN_PROD.join(', ')}.`);
  const question = createInterface({ input: process.stdin, output: process.stdout });
  const reponse = await question.question('Initialiser la base de PRODUCTION avec ces paramètres et ces textes ? Tapez « PROD » : ');
  question.close();
  if (reponse.trim() !== 'PROD') { console.log("Abandon : rien n'a été modifié."); return; }
  mkdirSync('.wrangler', { recursive: true });
  writeFileSync('.wrangler/init-prod.sql', sqlInitialisationProd(parametres, modeles));
  const r = wrangler(['d1', 'execute', 'sorties-prod', '--remote', '--file', '.wrangler/init-prod.sql', '-c', 'worker/wrangler.toml', '--env', 'prod'], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
  console.log('Prod initialisée. À ressaisir dans ⚙ Admin → Paramètres : liste de diffusion, destinataires WhatsApp, alertes, gestionnaires de la remorque.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv[2] !== 'initialiser') { console.error('Usage : node outils/cf-prod.js initialiser'); process.exit(1); }
  initialiser().catch((e) => { console.error(e.message); process.exit(1); });
}
