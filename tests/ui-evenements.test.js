import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderDates } from '../site/sorties/js/ui/evenements.js';

const IMAGE = 'data:image/jpeg;base64,/9j/AAAA';
const d = {
  aujourdhui: '2026-12-18',
  evenements: [
    { id: 'a', titre: 'Vente du boudin', date: '2027-01-24', date_fin: '', texte: 'Commandes <b>avant</b>\nle 15', image: IMAGE },
    { id: 'b', titre: 'Week-end à Evian', date: '2027-05-15', date_fin: '2027-05-17', texte: '', image: '' },
  ],
};

test('écran adhérent : une carte par évènement, titre, feuille d\'agenda, badge', () => {
  const html = renderDates(d);
  assert.equal(html.match(/<article class="evenement"/g).length, 2);
  assert.match(html, /<h3 class="evenement-titre">Vente du boudin<\/h3>/);
  assert.match(html, /<span class="haut">Dimanche<\/span><span class="numero">24<\/span><span class="bas">janv\. 2027<\/span>/);
  assert.match(html, /<span class="haut">Week-end<\/span><span class="numero long">15-17<\/span><span class="bas">mai 2027<\/span>/);
  assert.match(html, /dans 37 jours/);
  assert.match(html, /dans 5 mois/);
});

test('texte échappé, retours à la ligne gardés', () => {
  const html = renderDates(d);
  assert.match(html, /Commandes &lt;b&gt;avant&lt;\/b&gt;<br>le 15/);
  assert.doesNotMatch(html, /<b>avant/);
});

test('vignette seulement quand il y a une image', () => {
  const html = renderDates(d);
  assert.equal(html.match(/class="vignette"/g).length, 1);
  assert.match(html, new RegExp(`<button type="button" class="vignette" data-image="a" aria-label="Agrandir l'image : Vente du boudin"><img src="${IMAGE.replace(/[+/]/g, '\\$&')}" alt=""`));
});

test('aucun évènement : message d\'attente', () => {
  assert.match(renderDates({ aujourdhui: '2026-12-18', evenements: [] }), /Aucune date à retenir pour le moment\./);
});

const { renderAdminDates } = await import('../site/sorties/js/ui/evenements.js');
const { renderAdmin } = await import('../site/sorties/js/ui/admin.js');
const admin = {
  aujourdhui: '2026-12-18', active: true,
  evenements: [
    { id: 'p', titre: 'Galette 2026', date: '2026-01-10', date_fin: '', texte: '', image: '', a_image: false },
    { id: 'a', titre: 'Vente du boudin', date: '2027-01-24', date_fin: '', texte: 'Commandes', image: IMAGE, a_image: true },
    { id: 'b', titre: 'Week-end à Evian', date: '2027-05-15', date_fin: '2027-05-17', texte: '', image: '', a_image: false },
  ],
};

test('admin : case d\'activation selon l\'option', () => {
  assert.match(renderAdminDates(admin), /<input type="checkbox" name="dates_active" value="oui" checked>/);
  assert.match(renderAdminDates({ ...admin, active: false }), /<input type="checkbox" name="dates_active" value="oui">/);
});

test('admin : à venir listés, passés repliés, bouton Ajouter', () => {
  const html = renderAdminDates(admin);
  const [avenir, passes] = html.split('<details');
  assert.match(avenir, /24\/01\/2027[\s\S]*Vente du boudin[\s\S]*15\/05 → 17\/05\/2027[\s\S]*Week-end à Evian/);
  assert.doesNotMatch(avenir, /Galette/);
  assert.match(passes, /1 évènement passé[\s\S]*Galette 2026/);
  assert.match(html, /data-action="nouvel-evenement"/);
  assert.match(html, /data-modifier-evenement="a"/);
});

test('admin : formulaire prérempli pour modifier, vide pour ajouter', () => {
  const html = renderAdminDates(admin, { edition: 'b' });
  assert.match(html, /<form class="bloc" id="form-evenement" data-id="b">/);
  assert.match(html, /name="titre" value="Week-end à Evian"/);
  assert.match(html, /name="date" type="date" value="2027-05-15"/);
  assert.match(html, /name="date_fin" type="date" value="2027-05-17"/);
  assert.match(html, /data-supprimer-evenement="b"/);
  const neuf = renderAdminDates(admin, { edition: '' });
  assert.match(neuf, /<form class="bloc" id="form-evenement" data-id="">/);
  assert.doesNotMatch(neuf, /data-supprimer-evenement/);
});

test('admin : formulaire avec image existante, aperçu et bouton Retirer', () => {
  const html = renderAdminDates(admin, { edition: 'a' });
  assert.match(html, /class="apercu-image"[^>]*><img src="data:image\/jpeg/);
  assert.match(html, /data-action="retirer-image"/);
});

test('admin : onglet Dates dans le menu de l\'administration', () => {
  const html = renderAdmin(admin, 'dates');
  assert.match(html, /<a href="#\/admin\/dates" class="on">Dates<\/a>/);
  assert.match(html, /id="form-dates-reglages"/);
});
