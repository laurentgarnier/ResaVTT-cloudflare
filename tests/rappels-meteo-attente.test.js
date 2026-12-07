import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';
import { ticNoyau } from '../backend/noyau/automate.js';

// Démo : rappel groupé « Week-end » dû le jeudi 12 novembre à 18:00 ; on ne regarde que le mail à la liste.
const OBJET = 'Sorties VTT : les inscriptions du week-end sont ouvertes';
const mailsListe = (t) => t.mails.filter((m) => m.objet === OBJET);
const meteoEnPanne = (t) => { t.ctx.services.http = () => { throw new Error('Open-Meteo injoignable'); }; };
const meteoRevenue = (t) => { t.ctx.services.http = () => ({ hourly: { time: [] } }); };

test('météo injoignable à l\'échéance : rien ne part ; 5 minutes plus tard, un seul mail « Météo indisponible »', () => {
  const t = contexteTest({ maintenant: new Date(2026, 10, 12, 18, 5) });
  meteoEnPanne(t);
  ticNoyau(t.ctx);
  assert.equal(mailsListe(t).length, 0);
  t.regler(new Date(2026, 10, 12, 18, 9));
  ticNoyau(t.ctx);
  assert.equal(mailsListe(t).length, 0);
  t.regler(new Date(2026, 10, 12, 18, 10));
  ticNoyau(t.ctx);
  assert.equal(mailsListe(t).length, 1);
  assert.match(mailsListe(t)[0].texte, /Météo indisponible/);
  t.regler(new Date(2026, 10, 12, 19, 5));
  meteoRevenue(t);
  ticNoyau(t.ctx);
  assert.equal(mailsListe(t).length, 1);
});

test('météo revenue dans les 5 minutes : un seul mail, avec la météo', () => {
  const t = contexteTest({ maintenant: new Date(2026, 10, 12, 18, 5) });
  meteoEnPanne(t);
  ticNoyau(t.ctx);
  t.regler(new Date(2026, 10, 12, 18, 10));
  meteoRevenue(t);
  ticNoyau(t.ctx);
  assert.equal(mailsListe(t).length, 1);
  assert.doesNotMatch(mailsListe(t)[0].texte, /Météo indisponible/);
});

test('en attente de la météo : « Derniers envois » le signale', () => {
  const t = contexteTest({ maintenant: new Date(2026, 10, 12, 18, 5) });
  meteoEnPanne(t);
  ticNoyau(t.ctx);
  const e = t.depot.lire('Envois').find((x) => x.cle === 'rappel:G:g-weekend:2026-11-12');
  assert.match(e.derniere_erreur, /[Mm]étéo indisponible/);
});

test('commune du club non renseignée : pas de météo à attendre, le rappel part tout de suite', () => {
  const t = contexteTest({ maintenant: new Date(2026, 10, 12, 18, 5) });
  t.depot.modifier('Parametres', (l) => l.cle === 'commune_lat' || l.cle === 'commune_lon', { valeur: '' });
  meteoEnPanne(t);
  ticNoyau(t.ctx);
  assert.equal(mailsListe(t).length, 1);
});
