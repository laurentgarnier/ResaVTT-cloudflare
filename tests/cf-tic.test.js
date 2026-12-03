import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requeteTic } from '../outils/cf-tic.js';
import { verifier } from '../worker/crypto.js';

test('tic à la main : POST /tic sur l\'API de dev, signé avec le secret, accepté par le Worker', async () => {
  const maintenant = new Date('2026-12-03T10:00:00Z');
  const { url, options } = await requeteTic('secret-de-dev', maintenant);
  assert.equal(url, 'https://resavtt-dev.lologar69.workers.dev/tic');
  assert.equal(options.method, 'POST');
  const { h, s, c } = JSON.parse(options.body);
  assert.deepEqual(JSON.parse(c), { action: 'tic' });
  assert.equal(await verifier('secret-de-dev', h, c, s, maintenant.getTime()), true);
  assert.equal(await verifier('autre', h, c, s, maintenant.getTime()), false);
});
