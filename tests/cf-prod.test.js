import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerD1Factice } from './aides/d1-factice.js';
import { chargerTables, ONGLETS_TOUS } from '../worker/depot-d1.js';
import { donneesInitialesProd, sqlInitialisationProd, PARAMETRES_VIDES_EN_PROD, URL_SITE_PROD } from '../outils/cf-prod.js';

const PARAMETRES_TEST = [
  { cle: 'nom_appli', valeur: 'Corbas VTT' },
  { cle: 'commune_nom', valeur: 'Corbas' },
  { cle: 'adresse_liste', valeur: 'liste-test@example.org' },
  { cle: 'destinataires_whatsapp', valeur: 'moi@example.org' },
  { cle: 'remorque_gestionnaires', valeur: 'moi@example.org' },
  { cle: 'mail_expediteur', valeur: 'moi@example.org' },
  { cle: 'remorque_active', valeur: 'oui' },
  { cle: 'url_appli', valeur: 'https://resavtt-essai-site.lologar69.workers.dev/sorties/' },
];
const ADMIN = { nom: 'Laurent', telephone: '+33611111111', email: 'admin@example.org' };
const GOOGLE = { fournisseur: 'google' };
const MODELES_TEST = [{ cle: 'partage_whatsapp', valeur: "Texte réglé : l'été « VTT »\nligne 2" }];

test('adresse de l\'appli de prod : mobileapp.corbasvtt.workers.dev', () => {
  assert.equal(URL_SITE_PROD, 'https://mobileapp.corbasvtt.workers.dev/sorties/');
});

test('premier administrateur : seul adhérent de la prod, actif et admin ; obligatoire', () => {
  const d = donneesInitialesProd(PARAMETRES_TEST, MODELES_TEST, ADMIN, GOOGLE);
  assert.deepEqual(d.tables.Adherents, [{ ...ADMIN, actif: true, admin: true, admin_remorque: false }]);
  assert.throws(() => donneesInitialesProd(PARAMETRES_TEST, MODELES_TEST, { nom: 'X', telephone: '', email: '' }, GOOGLE), /administrateur/);
});

test('paramètres recopiés sauf les adresses (vidées), adresse de l\'appli de prod, remorque fermée ; textes recopiés', () => {
  const d = donneesInitialesProd(PARAMETRES_TEST, MODELES_TEST, ADMIN, GOOGLE);
  const p = Object.fromEntries(d.tables.Parametres.map((l) => [l.cle, l.valeur]));
  assert.equal(p.nom_appli, 'Corbas VTT');
  assert.equal(p.commune_nom, 'Corbas');
  for (const cle of PARAMETRES_VIDES_EN_PROD) assert.equal(p[cle] ?? '', '', cle);
  assert.equal(p.url_appli, URL_SITE_PROD);
  assert.equal(p.remorque_active, 'non');
  assert.equal(p.mail_expediteur, '');
  assert.equal('remorque_gestionnaires' in p, false, 'réglage abandonné : non recopié');
  assert.deepEqual(d.tables.Modeles, MODELES_TEST);
  assert.deepEqual(Object.keys(d.tables).sort(), ['Adherents', 'Modeles', 'Parametres']);
});

test('SQL d\'initialisation : base neuve créée, paramètres et textes relus à l\'identique, rien d\'autre', async () => {
  const db = creerD1Factice();
  await db.exec(sqlInitialisationProd(PARAMETRES_TEST, MODELES_TEST, ADMIN, GOOGLE));
  const relu = await chargerTables(db, ONGLETS_TOUS);
  assert.equal(relu.Modeles[0].valeur, MODELES_TEST[0].valeur);
  assert.equal(relu.Parametres.find((l) => l.cle === 'nom_appli').valeur, 'Corbas VTT');
  assert.equal(relu.Adherents.length, 1);
  for (const o of ONGLETS_TOUS.filter((x) => !['Parametres', 'Modeles', 'Adherents'].includes(x))) assert.equal(relu[o].length, 0, o);
});

test('envoi des mails posé dès l\'initialisation (sinon le premier code de connexion ne part pas) : Brevo par défaut', () => {
  const p = (d) => Object.fromEntries(d.tables.Parametres.map((l) => [l.cle, l.valeur]));
  const brevo = p(donneesInitialesProd(PARAMETRES_TEST, MODELES_TEST, ADMIN, { expediteur: 'Club@Example.org' }));
  assert.equal(brevo.mail_fournisseur, 'brevo');
  assert.equal(brevo.mail_expediteur, 'club@example.org');
  assert.throws(() => donneesInitialesProd(PARAMETRES_TEST, MODELES_TEST, ADMIN, {}), /MAIL_EXPEDITEUR/);
  const google = p(donneesInitialesProd(PARAMETRES_TEST, MODELES_TEST, ADMIN, { fournisseur: 'google' }));
  assert.equal(google.mail_fournisseur, 'google');
  assert.equal(google.mail_expediteur, '');
  assert.throws(() => donneesInitialesProd(PARAMETRES_TEST, MODELES_TEST, ADMIN, { fournisseur: 'sendgrid' }), /brevo|google/);
});
