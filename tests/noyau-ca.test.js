import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';
import { ticNoyau } from '../backend/noyau/automate.js';

// Conseil d'administration (docs/superpowers/specs/2026-12-18-conseil-administration-design.md).
// Horloge des tests : jeudi 12 novembre 2026, 20 h. Membres du CA : Ben, Marie (avec email), Ludo (sans email), porteur.
function ca(params = {}) {
  const t = contexteTest();
  const param = (cle, valeur) => t.depot.modifier('Parametres', (l) => l.cle === cle, { valeur }) || t.depot.ajouter('Parametres', [{ cle, valeur }]);
  for (const [cle, valeur] of Object.entries(params)) param(cle, valeur);
  const fiche = (nom) => t.adherents.find((a) => a.nom === nom);
  for (const nom of ['Ben', 'Marie', 'Ludo']) fiche(nom).membre_ca = true;
  fiche('Ben').email = 'ben@example.org';
  fiche('Marie').email = 'marie@example.org';
  const porteur = t.connecter('0611111111');
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(porteur), { admin_verifie: true });
  fiche(t.adherents.find((a) => a.telephone === '+33611111111').nom).membre_ca = true;
  const ben = t.connecter('0600000002');
  const jo = t.adherents.find((a) => !a.membre_ca && !a.admin);
  const autre = t.connecter(jo.telephone);
  const admin = (action, p = {}) => t.appel(action, { jeton: porteur, ...p });
  const reunion = (r) => admin('admin_ca_enregistrer', { reunion: { date: '2026-11-15', heure: '20:30', lieu: 'Local du club', ordre_du_jour: '1. Bilan\n2. Soirée', ...r } });
  return { t, porteur, ben, autre, admin, reunion, param, fiche };
}
const tel = (t, nom) => t.adherents.find((a) => a.nom === nom).telephone;

test('calendrier : menu CA pour les membres seulement', () => {
  const { t, ben, autre } = ca();
  assert.deepEqual(t.appel('calendrier', { jeton: ben }).data.ca, { membre: true, menu: true });
  assert.deepEqual(t.appel('calendrier', { jeton: autre }).data.ca, { membre: false, menu: false });
});

test('CA dans les dates : menu masqué si la page Dates est ouverte, gardé sinon', () => {
  const { t, ben, param } = ca({ ca_dans_dates: 'oui' });
  assert.equal(t.appel('calendrier', { jeton: ben }).data.ca.menu, true);
  param('dates_active', 'oui');
  assert.equal(t.appel('calendrier', { jeton: ben }).data.ca.menu, false);
});

test('saisie et lecture : réunions à venir pour les membres, refusée aux autres', () => {
  const { t, ben, autre, reunion } = ca();
  assert.equal(reunion({ date: '2027-01-12' }).ok, true);
  assert.equal(reunion({ date: '2026-11-01' }).ok, true);
  assert.equal(reunion({}).ok, true);
  const r = t.appel('ca_lire', { jeton: ben });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.data.reunions.map((x) => x.date), ['2026-11-15', '2027-01-12']);
  assert.equal(r.data.reunions[0].ordre_du_jour, '1. Bilan\n2. Soirée');
  assert.equal(t.appel('ca_lire', { jeton: autre }).erreur, 'interdit');
});

test('saisie : validations et droits', () => {
  const { t, ben, reunion, admin } = ca();
  assert.equal(reunion({ date: '2026-02-30' }).erreur, 'date_invalide');
  assert.equal(reunion({ heure: '25:00' }).erreur, 'heure_invalide');
  assert.equal(reunion({ lieu: ' ' }).erreur, 'lieu_requis');
  assert.equal(t.appel('admin_ca_enregistrer', { jeton: ben, reunion: { date: '2026-11-15', heure: '20:30', lieu: 'X' } }).erreur, 'admin_non_verifie');
  const { id } = reunion({}).data;
  assert.equal(reunion({ id, lieu: 'Mairie' }).ok, true);
  assert.equal(t.depot.lire('ReunionsCA')[0].lieu, 'Mairie');
  assert.equal(admin('admin_ca_supprimer', { id }).ok, true);
  assert.equal(t.depot.lire('ReunionsCA').length, 0);
  assert.equal(admin('admin_ca_supprimer', { id }).erreur, 'introuvable');
});

test('lecture admin : réunions, réglages, membres avec ou sans adresse', () => {
  const { t, admin, reunion } = ca();
  reunion({});
  const r = admin('admin_ca_lire');
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.reunions.length, 1);
  assert.equal(r.data.reglages.rappel_jours, '3');
  assert.equal(r.data.reglages.rappel_heure, '18:00');
  assert.equal(r.data.reglages.rappel_actif, false);
  assert.match(r.data.reglages.rappel_texte, /\{\{ordre_du_jour\}\}/);
  const ludo = r.data.membres.find((m) => m.nom === 'Ludo');
  assert.deepEqual(ludo, { telephone: tel(t, 'Ludo'), nom: 'Ludo', a_email: false });
  assert.equal(r.data.membres.find((m) => m.nom === 'Ben').a_email, true);
  assert.equal(r.data.membres.some((m) => m.nom === 'Jo'), false);
});

test('réglages : validés et enregistrés ; responsables WhatsApp limités aux membres du CA', () => {
  const { t, admin } = ca();
  assert.equal(admin('admin_ca_reglages', { reglages: { rappel_jours: '45' } }).erreur, 'reglages_invalides');
  assert.equal(admin('admin_ca_reglages', { reglages: { rappel_heure: '8h' } }).erreur, 'reglages_invalides');
  const r = admin('admin_ca_reglages', { reglages: {
    dans_dates: true, rappel_actif: true, rappel_jours: '5', rappel_heure: '09:00', rappel_objet: 'CA {{date}}', rappel_texte: 'Texte',
    whatsapp_actif: true, whatsapp_responsables: [tel(t, 'Ben'), tel(t, 'Jo')], whatsapp_texte: 'WA',
  } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const g = admin('admin_ca_lire').data.reglages;
  assert.deepEqual(g, { dans_dates: true, rappel_actif: true, rappel_jours: '5', rappel_heure: '09:00', rappel_objet: 'CA {{date}}',
    rappel_texte: 'Texte', whatsapp_actif: true, whatsapp_responsables: [tel(t, 'Ben')], whatsapp_texte: 'WA' });
});

test('dates à retenir : les CA à venir y figurent sans l\'ordre du jour quand l\'option est cochée', () => {
  const { t, autre, reunion, param } = ca({ dates_active: 'oui' });
  reunion({});
  assert.equal(t.appel('evenements_lire', { jeton: autre }).data.evenements.length, 0);
  param('ca_dans_dates', 'oui');
  const [e] = t.appel('evenements_lire', { jeton: autre }).data.evenements;
  assert.equal(e.titre, "Conseil d'administration");
  assert.equal(e.date, '2026-11-15');
  assert.equal(e.texte, '20:30 · Local du club');
  assert.equal(e.ca, true);
  assert.doesNotMatch(JSON.stringify(e), /Bilan/);
});

test('dates à retenir : les membres du CA, et eux seuls, y voient l\'ordre du jour', () => {
  const { t, ben, autre, reunion } = ca({ dates_active: 'oui', ca_dans_dates: 'oui' });
  reunion({});
  assert.equal(t.appel('evenements_lire', { jeton: ben }).data.evenements[0].ordre_du_jour, '1. Bilan\n2. Soirée');
  assert.equal('ordre_du_jour' in t.appel('evenements_lire', { jeton: autre }).data.evenements[0], false);
});

// ——— Rappels ———
const RAPPEL = { ca_rappel_actif: 'oui', ca_rappel_jours: '3', ca_rappel_heure: '18:00' };

test('rappel : un mail individuel par membre du CA avec adresse, X jours avant, une seule fois', () => {
  const { t, reunion } = ca(RAPPEL);
  reunion({});
  ticNoyau(t.ctx);
  const ca1 = t.mails.filter((m) => /CA/.test(m.objet));
  assert.deepEqual(ca1.map((m) => m.destinataires).sort(), ['ben@example.org', 'marie@example.org', 'porteur@example.org']);
  assert.match(ca1[0].objet, /dimanche 15 novembre/);
  assert.match(ca1[0].texte, /dimanche 15 novembre à 20:30, Local du club/);
  assert.match(ca1[0].texte, /1\. Bilan\n2\. Soirée/);
  ticNoyau(t.ctx);
  assert.equal(t.mails.filter((m) => /CA/.test(m.objet)).length, 3);
  assert.ok(t.depot.lire('Envois').some((e) => e.cle.startsWith('ca:') && e.etape_mail === 'ok'));
});

test('rappel : pas avant l\'échéance (jour et heure), ni pour une réunion passée', () => {
  const { t, reunion } = ca({ ...RAPPEL, ca_rappel_heure: '21:00' });
  reunion({});
  ticNoyau(t.ctx);
  assert.equal(t.mails.filter((m) => /CA/.test(m.objet)).length, 0);
  t.regler(new Date(2026, 10, 12, 21, 5));
  ticNoyau(t.ctx);
  assert.equal(t.mails.filter((m) => /CA/.test(m.objet)).length, 3);
  const t2 = ca(RAPPEL);
  t2.reunion({ date: '2026-11-16' });
  t2.reunion({ date: '2026-11-12', heure: '19:00' });
  ticNoyau(t2.t.ctx);
  assert.equal(t2.t.mails.filter((m) => /CA/.test(m.objet)).length, 0);
});

test('rappel : date ou heure modifiée après l\'envoi → nouveau rappel ; lieu seul modifié → rien', () => {
  const { t, reunion } = ca(RAPPEL);
  const { id } = reunion({}).data;
  ticNoyau(t.ctx);
  reunion({ id, lieu: 'Mairie' });
  ticNoyau(t.ctx);
  assert.equal(t.mails.filter((m) => /CA/.test(m.objet)).length, 3);
  reunion({ id, heure: '21:00' });
  ticNoyau(t.ctx);
  assert.equal(t.mails.filter((m) => /CA/.test(m.objet)).length, 6);
});

test('rappel WhatsApp : chaque responsable reçoit le message à publier, en plus de son rappel', () => {
  const { t, reunion, admin } = ca(RAPPEL);
  admin('admin_ca_reglages', { reglages: { whatsapp_actif: true, whatsapp_responsables: [tel(t, 'Ben'), tel(t, 'Marie')], whatsapp_texte: 'CA {{date}} à {{heure}}' } });
  reunion({});
  ticNoyau(t.ctx);
  const wa = t.mails.filter((m) => m.objet === 'À poster sur le groupe WhatsApp du CA');
  assert.deepEqual(wa.map((m) => m.destinataires).sort(), ['ben@example.org', 'marie@example.org']);
  assert.match(wa[0].texte, /CA dimanche 15 novembre à 20:30/);
  assert.match(wa[0].html, /wa\.me\/\?text=/);
});

test('rappel : WhatsApp seul (mail décoché) → seuls les responsables reçoivent un mail', () => {
  const { t, reunion, admin } = ca({ ...RAPPEL, ca_rappel_actif: 'non' });
  admin('admin_ca_reglages', { reglages: { whatsapp_actif: true, whatsapp_responsables: [tel(t, 'Ben')] } });
  reunion({});
  ticNoyau(t.ctx);
  assert.deepEqual(t.mails.filter((m) => /CA/.test(m.objet)).map((m) => [m.destinataires, m.objet]), [['ben@example.org', 'À poster sur le groupe WhatsApp du CA']]);
});

test('rappel : un échec pour un membre est repris pour lui seul', () => {
  const { t, reunion } = ca(RAPPEL);
  reunion({});
  t.echouerMailSi((m) => m.destinataires === 'marie@example.org');
  ticNoyau(t.ctx);
  assert.equal(t.mails.filter((m) => /CA/.test(m.objet)).length, 2);
  t.echouerMailSi(null);
  ticNoyau(t.ctx);
  const ca2 = t.mails.filter((m) => /CA/.test(m.objet));
  assert.equal(ca2.length, 3);
  assert.equal(ca2[2].destinataires, 'marie@example.org');
});

test('rappel : un membre qui quitte le CA ne reçoit plus rien, ni comme responsable WhatsApp', () => {
  const { t, reunion, admin, fiche } = ca(RAPPEL);
  admin('admin_ca_reglages', { reglages: { whatsapp_actif: true, whatsapp_responsables: [tel(t, 'Ben')] } });
  fiche('Ben').membre_ca = false;
  reunion({});
  ticNoyau(t.ctx);
  assert.equal(t.mails.some((m) => m.destinataires === 'ben@example.org'), false);
});

test('envoyer maintenant : la prochaine réunion part tout de suite, même hors échéance', () => {
  const { t, reunion, admin } = ca();
  assert.equal(admin('admin_ca_envoyer_maintenant').erreur, 'aucune_reunion');
  reunion({ date: '2027-01-12' });
  assert.equal(admin('admin_ca_envoyer_maintenant').erreur, 'aucun_canal');
  admin('admin_ca_reglages', { reglages: { rappel_actif: true } });
  const r = admin('admin_ca_envoyer_maintenant');
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.data, { date: '2027-01-12', destinataires: 3 });
  assert.equal(t.mails.filter((m) => /CA/.test(m.objet)).length, 3);
});

test('saisie : une date impossible (mois 13) est refusée proprement', () => {
  const { reunion } = ca();
  assert.equal(reunion({ date: '2026-13-01' }).erreur, 'date_invalide');
});
