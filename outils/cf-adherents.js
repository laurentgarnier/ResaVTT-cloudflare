// Import de la liste des adhérents dans la table Adherents (appli autonome, dev ou prod), à partir d'un CSV
// exporté du fichier Google. Le CSV reste hors du dépôt : il contient des numéros et des adresses, jamais commité.
//   node outils/cf-adherents.js chemin/vers/adherents.csv --env dev|prod      (npm run cf:adherents:importer -- …)
// Colonnes reconnues (ordre libre, séparateur « ; » ou « , ») : téléphone, nom (ou pseudo), prénom, nom de famille, email (ou mail), actif,
// admin, admin remorque. Statuts : oui/vrai/true/1/x. Sans colonne actif, tout le monde est actif.
// Remplace toute la liste après affichage d'un résumé et confirmation (taper « oui »). Il faut au moins un administrateur.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { instructionsCreation, nom, colonnes } from '../worker/depot-d1.js';
import { normaliserTelephone } from '../site/sorties/js/logique/telephone.js';

const sansAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const ENTETES = {
  telephone: ['telephone', 'tel', 'numero', 'portable'],
  nom: ['nom', 'pseudo', 'nomaffiche'],
  prenom: ['prenom'],
  nom_famille: ['nomdefamille', 'nomfamille', 'nomreel'],
  email: ['email', 'mail', 'adressemail', 'courriel'],
  actif: ['actif'],
  admin: ['admin', 'adminappli', 'administrateur'],
  admin_remorque: ['adminremorque', 'gestionnaireremorque', 'remorque'],
};
const vrai = (v) => /^(oui|vrai|true|1|x)$/i.test(String(v || '').trim());

// Une ligne CSV en cellules (guillemets doublés « "" » compris).
function cellules(ligne, sep) {
  const res = [];
  let cur = '';
  let guillemets = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (guillemets) {
      if (c === '"' && ligne[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') guillemets = false; else cur += c;
    } else if (c === '"') guillemets = true;
    else if (c === sep) { res.push(cur); cur = ''; } else cur += c;
  }
  res.push(cur);
  return res.map((s) => s.trim());
}

export function lireCsvAdherents(texte) {
  const lignes = String(texte).replace(/^﻿/, '').split(/\r?\n/);
  const sep = (lignes[0].match(/;/g) || []).length >= (lignes[0].match(/,/g) || []).length ? ';' : ',';
  const entetes = cellules(lignes[0], sep).map(sansAccents);
  const index = Object.fromEntries(Object.entries(ENTETES).map(([cle, noms]) => [cle, entetes.findIndex((e) => noms.includes(e))]));
  if (index.telephone < 0 || index.nom < 0) return { adherents: [], erreurs: ['Colonnes « téléphone » et « nom » introuvables dans la première ligne.'] };
  const adherents = [];
  const erreurs = [];
  const vus = new Map();
  lignes.slice(1).forEach((ligne, i) => {
    if (!ligne.trim()) return;
    const n = i + 2;
    const c = cellules(ligne, sep);
    const val = (cle) => (index[cle] >= 0 ? c[index[cle]] || '' : '');
    const telephone = normaliserTelephone(val('telephone'));
    const nomAdherent = val('nom');
    if (!telephone) { erreurs.push(`ligne ${n} : numéro « ${val('telephone')} » invalide`); return; }
    if (!nomAdherent) { erreurs.push(`ligne ${n} : nom manquant`); return; }
    if (vus.has(telephone)) { erreurs.push(`ligne ${n} : numéro déjà présent ligne ${vus.get(telephone)}`); return; }
    vus.set(telephone, n);
    adherents.push({
      telephone,
      nom: nomAdherent,
      prenom: val('prenom').slice(0, 60),
      nom_famille: val('nom_famille').slice(0, 60),
      email: val('email').toLowerCase(),
      actif: index.actif >= 0 ? vrai(val('actif')) : true,
      admin: vrai(val('admin')),
      admin_remorque: vrai(val('admin_remorque')),
    });
  });
  if (!adherents.some((a) => a.admin && a.actif)) erreurs.push('Aucun administrateur actif : il en faut au moins un (colonne « admin »).');
  return { adherents, erreurs };
}

const litteral = (valeur) => `'${JSON.stringify(valeur).replace(/'/g, "''")}'`;

export function sqlImportAdherents(adherents) {
  const cols = colonnes('Adherents');
  const lignes = [...instructionsCreation(), `DELETE FROM ${nom('Adherents')}`];
  for (const a of adherents) lignes.push(`INSERT INTO ${nom('Adherents')} (${cols.map(nom).join(', ')}) VALUES (${cols.map((c) => litteral(a[c] ?? '')).join(', ')})`);
  return `${lignes.join(';\n')};\n`;
}

export const BASES = { dev: 'resavtt-dev', prod: 'mobileapp' };

async function principal(argv) {
  const chemin = argv[2];
  const env = argv[argv.indexOf('--env') + 1];
  if (!chemin || !argv.includes('--env') || !BASES[env]) throw new Error('Usage : node outils/cf-adherents.js adherents.csv --env dev|prod');
  const { adherents, erreurs } = lireCsvAdherents(readFileSync(chemin, 'utf8'));
  if (erreurs.length) throw new Error(`CSV refusé, rien n'a été modifié :\n- ${erreurs.join('\n- ')}`);
  const compte = (f) => adherents.filter(f).length;
  console.log(`${adherents.length} adhérents (${compte((a) => a.actif)} actifs, ${compte((a) => a.admin)} admin appli, ${compte((a) => a.admin_remorque)} admin remorque).`);
  const question = createInterface({ input: process.stdin, output: process.stdout });
  const reponse = await question.question(`Remplacer TOUTE la liste des adhérents de la base ${BASES[env]} (${env}) ? Tapez « oui » : `);
  question.close();
  if (reponse.trim().toLowerCase() !== 'oui') { console.log("Abandon : rien n'a été modifié."); return; }
  mkdirSync('.wrangler', { recursive: true });
  writeFileSync('.wrangler/adherents.sql', sqlImportAdherents(adherents));
  const r = spawnSync('npx', ['--yes', 'wrangler@4', 'd1', 'execute', BASES[env], '--remote', '--file', '.wrangler/adherents.sql', '-c', 'worker/wrangler.toml', '--env', env], { stdio: 'inherit', shell: true });
  writeFileSync('.wrangler/adherents.sql', ''); // le fichier contenait les numéros : vidé après usage
  if (r.status !== 0) process.exit(r.status || 1);
  console.log('Liste des adhérents importée.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal(process.argv).catch((e) => { console.error(e.message); process.exit(1); });
}
