import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerD1Factice } from './aides/d1-factice.js';
import { chargerTables, ONGLETS_TOUS } from '../worker/depot-d1.js';
import { lireCsvAdherents, sqlImportAdherents } from '../outils/cf-adherents.js';

test('CSV « ; » avec en-têtes du fichier Google : numéros normalisés, statuts oui/non, actif par défaut', () => {
  const csv = 'Téléphone;Nom;Email;Admin;Admin remorque\n06 12 34 56 78;Ben;BEN@example.org;non;oui\n+33611111111;Laurent;;oui;\n';
  const { adherents, erreurs } = lireCsvAdherents(csv);
  assert.deepEqual(erreurs, []);
  assert.deepEqual(adherents, [
    { telephone: '+33612345678', nom: 'Ben', prenom: '', nom_famille: '', email: 'ben@example.org', actif: true, admin: false, admin_remorque: true },
    { telephone: '+33611111111', nom: 'Laurent', prenom: '', nom_famille: '', email: '', actif: true, admin: true, admin_remorque: false },
  ]);
});

test('CSV « , » entre guillemets ; colonne actif lue ; lignes vides ignorées', () => {
  const csv = 'telephone,pseudo,mail,actif,admin\n"0600000001","Dupont, Jo",,non,TRUE\n\n';
  const { adherents } = lireCsvAdherents(csv);
  assert.deepEqual(adherents, [{ telephone: '+33600000001', nom: 'Dupont, Jo', prenom: '', nom_famille: '', email: '', actif: false, admin: true, admin_remorque: false }]);
});

test('erreurs : numéro invalide, nom manquant, doublon, aucun administrateur', () => {
  const { erreurs } = lireCsvAdherents('telephone;nom\nabc;X\n0600000001;\n0600000002;A\n06 00 00 00 02;B\n');
  assert.equal(erreurs.length, 4);
  assert.match(erreurs.join('\n'), /ligne 2.*numéro/i);
  assert.match(erreurs.join('\n'), /ligne 3.*nom/i);
  assert.match(erreurs.join('\n'), /ligne 5.*déjà/i);
  assert.match(erreurs.join('\n'), /administrateur/i);
});

test('CSV sans colonne téléphone ou nom : refusé', () => {
  assert.match(lireCsvAdherents('mail;admin\na@b.fr;oui\n').erreurs.join(), /colonnes/i);
});

test('SQL d\'import : remplace la liste des adhérents, ne touche à rien d\'autre', async () => {
  const db = creerD1Factice();
  const { adherents } = lireCsvAdherents('telephone;nom;admin\n0600000001;Ann;oui\n0600000002;Bob;non\n');
  await db.exec(sqlImportAdherents([{ telephone: '+33699999999', nom: 'Ancien', email: '', actif: true, admin: true, admin_remorque: false }]));
  await db.exec(sqlImportAdherents(adherents));
  const relu = await chargerTables(db, ONGLETS_TOUS);
  assert.deepEqual(relu.Adherents.map((a) => a.nom), ['Ann', 'Bob']);
  assert.equal(relu.Adherents[0].admin, true);
  assert.doesNotMatch(sqlImportAdherents(adherents), /DELETE FROM "(?!Adherents)/);
});

test('CSV : colonnes Prénom et Nom de famille reconnues (« Nom » reste le pseudo) ; vides si absentes', () => {
  const { adherents } = lireCsvAdherents('Téléphone;Nom;Prénom;Nom de famille;Admin\n0600000001;Jo;Joseph;Dupont;oui\n');
  assert.equal(adherents[0].nom, 'Jo');
  assert.equal(adherents[0].prenom, 'Joseph');
  assert.equal(adherents[0].nom_famille, 'Dupont');
  const sans = lireCsvAdherents('telephone;nom;admin\n0600000001;Ann;oui\n').adherents[0];
  assert.deepEqual([sans.prenom, sans.nom_famille], ['', '']);
});
