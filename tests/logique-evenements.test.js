import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feuilleAgenda, badgeEcheance } from '../site/sorties/js/logique/evenements.js';

test('feuille d\'agenda : un seul jour', () => {
  assert.deepEqual(feuilleAgenda('2027-01-24'), { haut: 'Dimanche', numero: '24', bas: 'janv. 2027' });
  assert.deepEqual(feuilleAgenda('2027-02-06', ''), { haut: 'Samedi', numero: '6', bas: 'févr. 2027' });
});

test('feuille d\'agenda : week-end et plusieurs jours', () => {
  assert.deepEqual(feuilleAgenda('2027-05-15', '2027-05-17'), { haut: 'Week-end', numero: '15-17', bas: 'mai 2027' });
  assert.deepEqual(feuilleAgenda('2027-05-15', '2027-05-16'), { haut: 'Week-end', numero: '15-16', bas: 'mai 2027' });
  assert.deepEqual(feuilleAgenda('2027-05-12', '2027-05-14'), { haut: 'Mer. → ven.', numero: '12-14', bas: 'mai 2027' });
  assert.deepEqual(feuilleAgenda('2027-05-30', '2027-06-02'), { haut: 'Dim. → mer.', numero: '30-2', bas: 'mai-juin 2027' });
  assert.deepEqual(feuilleAgenda('2027-12-31', '2028-01-02'), { haut: 'Ven. → dim.', numero: '31-2', bas: 'déc. 2027-janv. 2028' });
});

test('badge d\'échéance', () => {
  const auj = '2026-12-18';
  assert.equal(badgeEcheance('2027-01-24', '', auj), 'dans 37 jours');
  assert.equal(badgeEcheance('2027-02-06', '', auj), 'dans 50 jours');
  assert.equal(badgeEcheance('2027-05-15', '2027-05-17', auj), 'dans 5 mois');
  assert.equal(badgeEcheance('2027-02-17', '', auj), 'dans 2 mois');
  assert.equal(badgeEcheance('2026-12-18', '', auj), "aujourd'hui");
  assert.equal(badgeEcheance('2026-12-19', '', auj), 'demain');
  assert.equal(badgeEcheance('2026-12-17', '2026-12-19', auj), 'en cours');
});
