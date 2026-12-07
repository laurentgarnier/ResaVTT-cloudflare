import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';
import { titresVersSorties } from '../site/sorties/js/ui/admin.js';

function adminVerifie(t) {
  const jeton = t.connecter('0611111111');
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(jeton), { admin_verifie: true });
  return jeton;
}

// Renomme la sortie n° 1 de la récurrence « sm » comme le fait l'onglet Récurrences.
function renommer(t, jeton, nouveau) {
  const d = t.appel('admin_lire', { jeton }).data;
  const regle_sorties = d.regle_sorties.map((rs) => (rs.regle_id === 'sm' && rs.ordre === '1' ? { ...rs, titre: nouveau } : rs));
  const r = t.appel('admin_enregistrer', { jeton, regles: d.regles, regle_sorties });
  assert.equal(r.ok, true, JSON.stringify(r));
}

const sortiesSm = (t) => t.depot.lire('Sorties').filter((s) => s.regle_id === 'sm' && s.ordre === '1');

test('renommer une sortie récurrente : le nouveau nom apparaît dans le planning pour les sorties à venir', () => {
  const t = contexteTest();
  const jeton = adminVerifie(t);
  assert.ok(sortiesSm(t).length > 0);
  renommer(t, jeton, 'Grande boucle du samedi');
  for (const s of sortiesSm(t).filter((x) => x.date >= '2026-11-12')) assert.equal(s.titre, 'Grande boucle du samedi', s.id);
  const vues = t.appel('calendrier', { jeton }).data.jours.flatMap((j) => j.sorties).filter((s) => s.id.startsWith('R:sm:'));
  assert.ok(vues.length > 0);
  for (const s of vues) assert.equal(s.titre, 'Grande boucle du samedi');
});

test('renommer : une sortie passée garde son nom, une sortie renommée à la main aussi', () => {
  const t = contexteTest();
  const jeton = adminVerifie(t);
  const [premiere] = sortiesSm(t);
  t.depot.ajouter('Sorties', [{ ...premiere, id: 'R:sm:2026-11-07:1', date: '2026-11-07' }]);
  const m = t.appel('sortie_modifier', { jeton, sortie_id: premiere.id, titre: 'Sortie spéciale' });
  assert.equal(m.ok, true, JSON.stringify(m));
  renommer(t, jeton, 'Grande boucle du samedi');
  const lire = (id) => t.depot.lire('Sorties').find((s) => s.id === id).titre;
  assert.equal(lire('R:sm:2026-11-07:1'), premiere.titre);
  assert.equal(lire(premiere.id), 'Sortie spéciale');
});

test('formulaire : renommer une sortie garde son lieu, ses km et sa trace', () => {
  const existantes = [
    { regle_id: 'sm', ordre: '1', titre: 'Samedi matin', lieu: 'Forêt', km: '42', dplus: '750', description: 'x', trace_id: 't1' },
    { regle_id: 'sm', ordre: '2', titre: 'Samedi court', lieu: 'Plaine', km: '20', dplus: '100', description: '', trace_id: '' },
  ];
  const r = titresVersSorties('sm', 'Grande boucle\nSamedi court', existantes);
  assert.deepEqual(r[0], { ...existantes[0], titre: 'Grande boucle' });
  assert.deepEqual(r[1], existantes[1]);
  // Une sortie retirée puis une autre ajoutée : celle qui garde son nom garde ses détails, la nouvelle n'hérite de rien.
  const r2 = titresVersSorties('sm', 'Samedi court\nNouvelle', existantes);
  assert.deepEqual(r2[0], { ...existantes[1], ordre: '1' });
  assert.deepEqual(r2[1], { regle_id: 'sm', ordre: '2', titre: 'Nouvelle' });
});

test('renommer la récurrence : sa sortie qui portait le même nom le prend aussi, dans le planning', () => {
  const t = contexteTest();
  const jeton = adminVerifie(t);
  const d = t.appel('admin_lire', { jeton }).data;
  const regles = d.regles.map((r) => (r.id === 'sm' ? { ...r, nom: 'Boucle du samedi' } : r));
  assert.equal(t.appel('admin_enregistrer', { jeton, regles, regle_sorties: d.regle_sorties }).ok, true);
  const relu = t.appel('admin_lire', { jeton }).data;
  assert.equal(relu.regle_sorties.find((rs) => rs.regle_id === 'sm' && rs.ordre === '1').titre, 'Boucle du samedi');
  for (const s of sortiesSm(t).filter((x) => x.date >= '2026-11-12')) assert.equal(s.titre, 'Boucle du samedi', s.id);
  // Une récurrence dont la sortie a un autre nom : la sortie garde le sien.
  assert.equal(relu.regle_sorties.find((rs) => rs.regle_id === 'sa').titre, 'Samedi après-midi');
});

test('sorties restées sur un ancien nom (renommage fait avant la correction) : rattrapées au prochain enregistrement', () => {
  const t = contexteTest();
  const jeton = adminVerifie(t);
  t.depot.modifier('RegleSorties', (rs) => rs.regle_id === 'sm' && String(rs.ordre) === '1', { titre: 'Grande boucle du samedi' });
  const d = t.appel('admin_lire', { jeton }).data;
  assert.equal(t.appel('admin_enregistrer', { jeton, regles: d.regles, regle_sorties: d.regle_sorties }).ok, true);
  for (const s of sortiesSm(t).filter((x) => x.date >= '2026-11-12')) assert.equal(s.titre, 'Grande boucle du samedi', s.id);
});
