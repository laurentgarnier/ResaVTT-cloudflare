import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';

// Dates à retenir (docs/superpowers/specs/2026-12-18-dates-a-retenir-design.md). Horloge des tests : jeudi 12 novembre 2026.
const IMAGE = 'data:image/jpeg;base64,/9j/AAAA';

function dates({ active = 'oui' } = {}) {
  const t = contexteTest();
  const param = (cle, valeur) => t.depot.modifier('Parametres', (l) => l.cle === cle, { valeur }) || t.depot.ajouter('Parametres', [{ cle, valeur }]);
  param('dates_active', active);
  const admin = t.connecter('0611111111');
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(admin), { admin_verifie: true });
  const marie = t.connecter('0600000001');
  const enregistrer = (evenement, jeton = admin) => t.appel('admin_evenement_enregistrer', { jeton, evenement });
  const lire = (jeton = marie) => t.appel('evenements_lire', { jeton });
  return { t, admin, marie, enregistrer, lire };
}

test('option fermée : lecture refusée, le calendrier le signale', () => {
  const { t, marie, lire } = dates({ active: 'non' });
  assert.equal(lire().erreur, 'dates_fermees');
  assert.deepEqual(t.appel('calendrier', { jeton: marie }).data.dates, { active: false });
});

test('option ouverte : le calendrier le signale', () => {
  const { t, marie } = dates();
  assert.deepEqual(t.appel('calendrier', { jeton: marie }).data.dates, { active: true });
});

test('création par un admin vérifié, lecture par un adhérent : à venir seulement, par date', () => {
  const { enregistrer, lire } = dates();
  assert.equal(enregistrer({ titre: 'Soirée du club', date: '2027-02-06', texte: 'Salle des fêtes\n19 h' }).ok, true);
  assert.equal(enregistrer({ titre: 'Vente du boudin', date: '2027-01-24' }).ok, true);
  enregistrer({ titre: 'Passé', date: '2026-11-01' });
  enregistrer({ titre: 'Week-end en cours', date: '2026-11-11', date_fin: '2026-11-13' });
  const r = lire();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.aujourdhui, '2026-11-12');
  assert.deepEqual(r.data.evenements.map((e) => e.titre), ['Week-end en cours', 'Vente du boudin', 'Soirée du club']);
  const soiree = r.data.evenements[2];
  assert.equal(soiree.texte, 'Salle des fêtes\n19 h');
  assert.equal(soiree.image, '');
  assert.equal(soiree.date_fin, '');
});

test('un adhérent ou un admin non vérifié ne peut pas saisir', () => {
  const { t, marie, enregistrer } = dates();
  assert.equal(enregistrer({ titre: 'X', date: '2027-01-01' }, marie).erreur, 'admin_non_verifie');
  assert.equal(t.appel('admin_evenements_lire', { jeton: marie }).erreur, 'admin_non_verifie');
  assert.equal(t.appel('admin_evenement_supprimer', { jeton: marie, id: 'x' }).erreur, 'admin_non_verifie');
});

test('validations : titre, dates, image', () => {
  const { enregistrer } = dates();
  assert.equal(enregistrer({ titre: '  ', date: '2027-01-01' }).erreur, 'titre_requis');
  assert.equal(enregistrer({ titre: 'A', date: '2027-02-30' }).erreur, 'date_invalide');
  assert.equal(enregistrer({ titre: 'A', date: '' }).erreur, 'date_invalide');
  assert.equal(enregistrer({ titre: 'A', date: '2027-05-17', date_fin: '2027-05-15' }).erreur, 'date_invalide');
  assert.equal(enregistrer({ titre: 'A', date: '2027-05-15', image: 'http://exemple.org/x.jpg' }).erreur, 'image_invalide');
  assert.equal(enregistrer({ titre: 'A', date: '2027-05-15', image: `data:image/jpeg;base64,${'A'.repeat(600001)}` }).erreur, 'image_invalide');
  const r = enregistrer({ titre: 'T'.repeat(200), date: '2027-05-15', date_fin: '2027-05-15', texte: 'x'.repeat(3000) });
  assert.equal(r.ok, true);
});

test('titre et texte tronqués ; date de fin égale à la date effacée', () => {
  const { t, enregistrer } = dates();
  enregistrer({ titre: 'T'.repeat(200), date: '2027-05-15', date_fin: '2027-05-15', texte: 'x'.repeat(3000) });
  const e = t.depot.lire('Evenements')[0];
  assert.equal(e.titre.length, 80);
  assert.equal(e.texte.length, 2000);
  assert.equal(e.date_fin, '');
});

test('image : enregistrée, gardée si absente, remplacée, retirée', () => {
  const { t, enregistrer, lire } = dates();
  const { id } = enregistrer({ titre: 'Evian', date: '2027-05-15', date_fin: '2027-05-17', image: IMAGE }).data;
  const idImage = t.depot.lire('Evenements')[0].image_id;
  assert.equal(t.fichiers.get(idImage), IMAGE);
  assert.equal(lire().data.evenements[0].image, IMAGE);
  enregistrer({ id, titre: 'Week-end à Evian', date: '2027-05-15', date_fin: '2027-05-17' });
  assert.equal(t.depot.lire('Evenements')[0].image_id, idImage);
  assert.equal(t.depot.lire('Evenements')[0].titre, 'Week-end à Evian');
  enregistrer({ id, titre: 'Evian', date: '2027-05-15', image: 'data:image/png;base64,iVBOR' });
  const nouvelle = t.depot.lire('Evenements')[0].image_id;
  assert.notEqual(nouvelle, idImage);
  assert.equal(t.fichiers.has(idImage), false);
  enregistrer({ id, titre: 'Evian', date: '2027-05-15', image: '' });
  assert.equal(t.depot.lire('Evenements')[0].image_id, '');
  assert.equal(t.fichiers.has(nouvelle), false);
  assert.equal(t.depot.lire('Evenements').length, 1);
});

test('lecture admin : tous les évènements, passés compris, avec a_image', () => {
  const { t, admin, enregistrer } = dates();
  enregistrer({ titre: 'Passé', date: '2026-11-01' });
  enregistrer({ titre: 'Futur', date: '2027-01-24', image: IMAGE });
  const r = t.appel('admin_evenements_lire', { jeton: admin });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.data.evenements.map((e) => [e.titre, e.a_image]), [['Passé', false], ['Futur', true]]);
  assert.equal(r.data.evenements[1].image, IMAGE);
  assert.equal(r.data.active, true);
});

test('suppression : ligne et image supprimées ; évènement inconnu signalé', () => {
  const { t, admin, enregistrer } = dates();
  const { id } = enregistrer({ titre: 'Evian', date: '2027-05-15', image: IMAGE }).data;
  const idImage = t.depot.lire('Evenements')[0].image_id;
  assert.equal(t.appel('admin_evenement_supprimer', { jeton: admin, id }).ok, true);
  assert.equal(t.depot.lire('Evenements').length, 0);
  assert.equal(t.fichiers.has(idImage), false);
  assert.equal(t.appel('admin_evenement_supprimer', { jeton: admin, id }).erreur, 'introuvable');
  assert.equal(enregistrer({ id: 'inconnu', titre: 'A', date: '2027-01-01' }).erreur, 'introuvable');
});

test('la saisie reste possible option fermée (préparer avant d\'ouvrir)', () => {
  const { enregistrer } = dates({ active: 'non' });
  assert.equal(enregistrer({ titre: 'A', date: '2027-01-01' }).ok, true);
});

test('image introuvable dans le stockage : l\'évènement s\'affiche sans image', () => {
  const { t, enregistrer, lire } = dates();
  enregistrer({ titre: 'Evian', date: '2027-05-15', image: IMAGE });
  t.ctx.services.fichiers.lire = () => { throw new Error('Fichier de trace introuvable.'); };
  const r = lire();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.data.evenements[0].image, '');
});
