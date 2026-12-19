import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';
import { purger } from '../backend/noyau/automate.js';

// Fréquentation (docs/superpowers/specs/2026-12-19-frequentation-design.md). Horloge : jeudi 12/11/2026, 20 h.
function freq() {
  const t = contexteTest();
  const porteur = t.connecter('0611111111');
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(porteur), { admin_verifie: true });
  const ben = t.connecter('0600000002');
  const ben2 = t.connecter('0600000002'); // un second appareil de Ben
  const vue = (jeton, page) => t.appel('page_vue', { jeton, page });
  const lire = (du = '2026-11-01', au = '2026-11-30') => t.appel('admin_frequentation', { jeton: porteur, du, au });
  const a = (h, mi = 0, jour = 12) => t.regler(new Date(2026, 10, jour, h, mi));
  return { t, porteur, ben, ben2, vue, lire, a };
}
const page = (r, id) => r.data.pages.find((p) => p.page === id);

test('vue de page : enregistrée sans le numéro de téléphone ; page inconnue refusée', () => {
  const { t, ben, vue } = freq();
  assert.equal(vue(ben, 'sorties').ok, true);
  assert.equal(vue(ben, 'piratage').erreur, 'page_inconnue');
  const lignes = t.depot.lire('FreqDuJour');
  assert.equal(lignes.length, 1);
  assert.equal(lignes[0].jour, '2026-11-12');
  assert.equal(lignes[0].heures, '20');
  assert.doesNotMatch(JSON.stringify(lignes), /0600000002|33600000002/);
  assert.equal(lignes[0].personne.length, 16);
});

test('une personne compte une fois, même sur deux appareils ; vues et personnes par page', () => {
  const { ben, ben2, porteur, vue, lire } = freq();
  vue(ben, 'sorties'); vue(ben2, 'sorties'); vue(ben, 'sortie'); vue(porteur, 'sorties');
  const r = lire();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.data.adherents, { personnes: 2, visites: 2 });
  assert.deepEqual([page(r, 'sorties').vues, page(r, 'sorties').personnes], [3, 2]);
  assert.deepEqual([page(r, 'sortie').vues, page(r, 'sortie').personnes], [1, 1]);
  assert.equal(r.data.heures[20].adherents, 2);
});

test('visite = présence dans une heure ; pages réservées seules → accès réservés ; visite mixte → adhérent', () => {
  const { porteur, vue, lire, a } = freq();
  a(9); vue(porteur, 'admin'); vue(porteur, 'ca');
  a(9, 40); vue(porteur, 'admin');
  a(18); vue(porteur, 'admin'); vue(porteur, 'sorties');
  const r = lire();
  assert.deepEqual(r.data.reserves, { personnes: 1, visites: 1 });
  assert.deepEqual(r.data.adherents, { personnes: 1, visites: 1 });
  assert.deepEqual(r.data.heures[9], { adherents: 0, reserves: 1 });
  assert.deepEqual(r.data.heures[18], { adherents: 1, reserves: 0 });
  assert.deepEqual([page(r, 'admin').vues, page(r, 'admin').personnes, page(r, 'admin').reservee], [3, 1, true]);
  assert.equal(page(r, 'ca').vues, 1);
});

test('jours suivants : la journée terminée passe dans l\'historique ; une personne compte une fois sur la période', () => {
  const { t, ben, vue, lire, a } = freq();
  a(8, 0, 10); vue(ben, 'sorties');
  a(8, 0, 11); vue(ben, 'dates');
  a(21, 0, 12); vue(ben, 'sorties');
  assert.deepEqual(t.depot.lire('FreqDuJour').map((l) => l.jour), ['2026-11-12']);
  assert.deepEqual(t.depot.lire('FreqHistorique').map((l) => l.jour), ['2026-11-10', '2026-11-11']);
  assert.deepEqual(lire().data.adherents, { personnes: 1, visites: 3 });
  assert.deepEqual(lire('2026-11-11', '2026-11-12').data.adherents, { personnes: 1, visites: 2 });
  assert.equal(page(lire('2026-11-11', '2026-11-11'), 'sorties').vues, 0);
});

test('lecture : administrateur vérifié seulement, période valide', () => {
  const { t, ben, lire } = freq();
  assert.equal(t.appel('admin_frequentation', { jeton: ben, du: '2026-11-01', au: '2026-11-30' }).erreur, 'admin_non_verifie');
  assert.equal(lire('2026-11-30', '2026-11-01').erreur, 'periode_invalide');
  assert.equal(lire('2026-13-01', '2026-11-30').erreur, 'periode_invalide');
  const r = lire();
  assert.equal(r.data.heures.length, 24);
  assert.deepEqual(r.data.pages.map((p) => p.page), ['sorties', 'sortie', 'proposer', 'dates', 'remorque', 'profil', 'ca', 'admin']);
});

test('purge : la fréquentation est gardée 13 mois (vue sur 12 mois possible), pas un mois comme les sorties', () => {
  const { t, ben, vue, a } = freq();
  a(8, 0, 1); vue(ben, 'sorties');
  a(8, 0, 2); vue(ben, 'sorties');
  a(8, 0, 3); vue(ben, 'sorties');
  const [h1, h2] = t.depot.lire('FreqHistorique');
  t.depot.modifier('FreqHistorique', (l) => l.jour === h1.jour, { jour: '2025-10-01' });
  t.depot.modifier('FreqHistorique', (l) => l.jour === h2.jour, { jour: '2026-01-15' });
  purger(t.ctx, '2026-11-12');
  assert.deepEqual(t.depot.lire('FreqHistorique').map((l) => l.jour), ['2026-01-15']);
  assert.equal(t.depot.lire('FreqDuJour').length, 1);
});
