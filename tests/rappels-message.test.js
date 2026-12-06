import { test } from 'node:test';
import { codeCourt } from '../site/sorties/js/logique/liens.js';
import assert from 'node:assert/strict';
import { contexteTest, PORTEUR } from './aides/contexte-test.js';
import { fabriquerHoraire } from './aides/meteo.js';
import { composerMessage, meteoServeur, envoyerRappelProgramme } from '../backend/noyau/rappels.js';

const URL_APPLI = 'https://club.example.org/sorties/';
const MAINTENANT = new Date(2026, 10, 12, 18, 0);

// Matin du samedi 14 : soleil, vent de NE ; après-midi : éclaircies, pluie.
function horaire() {
  const h = {};
  for (let i = 8; i <= 12; i++) h[i] = { t: 2 + i - 8, p: 0, c: 0, v: i === 10 ? 12 : 5, d: 45 };
  for (let i = 13; i <= 18; i++) h[i] = { t: 8 + (i === 15 ? 3 : 0), p: 40, c: 2, mm: 0.2, v: 9, d: 270 };
  return fabriquerHoraire('2026-11-14', h);
}

const SORTIES = [
  { id: 'R:sm:2026-11-14:1', regle_id: 'sm', titre: 'Samedi matin', date: '2026-11-14', heure: '09:30', point_rdv: 'PDL', statut: 'ouverte' },
  { id: 'R:sa:2026-11-14:1', regle_id: 'sa', titre: 'Samedi après-midi', date: '2026-11-14', heure: '14:00', point_rdv: 'PDL', statut: 'ouverte' },
];

const groupe = (autres = {}) => ({ type: 'G', id: 'g', nom: 'Week-end', regle_ids: ['sm', 'sa'], mail: true, whatsapp: true, responsables: [PORTEUR.telephone],
  objet: 'Sorties VTT : {{nom}}', texte: 'Les inscriptions sont ouvertes !\n{{liste_sorties}}\n🌐 {{lien}}', ...autres });

test('composerMessage : liste des sorties avec la météo et le lien de chaque sortie ; une ligne vide avant chaque sortie et après son lien', () => {
  const m = composerMessage(groupe(), SORTIES, horaire(), URL_APPLI);
  assert.equal(m.objet, 'Sorties VTT : Week-end');
  assert.equal(m.texte, [
    'Les inscriptions sont ouvertes !',
    '',
    '🚵 Samedi 14 novembre 09:30 – Samedi matin (PDL)',
    '   ☀️ Ensoleillé, 2–6°, pluie 0 mm, vent 12 km/h NE',
    `   👉 https://club.example.org/sorties/#/s/${codeCourt('R:sm:2026-11-14:1')}`,
    '',
    '🚵 Samedi 14 novembre 14:00 – Samedi après-midi (PDL)',
    '   ⛅ Éclaircies, 8–11°, pluie 1,2 mm, vent 9 km/h O',
    `   👉 https://club.example.org/sorties/#/s/${codeCourt('R:sa:2026-11-14:1')}`,
    '',
    `🌐 ${URL_APPLI}`,
  ].join('\n'));
});

test("composerMessage : repères d'une seule sortie, et ceux de la première quand il y en a plusieurs", () => {
  const rappel = groupe({ type: 'R', nom: 'Samedi matin', objet: '{{titre}} {{date}}', texte: '{{heure}}|{{point_rdv}}|{{meteo}}|{{lien_sortie}}' });
  const m = composerMessage(rappel, SORTIES, horaire(), URL_APPLI);
  assert.equal(m.objet, 'Samedi matin Samedi 14 novembre');
  assert.equal(m.texte, `09:30|PDL|☀️ Ensoleillé, 2–6°, pluie 0 mm, vent 12 km/h NE|https://club.example.org/sorties/#/s/${codeCourt('R:sm:2026-11-14:1')}`);
});

test("composerMessage : sans météo ni adresse de l'appli, les lignes restent lisibles", () => {
  const m = composerMessage(groupe({ texte: '{{liste_sorties}}' }), SORTIES.slice(0, 1), null, '');
  assert.equal(m.texte, '🚵 Samedi 14 novembre 09:30 – Samedi matin (PDL)\n   Météo pas encore disponible');
});

test('meteoServeur : une requête Open-Meteo avec la direction du vent ; échec ou commune absente → null', () => {
  const t = contexteTest();
  const urls = [];
  t.ctx.services.http = (url) => { urls.push(url); return { hourly: { time: [] } }; };
  assert.deepEqual(meteoServeur(t.ctx, { commune_lat: '48.4', commune_lon: '2.7' }), { time: [] });
  assert.match(urls[0], /api\.open-meteo\.com\/v1\/forecast\?latitude=48\.4&longitude=2\.7&hourly=[^&]*wind_direction_10m/);
  assert.match(urls[0], /timezone=Europe%2FParis&forecast_days=14/);
  assert.equal(meteoServeur(t.ctx, { commune_lat: '', commune_lon: '' }), null);
  assert.equal(urls.length, 1);
  t.ctx.services.http = () => { throw new Error('réseau'); };
  assert.equal(meteoServeur(t.ctx, { commune_lat: '48.4', commune_lon: '2.7' }), null);
  t.ctx.services.http = () => ({ error: true });
  assert.equal(meteoServeur(t.ctx, { commune_lat: '48.4', commune_lon: '2.7' }), null);
});

function contexteRappel() {
  const t = contexteTest({ maintenant: MAINTENANT });
  t.depot.modifier('Parametres', (l) => l.cle === 'url_appli', { valeur: URL_APPLI }) || t.depot.ajouter('Parametres', [{ cle: 'url_appli', valeur: URL_APPLI }]);
  return t;
}

test("envoyerRappelProgramme : mail seul → une seule étape, la liste ; WhatsApp seul → le message à poster", () => {
  const t = contexteRappel();
  const r = envoyerRappelProgramme(t.ctx, groupe({ whatsapp: false, regle_ids: ['sm', 'sa', 'dm'] }), 'rappel:G:g:2026-11-12', horaire());
  assert.equal(r.nb_sorties, 2);
  assert.equal(t.mails.length, 1);
  assert.equal(t.mails[0].objet, 'Sorties VTT : Week-end');
  assert.ok(t.mails[0].texte.includes(`#/s/${codeCourt('R:sa:2026-11-14:1')}`));
  const t2 = contexteRappel();
  envoyerRappelProgramme(t2.ctx, groupe({ mail: false }), 'rappel:G:g:2026-11-12', horaire());
  assert.deepEqual(t2.mails.map((m) => m.objet), ['À poster sur WhatsApp']);
});

test("envoyerRappelProgramme : aucune sortie à annoncer → rien n'est envoyé ni noté", () => {
  const t = contexteRappel();
  const r = envoyerRappelProgramme(t.ctx, groupe({ regle_ids: ['inconnue'] }), 'rappel:G:g:2026-11-12', null);
  assert.equal(r.nb_sorties, 0);
  assert.equal(t.mails.length, 0);
  assert.equal(t.depot.lire('Envois').filter((e) => e.cle === 'rappel:G:g:2026-11-12').length, 0);
});

test('météo injoignable : le rappel part avec « Météo pas encore disponible »', () => {
  const t = contexteRappel();
  envoyerRappelProgramme(t.ctx, groupe(), 'rappel:G:g:2026-11-12', null);
  assert.equal(t.mails.length, 2);
  assert.match(t.mails[0].texte, /Météo pas encore disponible/);
});

test('rappel sur WhatsApp : le message à poster ne contient aucun emoji ; le mail à la liste les garde', () => {
  const t = contexteRappel();
  envoyerRappelProgramme(t.ctx, groupe(), 'rappel:G:g:2026-11-12', horaire());
  const [liste, whatsapp] = t.mails;
  assert.match(liste.texte, /🚵 Samedi 14 novembre 09:30/);
  assert.doesNotMatch(whatsapp.texte, /\p{Extended_Pictographic}/u);
  assert.match(whatsapp.texte, /^Les inscriptions sont ouvertes !\n\n\*Samedi 14 novembre 09:30\* – Samedi matin \(PDL\)\nEnsoleillé, 2–6°, pluie 0 mm, vent 12 km\/h NE\nVoir la sortie et s'inscrire : https:/);
  const texteLien = decodeURIComponent(whatsapp.html.replace(/&#39;/g, "'").match(/wa\.me\/[^?]*\?text=([^"&]*)/)[1]);
  assert.doesNotMatch(texteLien, /\p{Extended_Pictographic}/u);
});

test('composerMessage : lignes vides ajoutées quel que soit le texte réglé, jamais doublées', () => {
  const texte = 'Intro\n\n\n{{liste_sorties}}\nFin';
  const m = composerMessage(groupe({ texte }), SORTIES, null, URL_APPLI);
  const lignes = m.texte.split('\n');
  assert.deepEqual(lignes.map((l) => (l === '' ? '·' : l.trim().slice(0, 2))), ['In', '·', '🚵', 'Mé', '👉', '·', '🚵', 'Mé', '👉', '·', 'Fi']);
});

test('composerMessage : une sortie à plusieurs départs les annonce tous ; repère {{departs}}', () => {
  const sorties = [{ ...SORTIES[0], heure: '09:00', autres_departs: '09:30 Parking gare' }];
  const m = composerMessage(groupe({ texte: '{{liste_sorties}}\n{{departs}}' }), sorties, null, '');
  assert.match(m.texte, /^🚵 Samedi 14 novembre 09:00 – Samedi matin \(09:00 PDL · 09:30 Parking gare\)$/m);
  assert.match(m.texte, /^09:00 PDL · 09:30 Parking gare$/m);
  const seul = composerMessage(groupe({ texte: '{{departs}}' }), SORTIES.slice(0, 1), null, '');
  assert.equal(seul.texte, '09:30 PDL');
});
