# Sorties VTT — Corbas VTT

Appli d'inscription aux sorties du club **Corbas VTT** : une appli web installable sur téléphone (PWA) et son serveur,
hébergés sur **Cloudflare** (Workers, base D1, espace KV). Les adhérents se connectent avec leur numéro de téléphone,
s'inscrivent aux sorties, échangent sur chaque sortie ; les administrateurs règlent tout dans l'onglet ⚙ Admin.

- Appli en service : https://mobileapp.corbasvtt.workers.dev/sorties/
- Mise en service et procédure de mise en prod : [docs/MISE-EN-PROD.md](docs/MISE-EN-PROD.md)
- Guide des adhérents : [docs/Prise en main Corbas VTT/](docs/Prise%20en%20main%20Corbas%20VTT/) (HTML, PDF, DOCX)

> Deux dépôts GitHub portent ce code : **laurentgarnier/ResaVTT-cloudflare** (développement, tout l'historique) et
> **CorbasVTT/MobileApp** (privé : sauvegarde du code en service, un commit « Mise en prod — version N » par mise en prod).

## Ce que fait l'appli

| Fonction | Pour qui | Conception |
|---|---|---|
| Calendrier sur deux semaines, inscriptions (soi et sa famille), discussion et traces GPX par sortie, météo | adhérents | [specs fonctionnelles](docs/specs/2026-11-11-inscriptions-specs-fonctionnelles.md) |
| Sorties récurrentes, plusieurs départs par sortie, annulations notifiées | administrateurs | [départs multiples](docs/superpowers/specs/2026-11-20-departs-multiples-design.md) |
| Rappels par mail et par WhatsApp, par récurrence ou groupés | administrateurs | [rappels](docs/superpowers/specs/2026-11-16-rappels-par-recurrence-design.md) |
| Réservation de la remorque (option) | adhérents, gestionnaires | [remorque](docs/superpowers/specs/2026-11-26-remorque-design.md) |
| Liste des adhérents gérée dans l'appli (⚙ Admin → Adhérents) | administrateurs | [appli autonome](docs/superpowers/specs/2026-12-03-appli-autonome-design.md) |
| Dates à retenir : annonces d'évènements du club (option) | adhérents | [dates à retenir](docs/superpowers/specs/2026-12-18-dates-a-retenir-design.md) |
| Conseil d'administration : réunions, rappels individuels, message WhatsApp, page CA | membres du CA | [CA](docs/superpowers/specs/2026-12-18-conseil-administration-design.md) |
| Fréquentation : personnes par heure, vues par page (Admin → Statistiques) | administrateurs | [fréquentation](docs/superpowers/specs/2026-12-19-frequentation-design.md) |

## Déploiement

Un seul code, trois environnements. Le site reconnaît son environnement à son adresse (`site/sorties/config.js`) et
parle à l'API correspondante.

```mermaid
flowchart LR
  subgraph Poste["Poste de développement"]
    code["Dépôt ResaVTT-cloudflare<br/>branche main"]
    local["Serveur local<br/>node outils/serveur-dev.js"]
  end

  subgraph Perso["Cloudflare — compte personnel"]
    essaiSite["resavtt-essai-site"] --> essaiApi["resavtt-essai<br/>D1 + KV"]
    devSite["resavtt-dev-site"] --> devApi["resavtt-dev<br/>D1 + KV"]
  end

  subgraph Club["Cloudflare — compte CorbasVTT (prod)"]
    prodSite["mobileapp<br/>site et appli"] --> prodApi["mobileapp-api<br/>Worker + verrou"]
    prodApi --> d1[("D1 mobileapp")]
    prodApi --> kv[("KV traces, images")]
    cron(["Tâches planifiées<br/>:05 et :10 chaque heure"]) --> prodApi
  end

  subgraph Google["Google"]
    gasEssai["Passerelle Apps Script<br/>adhérents + mails + tic"]
    gasMails["Passerelle mails seuls<br/>Gmail de l'appli"]
  end

  code -- "cf:deployer / cf:site" --> essaiSite
  code -- "cf:deployer:dev / cf:site:dev" --> devSite
  code -- "cf:deployer:prod / cf:site:prod" --> prodSite
  subgraph GitHub["GitHub"]
    ghDev[("laurentgarnier/ResaVTT-cloudflare<br/>développement")]
    ghProd[("CorbasVTT/MobileApp<br/>privé : code en service")]
  end

  code -- "git push" --> ghDev
  code -- "prod:sauvegarder" --> ghProd
  code --- local

  essaiApi <--> gasEssai
  devApi -- "mails redirigés vers MAIL_ESSAI" --> gasEssai
  prodApi -- "mails" --> gasMails
  prodApi -. "ou Brevo (réglage Admin)" .-> brevo["API Brevo"]
  prodApi --> meteo["Open-Meteo"]
  gasMails --> adh(["Adhérents"])
```

| | Essai (bêta-testeurs) | Dev | Prod |
|---|---|---|---|
| Appli | `resavtt-essai-site.lologar69.workers.dev/sorties/` | `resavtt-dev-site.lologar69.workers.dev/sorties/` | `mobileapp.corbasvtt.workers.dev/sorties/` |
| API (Worker) | `resavtt-essai` | `resavtt-dev` | `mobileapp-api` |
| Adhérents | fichier Google, par la passerelle | dans la base (faux adhérents) | dans la base, ⚙ Admin → Adhérents |
| Mails | passerelle, mode essai | tous redirigés vers une seule adresse | aux vrais destinataires (Google ou Brevo) |
| Tâche horaire | déclencheur Apps Script | à la main : `npm run cf:dev:tic` | tâches planifiées Cloudflare |
| Publier | `cf:deployer`, `cf:site` | `cf:deployer:dev`, `cf:site:dev` | `cf:deployer:prod`, `cf:site:prod`, puis `prod:sauvegarder` |

**Cycle d'une évolution** : développement et tests en local → `npm test` → dev → essai sur le dev → prod →
sauvegarde sur CorbasVTT/MobileApp. Le schéma de la base suit tout seul : tables et colonnes manquantes sont créées au
premier appel. À chaque publication, augmenter ensemble `site/sorties/js/version.js` et `VERSION` de `site/sorties/sw.js`
(un test vérifie qu'ils concordent) pour que les téléphones prennent la nouvelle version.

## Organisation

| Dossier | Contenu |
|---|---|
| `site/` | Site du club, publié tel quel ; l'appli est dans `site/sorties/` (`js/logique/` : règles communes à l'appli et au serveur ; `js/ui/` : écrans). |
| `backend/noyau/` | Le serveur : actions de l'API, rappels, envois, purge. Indépendant de l'hébergement, donc testable. |
| `worker/` | L'adaptateur Cloudflare : point d'entrée, base D1, verrou (Durable Object), envoi des mails. |
| `passerelle/`, `passerelle-mails/` | Scripts Apps Script : passerelle complète de l'essai ; passerelle « mails seuls » de la prod. |
| `backend/gas/` | Ancien adaptateur Google Apps Script (appli d'origine, tout Google) : le code y est copié pour vérifier qu'il reste compatible. |
| `outils/` | Serveur de développement, données de démo, import des adhérents, tic du dev, sauvegarde de la prod, icônes. |
| `tests/` | Tests automatiques (Node, sans dépendance). |
| `docs/` | Documentation : voir ci-dessous. |

## Lancer la démo sur son poste

Prérequis : Node 22 ou plus récent.

```bash
node outils/serveur-dev.js
```

Puis ouvrir http://localhost:8080/sorties/. Le serveur de développement utilise le vrai code du serveur, avec des
données de démonstration en mémoire ; les mails (dont le code d'accès administrateur) s'affichent dans la console.
Numéros de démo : `06 11 11 11 11` (administrateur), `06 00 00 00 02` (Ben).

## Tests

```bash
npm test
```

Les tests tournent aussi sur GitHub à chaque envoi (`.github/workflows/tests.yml`, dépôt de développement).

## Documentation

| Document | Contenu |
|---|---|
| [docs/MISE-EN-PROD.md](docs/MISE-EN-PROD.md) | Les trois environnements, mise en service de la prod, mails, sauvegarde du code. |
| [docs/ESSAI-CLOUDFLARE.md](docs/ESSAI-CLOUDFLARE.md), [mesures](docs/ESSAI-CLOUDFLARE-mesures.md) | Mise en place et mesures de l'environnement d'essai. |
| [docs/specs/](docs/specs) | Spécifications d'origine (fonctionnelles, techniques, architecture hybride). Les fonctions ajoutées depuis sont décrites dans `docs/superpowers/specs/`. |
| [docs/superpowers/specs/](docs/superpowers/specs) et [plans/](docs/superpowers/plans) | Conception et plan de chaque évolution (tableau « Ce que fait l'appli »). |
| [docs/Prise en main Corbas VTT/](docs/Prise%20en%20main%20Corbas%20VTT/) | Guide des adhérents (HTML, PDF, DOCX). |
| [docs/annonce-adherents.md](docs/annonce-adherents.md), [docs/images/](docs/images) | Annonce de l'appli (mail et WhatsApp) et ses images. |
| [docs/logo/](docs/logo) | Logo du club (vectoriel) ; régénérer les icônes : voir INSTALL.md, « Logo du club ». |
| [INSTALL.md](INSTALL.md), [docs/demo-ca.md](docs/demo-ca.md) | Historique : installation et démonstration de l'appli d'origine, tout Google (Apps Script, GitHub Pages). |
