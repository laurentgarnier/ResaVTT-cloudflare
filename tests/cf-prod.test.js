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
  { cle: 'remorque_active', valeur: 'oui' },
  { cle: 'url_appli', valeur: 'https://resavtt-essai-site.lologar69.workers.dev/sorties/' },
];
const MODELES_TEST = [{ cle: 'partage_whatsapp', valeur: "Texte réglé : l'été « VTT »\nligne 2" }];

test('paramètres recopiés sauf les adresses (vidées), adresse de l\'appli de prod, remorque fermée ; textes recopiés', () => {
  const d = donneesInitialesProd(PARAMETRES_TEST, MODELES_TEST);
  const p = Object.fromEntries(d.tables.Parametres.map((l) => [l.cle, l.valeur]));
  assert.equal(p.nom_appli, 'Corbas VTT');
  assert.equal(p.commune_nom, 'Corbas');
  for (const cle of PARAMETRES_VIDES_EN_PROD) assert.equal(p[cle] ?? '', '', cle);
  assert.equal(p.url_appli, URL_SITE_PROD);
  assert.equal(p.remorque_active, 'non');
  assert.deepEqual(d.tables.Modeles, MODELES_TEST);
  assert.deepEqual(Object.keys(d.tables).sort(), ['Modeles', 'Parametres']);
});

test('SQL d\'initialisation : base neuve créée, paramètres et textes relus à l\'identique, rien d\'autre', async () => {
  const db = creerD1Factice();
  await db.exec(sqlInitialisationProd(PARAMETRES_TEST, MODELES_TEST));
  const relu = await chargerTables(db, ONGLETS_TOUS);
  assert.equal(relu.Modeles[0].valeur, MODELES_TEST[0].valeur);
  assert.equal(relu.Parametres.find((l) => l.cle === 'nom_appli').valeur, 'Corbas VTT');
  for (const o of ONGLETS_TOUS.filter((x) => !['Parametres', 'Modeles'].includes(x))) assert.equal(relu[o].length, 0, o);
});
