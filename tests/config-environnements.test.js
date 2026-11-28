import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reglagesPour, API_TEST, API_PROD } from '../site/sorties/config.js';

test('prod : site corbasvtt → API de prod, sans indice de démo', () => {
  for (const hote of ['sorties.corbasvtt.workers.dev', 'corbasvtt.fr', 'sorties.corbasvtt.fr']) {
    const r = reglagesPour(hote);
    assert.equal(r.environnement, 'prod', hote);
    assert.equal(r.urlApi, API_PROD);
    assert.equal(r.indiceDemo, '');
  }
});

test('test : toute autre adresse (laurentgarnier, lologar69) → API de test avec indice de démo', () => {
  for (const hote of ['laurentgarnier.github.io', 'resavtt-essai-site.lologar69.workers.dev', 'corbasvtt.workers.dev.exemple.com']) {
    const r = reglagesPour(hote);
    assert.equal(r.environnement, 'test', hote);
    assert.equal(r.urlApi, API_TEST);
    assert.match(r.indiceDemo, /Démo/);
  }
});

test('local : serveur de développement', () => {
  assert.equal(reglagesPour('localhost').urlApi, '/api');
});
