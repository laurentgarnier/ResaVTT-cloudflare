import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';
import { renderSortie, renderInscription, renderInscrits, changementInscrits } from '../site/sorties/js/ui/sortie.js';

function donnees(id, tel = '0600000002') {
  const t = contexteTest();
  const jeton = t.connecter(tel);
  const cal = t.appel('calendrier', { jeton }).data;
  const sortie = cal.jours.flatMap((j) => j.sorties).find((s) => s.id === id);
  const messages = t.appel('discussion_lire', { jeton, sortie_id: id }).data;
  return { sortie, messages, personnes: cal.personnes };
}

test('détail du samedi matin : 22 noms triés, sans « (par … ) »', () => {
  const { sortie, messages, personnes } = donnees('R:sm:2026-11-14:1');
  const html = renderSortie(sortie, messages, personnes);
  const noms = [...html.matchAll(/<span class="n">([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.equal(noms.length, 22);
  assert.deepEqual(noms, [...noms].sort((a, b) => a.localeCompare(b, 'fr')));
  assert.match(html, /Gérard<\/span><\/div>/);
  assert.doesNotMatch(html, /\(par /);
  assert.match(html, /Inscrits <span>22 · ordre alphabétique<\/span>/);
  assert.match(html, /09:30/);
  assert.match(html, /Heure modifiée par Ben/);
  assert.match(html, /inter-rocher\.gpx/);
  assert.match(html, /Je m'inscris/);
});

test('discussion : les 2 derniers messages et un lien vers les précédents', () => {
  const { sortie, messages, personnes } = donnees('R:sm:2026-11-14:1');
  const html = renderSortie(sortie, messages, personnes);
  assert.match(html, /Voir le message précédent|Voir les 1 messages précédents/);
  assert.match(html, /On attend jusqu/);
  const tout = renderSortie(sortie, messages, personnes, { tousMessages: true });
  assert.match(tout, /a changé l(&#39;|')horaire/);
});

test('renderSortie échappe les noms et messages', () => {
  const { sortie, personnes } = donnees('R:sm:2026-11-14:1');
  const piege = { ...sortie, titre: '<b>x</b>', lieu: '"><img src=x onerror=alert(1)>', inscrits: [{ personne_id: 'p', nom_affiche: '<i>Zoé</i>', inscrit_par: null, a_moi: false }] };
  const messages = [{ id: 'm', auteur_nom: '<u>Ana</u>', texte: '<script>alert(1)</script> & co', horodatage: '2026-11-12T08:00:00.000Z', systeme: false, a_moi: false, trace_id: '' }];
  const html = renderSortie(piege, messages, personnes);
  assert.doesNotMatch(html, /<script>|<b>x|<img|<i>Zoé|<u>Ana/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; co/);
});

test("sortie annulée : badge, motif, pas de bouton M'inscrire", () => {
  const { sortie, messages, personnes } = donnees('R:dm:2026-11-15:1');
  const html = renderSortie(sortie, messages, personnes);
  assert.match(html, /Annulée/);
  assert.match(html, /Arrêté préfectoral, chasse/);
  assert.doesNotMatch(html, /inscrire/);
});

test('droits : crayon horaire sur récurrente, modifier/annuler seulement pour le créateur', () => {
  const ben = donnees('R:sm:2026-11-14:1');
  const htmlBen = renderSortie(ben.sortie, ben.messages, ben.personnes);
  assert.match(htmlBen, /data-action="horaire"/);
  assert.doesNotMatch(htmlBen, /data-action="annuler"/);
  const ludo = donnees('libre-etangs', '0600000003');
  const htmlLudo = renderSortie(ludo.sortie, ludo.messages, ludo.personnes);
  assert.match(htmlLudo, /data-action="annuler"/);
  assert.match(htmlLudo, /href="#\/modifier\/libre-etangs"/);
  assert.match(htmlLudo, /Proposée par Ludo/);
});

test('sortie libre, vue par son créateur : bouton « Partager sur WhatsApp » avec le message prêt ; encart « Prévenir le club » juste après la création', () => {
  const { sortie, messages, personnes } = donnees('libre-etangs', '0600000003'); // Ludo, créateur
  const partage = { texte: '🚵 Nouvelle sortie : Boucle des étangs\n👉 lien' };
  const html = renderSortie(sortie, messages, personnes, { partage });
  // Petit bouton sur sa ligne, juste sous le badge « Proposée par … », avant les départs.
  assert.match(html, /<span class="badge[^"]*">Proposée par Ludo<\/span><\/div>\s*<div class="ligne-partage"><a class="partage-petit" href="https:\/\/wa\.me\/\?text=Nouvelle%20sortie[^"]*" target="_blank" rel="noopener">📲 Partager sur WhatsApp<\/a><\/div>/);
  assert.ok(html.indexOf('ligne-partage') < html.indexOf('class="ligne-info"'));
  assert.doesNotMatch(html, /class="btn whatsapp"/);
  assert.doesNotMatch(html, /Prévenir le club/);
  assert.match(renderSortie(sortie, messages, personnes, { partage, nouvelle: true }), /Prévenir le club[\s\S]*📲 Partager sur WhatsApp/);
});

test('pas de bouton de partage pour un autre adhérent, une sortie récurrente ou une sortie annulée', () => {
  const partage = { texte: 'x' };
  const autre = donnees('libre-etangs', '0600000002'); // Ben
  assert.doesNotMatch(renderSortie(autre.sortie, autre.messages, autre.personnes, { partage }), /Partager sur WhatsApp/);
  const recurrente = donnees('R:sm:2026-11-14:1', '0611111111');
  assert.doesNotMatch(renderSortie(recurrente.sortie, recurrente.messages, recurrente.personnes, { partage }), /Partager sur WhatsApp/);
  const ludo = donnees('libre-etangs', '0600000003');
  assert.doesNotMatch(renderSortie({ ...ludo.sortie, statut: 'annulee' }, ludo.messages, ludo.personnes, { partage }), /Partager sur WhatsApp/);
});

test("sortie libre annulée par son créateur : bouton pour prévenir sur WhatsApp ; encart juste après l'annulation", () => {
  const { sortie, messages, personnes } = donnees('libre-etangs', '0600000003');
  const annulee = { ...sortie, statut: 'annulee', motif_annulation: 'Pluie', peut_modifier: true, mienne: true };
  const options = { partage: { texte: 'nouvelle' }, partageAnnulation: { texte: 'Sortie annulée : Boucle des étangs' } };
  const html = renderSortie(annulee, messages, personnes, options);
  assert.match(html, /<a class="btn whatsapp" href="https:\/\/wa\.me\/\?text=Sortie%20annul%C3%A9e%20%3A%20Boucle[^"]*" target="_blank" rel="noopener">📲 Prévenir de l'annulation sur WhatsApp<\/a>/);
  assert.doesNotMatch(html, /Partager sur WhatsApp|Prévenir le club de l'annulation/);
  assert.match(renderSortie(annulee, messages, personnes, { ...options, annulationRecente: true }), /Prévenir le club de l'annulation[\s\S]*📲 Prévenir de l'annulation sur WhatsApp/);
});

test("pas de bouton d'annulation pour une sortie qui n'est pas la sienne (admin compris) ni pour une sortie non annulée", () => {
  const { sortie, messages, personnes } = donnees('libre-etangs', '0600000003');
  const options = { partageAnnulation: { texte: 'x' } };
  assert.doesNotMatch(renderSortie({ ...sortie, statut: 'annulee', mienne: false, peut_modifier: true }, messages, personnes, options), /Prévenir de l'annulation/);
  assert.doesNotMatch(renderSortie(sortie, messages, personnes, options), /Prévenir de l'annulation/);
});

test("fiche ouverte : liste des inscrits et formulaire d'inscription ont chacun leur zone, pour être remis à jour sans recharger la fiche", () => {
  const { sortie, messages, personnes } = donnees('R:sm:2026-11-14:1');
  const html = renderSortie(sortie, messages, personnes);
  assert.ok(html.includes(`<div id="inscrits">${renderInscrits(sortie)}</div>`));
  assert.ok(html.includes(`<div id="zone-inscription">${renderInscription(sortie, personnes)}</div>`));
});

test("fiche ouverte : une inscription faite ailleurs change la liste ; le formulaire ne change que si ce sont mes propres inscriptions", () => {
  const moi = { personne_id: 'p1', nom_affiche: 'Ben', inscrit_par: null, a_moi: true };
  const autre = { personne_id: 'p9', nom_affiche: 'Zoé', inscrit_par: null, a_moi: false };
  assert.deepEqual(changementInscrits([moi], [moi]), { liste: false, miennes: false });
  assert.deepEqual(changementInscrits([moi], [moi, autre]), { liste: true, miennes: false });
  assert.deepEqual(changementInscrits([autre], [moi, autre]), { liste: true, miennes: true });
  assert.deepEqual(changementInscrits([moi, autre], [autre]), { liste: true, miennes: true });
});

test('fiche : « Proposer une trace » (une ou plusieurs) seulement pour un inscrit ; chaque trace dit qui l\'a proposée ; ✕ pour son auteur', () => {
  const t = contexteTest();
  const ben = t.connecter('0600000002');
  const marie = t.connecter('0600000001');
  const id = 'R:sm:2026-11-21:1';
  const gpx = '<?xml version="1.0"?><gpx><trk><trkseg><trkpt lat="48" lon="2"/></trkseg></trk></gpx>';
  const vue = (jeton) => {
    const cal = t.appel('calendrier', { jeton }).data;
    return renderSortie(cal.jours.flatMap((j) => j.sorties).find((s) => s.id === id), [], cal.personnes);
  };
  assert.doesNotMatch(vue(ben), /data-proposer-trace/, 'pas inscrit');
  for (const [jeton] of [[ben], [marie]]) {
    const p = t.appel('calendrier', { jeton }).data.personnes[0].id;
    t.appel('inscription', { jeton, sortie_id: id, personne_ids: [p], inscrit: true });
  }
  t.appel('trace_ajouter', { jeton: ben, sortie_id: id, nom_fichier: 'boucle-ben.gpx', contenu: gpx, km: '20', dplus: '300' });
  const chezBen = vue(ben);
  assert.match(chezBen, /<label class="btn o proposer-trace">🗺 Proposer une trace<input type="file" accept="\.gpx,application\/gpx\+xml" multiple hidden data-proposer-trace><\/label>/);
  assert.match(chezBen, /boucle-ben\.gpx[\s\S]*?Proposée par vous[\s\S]*?✕ Retirer/);
  const chezMarie = vue(marie);
  assert.match(chezMarie, /data-proposer-trace/);
  // Deux colonnes : à gauche nom, auteur, distances ; à droite les boutons empilés.
  assert.match(chezMarie, /<div class="trace" data-trace="[^"]+"><div class="trace-infos"><div class="trace-nom">boucle-ben\.gpx<\/div><div class="meta">Proposée par Ben<\/div><div class="trace-chiffres">20 km · 300 m D\+<\/div><\/div><div class="trace-boutons"><button data-carte="[^"]+">▸ Voir<\/button><button data-telecharger="[^"]+">⬇ Télécharger<\/button><\/div>/);
  assert.match(chezMarie, /Traces GPX <span>2<\/span>/, 'la trace de la récurrence et celle de Ben');
  const blocTrace = chezMarie.slice(chezMarie.indexOf('boucle-ben.gpx'), chezMarie.indexOf('carte-trace', chezMarie.indexOf('boucle-ben.gpx')));
  assert.doesNotMatch(blocTrace, /✕ Retirer/, 'Marie ne retire pas la trace de Ben');
});

test("ordre de la fiche : en-tête (avec le partage WhatsApp du créateur), inscrits, inscription, discussion, traces, puis Modifier / Annuler", () => {
  const { sortie, messages, personnes } = donnees('libre-etangs', '0600000003');
  const html = renderSortie(sortie, messages, personnes, { partage: { texte: 'x' } });
  const pos = (motif) => { const i = html.search(motif); assert.ok(i >= 0, String(motif)); return i; };
  const ordre = [/<h1>/, /Partager sur WhatsApp/, /id="inscrits"/, /id="zone-inscription"/, /id="discussion"/, /Traces GPX/, /data-action="annuler"/].map(pos);
  assert.deepEqual(ordre, [...ordre].sort((a, b) => a - b));
});

test("en-tête : nom et secteur sur une ligne, l'heure avec l'icône d'horloge et un tiret avant le lieu, les distances sur leur ligne", () => {
  const { sortie, messages, personnes } = donnees('R:sm:2026-11-14:1');
  const html = renderSortie(sortie, messages, personnes);
  assert.ok(html.includes(`<h1>${sortie.titre}${sortie.lieu ? ` · ${sortie.lieu}` : ''}</h1>`));
  assert.ok(html.includes(`<b>${sortie.heure}</b> — ${sortie.point_rdv}`));
  assert.match(html, /class="ligne-info"><span class="ico"[^>]*>[\s\S]*?<\/span>\d+ km/);
  assert.match(html, /✎ changer l'heure/);
});

test('compte famille : « Qui vient ? » en grandes cases (titulaire coché par défaut), bouton qui compte les personnes ; inscrits : un bandeau avec leurs noms', async () => {
  const { libelleBoutonInscription } = await import('../site/sorties/js/ui/sortie.js');
  const t = contexteTest();
  const jeton = t.connecter('0611111111');
  const id = 'R:sm:2026-11-21:1';
  const vue = () => {
    const cal = t.appel('calendrier', { jeton }).data;
    return { sortie: cal.jours.flatMap((j) => j.sorties).find((s) => s.id === id), personnes: cal.personnes };
  };
  const avant = vue();
  assert.equal(avant.personnes.length, 2);
  const html = renderInscription(avant.sortie, avant.personnes);
  assert.match(html, /Qui vient \?/);
  assert.equal((html.match(/<label class="grande-case"><input type="checkbox" name="personne"/g) || []).length, 2);
  assert.ok(html.includes(`<input type="checkbox" name="personne" value="${avant.personnes[0].id}" checked>`));
  assert.match(html, /Je m'inscris : 1 personne</);
  t.appel('inscription', { jeton, sortie_id: id, personne_ids: avant.personnes.map((p) => p.id), inscrit: true });
  const apres = vue();
  const bandeau = renderInscription(apres.sortie, apres.personnes);
  assert.ok(bandeau.includes(`✓ ${apres.personnes[0].nom_affiche} et ${apres.personnes[1].nom_affiche} sont inscrits`));
  assert.match(bandeau, /Modifier mon inscription/);
  assert.match(renderInscription(apres.sortie, apres.personnes, { modifier: true }), /Enregistrer : 2 personnes/);
  assert.equal(libelleBoutonInscription({ n: 0, deja: true, seul: false }), 'Me désinscrire');
  assert.equal(libelleBoutonInscription({ n: 3, deja: false, seul: false }), "Je m'inscris : 3 personnes");
  assert.equal(libelleBoutonInscription({ n: 1, deja: false, seul: true }), "Je m'inscris");
});

test("compte d'une personne, un départ : inscrit → bandeau « Vous êtes inscrit » et « Me désinscrire » discret", () => {
  const { sortie, personnes } = donnees('R:sm:2026-11-14:1', '0600000003');
  const inscrite = { ...sortie, inscrits: [...sortie.inscrits, { personne_id: personnes[0].id, nom_affiche: personnes[0].nom_affiche, a_moi: true }] };
  const html = renderInscription(inscrite, personnes);
  assert.match(html, /<div class="inscrit-ok"><b>✓ Vous êtes inscrit<\/b><\/div>/);
  assert.match(html, /<button class="btn o bouton-discret" type="submit" name="choix" value="desinscrire">Me désinscrire<\/button>/);
});

test('inscrit : le bandeau « Vous êtes inscrit » et le bouton à côté, sur une même ligne en deux colonnes', () => {
  const { sortie, personnes } = donnees('R:sm:2026-11-14:1', '0600000003');
  const inscrite = { ...sortie, inscrits: [...sortie.inscrits, { personne_id: personnes[0].id, nom_affiche: personnes[0].nom_affiche, a_moi: true }] };
  assert.match(renderInscription(inscrite, personnes), /^<div class="inscrit-ligne"><div class="inscrit-ok">[\s\S]*<\/div><form id="form-inscription"[\s\S]*Me désinscrire<\/button><\/form><\/div>$/);
});

test('responsable (peut annuler sans pouvoir modifier) : « Annuler la sortie » seul ; ni l\'un ni l\'autre sans droit', () => {
  const { sortie, messages, personnes } = donnees('R:sm:2026-11-21:1');
  const resp = renderSortie({ ...sortie, peut_modifier: false, peut_annuler: true }, messages, personnes);
  assert.match(resp, /data-action="annuler"/);
  assert.doesNotMatch(resp, /✎ Modifier/);
  const aucun = renderSortie({ ...sortie, peut_modifier: false, peut_annuler: false }, messages, personnes);
  assert.doesNotMatch(aucun, /data-action="annuler"/);
  const admin = renderSortie({ ...sortie, peut_modifier: true, peut_annuler: true }, messages, personnes);
  assert.match(admin, /✎ Modifier/);
  assert.match(admin, /data-action="annuler"/);
});
