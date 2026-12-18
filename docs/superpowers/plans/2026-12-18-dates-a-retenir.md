# Dates à retenir — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** une page « Dates à retenir » (annonces d'évènements du club, date en feuille d'agenda), activable comme la remorque, saisie dans un onglet Admin « Dates ».

**Architecture:** noyau partagé (`backend/noyau`) : nouvelle table `Evenements`, nouveau module `actions-evenements.js` routé dans `actions.js` ; image rangée par le service `fichiers` (KV). Front : logique pure dans `site/sorties/js/logique/evenements.js` (feuille, badge, tri), rendu et branchements dans `site/sorties/js/ui/evenements.js`, routes dans `app.js`.

**Tech Stack:** JS modules, node:test, Cloudflare Worker + D1 + KV.

**Spec:** `docs/superpowers/specs/2026-12-18-dates-a-retenir-design.md`

## Global Constraints
- Additif : calendrier, rappels, démo GitHub, essai inchangés ; aucune action existante modifiée hors ajout de `dates` dans la réponse du calendrier.
- Paramètre `dates_active` : « oui » / « non », défaut « non ».
- Titre ≤ 80 car. obligatoire ; date AAAA-MM-JJ obligatoire ; date_fin facultative ≥ date ; texte ≤ 2000 car.
- Image : data URL `data:image/jpeg;base64,…` (ou png/webp), 600 000 car. maximum ; réduite côté navigateur à 1000 px, JPEG 0,8.
- Vignette 72 × 72 px, recadrée au centre (`object-fit: cover`), sous le titre à droite.
- Version de l'appli (`VERSION` de sw.js et `VERSION_APPLI` de js/version.js) passée à 53.

## Review Focus
- Évènement sur plusieurs jours encore en cours (date passée, date_fin à venir) : il reste affiché.
- Retirer l'image d'un évènement : le fichier KV est supprimé, l'évènement reste.
- Supprimer un évènement avec image : le fichier KV est supprimé aussi.
- Option désactivée : `evenements_lire` refusé (`dates_fermees`), menu sans « Dates ».
- Texte avec retours à la ligne et caractères HTML : échappé, retours à la ligne gardés.

---

### Task 1: Noyau — table, option, actions

**Files:**
- Modify: `backend/noyau/schema.js` (table `Evenements`, `dates_active: 'non'` dans PARAMETRES_DEFAUT)
- Create: `backend/noyau/actions-evenements.js`
- Modify: `backend/noyau/actions.js` (routage), `backend/noyau/actions-adherent.js` (champ `dates` du calendrier)
- Test: `tests/noyau-evenements.test.js`

**Interfaces — Produces:**
- Table `Evenements: ['id','titre','date','date_fin','texte','image_id','cree_par','modifie_le']`.
- `datesActives(ctx) -> boolean` ; calendrier : `dates: { active: boolean }`.
- `evenements_lire` → `{ aujourdhui, evenements: [{id,titre,date,date_fin,texte,image}] }` (à venir : `(date_fin||date) >= aujourdhui`, triés par date ; `image` = data URL ou '').
- `admin_evenements_lire` → `{ aujourdhui, evenements: [...mêmes champs, a_image] }` tous, triés par date.
- `admin_evenement_enregistrer({ evenement: {id?, titre, date, date_fin, texte, image?} })` : `image` absent = gardée, `''` = retirée, data URL = remplacée. → `{ id }`.
- `admin_evenement_supprimer({ id })` → `{ ok: true }`.
- Erreurs : `dates_fermees`, `admin_non_verifie`, `titre_requis`, `date_invalide`, `image_invalide`, `introuvable`.

- [ ] Tests (rouges d'abord) : option fermée → `dates_fermees` et calendrier `{active:false}` ; ouverte → `{active:true}` ; création par admin vérifié, lecture par adhérent (ordre par date, passé masqué, plusieurs jours en cours gardé) ; non-admin refusé ; validations (titre vide, date invalide, fin < début, image non data URL ou trop grosse) ; image : enregistrée dans `t.fichiers`, retirée (`''`) → fichier supprimé, remplacée → ancien supprimé ; suppression d'évènement → ligne et fichier supprimés.
- [ ] Implémenter, `npm test` vert, commit `feat: dates à retenir — noyau (table Evenements, option, actions)`.

### Task 2: Logique d'affichage

**Files:** Create `site/sorties/js/logique/evenements.js` ; Test `tests/logique-evenements.test.js`.

**Interfaces — Produces:**
- `feuilleAgenda(date, dateFin) -> { haut, numero, bas }` :
  - un jour : `{ haut: 'Dimanche', numero: '24', bas: 'janv. 2027' }` ;
  - plusieurs jours même mois : `numero: '15-17'`, `bas: 'mai 2027'`, `haut: 'Week-end'` si samedi→dimanche/lundi, sinon `'Sam. → lun.'` (abréviations des jours) ;
  - mois différents : `numero: '30-2'`, `bas: 'mai-juin 2027'`.
- `badgeEcheance(date, dateFin, aujourdhui) -> string` : 'en cours' (commencé), "aujourd'hui", 'demain', 'dans N jours' (≤ 60), 'dans N mois' (arrondi), sinon.
- [ ] Tests rouges avec ces valeurs exactes (24/01/2027, 06/02/2027, 15-17/05/2027 avec aujourd'hui 2026-12-18 → « dans 37 jours », « dans 50 jours », « dans 5 mois »).
- [ ] Implémenter, tests verts, commit.

### Task 3: Écran adhérent, menu et bandeau

**Files:** Create `site/sorties/js/ui/evenements.js` (`renderDates(d)`, `brancherDates(racine)`) ; Modify `logique/menu-bas.js`, `logique/icones.js` (`ICONE_DATES`), `app.js` (route `#/dates`, chip bandeau, ECRITURES), `style.css` ; Test `tests/ui-evenements.test.js`, `tests/logique-menu-bas.test.js`.
- `entreesMenuBas` : entrée `{ id:'dates', href:'#/dates', libelle:'Dates' }` après Sorties si `cal.dates.active` ; `entreeActive('#/dates') === 'dates'`.
- `renderDates` : carte `.evenement` = `h3` titre pleine largeur, `.feuille-agenda` (anneaux, `.haut`, `.numero`, `.bas`), `.badge-echeance`, texte échappé avec `<br>`, `<button class="vignette" data-image>` avec `<img>` si image ; vide → « Aucune date à retenir pour le moment. ». Toucher la vignette : image en grand (dialog plein écran, fermeture au toucher).
- [ ] Tests rouges (menu, rendu : titre, feuille, échappement, vignette présente/absente, message vide), implémenter, vérifier, commit.

### Task 4: Onglet Admin « Dates »

**Files:** Modify `ui/admin.js` (onglet `['dates','Dates']`), `ui/evenements.js` (`renderAdminDates(d, {edition})`, `brancherAdminDates(racine, actions, d, reconstruire)`, `reduireImage(file) -> Promise<string>`), `app.js` (route `#/admin/dates`, branche comme adhérents) ; Test `tests/ui-evenements.test.js`.
- Case `dates_active` (enregistrée par `admin_enregistrer` `{parametres:{dates_active}}`), liste à venir (date courte, titre, icône si image), « + Ajouter », passés repliés (`<details>`), formulaire (titre, date, fin, texte, image : choisir / retirer avec aperçu), Enregistrer / Annuler / Supprimer (confirmation).
- `reduireImage` : canvas, plus grand côté 1000 px, `toDataURL('image/jpeg', 0.8)`.
- [ ] Tests rouges du rendu (case cochée selon param, liste, formulaire prérempli), implémenter, vérifier dans le navigateur (preview local), commit.

### Task 5: Version, suite complète, déploiement test
- [ ] Passer la version à 53 ; `npm test` complet vert.
- [ ] Vérification visuelle (écran adhérent, admin) ; captures.
- [ ] Déployer sur l'environnement de test choisi par l'utilisateur, après son accord.
