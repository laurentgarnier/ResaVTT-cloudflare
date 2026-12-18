import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entreesMenuBas, entreeActive } from '../site/sorties/js/logique/menu-bas.js';

const cal = (autres = {}) => ({ moi: { nom: 'Marie Durand' }, est_admin: false, remorque: { active: false }, ...autres });

test('adhérent sans remorque : Sorties seulement, puis ses initiales vers le profil', () => {
  const m = entreesMenuBas(cal());
  assert.deepEqual(m.entrees.map((e) => e.id), ['sorties']);
  assert.deepEqual(m.profil, { href: '#/profil', initiales: 'MD', nom: 'Marie Durand' });
});

test('remorque ouverte : entrée Remorque, avec le nombre de demandes en attente pour un gestionnaire', () => {
  assert.deepEqual(entreesMenuBas(cal({ remorque: { active: true } })).entrees.map((e) => [e.id, e.pastille]), [['sorties', 0], ['remorque', 0]]);
  const g = entreesMenuBas(cal({ remorque: { active: true, attente: 3 } }));
  assert.equal(g.entrees.find((e) => e.id === 'remorque').pastille, 3);
});

test('administrateur : entrée Admin en dernier', () => {
  const m = entreesMenuBas(cal({ est_admin: true, remorque: { active: true } }));
  assert.deepEqual(m.entrees.map((e) => e.href), ['#/', '#/remorque', '#/admin']);
});

test('entrée active selon l\'écran affiché', () => {
  assert.equal(entreeActive('#/'), 'sorties');
  assert.equal(entreeActive(''), 'sorties');
  assert.equal(entreeActive('#/sortie/abc'), 'sorties');
  assert.equal(entreeActive('#/jour/2026-11-27'), 'sorties');
  assert.equal(entreeActive('#/remorque/2026-12'), 'remorque');
  assert.equal(entreeActive('#/admin/stats'), 'admin');
  assert.equal(entreeActive('#/profil'), 'profil');
  assert.equal(entreeActive('#/personnes'), 'profil');
});

test('menu : l\'entrée Sorties a une icône de vélo dessinée (plus lisible que l\'emoji)', async () => {
  const { renderMenuBas } = await import('../site/sorties/js/ui/profil.js');
  const html = renderMenuBas({ moi: { nom: 'Marie Durand' }, est_admin: false, remorque: { active: false } }, '#/');
  assert.match(html, /<a href="#\/" aria-current="page" class="on"><span class="menu-icone" aria-hidden="true"><svg[^>]*class="icone-velo"/);
  assert.doesNotMatch(html, /🚵/);
});

test('menu : Remorque (remorque porte-VTT) et Admin (engrenage) aussi dessinés au trait, plus aucun emoji', async () => {
  const { renderMenuBas } = await import('../site/sorties/js/ui/profil.js');
  const html = renderMenuBas({ moi: { nom: 'Marie Durand' }, est_admin: true, remorque: { active: true, attente: 2 } }, '#/remorque');
  assert.match(html, /<svg[^>]*class="icone-remorque"/);
  assert.match(html, /<svg[^>]*class="icone-reglages"/);
  assert.doesNotMatch(html, /🚵|🚚|⚙/);
  assert.match(html, /class="pastille-attente">2</);
});

test('dates à retenir ouvertes : entrée Dates juste après Sorties', () => {
  const m = entreesMenuBas(cal({ est_admin: true, remorque: { active: true }, dates: { active: true } }));
  assert.deepEqual(m.entrees.map((e) => [e.id, e.href, e.libelle]).slice(0, 2), [['sorties', '#/', 'Sorties'], ['dates', '#/dates', 'Dates']]);
  assert.deepEqual(entreesMenuBas(cal({ dates: { active: false } })).entrees.map((e) => e.id), ['sorties']);
  assert.equal(entreeActive('#/dates'), 'dates');
  assert.equal(entreeActive('#/admin/dates'), 'admin');
});

test('membre du CA : entrée CA après Dates (et avant Remorque) ; masquée si le menu CA est fermé', () => {
  const m = entreesMenuBas(cal({ est_admin: true, remorque: { active: true }, dates: { active: true }, ca: { membre: true, menu: true } }));
  assert.deepEqual(m.entrees.map((e) => e.id), ['sorties', 'dates', 'ca', 'remorque', 'admin']);
  assert.deepEqual(m.entrees[2].href, '#/ca');
  assert.deepEqual(entreesMenuBas(cal({ ca: { membre: true, menu: false } })).entrees.map((e) => e.id), ['sorties']);
  assert.equal(entreeActive('#/ca'), 'ca');
  assert.equal(entreeActive('#/admin/ca'), 'admin');
});
