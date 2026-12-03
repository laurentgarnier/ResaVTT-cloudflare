import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reglagesPour, API_TEST, API_DEV, API_PROD } from '../site/sorties/config.js';

test('prod : site mobileapp.corbasvtt.workers.dev (ou un domaine corbasvtt.fr) → API de prod, sans indice de démo', () => {
  assert.equal(API_PROD, 'https://mobileapp-api.corbasvtt.workers.dev/');
  for (const hote of ['mobileapp.corbasvtt.workers.dev', 'corbasvtt.fr', 'sorties.corbasvtt.fr']) {
    const r = reglagesPour(hote);
    assert.equal(r.environnement, 'prod', hote);
    assert.equal(r.urlApi, API_PROD);
    assert.equal(r.indiceDemo, '');
  }
});

test('dev : site resavtt-dev-site (compte personnel) → API de dev, avec indice de démo', () => {
  assert.equal(API_DEV, 'https://resavtt-dev.lologar69.workers.dev/');
  const r = reglagesPour('resavtt-dev-site.lologar69.workers.dev');
  assert.equal(r.environnement, 'dev');
  assert.equal(r.urlApi, API_DEV);
  assert.match(r.indiceDemo, /Démo/);
});

test('essai : toute autre adresse (démo GitHub, site d\'essai) → API d\'essai inchangée, avec indice de démo', () => {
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
