import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { signer } from '../worker/crypto.js';

const SECRET = 'secret-prod';
const MAINTENANT = 1_700_000_000_000;

// Google imité : seulement ce qu'une passerelle « mails seuls » a le droit d'utiliser (pas de Sheets, pas de déclencheur).
function charger(proprietes = { SECRET_PASSERELLE: SECRET }) {
  const mails = [];
  const journal = [];
  const globaux = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in proprietes ? proprietes[k] : null) }) },
    MailApp: { sendEmail: (o) => mails.push(o), getRemainingDailyQuota: () => 100 },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      computeHmacSha256Signature: (valeur, cle) => [...createHmac('sha256', cle).update(valeur, 'utf8').digest()].map((o) => (o > 127 ? o - 256 : o)),
    },
    ContentService: { MimeType: { JSON: 'json', TEXT: 'text' }, createTextOutput: (t) => ({ setMimeType: () => ({ getContent: () => t }), getContent: () => t }) },
    Logger: { log: (m) => journal.push(m) },
    Date: class extends Date { static now() { return MAINTENANT; } },
    JSON, Math, Number, String, isFinite,
  };
  vm.createContext(globaux);
  vm.runInContext(readFileSync('passerelle-mails/Passerelle.js', 'utf8'), globaux);
  return { g: globaux, mails, journal };
}

async function poster(g, contenu, secret = SECRET, h = MAINTENANT) {
  const c = JSON.stringify(contenu);
  const s = await signer(secret, h, c);
  return JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ h, s, c }) } }).getContent());
}

test('mail signé : envoyé aux vrais destinataires, sans préfixe [Essai], avec le nom de l\'appli et le HTML', async () => {
  const { g, mails } = charger();
  const r = await poster(g, { action: 'mail_envoyer', to: 'liste@googlegroups.com', subject: 'Rappel', body: 'texte', html: '<p>x</p>', name: 'Corbas VTT' });
  assert.equal(r.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(mails)), [{ to: 'liste@googlegroups.com', subject: 'Rappel', body: 'texte', htmlBody: '<p>x</p>', name: 'Corbas VTT' }]);
});

test('signature fausse, périmée ou secret absent : refusé, aucun mail', async () => {
  const { g, mails } = charger();
  assert.equal((await poster(g, { action: 'mail_envoyer', to: 'a@b.fr' }, 'autre')).erreur, 'refuse');
  assert.equal((await poster(g, { action: 'mail_envoyer', to: 'a@b.fr' }, SECRET, MAINTENANT - 10 * 60 * 1000)).erreur, 'refuse');
  const sansSecret = charger({});
  assert.equal((await poster(sansSecret.g, { action: 'mail_envoyer', to: 'a@b.fr' })).erreur, 'refuse');
  assert.equal(mails.length + sansSecret.mails.length, 0);
});

test('plus de lecture des adhérents : action inconnue', async () => {
  const { g } = charger();
  assert.equal((await poster(g, { action: 'adherents_lire' })).erreur, 'action_inconnue');
});

test('autoriser : accorde le droit d\'envoyer des mails, sans fichier ni déclencheur ; signale un secret manquant', () => {
  const ok = charger();
  ok.g.autoriser();
  assert.match(ok.journal.join('\n'), /100 mails/);
  const ko = charger({});
  ko.g.autoriser();
  assert.match(ko.journal.join('\n'), /SECRET_PASSERELLE/);
});

test('manifeste : seul le droit d\'envoyer des mails est demandé', () => {
  const m = JSON.parse(readFileSync('passerelle-mails/appsscript.json', 'utf8'));
  assert.deepEqual(m.oauthScopes, ['https://www.googleapis.com/auth/script.send_mail']);
  assert.deepEqual(m.webapp, { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' });
});
