import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contexteTest } from './aides/contexte-test.js';
import { renderAdmin, renderCode } from '../site/sorties/js/ui/admin.js';

function donneesAdmin(preparer) {
  const t = contexteTest();
  const jeton = t.connecter('0611111111');
  t.depot.modifier('Jetons', (j) => j.jeton_hash === t.ctx.services.hacher(jeton), { admin_verifie: true });
  if (preparer) preparer(t, jeton);
  return t.appel('admin_lire', { jeton }).data;
}

test('écran du code : demande puis saisie, essais restants', () => {
  assert.match(renderCode({ envoye: false }), /Recevoir un code par email/);
  const html = renderCode({ envoye: true, erreur: 'Code incorrect.', essais_restants: 3 });
  assert.match(html, /Un code a été envoyé à votre adresse email\./);
  assert.match(html, /inputmode="numeric"/);
  assert.match(html, /Code incorrect\. \(3 essais restants\)/);
});

test('onglet récurrences : 3 règles initiales et leurs sorties', () => {
  const html = renderAdmin(donneesAdmin(), 'recurrences');
  for (const nom of ['Samedi matin', 'Samedi après-midi', 'Dimanche matin']) assert.match(html, new RegExp(nom));
  assert.equal((html.match(/<li>Samedi matin<\/li>/g) || []).length, 1);
  assert.match(html, /<li>Samedi après-midi<\/li>/);
  assert.match(html, /<li>Dimanche matin<\/li>/);
  assert.match(html, /Chaque semaine · samedi · 09:00 PDL/i);
  assert.match(html, /\+ Nouvelle récurrence/);
  assert.match(html, /class="on"[^>]*>Récurrences/);
});

test('onglet fermetures : fermeture existante et formulaire', () => {
  const html = renderAdmin(donneesAdmin(), 'fermetures');
  assert.match(html, /Arrêté préfectoral, chasse/);
  assert.match(html, /Toutes les sorties récurrentes/);
  assert.match(html, /name="motif"/);
});

test('onglet paramètres : URL de l\'appli et commune ; plus de WhatsApp ni de remorque (dans leurs onglets)', () => {
  const html = renderAdmin(donneesAdmin(), 'parametres');
  assert.match(html, /name="url_appli"/);
  assert.match(html, /Rechercher/);
  assert.doesNotMatch(html, /name="whatsapp_numero"|name="destinataires_whatsapp"/);
  assert.doesNotMatch(html, /name="remorque_active"|name="remorque_gestionnaires"/);
});

test('onglet Rappels : numéro WhatsApp seul (plus de destinataires globaux : ce sont les responsables), avec son bouton d\'enregistrement', () => {
  const html = renderAdmin(donneesAdmin(), 'rappels');
  assert.match(html, /<form class="bloc" id="form-whatsapp">/);
  assert.doesNotMatch(html, /name="destinataires_whatsapp"/);
  assert.match(html, /WhatsApp : Porteur/);
  assert.match(html, /name="whatsapp_numero" value="\+33611111111"/);
  assert.match(html, /Enregistrer/);
});

test('onglet Remorque : case d\'ouverture ; les gestionnaires sont les adhérents au statut admin remorque (plus de liste d\'emails)', () => {
  const d = donneesAdmin();
  d.parametres.remorque_active = 'oui';
  const html = renderAdmin(d, 'remorque');
  assert.match(html, /class="on"[^>]*>Remorque/);
  assert.match(html, /<form class="bloc" id="form-remorque-reglages">/);
  assert.match(html, /<input type="checkbox" name="remorque_active" value="oui" checked>/);
  assert.doesNotMatch(html, /remorque_gestionnaires/);
  assert.match(html, /statut « Admin remorque »[\s\S]*onglet Adhérents/);
});

test('onglet Paramètres : envoi des mails par Google ou Brevo, avec l\'adresse d\'expédition', () => {
  const d = donneesAdmin();
  d.parametres.mail_fournisseur = 'brevo';
  d.parametres.mail_expediteur = 'club@example.org';
  const html = renderAdmin(d, 'parametres');
  assert.match(html, /<select name="mail_fournisseur"[^>]*><option value="google">[^<]*<\/option><option value="brevo" selected>/);
  assert.match(html, /name="mail_expediteur" value="club@example\.org"/);
});

test("onglets de l'administration dans l'ordre : Paramètres, Récurrences, Rappels, Messages, Fermetures, Remorque, Dates, CA, Statistiques, Adhérents", () => {
  const menu = renderAdmin(donneesAdmin(), 'parametres').match(/<nav class="menu-admin">(.*?)<\/nav>/s)[1];
  const titres = [...menu.matchAll(/>([^<]+)<\/a>/g)].map((m) => m[1]);
  assert.deepEqual(titres, ['Paramètres', 'Récurrences', 'Rappels', 'Messages', 'Fermetures', 'Remorque', 'Dates', 'CA', 'Statistiques', 'Adhérents']);
});

test('onglet messages : chaque texte a son propre cadre, titré et relié à sa zone de saisie', () => {
  const html = renderAdmin(donneesAdmin(), 'messages');
  assert.match(html, /<fieldset class="modele"><legend><label for="modele-partage_whatsapp">Nouvelle sortie : message WhatsApp de l'adhérent<\/label><\/legend><textarea id="modele-partage_whatsapp" name="partage_whatsapp"/);
  assert.equal((html.match(/<fieldset class="modele">/g) || []).length, 5);
});

test("onglet messages : historique des envois et textes d'annulation, plus de rappel du jeudi", () => {
  const d = donneesAdmin((t, jeton) => t.appel('rappel_envoyer_maintenant', { jeton, type: 'G', id: 'g-weekend' }));
  const html = renderAdmin(d, 'messages');
  assert.match(html, /rappel-manuel:G:g-weekend:/);
  assert.match(html, /class="ok">✓ mail/);
  assert.match(html, /name="annulation_whatsapp"/);
  assert.doesNotMatch(html, /Rappel du jeudi|rappel-maintenant|lien_samedi/);
});

test('modèles et paramètres affichés échappés', () => {
  const d = donneesAdmin();
  d.modeles.annulation_whatsapp = '</textarea><script>x</script>';
  d.parametres.point_rdv_defaut = '"><script>y</script>';
  assert.doesNotMatch(renderAdmin(d, 'messages'), /<script>x/);
  assert.doesNotMatch(renderAdmin(d, 'parametres'), /<script>y/);
});

test("liste des récurrences : « Modifier » et « Nouvelle récurrence » mènent à un écran d'édition dédié, sans formulaire sous la liste", () => {
  const d = donneesAdmin();
  const html = renderAdmin(d, 'recurrences');
  assert.doesNotMatch(html, /id="form-regle"/);
  assert.match(html, /href="#\/admin\/recurrences\/nouvelle"[^>]*>\+ Nouvelle récurrence/);
  const r = d.regles[0];
  assert.match(html, new RegExp(`href="#/admin/recurrences/${encodeURIComponent(r.id)}"[^>]*>✎ Modifier`));
  assert.ok(html.indexOf('+ Nouvelle récurrence') < html.indexOf(r.nom), 'le bouton de création est en tête de liste');
});

test("écran d'édition d'une récurrence : seulement son formulaire rempli, retour vers la liste", () => {
  const d = donneesAdmin();
  const r = d.regles.find((x) => x.nom === 'Samedi matin');
  const html = renderAdmin(d, 'recurrences', { regleEditee: r.id });
  assert.match(html, /id="form-regle"/);
  assert.match(html, new RegExp(`data-id="${r.id}"`));
  assert.match(html, /✎ Modifier « Samedi matin »/);
  assert.match(html, /name="nom" value="Samedi matin"/);
  assert.match(html, /<label>Nom de la récurrence<\/label><input name="nom"/);
  assert.match(html, /Sorties créées : leur nom est celui que les adhérents voient dans l'agenda/);
  assert.match(html, /<div class="ligne-titre"><input name="titre_sortie" value="Samedi matin" maxlength="80" required aria-label="Sortie 1"><span><\/span><\/div>/);
  assert.match(html, /<button type="button" class="ajouter-depart" data-action="ajouter-titre">\+ Ajouter une sortie<\/button>/);
  assert.doesNotMatch(html, /name="titres"/);
  assert.match(html, /href="#\/admin\/recurrences"[^>]*>‹ Récurrences/);
  assert.doesNotMatch(html, /Dimanche matin/);
  assert.doesNotMatch(html, /class="menu-admin"/);
});

test("écran de création d'une récurrence : formulaire vide ; récurrence inconnue : message et retour", () => {
  const d = donneesAdmin();
  const nouvelle = renderAdmin(d, 'recurrences', { regleEditee: 'nouvelle' });
  assert.match(nouvelle, /\+ Nouvelle récurrence/);
  assert.match(nouvelle, /id="form-regle" data-id=""/);
  assert.match(nouvelle, /name="nom" value=""/);
  const inconnue = renderAdmin(d, 'recurrences', { regleEditee: 'n-existe-pas' });
  assert.match(inconnue, /Cette récurrence n'existe plus/);
  assert.match(inconnue, /href="#\/admin\/recurrences"/);
});

test('onglet statistiques : chiffres de l\'année, choix de l\'année, participants par mois et par demi-journée', () => {
  const s = {
    annee: 2026, annees: [2026, 2025], sorties: 120, annulees: 3, participants: 1050,
    par_mois: Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, sorties: i === 10 ? 12 : 0, participants: i === 10 ? 96 : 0 })),
    par_demi_journee: Array.from({ length: 7 }, (_, jour) => ({ jour, matin: jour === 5 ? 400 : 0, apres_midi: jour === 2 ? 75 : 0 })),
  };
  const html = renderAdmin(s, 'stats');
  assert.match(html, /class="on"[^>]*>Statistiques/);
  assert.match(html, /<b>120<\/b>\s*sorties proposées/);
  assert.match(html, /<b>1050<\/b>\s*participants/);
  assert.match(html, /8,8 par sortie/);
  assert.match(html, /3 sorties annulées/);
  assert.match(html, /href="#\/admin\/stats\/2025"/);
  assert.match(html, /class="on"[^>]*>2026/);
  assert.match(html, /Novembre<\/span>[\s\S]*?96 participants · 12 sorties/);
  assert.match(html, /Samedi[\s\S]*?400/);
  assert.match(html, /Mercredi[\s\S]*?75/);
});

test('onglet statistiques : année sans sortie', () => {
  const s = { annee: 2026, annees: [2026], sorties: 0, annulees: 0, participants: 0,
    par_mois: Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, sorties: 0, participants: 0 })),
    par_demi_journee: Array.from({ length: 7 }, (_, jour) => ({ jour, matin: 0, apres_midi: 0 })) };
  const html = renderAdmin(s, 'stats');
  assert.match(html, /Aucune sortie passée en 2026/);
  assert.doesNotMatch(html, /NaN|Infinity/);
});

test("écran d'une récurrence : section Rappel remplie, et bandeau quand un groupe actif la couvre", () => {
  const d = donneesAdmin();
  const html = renderAdmin(d, 'recurrences', { regleEditee: 'sm' });
  assert.match(html, /Couverte par le rappel « Week-end » : ce rappel individuel ne part pas\./);
  assert.match(html, /href="#\/admin\/rappels\/g-weekend"/);
  assert.match(html, /name="rappel_actif" type="checkbox" checked/);
  assert.match(html, /<select name="rappel_jour">[\s\S]*?<option value="3" selected>Jeudi<\/option>/);
  assert.match(html, /name="rappel_heure" type="time" value="18:00"/);
  assert.match(html, /name="rappel_mail" type="checkbox" checked/);
  assert.match(html, /name="rappel_whatsapp" type="checkbox" checked/);
  assert.match(html, /name="rappel_objet" value="Sorties VTT : \{\{nom\}\}"/);
  assert.match(html, /<textarea name="rappel_texte">Les inscriptions sont ouvertes !/);
  assert.match(html, /data-envoyer="R:sm"/);
  d.rappels[0].actif = false;
  assert.match(renderAdmin(d, 'recurrences', { regleEditee: 'sm' }), /Dans le rappel « Week-end », désactivé : ce rappel individuel part\./);
});

test('nouvelle récurrence : rappel par défaut annoncé, sans champs ni bouton d\'envoi', () => {
  const html = renderAdmin(donneesAdmin(), 'recurrences', { regleEditee: 'nouvelle' });
  assert.match(html, /Rappel : 2 jours avant la sortie, à 18 h, par mail et WhatsApp/);
  assert.doesNotMatch(html, /name="rappel_jour"|data-envoyer=/);
});

test("onglet Rappels : liste des groupes, lien vers leur écran, bouton d'envoi et de création", () => {
  const html = renderAdmin(donneesAdmin(), 'rappels');
  assert.match(html, /class="on"[^>]*>Rappels/);
  assert.match(html, /href="#\/admin\/rappels\/nouveau"[^>]*>\+ Nouveau rappel groupé/);
  assert.match(html, /Week-end/);
  assert.match(html, /Jeudi · 18:00 · mail et WhatsApp/);
  assert.match(html, /Samedi matin, Samedi après-midi, Dimanche matin/);
  assert.match(html, /href="#\/admin\/rappels\/g-weekend"/);
  assert.match(html, /data-envoyer="G:g-weekend"/);
  assert.match(html, /\{\{liste_sorties\}\}/);
});

test("écran d'un rappel groupé : formulaire rempli ; nouveau : récurrences d'un autre groupe désactivées", () => {
  const d = donneesAdmin();
  const edition = renderAdmin(d, 'rappels', { rappelEdite: 'g-weekend' });
  assert.match(edition, /id="form-rappel" data-id="g-weekend"/);
  assert.match(edition, /name="nom" value="Week-end"/);
  assert.match(edition, /name="regle_ids" value="sm" checked>/);
  assert.match(edition, /data-supprimer-rappel="g-weekend"/);
  assert.match(edition, /href="#\/admin\/rappels"[^>]*>‹ Rappels/);
  const nouveau = renderAdmin(d, 'rappels', { rappelEdite: 'nouveau' });
  assert.match(nouveau, /id="form-rappel" data-id=""/);
  assert.match(nouveau, /name="regle_ids" value="sm" disabled> Samedi matin <small class="mut">\(rappel Week-end\)<\/small>/);
  assert.match(nouveau, /<textarea name="texte">Les inscriptions sont ouvertes !/);
  assert.match(renderAdmin(d, 'rappels', { rappelEdite: 'inconnu' }), /Ce rappel n'existe plus/);
});

test('Paramètres : plus de réglage du rappel du jeudi', () => {
  assert.doesNotMatch(renderAdmin(donneesAdmin(), 'parametres'), /name="rappel_jour"|name="rappel_heure"/);
});

test('noms des récurrences et des rappels échappés', () => {
  const d = donneesAdmin();
  d.rappels[0].nom = '<b>x</b>';
  d.regles[0].rappel_texte = '</textarea><script>z</script>';
  assert.doesNotMatch(renderAdmin(d, 'rappels'), /<b>x/);
  assert.doesNotMatch(renderAdmin(d, 'recurrences', { regleEditee: d.regles[0].id }), /<script>z/);
});

test('onglet Messages : le message WhatsApp de partage d\'une nouvelle sortie se règle, avec ses repères', () => {
  const html = renderAdmin(donneesAdmin(), 'messages');
  assert.match(html, /Nouvelle sortie : message WhatsApp de l'adhérent<\/label><\/legend><textarea id="modele-partage_whatsapp" name="partage_whatsapp">Nouvelle sortie : \{\{titre\}\}/);
  assert.match(html, /\{\{createur\}\}/);
  assert.match(html, /\{\{lien_sortie\}\}/);
});

test("onglet Messages : le message WhatsApp d'annulation de l'adhérent se règle, avec ses repères", () => {
  const html = renderAdmin(donneesAdmin(), 'messages');
  assert.match(html, /Annulation par l'adhérent : message WhatsApp<\/label><\/legend><textarea id="modele-annulation_partage_whatsapp" name="annulation_partage_whatsapp">Sortie annulée : \{\{titre\}\}/);
  assert.match(html, /\{\{motif\}\}/);
});

test('onglet Messages : sous chaque texte, la liste complète de ses repères ; les repères des rappels sont rappelés', async () => {
  const { REPERES } = await import('../site/sorties/js/logique/modeles.js');
  const html = renderAdmin(donneesAdmin(), 'messages');
  const sous = (cle) => html.slice(html.indexOf(`name="${cle}"`), html.indexOf('</p>', html.indexOf(`name="${cle}"`)));
  for (const r of REPERES.partage_whatsapp) assert.match(sous('partage_whatsapp'), new RegExp(`\{\{${r}\}\}`), r);
  for (const r of REPERES.annulation_partage_whatsapp) assert.match(sous('annulation_partage_whatsapp'), new RegExp(`\{\{${r}\}\}`), r);
  for (const cle of ['annulation_mail_objet', 'annulation_mail_corps', 'annulation_whatsapp']) {
    for (const r of REPERES.annulation) assert.match(sous(cle), new RegExp(`\{\{${r}\}\}`), `${cle} ${r}`);
  }
  const rappels = html.slice(html.indexOf('Rappels'));
  for (const r of REPERES.rappel) assert.match(rappels, new RegExp(`\{\{${r}\}\}`), r);
});

test("Paramètres : nom de l'association (onglet du navigateur, bandeau, appli installée)", () => {
  const html = renderAdmin(donneesAdmin(), 'parametres');
  assert.match(html, /<label>Nom de l'association[^<]*<\/label><input name="nom_appli" value="Sorties VTT"/);
});

test("écran d'une récurrence : bloc Départs (une ligne heure + lieu par départ) ; la liste résume les départs", () => {
  const d = donneesAdmin();
  const r = d.regles.find((x) => x.nom === 'Samedi matin');
  r.autres_departs = '09:30 Parking gare';
  const html = renderAdmin(d, 'recurrences', { regleEditee: r.id });
  assert.match(html, /<div class="bloc-departs">/);
  assert.match(html, /name="autre_heure" type="time" value="09:30"[^>]*><input name="autre_lieu" value="Parking gare"/);
  assert.match(renderAdmin(d, 'recurrences'), /09:00 PDL · 09:30 Parking gare/);
});

test("écran d'une récurrence à plusieurs sorties : une ligne par sortie, ✕ sauf sur la première", () => {
  const d = donneesAdmin();
  const r = d.regles.find((x) => x.nom === 'Samedi matin');
  d.regle_sorties = d.regle_sorties.filter((x) => x.regle_id !== r.id).concat([
    { regle_id: r.id, ordre: '1', titre: 'Groupe cool' }, { regle_id: r.id, ordre: '2', titre: 'Groupe sportif' }]);
  const html = renderAdmin(d, 'recurrences', { regleEditee: r.id });
  assert.equal((html.match(/class="ligne-titre"/g) || []).length, 2);
  assert.match(html, /value="Groupe sportif" maxlength="80" aria-label="Sortie 2"><button type="button" class="retirer-depart" data-action="retirer-titre"/);
});

test('responsables : cases à cocher avec recherche dans la récurrence et le rappel groupé ; seuls les adhérents actifs avec adresse', () => {
  const d = donneesAdmin((t) => { t.adherents.find((a) => a.telephone === '+33600000002').email = 'ben@example.org'; });
  const regle = renderAdmin(d, 'recurrences', { regleEditee: 'sm' });
  assert.match(regle, /<input type="search"[^>]*class="recherche-responsables"/);
  assert.match(regle, /<input type="checkbox" name="responsables" value="\+33611111111" checked>/);
  assert.match(regle, /<input type="checkbox" name="responsables" value="\+33600000002">/);
  assert.equal((regle.match(/name="responsables"/g) || []).length, 2);
  assert.match(regle, /Couverte par le rappel groupé « Week-end »/);
  const nouvelle = renderAdmin(d, 'recurrences', { regleEditee: 'nouvelle' });
  assert.equal((nouvelle.match(/name="responsables"/g) || []).length, 2);
  const groupe = renderAdmin(d, 'rappels', { rappelEdite: 'g-weekend' });
  assert.match(groupe, /<input type="checkbox" name="responsables" value="\+33611111111" checked>/);
});

test('listes : « WhatsApp : … » ou « WhatsApp : personne » ; récurrence couverte → responsables du groupe', () => {
  const d = donneesAdmin((t) => {
    t.depot.modifier('Rappels', () => true, { responsables: '' });
    t.depot.modifier('Regles', (r) => r.id === 'sm', { responsables: '' });
  });
  assert.match(renderAdmin(d, 'rappels'), /WhatsApp : personne/);
  const liste = renderAdmin(d, 'recurrences');
  assert.match(liste, /WhatsApp : personne \(rappel Week-end\)/);
  d.rappels[0].actif = false;
  assert.match(renderAdmin(d, 'recurrences'), /WhatsApp : Porteur/);
});

test('responsable choisi qui n\'a plus d\'adresse : gardé coché, signalé', () => {
  const d = donneesAdmin((t) => { t.depot.modifier('Regles', (r) => r.id === 'sm', { responsables: '+33611111111,+33600000005' }); });
  const regle = renderAdmin(d, 'recurrences', { regleEditee: 'sm' });
  assert.match(regle, /value="\+33600000005" checked>[^<]*<small class="mut">\(sans adresse mail : ne reçoit rien\)<\/small>/);
});

test('responsables : administrateurs seuls par défaut, un bouton montre les autres adhérents ; un adhérent choisi reste visible', () => {
  const d = donneesAdmin((t) => { t.adherents.find((a) => a.telephone === '+33600000002').email = 'ben@example.org'; });
  assert.equal(d.responsables_possibles.find((a) => a.telephone === '+33600000002').admin, false);
  assert.equal(d.responsables_possibles.find((a) => a.telephone === '+33611111111').admin, true);
  const html = renderAdmin(d, 'recurrences', { regleEditee: 'sm' });
  assert.match(html, /<label class="case autre" [^>]*><input type="checkbox" name="responsables" value="\+33600000002">/);
  assert.match(html, /<label class="case" [^>]*><input type="checkbox" name="responsables" value="\+33611111111" checked>/);
  assert.match(html, /data-action="voir-autres-responsables"[^>]*>Voir les autres adhérents \(1\)/);
  d.regles.find((r) => r.id === 'sm').responsables = ['+33600000002'];
  assert.match(renderAdmin(d, 'recurrences', { regleEditee: 'sm' }), /<label class="case autre choisi" [^>]*><input type="checkbox" name="responsables" value="\+33600000002" checked>/);
});

test('nouvelle récurrence : l\'administrateur connecté est responsable par défaut', () => {
  const d = donneesAdmin();
  assert.equal(d.moi, '+33611111111');
  const html = renderAdmin(d, 'recurrences', { regleEditee: 'nouvelle' });
  assert.match(html, /value="\+33611111111" checked>/);
});

test('derniers envois : une étape sautée s\'affiche « sans objet », pas comme un échec', () => {
  const d = donneesAdmin();
  d.envois = [
    { cle: 'rappel:R:sm:2026-12-10', etape_mail: 'ok', etape_whatsapp: 'sans objet', tentatives: '0', derniere_erreur: '', horodatage: 'h1' },
    { cle: 'rappel:R:sa:2026-12-09', etape_mail: 'ok', etape_whatsapp: '', tentatives: '0', derniere_erreur: '', horodatage: 'h2' },
    { cle: 'rappel:R:dm:2026-12-08', etape_mail: '', etape_whatsapp: 'ok', tentatives: '2', derniere_erreur: 'adresse_liste non renseignée', horodatage: 'h3' },
  ];
  const html = renderAdmin(d, 'messages');
  assert.equal((html.match(/— WhatsApp \(sans objet\)/g) || []).length, 2);
  assert.match(html, /✗ mail/);
  assert.doesNotMatch(html, /✗ WhatsApp/);
});
