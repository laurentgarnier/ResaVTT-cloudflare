import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';

// Adhérents en base (Cloudflare) ; le porteur est administrateur, identité vérifiée.
function admin() {
  const t = contexteTest({ adherentsEnBase: true });
  const jeton = t.connecter('0611111111');
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(jeton), { admin_verifie: true });
  const appel = (action, params = {}) => t.appel(action, { jeton, ...params });
  return { t, jeton, appel };
}
const ligne = (t, tel) => t.depot.lire('Adherents').find((a) => a.telephone === tel);

test('liste : réservée à un administrateur vérifié ; triée par pseudo, avec les trois statuts', () => {
  const { t, appel } = admin();
  const r = appel('adherents_lire');
  assert.equal(r.ok, true, JSON.stringify(r));
  const noms = r.data.adherents.map((a) => a.nom);
  assert.deepEqual(noms, [...noms].sort((a, b) => a.localeCompare(b, 'fr')));
  assert.deepEqual(Object.keys(r.data.adherents[0]).sort(), ['actif', 'admin', 'admin_remorque', 'email', 'membre_ca', 'nom', 'nom_famille', 'prenom', 'telephone']);
  assert.equal(t.appel('adherents_lire', { jeton: t.connecter('0600000002') }).erreur, 'admin_non_verifie');
});

test('hors mode base (fichier Google) : la gestion des adhérents est refusée', () => {
  const t = contexteTest();
  const jeton = t.connecter('0611111111');
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(jeton), { admin_verifie: true });
  assert.equal(t.appel('adherents_lire', { jeton }).erreur, 'adherents_externes');
});

test('création : numéro normalisé, pseudo obligatoire, email vérifié, numéro unique ; le nouvel adhérent peut se connecter', () => {
  const { t, appel } = admin();
  assert.equal(appel('adherent_enregistrer', { telephone: '06 98 76 54 32', nom: '', email: '' }).erreur, 'adherent_invalide');
  assert.equal(appel('adherent_enregistrer', { telephone: '12', nom: 'Zoé' }).erreur, 'adherent_invalide');
  assert.equal(appel('adherent_enregistrer', { telephone: '0698765432', nom: 'Zoé', email: 'pas-un-mail' }).erreur, 'adherent_invalide');
  assert.equal(appel('adherent_enregistrer', { telephone: '0600000002', nom: 'Double' }).erreur, 'telephone_existant');
  const r = appel('adherent_enregistrer', { telephone: '06 98 76 54 32', nom: ' Zoé ', email: 'Zoe@Example.org', actif: true, admin: false, admin_remorque: true, membre_ca: true });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(ligne(t, '+33698765432'), { telephone: '+33698765432', nom: 'Zoé', prenom: '', nom_famille: '', email: 'zoe@example.org', actif: true, admin: false, admin_remorque: true, membre_ca: true });
  assert.equal(t.appel('connexion', { telephone: '0698765432' }).ok, true);
});

test('modification : statuts, pseudo (la personne principale suit) et numéro reporté partout', () => {
  const { t, appel } = admin();
  const ben = t.connecter('0600000002');
  const cal = t.appel('calendrier', { jeton: ben }).data;
  t.appel('inscription', { jeton: ben, sortie_id: 'R:sm:2026-11-21:1', personne_ids: [cal.personnes[0].id], inscrit: true });
  const r = appel('adherent_enregistrer', { original: '+33600000002', telephone: '0699999999', nom: 'Benoît', email: 'ben@example.org', actif: true, admin: false, admin_remorque: true });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(ligne(t, '+33600000002'), undefined);
  assert.equal(ligne(t, '+33699999999').nom, 'Benoît');
  assert.equal(ligne(t, '+33699999999').admin_remorque, true);
  assert.ok(t.depot.lire('Jetons').some((j) => j.telephone === '+33699999999'), 'Ben reste connecté');
  assert.ok(t.depot.lire('Inscriptions').some((i) => i.telephone === '+33699999999'));
  assert.equal(t.depot.lire('Personnes').find((p) => p.telephone === '+33699999999').nom_affiche, 'Benoît');
  assert.equal(t.appel('calendrier', { jeton: ben }).data.moi.nom, 'Benoît');
});

test('garde-fous : un administrateur ne se désactive pas, ne se retire pas le statut admin, ne se supprime pas ; un admin actif reste toujours', () => {
  const { t, appel } = admin();
  const moi = ligne(t, '+33611111111');
  assert.equal(appel('adherent_enregistrer', { original: moi.telephone, telephone: moi.telephone, nom: moi.nom, email: moi.email, actif: false, admin: true }).erreur, 'interdit_soi');
  assert.equal(appel('adherent_enregistrer', { original: moi.telephone, telephone: moi.telephone, nom: moi.nom, email: moi.email, actif: true, admin: false }).erreur, 'interdit_soi');
  assert.equal(appel('adherent_supprimer', { telephone: moi.telephone }).erreur, 'interdit_soi');
  assert.equal(appel('adherent_enregistrer', { original: moi.telephone, telephone: moi.telephone, nom: 'Le porteur', email: moi.email, actif: true, admin: true }).ok, true);
});

test('suppression : comptes et personnes effacés, numéro retiré de l\'historique, plus de connexion possible', () => {
  const { t, appel } = admin();
  const ben = t.connecter('0600000002');
  const cal = t.appel('calendrier', { jeton: ben }).data;
  t.appel('inscription', { jeton: ben, sortie_id: 'R:sm:2026-11-21:1', personne_ids: [cal.personnes[0].id], inscrit: true });
  assert.equal(appel('adherent_supprimer', { telephone: '+33600000002' }).ok, true);
  assert.equal(ligne(t, '+33600000002'), undefined);
  assert.equal(t.depot.lire('Jetons').some((j) => j.telephone === '+33600000002'), false);
  assert.equal(t.depot.lire('Personnes').some((p) => p.telephone === '+33600000002'), false);
  assert.equal(t.depot.lire('Inscriptions').some((i) => i.telephone === '+33600000002'), false);
  assert.equal(t.appel('calendrier', { jeton: ben }).erreur, 'non_connecte');
  assert.equal(t.appel('connexion', { telephone: '0600000002' }).erreur, 'numero_inconnu');
  assert.equal(appel('adherent_supprimer', { telephone: '+33600000002' }).erreur, 'introuvable');
});

test('un adhérent désactivé ne peut plus se connecter ni utiliser l\'appli', () => {
  const { t, appel } = admin();
  const ben = t.connecter('0600000002');
  const b = ligne(t, '+33600000002');
  assert.equal(appel('adherent_enregistrer', { original: b.telephone, telephone: b.telephone, nom: b.nom, email: b.email, actif: false }).ok, true);
  assert.equal(t.appel('calendrier', { jeton: ben }).erreur, 'non_connecte');
  assert.equal(t.appel('connexion', { telephone: '0600000002' }).ok, false);
});

test('nom et prénom réels : saisis par l\'admin, rendus dans la liste des admins, jamais envoyés à un adhérent', () => {
  const { t, appel } = admin();
  const r = appel('adherent_enregistrer', { original: '+33600000002', telephone: '0600000002', nom: 'Ben', prenom: ' Benoît ', nom_famille: ' Xylophage ', email: '', actif: true });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(ligne(t, '+33600000002').prenom, 'Benoît');
  assert.equal(ligne(t, '+33600000002').nom_famille, 'Xylophage');
  const vu = appel('adherents_lire').data.adherents.find((a) => a.telephone === '+33600000002');
  assert.deepEqual([vu.prenom, vu.nom_famille, vu.nom], ['Benoît', 'Xylophage', 'Ben']);
  // Côté adhérent (Ben lui-même ou un autre) : ni connexion, ni calendrier ne contiennent le nom réel.
  for (const tel of ['0600000002', '0600000005']) {
    const connexion = t.appel('connexion', { telephone: tel, avec_calendrier: true });
    const calendrier = t.appel('calendrier', { jeton: connexion.data.jeton });
    assert.doesNotMatch(JSON.stringify([connexion, calendrier]), /Xylophage|Benoît/, tel);
  }
});

test('nom et prénom : facultatifs, 60 caractères au plus ; gardés si la requête ne les donne pas', () => {
  const { t, appel } = admin();
  appel('adherent_enregistrer', { telephone: '0698765432', nom: 'Zoé', prenom: 'Z'.repeat(80), nom_famille: 'Martin' });
  assert.equal(ligne(t, '+33698765432').prenom.length, 60);
  appel('adherent_enregistrer', { original: '+33698765432', telephone: '0698765432', nom: 'Zoé2' });
  assert.equal(ligne(t, '+33698765432').nom_famille, 'Martin');
});

test('membre du CA : gardé quand la requête ne le précise pas (appli pas encore à jour)', () => {
  const { t, appel } = admin();
  appel('adherent_enregistrer', { original: '+33600000002', telephone: '0600000002', nom: 'Ben', membre_ca: true, actif: true });
  assert.equal(ligne(t, '+33600000002').membre_ca, true);
  appel('adherent_enregistrer', { original: '+33600000002', telephone: '0600000002', nom: 'Ben', actif: true });
  assert.equal(ligne(t, '+33600000002').membre_ca, true);
  appel('adherent_enregistrer', { original: '+33600000002', telephone: '0600000002', nom: 'Ben', membre_ca: false, actif: true });
  assert.equal(ligne(t, '+33600000002').membre_ca, false);
});
