import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderFrequentation, periodeFrequentation } from '../site/sorties/js/ui/frequentation.js';
import { PAGES_FREQUENTATION } from '../site/sorties/js/logique/frequentation.js';

const F = {
  du: '2026-11-20', au: '2026-12-19',
  adherents: { personnes: 58, visites: 412 }, reserves: { personnes: 6, visites: 37 },
  heures: Array.from({ length: 24 }, (_, h) => ({ adherents: h === 19 ? 24 : 1, reserves: h === 19 ? 3 : 0 })),
  pages: PAGES_FREQUENTATION.map((p, i) => ({ ...p, vues: 100 - i, personnes: 10 + i })),
};

test('période : raccourcis 7 jours, 30 jours, 12 mois jusqu\'à aujourd\'hui', () => {
  assert.deepEqual(periodeFrequentation('7', '2026-12-19'), { du: '2026-12-13', au: '2026-12-19' });
  assert.deepEqual(periodeFrequentation('30', '2026-12-19'), { du: '2026-11-20', au: '2026-12-19' });
  assert.deepEqual(periodeFrequentation('365', '2026-12-19'), { du: '2025-12-20', au: '2026-12-19' });
});

test('bloc Fréquentation : période, deux compteurs, 24 tranches, pages en deux groupes', () => {
  const html = renderFrequentation(F, { periode: '30' });
  assert.match(html, /<h3>Fréquentation<\/h3>/);
  assert.match(html, /data-periode="30" class="on"/);
  assert.match(html, /name="du" type="date" value="2026-11-20"/);
  assert.match(html, /Adhérents<\/small><b>58<\/b>/);
  assert.match(html, /412 visites/);
  assert.match(html, /Accès réservés \(admin, CA\)<\/small><b>6<\/b>/);
  assert.equal((html.match(/class="tranche"/g) || []).length, 24);
  assert.match(html, /Pic : 19 h – 20 h \(27 visites\)/);
  assert.match(html, /Pages des adhérents[\s\S]*Sorties \(calendrier\)<\/td><td>100<\/td><td>10<\/td>[\s\S]*Pages soumises à autorisation[\s\S]*<td>CA<\/td>/);
});

test('bloc Fréquentation : période sans visite', () => {
  const vide = { ...F, adherents: { personnes: 0, visites: 0 }, reserves: { personnes: 0, visites: 0 }, heures: F.heures.map(() => ({ adherents: 0, reserves: 0 })) };
  assert.match(renderFrequentation(vide, { periode: '7' }), /Aucune visite sur cette période/);
});
