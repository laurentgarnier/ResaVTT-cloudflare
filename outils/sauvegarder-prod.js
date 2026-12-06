// Sauvegarde du code de prod sur github.com/CorbasVTT/MobileApp (npm run prod:sauvegarder).
// Un commit par mise en prod, auteur neutre « Corbas VTT » (aucune adresse personnelle), à la suite de la branche
// locale « prod » : il reprend le code de la branche courante (dernier commit), sans .github/workflows (le jeton du
// compte CorbasVTT n'a pas le droit « workflow »). Rien n'est envoyé si le code n'a pas changé depuis la dernière
// sauvegarde. À lancer après cf:deployer:prod et cf:site:prod, une fois le travail commité.
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { VERSION_APPLI } from '../site/sorties/js/version.js';

const AUTEUR = { GIT_AUTHOR_NAME: 'Corbas VTT', GIT_AUTHOR_EMAIL: 'CorbasVTT@users.noreply.github.com', GIT_COMMITTER_NAME: 'Corbas VTT', GIT_COMMITTER_EMAIL: 'CorbasVTT@users.noreply.github.com' };
const INDEX = '.git/index-prod';
const git = (args, env = {}, entree) => execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, ...env }, input: entree }).trim();

if (git(['status', '--porcelain', '--untracked-files=no'])) {
  console.error('Des modifications ne sont pas commitées : commite d\'abord, puis relance.');
  process.exit(1);
}
const avecIndex = { GIT_INDEX_FILE: INDEX };
git(['read-tree', 'HEAD'], avecIndex);
git(['rm', '-r', '-q', '--cached', '--ignore-unmatch', '.github/workflows'], avecIndex);
const arbre = git(['write-tree'], avecIndex);
rmSync(INDEX, { force: true });

const parent = git(['rev-parse', '--verify', '-q', 'refs/heads/prod']);
if (git(['rev-parse', 'prod^{tree}']) === arbre) {
  console.log('Code identique à la dernière sauvegarde : rien à envoyer.');
  process.exit(0);
}
const message = `Mise en prod — version ${VERSION_APPLI}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n`;
const commit = git(['commit-tree', arbre, '-p', parent], AUTEUR, message);
git(['update-ref', 'refs/heads/prod', commit, parent]);
console.log(`Commit ${commit.slice(0, 7)} « Mise en prod — version ${VERSION_APPLI} » ; envoi sur CorbasVTT/MobileApp…`);
execFileSync('git', ['push', 'prod', 'prod:main'], { stdio: 'inherit' });
