// Données de démonstration dans D1, pour l'essai (par défaut) ou le dev (--env dev).
//   essai : la liste des adhérents n'est jamais écrite, elle vient de la passerelle (fichier Google) ;
//   dev : appli autonome, les faux adhérents et le porteur (admin appli et admin remorque) sont écrits dans Adherents.
//   PORTEUR_NOM=… PORTEUR_TEL=… PORTEUR_EMAIL=… node outils/cf-donnees.js demo|vierge [--env dev] [--sans-envoi]
//     demo : jeu de démonstration complet ; vierge : comme une nouvelle installation. Remplacent tout.
//   node outils/cf-donnees.js repartir [--env dev]      (npm run cf:repartir, cf:dev:repartir)
//     repart sans sortie ni récurrence, en gardant Paramètres, textes des messages et comptes (voir sqlRepartir) ;
//     demande de taper « oui », puis supprime aussi les fichiers GPX de KV.
// Écrit .wrangler/donnees.sql puis l'exécute sur la base D1 distante (wrangler d1 execute --remote).
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ONGLETS_TOUS, instructionsCreation, nom, colonnes } from '../worker/depot-d1.js';
import { creerDonneesDemo, creerDonneesVierges } from '../backend/noyau/donnees-demo.js';
import { aujourdhuiLocal } from '../site/sorties/js/logique/dates.js';
import { normaliserTelephone } from '../site/sorties/js/logique/telephone.js';

const litteral = (valeur) => `'${JSON.stringify(valeur).replace(/'/g, "''")}'`;

export const ENVIRONNEMENTS = {
  essai: { base: 'resavtt-essai', env: null, adherentsEnBase: false },
  dev: { base: 'resavtt-dev', env: 'dev', adherentsEnBase: true },
};

// La prod n'a pas de données de démonstration : elle s'initialise avec outils/cf-prod.js.
export function environnementDemande(argv) {
  const i = argv.indexOf('--env');
  if (i < 0) return 'essai';
  if (argv[i + 1] !== 'dev') throw new Error('Seul « --env dev » est possible ici (la prod : npm run cf:prod:initialiser).');
  return 'dev';
}

export function donneesPour(environnement, donnees) {
  if (!ENVIRONNEMENTS[environnement].adherentsEnBase) return donnees;
  const porteur = donnees.adherents.find((a) => a.admin);
  const adherents = donnees.adherents.map((a) => ({
    telephone: a.telephone, nom: a.nom, email: a.email || '', actif: a.actif !== false, admin: a.admin === true, admin_remorque: a === porteur,
  }));
  return { ...donnees, tables: { ...donnees.tables, Adherents: adherents } };
}

const argsEnv = (environnement) => (ENVIRONNEMENTS[environnement].env ? ['--env', ENVIRONNEMENTS[environnement].env] : []);

export function sqlDonnees(donnees) {
  const lignes = [...instructionsCreation()];
  for (const o of ONGLETS_TOUS) lignes.push(`DELETE FROM ${nom(o)}`);
  for (const [o, objets] of Object.entries(donnees.tables)) {
    for (const objet of objets) {
      const cols = colonnes(o).filter((c) => objet[c] !== undefined);
      lignes.push(cols.length
        ? `INSERT INTO ${nom(o)} (${cols.map(nom).join(', ')}) VALUES (${cols.map((c) => litteral(objet[c])).join(', ')})`
        : `INSERT INTO ${nom(o)} DEFAULT VALUES`);
    }
  }
  return `${lignes.join(';\n')};\n`;
}

// Repartir sans sortie paramétrée : on garde le réglage de l'association (Parametres), les textes des messages
// (Modeles), les adhérents (dev) et les comptes (Jetons : personne n'est déconnecté ; Personnes : les personnes de chaque compte).
// Tout le reste est vidé : sorties, inscriptions, discussions, traces, récurrences et leurs créneaux, fermetures,
// rappels groupés (ils ne viseraient plus aucune récurrence), envois, journal, bilan des statistiques.
export const TABLES_GARDEES = ['Parametres', 'Modeles', 'Adherents', 'Jetons', 'Personnes'];

export function sqlRepartir() {
  const lignes = [...instructionsCreation(), ...ONGLETS_TOUS.filter((o) => !TABLES_GARDEES.includes(o)).map((o) => `DELETE FROM ${nom(o)}`)];
  return `${lignes.join(';\n')};\n`;
}

const wrangler = (args, options = {}) => spawnSync('npx', ['--yes', 'wrangler@4', ...args], { shell: true, encoding: 'utf8', ...options });

async function repartir(environnement) {
  const { base } = ENVIRONNEMENTS[environnement];
  const question = createInterface({ input: process.stdin, output: process.stdout });
  const reponse = await question.question(
    'Supprimer définitivement sorties, inscriptions, discussions, traces, récurrences, fermetures, rappels groupés,\n'
    + `envois, journal et statistiques de la base ${base} (Paramètres, textes, adhérents et comptes gardés) ? Tapez « oui » : `);
  question.close();
  if (reponse.trim().toLowerCase() !== 'oui') { console.log("Abandon : rien n'a été modifié."); return; }
  mkdirSync('.wrangler', { recursive: true });
  writeFileSync('.wrangler/donnees.sql', sqlRepartir());
  const d1 = wrangler(['d1', 'execute', base, '--remote', '--file', '.wrangler/donnees.sql', '-c', 'worker/wrangler.toml', ...argsEnv(environnement)], { stdio: 'inherit' });
  if (d1.status !== 0) process.exit(d1.status || 1);
  // Fichiers GPX (clés « kv:… ») ; la copie de la liste des adhérents (clé « adherents ») reste.
  const prefixe = ENVIRONNEMENTS[environnement].env ? `env\\.${ENVIRONNEMENTS[environnement].env}\\.` : '';
  const idKv = new RegExp(`\\[\\[${prefixe}kv_namespaces\\]\\][^[]*?id\\s*=\\s*"([^"]+)"`).exec(readFileSync('worker/wrangler.toml', 'utf8'))[1];
  const liste = wrangler(['kv', 'key', 'list', '--namespace-id', idKv, '--prefix', 'kv:', '--remote']);
  const cles = JSON.parse(liste.stdout.slice(liste.stdout.indexOf('['))).map((k) => k.name);
  if (cles.length) {
    writeFileSync('.wrangler/traces-a-supprimer.json', JSON.stringify(cles));
    const kv = wrangler(['kv', 'bulk', 'delete', '.wrangler/traces-a-supprimer.json', '--namespace-id', idKv, '--remote', '--force'], { stdio: 'inherit' });
    if (kv.status !== 0) process.exit(kv.status || 1);
  }
  console.log(`Terminé : données vidées, ${cles.length} fichier(s) GPX supprimé(s). Paramètres, textes et comptes gardés.`);
}

async function principal(argv) {
  const mode = argv[2];
  const environnement = environnementDemande(argv);
  if (mode === 'repartir') return repartir(environnement);
  if (!['demo', 'vierge'].includes(mode)) throw new Error('Usage : node outils/cf-donnees.js demo|vierge|repartir [--env dev] [--sans-envoi]');
  const porteur = { nom: process.env.PORTEUR_NOM, telephone: normaliserTelephone(process.env.PORTEUR_TEL || ''), email: process.env.PORTEUR_EMAIL };
  if (!porteur.nom || !porteur.telephone || !String(porteur.email).includes('@')) {
    throw new Error('Renseignez PORTEUR_NOM, PORTEUR_TEL et PORTEUR_EMAIL (essai : le porteur doit aussi figurer dans le fichier des adhérents lu par la passerelle).');
  }
  const donnees = donneesPour(environnement, mode === 'demo' ? creerDonneesDemo(aujourdhuiLocal(new Date()), porteur) : creerDonneesVierges(porteur));
  mkdirSync('.wrangler', { recursive: true });
  writeFileSync('.wrangler/donnees.sql', sqlDonnees(donnees));
  console.log(`.wrangler/donnees.sql écrit (${mode}, ${environnement}).`);
  if (argv.includes('--sans-envoi')) return;
  const r = wrangler(['d1', 'execute', ENVIRONNEMENTS[environnement].base, '--remote', '--file', '.wrangler/donnees.sql', '-c', 'worker/wrangler.toml', ...argsEnv(environnement)], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal(process.argv).catch((e) => { console.error(e.message); process.exit(1); });
}
