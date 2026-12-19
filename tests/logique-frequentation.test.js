import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageDuHash, PAGES_FREQUENTATION } from '../site/sorties/js/logique/frequentation.js';

test('page suivie selon l\'adresse de l\'appli', () => {
  const cas = { '': 'sorties', '#/': 'sorties', '#/jour/2026-12-19': 'sorties', '#/sortie/abc': 'sortie', '#/creer/2026-12-19': 'proposer',
    '#/modifier/abc': 'proposer', '#/dates': 'dates', '#/remorque/2026-12': 'remorque', '#/profil': 'profil', '#/personnes': 'profil',
    '#/ca': 'ca', '#/admin': 'admin', '#/admin/ca': 'admin', '#/deconnexion': null };
  for (const [h, p] of Object.entries(cas)) assert.equal(pageDuHash(h), p, h);
  assert.deepEqual(PAGES_FREQUENTATION.filter((p) => p.reservee).map((p) => p.page), ['ca', 'admin']);
});
