import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';

// Démo : on est le jeudi 12 novembre 2026 ; la récurrence « sm » (samedi matin) a des sorties le 14 et le 21.
function adminVerifie(t) {
  const jeton = t.connecter('0611111111');
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(jeton), { admin_verifie: true });
  return jeton;
}

function repousser(t, jeton, date) {
  const d = t.appel('admin_lire', { jeton }).data;
  const regles = d.regles.map((r) => (r.id === 'sm' ? { ...r, date_depart: date } : r));
  const r = t.appel('admin_enregistrer', { jeton, regles, regle_sorties: d.regle_sorties });
  assert.equal(r.ok, true, JSON.stringify(r));
}

const sortie = (t, id) => t.depot.lire('Sorties').find((s) => s.id === id);
const idsAuCalendrier = (t, jeton) => t.appel('calendrier', { jeton }).data.jours.flatMap((j) => j.sorties).map((s) => s.id);

test('date de démarrage repoussée : les sorties à venir d\'avant la nouvelle date, sans inscrits, sont effacées', () => {
  const t = contexteTest();
  const jeton = adminVerifie(t);
  t.depot.supprimer('Inscriptions', (i) => i.sortie_id === 'R:sm:2026-11-14:1');
  assert.ok(sortie(t, 'R:sm:2026-11-14:1'));
  repousser(t, jeton, '2026-11-21');
  assert.equal(sortie(t, 'R:sm:2026-11-14:1'), undefined);
  assert.ok(!idsAuCalendrier(t, jeton).includes('R:sm:2026-11-14:1'));
  assert.equal(sortie(t, 'R:sm:2026-11-21:1').statut, 'ouverte');
  assert.equal(t.depot.lire('Discussions').filter((m) => m.sortie_id === 'R:sm:2026-11-14:1').length, 0);
});

test('date de démarrage repoussée : une sortie qui a des inscrits est annulée (et annoncée), pas effacée', () => {
  const t = contexteTest();
  const jeton = adminVerifie(t);
  const p = t.depot.lire('Personnes')[0];
  t.depot.supprimer('Inscriptions', (i) => i.sortie_id === 'R:sm:2026-11-14:1');
  t.depot.ajouter('Inscriptions', [{ sortie_id: 'R:sm:2026-11-14:1', personne_id: p.id, nom_affiche: p.nom_affiche, telephone: p.telephone, horodatage: 'h', depart_id: '' }]);
  repousser(t, jeton, '2026-11-21');
  const s = sortie(t, 'R:sm:2026-11-14:1');
  assert.equal(s.statut, 'annulee');
  assert.equal(s.a_notifier, true);
  assert.match(s.motif_annulation, /21 novembre|2026-11-21/);
});

test('date de démarrage : les sorties passées restent ; avancer la date n\'efface rien', () => {
  const t = contexteTest();
  const jeton = adminVerifie(t);
  const s14 = sortie(t, 'R:sm:2026-11-14:1');
  t.depot.ajouter('Sorties', [{ ...s14, id: 'R:sm:2026-11-07:1', date: '2026-11-07' }]);
  repousser(t, jeton, '2026-11-21');
  assert.ok(sortie(t, 'R:sm:2026-11-07:1'));
  const t2 = contexteTest();
  const j2 = adminVerifie(t2);
  const avant = t2.depot.lire('Sorties').length;
  repousser(t2, j2, '2026-10-01');
  assert.ok(t2.depot.lire('Sorties').length >= avant);
});
