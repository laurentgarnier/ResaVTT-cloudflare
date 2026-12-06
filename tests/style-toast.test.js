import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync('site/sorties/style.css', 'utf8');
const regle = (selecteur) => (css.match(new RegExp(`(?:^|\n)${selecteur.replace(/\./g, '\.')} \{([^}]*)\}`)) || [])[1] || '';

// Au repos, la notification ne doit pas compter sur un simple décalage vers le bas : avec le menu du bas et la marge
// de sécurité de l'iPhone, ce décalage ne suffit pas et la boîte vide restait visible (petit carré sur le menu).
test('notification au repos : invisible et non cliquable, quelle que soit sa hauteur ou la marge du bas de l\'écran', () => {
  const repos = regle('.toast');
  assert.match(repos, /visibility: hidden/);
  assert.match(repos, /opacity: 0/);
  assert.match(repos, /pointer-events: none/);
  const visible = regle('.toast.visible');
  assert.match(visible, /visibility: visible/);
  assert.match(visible, /opacity: 1/);
});
