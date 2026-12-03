import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerEnvFactice } from './aides/cloudflare-factice.js';
import { executer } from '../worker/contexte.js';

// Un mail envoyé par le noyau (comme un code d'accès), avec le réglage d'envoi voulu.
async function envoyer(env, reglages = {}) {
  return executer(env, (ctx) => {
    for (const [cle, valeur] of Object.entries(reglages)) {
      if (!ctx.depot.modifier('Parametres', (l) => l.cle === cle, { valeur })) ctx.depot.ajouter('Parametres', [{ cle, valeur }]);
    }
    ctx.services.mail('marie@example.org, ben@example.org', 'Votre code', 'Code : 123456', '<b>Code</b>');
    return 'envoyé';
  }, { adherents: env.adherents });
}

function brevoFactice(env, reponse = { ok: true, status: 201 }) {
  const appels = [];
  env.fetchImpl = async (url, init) => {
    appels.push({ url: String(url), init });
    return { ok: reponse.ok, status: reponse.status, json: async () => ({ messageId: 'x' }), text: async () => 'refus' };
  };
  return appels;
}

test('réglage par défaut (google) : le mail part par la passerelle Apps Script', async () => {
  const env = await creerEnvFactice();
  assert.equal(await envoyer(env), 'envoyé');
  assert.equal(env.passerelle.mails.length, 1);
  assert.equal(env.passerelle.mails[0].to, 'marie@example.org, ben@example.org');
});

test('réglage brevo : appel de l\'API Brevo avec la clé secrète, l\'expéditeur réglé et le nom de l\'association', async () => {
  const env = await creerEnvFactice();
  env.BREVO_API_KEY = 'cle-de-test';
  const appels = brevoFactice(env);
  assert.equal(await envoyer(env, { mail_fournisseur: 'brevo', mail_expediteur: 'club@example.org', nom_appli: 'Corbas VTT' }), 'envoyé');
  assert.equal(env.passerelle.mails.length, 0);
  assert.equal(appels.length, 1);
  assert.equal(appels[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(appels[0].init.method, 'POST');
  assert.equal(appels[0].init.headers['api-key'], 'cle-de-test');
  assert.deepEqual(JSON.parse(appels[0].init.body), {
    sender: { name: 'Corbas VTT', email: 'club@example.org' },
    to: [{ email: 'marie@example.org' }, { email: 'ben@example.org' }],
    subject: 'Votre code', textContent: 'Code : 123456', htmlContent: '<b>Code</b>',
  });
});

test('réglage brevo sans clé ou sans expéditeur, ou refus de Brevo : l\'envoi échoue avec un message clair', async () => {
  for (const [cle, reglages, reponse] of [
    [undefined, { mail_fournisseur: 'brevo', mail_expediteur: 'club@example.org' }, undefined],
    ['cle', { mail_fournisseur: 'brevo' }, undefined],
    ['cle', { mail_fournisseur: 'brevo', mail_expediteur: 'club@example.org' }, { ok: false, status: 401 }],
  ]) {
    const env = await creerEnvFactice();
    if (cle) env.BREVO_API_KEY = cle;
    brevoFactice(env, reponse);
    await assert.rejects(envoyer(env, reglages), /Brevo/);
  }
});

test('MAIL_ESSAI (dev) : tout mail part à cette seule adresse, objet préfixé « [Essai] », quel que soit le fournisseur', async () => {
  const env = await creerEnvFactice();
  env.MAIL_ESSAI = 'dev@example.org';
  await envoyer(env);
  assert.equal(env.passerelle.mails[0].to, 'dev@example.org');
  assert.equal(env.passerelle.mails[0].subject, '[Essai] Votre code');
  env.BREVO_API_KEY = 'cle';
  const appels = brevoFactice(env);
  await envoyer(env, { mail_fournisseur: 'brevo', mail_expediteur: 'club@example.org' });
  assert.deepEqual(JSON.parse(appels[0].init.body).to, [{ email: 'dev@example.org' }]);
});
