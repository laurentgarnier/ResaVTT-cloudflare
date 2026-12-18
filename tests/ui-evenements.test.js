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
  assert.match(html, /<span class="haut">Week-end<\/span><span class="numero">15-17<\/span><span class="bas">mai 2027<\/span>/);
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
