import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderCA, renderAdminCA } from '../site/sorties/js/ui/ca.js';
import { renderDates } from '../site/sorties/js/ui/evenements.js';

const REUNIONS = [
  { id: 'r1', date: '2026-11-03', heure: '20:30', lieu: 'Local', ordre_du_jour: '' },
  { id: 'r2', date: '2027-01-12', heure: '20:30', lieu: 'Local du club <b>', ordre_du_jour: '1. Bilan\n2. Soirée' },
];

test('page CA : une carte par réunion, feuille d\'agenda, heure et lieu, ordre du jour', () => {
  const html = renderCA({ aujourdhui: '2026-12-18', reunions: [REUNIONS[1]] });
  assert.match(html, /<h1>Conseil d'administration<\/h1>/);
  assert.match(html, /class="feuille-agenda"/);
  assert.match(html, /dans 25 jours/);
  assert.match(html, /20:30 · Local du club &lt;b&gt;/);
  assert.match(html, /Ordre du jour/);
  assert.match(html, /1\. Bilan<br>2\. Soirée/);
  assert.match(renderCA({ aujourdhui: '2026-12-18', reunions: [] }), /Aucun CA prévu/);
});

test('admin CA : réunions à venir et passées, option, rappel mail, rappel WhatsApp avec responsables cochés', () => {
  const d = {
    aujourdhui: '2026-12-18', dates_active: true, reunions: REUNIONS,
    reglages: { dans_dates: true, rappel_actif: true, rappel_jours: '3', rappel_heure: '18:00', rappel_objet: 'Prochain CA : {{date}}', rappel_texte: 'Texte',
      whatsapp_actif: true, whatsapp_responsables: ['+33600000002'], whatsapp_texte: 'WA' },
    membres: [{ telephone: '+33600000002', nom: 'Ben', a_email: true }, { telephone: '+33600000003', nom: 'Ludo', a_email: false }],
  };
  const html = renderAdminCA(d);
  assert.match(html, /Réunions à venir/);
  assert.match(html, /12\/01\/2027 · 20:30/);
  assert.match(html, /<summary>1 réunion passée<\/summary>/);
  assert.match(html, /name="dans_dates" value="oui" checked/);
  assert.match(html, /name="rappel_jours"[^>]*value="3"/);
  assert.match(html, /name="rappel_heure"[^>]*value="18:00"/);
  assert.match(html, /\{\{ordre_du_jour\}\}/);
  assert.match(html, /name="whatsapp_responsables" value="\+33600000002" checked> Ben/);
  assert.match(html, /name="whatsapp_responsables" value="\+33600000003"> Ludo/);
  assert.match(html, /Ludo n'a pas d'adresse mail/);
  assert.match(html, /Envoyer maintenant/);
  assert.doesNotMatch(html, /form-reunion/);
});

test('admin CA : formulaire de saisie (nouvelle réunion, modification)', () => {
  const d = { aujourdhui: '2026-12-18', reunions: REUNIONS, reglages: { whatsapp_responsables: [] }, membres: [] };
  const neuf = renderAdminCA(d, { edition: '' });
  assert.match(neuf, /id="form-reunion"/);
  assert.match(neuf, /Nouvelle réunion/);
  assert.doesNotMatch(neuf, /data-supprimer-reunion/);
  const modif = renderAdminCA(d, { edition: 'r2' });
  assert.match(modif, /name="lieu" value="Local du club &lt;b&gt;"/);
  assert.match(modif, /1\. Bilan\n2\. Soirée<\/textarea>/);
  assert.match(modif, /data-supprimer-reunion="r2"/);
  assert.match(renderAdminCA({ ...d, membres: [] }), /Aucun membre du CA/);
});

test('dates à retenir : une carte CA a son propre style, sans image', () => {
  const html = renderDates({ aujourdhui: '2026-12-18', evenements: [{ id: 'ca:r2', titre: "Conseil d'administration", date: '2027-01-12', date_fin: '', texte: '20:30 · Local', image: '', ca: true }] });
  assert.match(html, /class="evenement evenement-ca"/);
  assert.doesNotMatch(html, /vignette/);
  assert.doesNotMatch(html, /Ordre du jour/);
  const membre = renderDates({ aujourdhui: '2026-12-18', evenements: [{ id: 'ca:r2', titre: "Conseil d'administration", date: '2027-01-12', date_fin: '', texte: '20:30 · Local', image: '', ca: true, ordre_du_jour: '1. Bilan\n2. <b>' }] });
  assert.match(membre, /Ordre du jour<\/span><br>1\. Bilan<br>2\. &lt;b&gt;/);
});
