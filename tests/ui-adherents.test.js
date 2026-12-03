import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderAdherents, telephoneAffiche } from '../site/sorties/js/ui/adherents.js';
import { renderAdmin } from '../site/sorties/js/ui/admin.js';

const LISTE = [
  { telephone: '+33600000002', nom: 'Ben', email: 'ben@example.org', actif: true, admin: false, admin_remorque: true },
  { telephone: '+33611111111', nom: 'Laurent', email: '', actif: true, admin: true, admin_remorque: false },
  { telephone: '+33600000009', nom: 'Zoé <b>', email: 'zoe@example.org', actif: false, admin: false, admin_remorque: false },
];

test('numéro affiché comme on le tape : 06 12 34 56 78', () => {
  assert.equal(telephoneAffiche('+33612345678'), '06 12 34 56 78');
  assert.equal(telephoneAffiche('bizarre'), 'bizarre');
});

test('tableau : pseudo, téléphone, email et les trois statuts ; ✎ et ✕ sur chaque ligne ; noms échappés', () => {
  const html = renderAdherents({ adherents: LISTE });
  assert.equal((html.match(/<tr class="ligne-adherent/g) || []).length, 3);
  assert.match(html, /<tr class="ligne-adherent inactif" data-telephone="\+33600000009"/);
  assert.match(html, /<th>Pseudo<\/th><th>Téléphone<\/th><th>Email<\/th><th>Actif<\/th><th>Admin appli<\/th><th>Admin remorque<\/th>/);
  assert.match(html, /data-telephone="\+33600000002"[^>]*>[\s\S]*?Ben[\s\S]*?06 00 00 00 02[\s\S]*?ben@example\.org/);
  assert.match(html, /data-modifier="\+33611111111"/);
  assert.match(html, /data-supprimer="\+33600000009"/);
  assert.match(html, /Zoé &lt;b&gt;/);
  assert.match(html, /3 adhérents, dont 2 actifs/);
  assert.match(html, /id="recherche-adherents"/);
  assert.match(html, /data-action="nouvel-adherent"/);
  assert.doesNotMatch(html, /id="form-adherent"/, 'pas de formulaire tant qu\'on ne crée ni ne modifie');
});

test('formulaire : vide pour un nouvel adhérent (actif coché) ; rempli pour une modification', () => {
  const nouveau = renderAdherents({ adherents: LISTE }, { edition: '' });
  assert.match(nouveau, /<form class="bloc" id="form-adherent" data-original="">/);
  assert.match(nouveau, /<input type="checkbox" name="actif" checked>/);
  assert.match(nouveau, /Nouvel adhérent/);
  const modif = renderAdherents({ adherents: LISTE }, { edition: '+33600000002' });
  assert.match(modif, /data-original="\+33600000002"/);
  assert.match(modif, /name="nom" value="Ben"/);
  assert.match(modif, /name="telephone" type="tel" value="06 00 00 00 02"/);
  assert.match(modif, /<input type="checkbox" name="admin_remorque" checked>/);
  assert.match(modif, /<input type="checkbox" name="admin">/);
});

test('administration : l\'onglet Adhérents est le dernier ; il affiche la liste', () => {
  const html = renderAdmin({ adherents: LISTE }, 'adherents');
  const menu = html.match(/<nav class="menu-admin">(.*?)<\/nav>/s)[1];
  const titres = [...menu.matchAll(/>([^<]+)<\/a>/g)].map((m) => m[1]);
  assert.equal(titres.at(-1), 'Adhérents');
  assert.match(html, /class="on"[^>]*>Adhérents/);
  assert.match(html, /ligne-adherent/);
});
