import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest, PORTEUR } from './aides/contexte-test.js';
import { ticNoyau } from '../backend/noyau/automate.js';

const BEN = '+33600000002';
const ZOE = '+33600000005';
const sortieDe = (t, jeton, id) => t.appel('calendrier', { jeton }).data.jours.flatMap((j) => j.sorties).find((s) => s.id === id);
const whatsapp = (t) => t.mails.filter((m) => m.objet === 'À poster sur WhatsApp');

// Démo : Ben a une adresse ; responsables des récurrences et du groupe « Week-end » réglés à volonté.
function demo({ maintenant, regle = {}, groupe = {} } = {}) {
  const t = contexteTest(maintenant ? { maintenant } : {});
  t.adherents.find((a) => a.telephone === BEN).email = 'ben@example.org';
  t.depot.modifier('Regles', () => true, { responsables: '' });
  for (const [id, resp] of Object.entries(regle)) t.depot.modifier('Regles', (r) => r.id === id, { responsables: resp });
  t.depot.modifier('Rappels', (g) => g.id === 'g-weekend', { responsables: '', ...groupe });
  return t;
}

function adminVerifie(t) {
  const jeton = t.connecter('0611111111');
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(jeton), { admin_verifie: true });
  return jeton;
}

test('rappel groupé : le WhatsApp part aux responsables du groupe (pas à ceux de la récurrence)', () => {
  const t = demo({ maintenant: new Date(2026, 10, 12, 18, 5), regle: { sm: PORTEUR.telephone }, groupe: { responsables: BEN } });
  ticNoyau(t.ctx);
  assert.deepEqual(whatsapp(t).map((m) => m.destinataires), ['ben@example.org']);
});

test('rappel groupé sans responsable : mail à la liste seul, pas de WhatsApp, ni reprise ni alerte', () => {
  const t = demo({ maintenant: new Date(2026, 10, 12, 18, 5), regle: { sm: BEN } });
  ticNoyau(t.ctx);
  assert.equal(whatsapp(t).length, 0);
  assert.equal(t.mails.length, 1);
  const envoi = t.depot.lire('Envois').find((e) => e.cle.startsWith('rappel:G:g-weekend'));
  assert.equal(envoi.tentatives, '0');
  t.regler(new Date(2026, 10, 12, 19, 5));
  ticNoyau(t.ctx);
  assert.equal(t.mails.length, 1);
});

test("responsable sans adresse mail : ignoré ; personne d'autre → pas de WhatsApp", () => {
  const t = demo({ maintenant: new Date(2026, 10, 12, 18, 5), groupe: { responsables: ZOE } });
  ticNoyau(t.ctx);
  assert.equal(whatsapp(t).length, 0);
});

test('rappel_envoyer_maintenant d’une récurrence : WhatsApp à ses responsables', () => {
  const t = demo({ regle: { sm: `${BEN},${PORTEUR.telephone}` }, groupe: { actif: false } });
  const jeton = adminVerifie(t);
  const r = t.appel('rappel_envoyer_maintenant', { jeton, type: 'R', id: 'sm' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(whatsapp(t).map((m) => m.destinataires), [`ben@example.org,${PORTEUR.email}`]);
});

test("annulation d'une récurrence couverte par le groupe : WhatsApp aux responsables du groupe ; sans aucun responsable, mail seul et annulation notée", () => {
  const t = demo({ groupe: { responsables: BEN } });
  const jeton = adminVerifie(t);
  assert.equal(t.appel('sortie_annuler', { jeton, sortie_id: 'R:sm:2026-11-21:1', motif: 'Boue' }).ok, true);
  ticNoyau(t.ctx);
  assert.deepEqual(whatsapp(t).filter((m) => /Boue/.test(m.texte)).map((m) => m.destinataires), ['ben@example.org']);

  const t2 = demo();
  const j2 = adminVerifie(t2);
  t2.appel('sortie_annuler', { jeton: j2, sortie_id: 'R:sm:2026-11-21:1', motif: 'Boue' });
  ticNoyau(t2.ctx);
  assert.equal(whatsapp(t2).filter((m) => /Boue/.test(m.texte)).length, 0);
  assert.equal(t2.mails.filter((m) => /annul/i.test(m.objet) && /Boue/.test(m.texte)).length, 1);
  assert.equal(t2.depot.lire('Sorties').find((s) => s.id === 'R:sm:2026-11-21:1').annulation_notifiee, true);
});

test('un responsable de la récurrence peut annuler (et seulement annuler) ; annonce comme un admin', () => {
  const t = demo({ regle: { sm: BEN }, groupe: { actif: false } });
  const ben = t.connecter(BEN);
  const s = sortieDe(t, ben, 'R:sm:2026-11-21:1');
  assert.equal(s.peut_annuler, true);
  assert.equal(s.peut_modifier, false);
  assert.equal(sortieDe(t, ben, 'R:sa:2026-11-21:1').peut_annuler, false);
  assert.equal(t.appel('sortie_annuler', { jeton: ben, sortie_id: 'R:sm:2026-11-21:1', motif: 'Pluie' }).ok, true);
  const annulee = t.depot.lire('Sorties').find((x) => x.id === 'R:sm:2026-11-21:1');
  assert.equal(annulee.statut, 'annulee');
  assert.equal(annulee.a_notifier, true);
  assert.equal(t.appel('sortie_modifier', { jeton: ben, sortie_id: 'R:sm:2026-11-21:1', titre: 'x' }).erreur, 'interdit');
  const zoe = t.connecter(ZOE);
  assert.equal(t.appel('sortie_annuler', { jeton: zoe, sortie_id: 'R:sa:2026-11-21:1' }).erreur, 'interdit');
});

test('un responsable du rappel groupé actif peut annuler toutes les récurrences du groupe', () => {
  const t = demo({ groupe: { responsables: BEN } });
  const ben = t.connecter(BEN);
  assert.equal(sortieDe(t, ben, 'R:sa:2026-11-21:1').peut_annuler, true);
  assert.equal(t.appel('sortie_annuler', { jeton: ben, sortie_id: 'R:sa:2026-11-21:1' }).ok, true);
  const t2 = demo({ groupe: { responsables: BEN, actif: false } });
  const ben2 = t2.connecter(BEN);
  assert.equal(sortieDe(t2, ben2, 'R:sa:2026-11-21:1').peut_annuler, false);
});

test('admin : responsables enregistrés (inconnus écartés), relus en liste ; adhérents proposés = actifs avec adresse', () => {
  const t = demo();
  const jeton = adminVerifie(t);
  const d = t.appel('admin_lire', { jeton }).data;
  assert.deepEqual(d.responsables_possibles.map((a) => a.telephone).sort(), [BEN, PORTEUR.telephone].sort());
  assert.deepEqual(Object.keys(d.responsables_possibles[0]).sort(), ['admin', 'nom', 'telephone']);
  const regles = d.regles.map((r) => (r.id === 'sm' ? { ...r, responsables: [BEN, '+33999999999', PORTEUR.telephone] } : r));
  const rappels = d.rappels.map((g) => ({ ...g, responsables: BEN }));
  const r = t.appel('admin_enregistrer', { jeton, regles, regle_sorties: d.regle_sorties, rappels });
  assert.equal(r.ok, true, JSON.stringify(r));
  const relu = t.appel('admin_lire', { jeton }).data;
  assert.deepEqual(relu.regles.find((x) => x.id === 'sm').responsables, [BEN, PORTEUR.telephone]);
  assert.deepEqual(relu.regles.find((x) => x.id === 'sa').responsables, []);
  assert.deepEqual(relu.rappels[0].responsables, [BEN]);
});

test("changement de numéro ou suppression d'un adhérent : listes de responsables tenues à jour", () => {
  const t = contexteTest({ adherentsEnBase: true });
  t.depot.modifier('Regles', (r) => r.id === 'sm', { responsables: `${BEN},${PORTEUR.telephone}` });
  t.depot.modifier('Rappels', () => true, { responsables: BEN });
  const jeton = adminVerifie(t);
  const r = t.appel('adherent_enregistrer', { jeton, original: BEN, telephone: '0698765432', nom: 'Ben', actif: true });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(t.depot.lire('Regles').find((x) => x.id === 'sm').responsables, `+33698765432,${PORTEUR.telephone}`);
  assert.equal(t.depot.lire('Rappels')[0].responsables, '+33698765432');
  assert.equal(t.appel('adherent_supprimer', { jeton, telephone: '+33698765432' }).ok, true);
  assert.equal(t.depot.lire('Regles').find((x) => x.id === 'sm').responsables, PORTEUR.telephone);
  assert.equal(t.depot.lire('Rappels')[0].responsables, '');
});

test('envoi sans WhatsApp : l\'étape est notée « sans objet » dans les envois', () => {
  const t = demo({ maintenant: new Date(2026, 10, 12, 18, 5) });
  ticNoyau(t.ctx);
  const envoi = t.depot.lire('Envois').find((e) => e.cle.startsWith('rappel:G:g-weekend'));
  assert.equal(envoi.etape_mail, 'ok');
  assert.equal(envoi.etape_whatsapp, 'sans objet');
});

test('rappel_envoyer_maintenant avec mail décoché et sans responsable : rien ne part, la réponse le dit', () => {
  const t = demo({ groupe: { actif: false } });
  t.depot.modifier('Regles', (r) => r.id === 'sm', { rappel_mail: false });
  const jeton = adminVerifie(t);
  const r = t.appel('rappel_envoyer_maintenant', { jeton, type: 'R', id: 'sm' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.aucun_canal, true);
  assert.equal(t.mails.length, 0);
});
