import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';
import { lignesVersDeparts } from '../site/sorties/js/logique/departs.js';
import { renderBlocDeparts } from '../site/sorties/js/ui/departs-formulaire.js';
import { renderFormulaire, valeursParDefaut } from '../site/sorties/js/ui/formulaire.js';
import { renderAdmin } from '../site/sorties/js/ui/admin.js';

test('lignes du bloc Départs → heure et lieu du premier départ, autres départs « HH:MM lieu » ; mêmes heures permises, lignes incomplètes ignorées', () => {
  assert.deepEqual(lignesVersDeparts([
    { heure: '09:00', point_rdv: 'PDL' },
    { heure: '09:00', point_rdv: 'Mairie de Corbas' },
    { heure: '', point_rdv: '' },
    { heure: '09:30', point_rdv: '' },
    { heure: '09:30', point_rdv: ' Parking de la gare ' },
  ]), { heure: '09:00', point_rdv: 'PDL', autres_departs: '09:00 Mairie de Corbas\n09:30 Parking de la gare' });
  assert.deepEqual(lignesVersDeparts([{ heure: '18:30', point_rdv: 'PDL' }]), { heure: '18:30', point_rdv: 'PDL', autres_departs: '' });
});

test('bloc Départs : une ligne heure + lieu par départ, la première sans ✕ (champs heure et point_rdv), « + Ajouter un départ »', () => {
  const html = renderBlocDeparts([{ heure: '09:00', point_rdv: 'PDL' }, { heure: '09:00', point_rdv: 'Mairie' }, { heure: '09:30', point_rdv: 'Gare' }]);
  assert.match(html, /<div class="bloc-departs">/);
  assert.equal((html.match(/class="ligne-depart"/g) || []).length, 3);
  assert.match(html, /<input name="heure" type="time" value="09:00" required aria-label="Heure du départ 1">/);
  assert.match(html, /<input name="point_rdv" value="PDL" maxlength="120" required aria-label="Lieu du départ 1"/);
  assert.equal((html.match(/name="autre_heure"/g) || []).length, 2);
  assert.equal((html.match(/data-action="retirer-depart"/g) || []).length, 2, 'pas de ✕ sur la première ligne');
  assert.match(html, /<button type="button" class="ajouter-depart" data-action="ajouter-depart">\+ Ajouter un départ<\/button>/);
});

test('création d\'une sortie libre et écran d\'une récurrence : le même bloc Départs', () => {
  const t = contexteTest();
  const jeton = t.connecter('0611111111');
  const cal = t.appel('calendrier', { jeton }).data;
  const valeurs = { ...valeursParDefaut('2026-11-13', 'matin', cal.moi, cal.parametres), autres_departs: '09:30 Gare' };
  const libre = renderFormulaire({ mode: 'creer', valeurs, personnes: cal.personnes, sortiesMemeCreneau: [], creneau: 'matin' });
  assert.ok(libre.includes(renderBlocDeparts([{ heure: '09:00', point_rdv: valeurs.point_rdv }, { heure: '09:30', point_rdv: 'Gare' }])));
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(jeton), { admin_verifie: true });
  const d = t.appel('admin_lire', { jeton }).data;
  const r = d.regles.find((x) => x.nom === 'Samedi matin');
  r.autres_departs = '09:30 Parking gare';
  const ecran = renderAdmin(d, 'recurrences', { regleEditee: r.id });
  assert.ok(ecran.includes(renderBlocDeparts([{ heure: r.heure, point_rdv: r.point_rdv }, { heure: '09:30', point_rdv: 'Parking gare' }])));
  assert.doesNotMatch(ecran, /name="autres_departs"|Heure du premier départ/);
});

test('sortie libre à plusieurs départs : créée avec ses départs, inscription par départ ; un départ retiré renvoie ses inscrits au premier', () => {
  const t = contexteTest();
  const ludo = t.connecter('0600000003');
  const p = t.appel('calendrier', { jeton: ludo }).data.personnes[0].id;
  const r = t.appel('sortie_creer', { jeton: ludo, date: '2026-11-21', heure: '09:00', point_rdv: 'PDL', autres_departs: '09:00 Mairie\n9:30 Gare', titre: 'Trois départs', personne_ids: [] });
  assert.equal(r.ok, true, JSON.stringify(r));
  const sortie = () => t.appel('calendrier', { jeton: ludo }).data.jours.flatMap((j) => j.sorties).find((s) => s.id === r.data.id);
  assert.deepEqual(sortie().departs.map((d) => `${d.id} ${d.heure} ${d.point_rdv}`), ['d1 09:00 PDL', 'd2 09:00 Mairie', 'd3 09:30 Gare']);
  assert.equal(t.appel('inscription', { jeton: ludo, sortie_id: r.data.id, personne_ids: [p], inscrit: true, depart_id: 'd3' }).ok, true);
  assert.equal(t.appel('sortie_modifier', { jeton: ludo, sortie_id: r.data.id, date: '2026-11-21', heure: '09:00', point_rdv: 'PDL', autres_departs: '09:00 Mairie', titre: 'Deux départs', lieu: '', km: '', dplus: '', description: '' }).ok, true);
  assert.deepEqual(sortie().departs.map((d) => d.id), ['d1', 'd2']);
  assert.equal(sortie().inscrits.find((i) => i.a_moi).depart_id || 'd1', 'd1');
});

test('modifier une sortie du calendrier : toutes ses lignes de départ sont reprises (départs fournis par le calendrier)', () => {
  const sortie = { date: '2026-12-01', heure: '09:00', point_rdv: 'PDL', titre: 'x', departs: [{ id: 'd1', heure: '09:00', point_rdv: 'PDL' }, { id: 'd2', heure: '09:00', point_rdv: 'Mairie' }, { id: 'd3', heure: '09:30', point_rdv: 'Gare' }] };
  const html = renderFormulaire({ mode: 'modifier', valeurs: sortie, personnes: [], sortiesMemeCreneau: [], creneau: 'matin' });
  assert.equal((html.match(/class="ligne-depart"/g) || []).length, 3);
  assert.match(html, /name="autre_lieu" value="Gare"/);
});
