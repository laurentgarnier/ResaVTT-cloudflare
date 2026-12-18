# Conseil d'administration — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** statut membre du CA, réunions du CA, rappels individuels (mail + WhatsApp optionnel), menu CA, CA dans les dates.
**Architecture:** noyau `backend/noyau/actions-ca.js` (actions + `rappelsCADuTic`), réutilise `envoyerEtapes`,
`courrierListe`, `courrierWhatsApp`, `remplirModele` ; front `site/sorties/js/ui/ca.js` réutilise `renderFeuille`.
**Spec:** `docs/superpowers/specs/2026-12-18-conseil-administration-design.md`

## Global Constraints
- Paramètres (défauts) : `ca_dans_dates:'non'`, `ca_rappel_actif:'non'`, `ca_rappel_jours:'3'`, `ca_rappel_heure:'18:00'`,
  `ca_rappel_objet`, `ca_rappel_texte`, `ca_whatsapp_actif:'non'`, `ca_whatsapp_responsables:''`, `ca_whatsapp_texte`.
- Table `ReunionsCA: ['id','date','heure','lieu','ordre_du_jour','modifie_le']` ; `Adherents` + `membre_ca`.
- Version 55.

## Review Focus
- Membre du CA sans email : pas d'erreur, signalé dans l'admin, pas de ligne Envois en échec.
- Réunion modifiée après envoi (date/heure) : nouveau rappel ; lieu seul modifié : pas de renvoi.
- Option CA dans les dates cochée mais page Dates fermée : le menu CA reste visible aux membres.
- Échec d'envoi pour un membre : repris au tic suivant pour lui seul, pas de doublon pour les autres.
- Adhérent qui quitte le CA : retiré des responsables WhatsApp à l'enregistrement de sa fiche, et jamais destinataire.

### Task 1: Statut membre du CA
Files: `schema.js`, `actions.js` (u.membre_ca), `actions-adherents.js`, `ui/adherents.js`, `outils/serveur-dev.js`.
Tests: `noyau-adherents` (enregistrer / relire `membre_ca`), `ui-adherents` (case et colonne CA).

### Task 2: Noyau CA
Files: `actions-ca.js`, `schema.js`, `actions.js`, `actions-adherent.js` (`ca: { menu }`), `actions-evenements.js` (cartes CA).
Actions : `ca_lire` (membre du CA, `ca_menu_ferme` si menu masqué), `admin_ca_lire`, `admin_ca_enregistrer({reunion})`,
`admin_ca_supprimer({id})`, `admin_ca_reglages({reglages})`, `admin_ca_envoyer_maintenant`.
Tests `tests/noyau-ca.test.js`.

### Task 3: Rappels CA
`rappelsCADuTic(ctx, maintenant)` appelé par `ticNoyau` ; `envoyerRappelCA(ctx, reunion, suffixeCle)`.
Tests : échéance (X jours, heure), un mail par membre, WhatsApp aux responsables, une seule fois, relance si date changée,
membre sans email ignoré, reprise d'un échec, envoyer maintenant.

### Task 4: Écrans
`logique/menu-bas.js` (entrée CA), `app.js` (routes `#/ca`, `#/admin/ca`, chip), `ui/ca.js` (`renderCA`, `renderAdminCA`,
`brancherAdminCA`), `ui/admin.js` (onglet), `ui/evenements.js` (carte CA sans image), style, sw.js, version 55.
Tests `tests/ui-ca.test.js`, `logique-menu-bas`, `ui-admin` (ordre des onglets).

### Task 5: Vérification
Suite complète, serveur local (adhérent membre / non membre, admin), puis déploiement dev sur accord.
