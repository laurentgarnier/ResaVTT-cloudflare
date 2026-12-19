# Appli de sorties du club de VTT : spécifications techniques

*Version 0.3 du 18/11/2026. À lire avec les spécifications fonctionnelles v0.4.*

> **Mise à jour du 19/12/2026.** Ce document décrit l'appli jusqu'à fin novembre 2026. La prod tourne depuis sur Cloudflare
> en appli autonome (adhérents dans la base) ; les fonctions ajoutées ensuite (remorque, adhérents gérés dans l'appli,
> dates à retenir, conseil d'administration, fréquentation) sont décrites dans `docs/superpowers/specs/`. Vue d'ensemble : `README.md`.

Les mentions **[décidé]** signalent ce que l'association a validé. Les mentions **[choix du rédacteur]** sont des propositions argumentées, que le développeur peut remettre en cause.

---

## 1. Contraintes structurantes

| Contrainte | Conséquence |
|---|---|
| Coût nul, sans carte bancaire **[décidé]** | Le compte Google du club, un hébergement statique gratuit et des API publiques gratuites. Ni Firebase payant, ni API WhatsApp Business. |
| Appli installable **[décidé]** | Une PWA (application web installable) servie depuis un hébergement statique. Une web app Apps Script ne peut pas être une PWA : elle s'affiche dans une iframe et ne fournit pas de manifeste. |
| WhatsApp en « un clic par semaine » **[décidé]** | Pas de bot. Un mail envoyé au secrétaire et aux suppléants contient un lien `https://wa.me/?text=…`. |
| Identification par téléphone, sans SMS, vérifiée contre la liste des adhérents **[décidé]** | Un jeton de session est émis à la connexion. |
| Maintenance par des bénévoles **[choix du rédacteur]** | HTML, CSS et JavaScript « vanille », sans étape de build. Les seules bibliothèques externes sont Leaflet (cartes), chargée depuis un CDN, et le code de §5. |

## 2. Architecture

```mermaid
flowchart LR
  subgraph Appareil["📱 Téléphone / tablette / PC"]
    PWA["Site du club sur GitHub Pages<br/>appli /sorties/ : calendrier · sorties · admin<br/>Leaflet + tuiles OSM"]
  end
  subgraph Google["☁️ Compte Google du club"]
    GAS["Apps Script<br/>web app = API doPost<br/>déclencheur horaire tic()"]
    SHEET[("Google Sheet<br/>données de l'appli")]
    ADH[("Google Sheet séparé<br/>Adhérents")]
    DRIVE[("Dossier Drive<br/>fichiers GPX")]
    MAIL["MailApp"]
  end
  METEO["API Open-Meteo<br/>météo, sans clé"]
  OSM["Tuiles OpenStreetMap"]
  LISTE["Google Groupe<br/>liste des adhérents"]
  SEC["Secrétaire et suppléants<br/>lien wa.me → WhatsApp"]

  PWA -- "HTTPS POST JSON (text/plain)" --> GAS
  PWA -- "HTTPS direct" --> METEO
  PWA -- "HTTPS direct" --> OSM
  GAS --> SHEET
  GAS -- "lecture seule" --> ADH
  GAS --> DRIVE
  GAS --> MAIL
  MAIL -- "rappel / annulation" --> LISTE
  MAIL -- "message WhatsApp prêt à envoyer" --> SEC
```

- **Front** : GitHub Pages **[choix du rédacteur]**. Netlify et Cloudflare Pages conviennent aussi. Il faut créer un compte GitHub gratuit au nom du club.
- **Back** : Apps Script lié au Sheet, déployé en *web app* avec « Exécuter en tant que : moi » et « Accès : tout le monde ».
- **Fuseau horaire** du script et du Sheet : `Europe/Paris`.

### 2.1 Organisation du site statique (plusieurs pages) **[décidé]**
L'hébergement GitHub Pages porte **le site du club tout entier**, et pas seulement l'appli des sorties. L'appli n'est qu'**une section** du site, dans son propre dossier. D'autres pages, sans lien avec les sorties, peuvent s'ajouter sans toucher à l'appli.

**Adresse** : un compte GitHub d'organisation au nom du club (par exemple `vttclub`) et un dépôt nommé `vttclub.github.io`. Le site est alors servi à la racine : `https://vttclub.github.io/`, et l'appli à `https://vttclub.github.io/sorties/`. Un nom de domaine du club pourra s'y brancher plus tard sans rien changer à l'organisation.

**Arborescence** du dossier publié `site/` :

```text
site/
├── index.html               accueil du club : présentation, liens vers les sections
├── confidentialite.html     page RGPD commune à tout le site
├── 404.html                 page « introuvable »
├── commun/                  partagé par toutes les pages
│   ├── theme.css            couleurs, polices, en-tête, pied de page
│   ├── entete.js            insère l'en-tête et le menu à partir d'une seule liste de pages
│   └── images/              logo, favicon
├── sorties/                 L'APPLI (PWA)
│   ├── index.html
│   ├── app.js  api.js  meteo.js  gpx.js  admin.js  config.js
│   ├── style.css            styles propres à l'appli, en plus de commun/theme.css
│   ├── manifest.webmanifest scope et start_url = /sorties/
│   ├── sw.js                service worker, limité à /sorties/
│   └── icones/              logo.png et logo-maskable.png (sources 1024 px), puis 192/512, découpables 192/512, apple-touch-icon
└── <autre-section>/         toute nouvelle page : un dossier + un index.html
    └── index.html
```

```mermaid
flowchart TD
  R["/ (accueil du club)"] --> C["/confidentialite.html"]
  R --> S["/sorties/ — appli installable"]
  R --> X["/autre-section/ — page future"]
  R --> Y["/… — autres pages"]
  CO[["/commun/ : thème, en-tête, logo"]] -.utilisé par.-> R
  CO -.-> S
  CO -.-> X
  S --> SW["sw.js + manifest<br/>portée limitée à /sorties/"]
```

**Règles :**
- **Une section = un dossier avec un `index.html`.** Les adresses restent propres (`/sorties/`, `/agenda/`…).
- **Le menu est défini à un seul endroit** : la liste des pages dans `commun/entete.js`. Ajouter une page = créer son dossier et ajouter une ligne à cette liste **[choix du rédacteur]**.
- **Le service worker et le manifeste restent dans `/sorties/`.** Leur portée est donc limitée à l'appli : l'appli installée n'ouvre que les sorties, et les autres pages restent de simples pages web, jamais mises en cache par l'appli. **Aucun service worker à la racine.**
- **Chemins relatifs** dans chaque page (`../commun/theme.css`), pour que le site fonctionne aussi si le dépôt est publié sous un sous-chemin ou derrière un nom de domaine.
- Le service worker de l'appli met aussi en cache les fichiers de `commun/` qu'elle utilise, pour fonctionner hors ligne.
- Les pages hors appli sont **purement statiques** : aucune collecte de données. Seule l'appli appelle l'API.
- `url_appli` (paramètre) vaut `https://vttclub.github.io/sorties/` : c'est ce lien qui figure dans les messages.

## 3. Modèle de données (onglets du Google Sheet)

Le code lit les colonnes **par leur en-tête**, jamais par leur position. Toutes les dates sont au format `AAAA-MM-JJ` et les heures au format `HH:MM`, stockées **en texte** pour éviter les conversions automatiques de Sheets. Les identifiants sont des UUID, sauf mention contraire.

```mermaid
erDiagram
  ADHERENTS ||--o{ JETONS : "se connecte avec"
  ADHERENTS ||--o{ PERSONNES : "gère"
  PERSONNES ||--o{ INSCRIPTIONS : "s'inscrit"
  SORTIES ||--o{ INSCRIPTIONS : "reçoit"
  SORTIES ||--o{ DISCUSSIONS : "a"
  SORTIES ||--o{ TRACES : "propose"
  DISCUSSIONS |o--o| TRACES : "joint"
  REGLES ||--|{ REGLESORTIES : "définit"
  REGLES ||--o{ SORTIES : "génère"
  REGLES ||--o{ FERMETURES : "suspendue par"
  REGLESORTIES |o--o| TRACES : "trace par défaut"
  SORTIES ||--o| ENVOIS : "annulation notifiée"

  ADHERENTS {
    text telephone PK
    text nom
    text email
    bool actif
    bool admin
  }
  JETONS {
    text jeton_hash PK
    text telephone FK
    bool admin_verifie
  }
  PERSONNES {
    uuid id PK
    text telephone FK
    text nom_affiche
  }
  SORTIES {
    text id PK "R:regle:date:ordre ou uuid"
    date date
    text heure
    text type "recurrente ou libre"
    text statut "ouverte ou annulee"
    uuid regle_id FK
  }
  INSCRIPTIONS {
    text sortie_id FK
    uuid personne_id FK
  }
  DISCUSSIONS {
    uuid id PK
    text sortie_id FK
    uuid trace_id FK
  }
  TRACES {
    uuid id PK
    text sortie_id FK
    uuid regle_id FK
    text drive_id
  }
  REGLES {
    uuid id PK
    text jour
    text heure
    int frequence_semaines
    date date_depart
  }
  REGLESORTIES {
    uuid regle_id FK
    int ordre
    text titre
    uuid trace_id FK
  }
  FERMETURES {
    uuid id PK
    date debut
    date fin
    uuid regle_id FK
  }
  ENVOIS {
    text cle PK
    text etape_mail
    text etape_whatsapp
  }
```

Le schéma ne montre que les clés et les champs utiles aux liens ; le détail des colonnes suit. `Parametres`, `Modeles` et `Journal` sont des onglets autonomes sans lien.

### Tenus par le secrétaire, dans un fichier séparé **[choix du rédacteur]**
**`Adherents`** se trouve dans un **Google Sheet distinct** (« Adhérents du club »), lu par le script avec `SpreadsheetApp.openById` (identifiant dans les propriétés du script). Colonnes : nom, telephone, email, actif (case à cocher), **admin** (case à cocher).

Pourquoi un fichier séparé : le secrétaire n'a pas besoin d'accéder aux données de l'appli, et une mauvaise manipulation de sa part ne peut pas casser les onglets gérés par le code. Le chargement initial consiste à copier la liste existante du secrétaire dans ce fichier. L'email est **obligatoire pour les administrateurs** (voir §8, double vérification), facultatif pour les autres.

### Gérés via la page d'administration (le Sheet n'est que le stockage)
- **`Regles`** : id, nom, jour (lundi à dimanche), heure, point_rdv, frequence_semaines (1, 2…), date_depart, active, puis le rappel individuel : rappel_actif, rappel_jour, rappel_heure, rappel_mail, rappel_whatsapp, rappel_objet, rappel_texte, puis autres_departs : autres points de départ, un par ligne « HH:MM lieu » (heure et point_rdv = premier départ) (colonnes ajoutées en fin d'en-tête des classeurs existants par l'adaptateur).
- **`Rappels`** (rappels groupés) : id, nom, regle_ids (séparés par des virgules), jour, heure, mail, whatsapp, actif, objet, texte.
- **`RegleSorties`** : regle_id, ordre (1, 2, 3…), titre, lieu, km, dplus, description, trace_id (facultatif).
- **`Fermetures`** : id, debut, fin, regle_id (vide si toutes les règles sont concernées), motif, cree_par.
- **`Parametres`** (clé / valeur) :
  - nom_appli : nom de l'association. C'est aussi le nom d'expéditeur des mails (le mail à la liste part en texte et en HTML : `courrierListe` met en forme le texte ligne à ligne, date des lignes « 🚵 date – titre » en 19 px, lien des lignes « 👉 adresse » réduit à « Voir la sortie et s'inscrire », adresse de l'appli affichée « Application <nom_appli> », autres adresses cliquables, ligne vide en `<div><br></div>` ; le texte des rappels passe par `aerer` : ligne vide avant chaque « 🚵 » et après chaque « 👉 », jamais doublée) (`nomExpediteur`, option `name` de `MailApp.sendEmail` ; l'adresse reste celle du compte Google du script). Renvoyé avec le calendrier ; l'appli s'en sert pour `document.title`, le bandeau et la balise `apple-mobile-web-app-title` (iPhone), le retient dans `localStorage` (affichage dès l'ouverture) et dans le cache `sorties-vtt-reglages`, d'où le service worker l'insère dans `manifest.webmanifest` (`name`, `short_name`) pour l'installation sur Android. Ce cache n'est pas vidé par une nouvelle version ;
  - commune_nom, commune_lat, commune_lon ;
  - point_rdv_defaut ;
  - rappel_jour, rappel_heure : réglage de l'ancien rappel du jeudi, lu seulement par la mise en service des rappels ; rappels_migres (`oui` une fois faite) ;
  - adresse_liste (adresse @googlegroups.com) ;
  - destinataires_whatsapp, email_alertes ;
  - whatsapp_numero (facultatif) : s'il est renseigné, le lien devient `https://wa.me/<numero>?text=…` et ouvre directement la conversation avec ce numéro. Vide, le lien laisse choisir la conversation ou le groupe ;
  - conservation_mois, url_appli, contact_rgpd ;
  - remorque_active (`oui` / `non`, défaut `non`) et remorque_gestionnaires (emails séparés par des virgules) : page Remorque (§4).
- **`Modeles`** (clé / valeur) :
  - annulation_mail_objet, annulation_mail_corps, annulation_whatsapp ;
  - rappel_individuel_objet / _texte et rappel_groupe_objet / _texte : textes proposés à la création d'un rappel. Le texte d'un rappel est ensuite rangé avec lui (`Regles.rappel_*` ou `Rappels`), avec les repères `{{liste_sorties}}`, `{{nom}}`, `{{lien}}`, `{{titre}}`, `{{date}}`, `{{heure}}`, `{{point_rdv}}`, `{{meteo}}`, `{{lien_sortie}}` (§7.2).
  - Les modèles par défaut invitent d'abord à ouvrir l'appli installée depuis l'écran d'accueil, puis donnent `{{lien}}` pour la version web. Un lien vers un jour (`#/jour/AAAA-MM-JJ`) ou une sortie (`#/sortie/<id>`) ouvre cet écran, y compris après la connexion.
  - Les modèles d'annulation utilisent `{{lien}}` et `{{liste_annulations}}`. Ce second champ est un bloc texte que le code génère, avec une ligne par sortie annulée : titre, date, heure, motif. Il n'y a donc pas besoin de boucle dans le moteur de modèles, et le même modèle sert pour une ou plusieurs annulations.

### Gérés par le code
- **`Jetons`** : jeton_hash, telephone, appareil (libellé indicatif), admin_verifie, code_hash, code_expire, code_essais, cree_le, derniere_utilisation. Il y a **une ligne par jeton** : un même numéro peut être connecté sur plusieurs appareils (téléphone, tablette, Safari et appli installée).
- **`Personnes`** : id, telephone, nom_affiche, actif.
- **`Sorties`** : id, date, heure, titre, point_rdv, lieu, km, dplus, description, type (`recurrente` ou `libre`), regle_id, ordre, createur_tel, createur_nom, statut (`ouverte` ou `annulee`), motif_annulation, a_notifier (annulation à annoncer par mail et WhatsApp), annulation_notifiee, modifie_par, modifie_le, cree_le, autres_departs (recopié de la règle à la génération ; saisi dans le formulaire pour une sortie libre, `sortie_creer` / `sortie_modifier`, remis au propre ; un départ retiré par `sortie_modifier` renvoie ses inscriptions à `d1`).
  - **Départs** (`logique/departs.js`) : `departsDe(sortie)` → `d1` (heure, point_rdv), puis `d2`, `d3`… dans l'ordre de `autres_departs` ; `libelleDeparts` → « 09:00 PDL · 09:30 Parking gare ». Le tri, la météo, la fermeture des inscriptions, la purge et les statistiques ne regardent que le premier départ. Formulaires : `ui/departs-formulaire.js` (`renderBlocDeparts`, `brancherBlocDeparts`, `lireBlocDeparts` ; première ligne = champs `heure`/`point_rdv`, suivantes `autre_heure`/`autre_lieu`) et `lignesVersDeparts` (logique).
  - L'id d'une sortie récurrente est **déterministe** : `R:<regle_id>:<date>:<ordre>`. Cela garantit l'unicité et empêche de régénérer une sortie annulée.
- **`Inscriptions`** : sortie_id, personne_id, nom_affiche, telephone, horodatage, depart_id (vide = `d1`, inscriptions d'avant les départs multiples).
- **`Discussions`** : id, sortie_id, auteur_nom, telephone, texte, trace_id, horodatage, supprime.
- **`Traces`** : id, sortie_id (vide pour une trace par défaut de règle), regle_id (renseigné pour une trace par défaut), nom_fichier, drive_id, km, dplus, ajoute_par_tel, ajoute_par_nom, horodatage.
  - Une sortie générée ne **copie pas** la trace par défaut de sa règle : elle y fait référence par `RegleSorties.trace_id`.
  - Une trace de règle n'est supprimable que depuis l'administration. La purge ne la touche pas tant que la règle existe.
  - Sur une sortie, `trace_supprimer` appliqué à la trace par défaut la masque pour cette sortie uniquement (colonne `traces_masquees` de `Sorties`).
- **`Envois`** : cle (par exemple `rappel:2026-11-12` ou `annulation:<sortie_id>`), etape_mail, etape_whatsapp, tentatives, derniere_erreur.
- **`Journal`** : horodatage, type, detail.
- **`Bilan`** : sortie_id, date, heure, statut, participants. Une ligne anonyme par sortie supprimée par la purge (§7.4), pour les statistiques annuelles. Aucun nom ni numéro. L'adaptateur crée l'onglet s'il manque.
- **`Remorque`** : id, debut, fin (AAAA-MM-JJ, inclus), statut (`demandee`, `validee`, `refusee`, `annulee`, `bloquee`), motif (`club` / `indisponible` pour un blocage, motif libre d'un refus), commentaire, demandeur_tel, demandeur_nom, traite_par, traite_le, cree_le. Code : `backend/noyau/actions-remorque.js` ; grille du mois : `logique/remorque.js` ; page : `ui/remorque.js`.

**Les numéros de téléphone ne sortent jamais de l'API**, à l'exception de celui du compte connecté. Pour indiquer qui a créé ou modifié quelque chose, l'API ne renvoie que des noms.

## 4. API (Apps Script `doPost`)

- **Format d'appel** : une seule URL, en `POST`, avec un corps `text/plain` contenant du JSON. Cette requête « simple » évite le préflight CORS, qu'Apps Script ne sait pas gérer.
  - Requête : `{action, jeton, ...}`.
  - Réponse : `{ok, data}` ou `{ok:false, erreur, message}`.
- **Verrou** : toutes les écritures prennent `LockService.getScriptLock()` (attente maximale de 10 s) et restent courtes. Une écriture ajoute ou supprime des lignes ciblées ; elle ne réécrit jamais un onglet entier.
- **Cache (réalisé)** : ce sont les **données du classeur** qui sont mises en cache, et non l'objet calendrier.
  - Une requête lit d'un coup les onglets courants (`Sheets.Spreadsheets.Values.batchGet`), c'est-à-dire tous sauf `Journal` et `Bilan`, qui ne servent qu'à la purge et aux statistiques. Mesuré en production : environ 2 s pour cette seule lecture, quel que soit le volume.
  - Cette lecture est gardée 5 minutes dans `CacheService` (clé `donnees`, limite de 100 Ko ; au-delà, pas de cache). Une requête qui la trouve n'ouvre même pas le classeur.
  - Seules les requêtes qui tiennent le verrou remplissent le cache, et **toute écriture le vide**. En fin de requête, une écriture le reconstruit aussitôt en ne relisant que les onglets modifiés, pour que l'appel suivant n'ait pas à relire tout le classeur. Le cache n'est jamais prolongé plus de 5 minutes après la dernière lecture complète du classeur. Une lecture sans verrou (`discussion_lire`, `trace_lire`) ne peut donc pas y remettre des données d'avant une écriture.
  - Avant de modifier ou de supprimer des lignes (repérées par leur rang), l'onglet concerné est relu dans la feuille, pour ne jamais écrire sur la mauvaise ligne après une modification à la main.
  - Une modification faite **à la main dans le classeur** est vue au plus 5 minutes après.
  - `tic()` lit toujours le classeur directement.
  - Avec `mesure: true`, la réponse de l'API détaille le temps serveur : total, verrou, ouverture du classeur, lecture groupée (`ok`, `cache` ou cause de l'échec), lignes par onglet, écritures, état du cache, origine de la liste des adhérents.
  - Mesuré en production : environ 4,5 s par appel avant le cache, 1,3 à 1,7 s après, dont environ 1,3 s de délai propre à Google.
- **Droits** : à **chaque appel**, le jeton est vérifié, puis `actif` et `admin` sont relus dans `Adherents` (cache de 5 minutes). Un adhérent désactivé est donc bloqué dans les 5 minutes, sans attendre la purge.

| Action | Rôle | Effet |
|---|---|---|
| `connexion` | public | Normalise le numéro et le vérifie dans `Adherents`. Crée un jeton à partir de 2 × `Utilities.getUuid()` et ajoute une ligne à `Jetons` avec le hash SHA-256. Aucun délai artificiel : il occuperait inutilement une des ~30 exécutions simultanées. Le message « numéro inconnu » révèle qu'un numéro n'est pas adhérent ; c'est accepté, puisque les numéros sont déjà visibles dans la communauté WhatsApp. |
| `deconnexion` | adhérent | Supprime le jeton. |
| `calendrier` | adhérent | Renvoie les 14 jours (semaine courante et semaine suivante, du lundi au dimanche). Pour chaque jour : sorties, inscrits, nombre de messages par sortie, traces (métadonnées). S'y ajoutent les personnes du compte, `est_admin` et la version. |
| `personnes_enregistrer` | adhérent | Ajoute, renomme ou retire les personnes du compte. Retirer une personne supprime ses inscriptions **à venir**. |
| `inscription` | adhérent | `{sortie_id, personne_ids[], inscrit, depart_id}`. Refusée si la sortie est annulée ou si l'heure du rendez-vous est passée. Vérifie que chaque personne appartient au compte. `depart_id` (défaut `d1`, inconnu → `depart_inconnu`) vaut pour toutes les personnes envoyées ; une personne déjà inscrite et envoyée avec un `depart_id` change de départ. Le calendrier renvoie `departs` pour chaque sortie et `depart_id` pour chaque inscrit. |
| `sortie_creer` | adhérent | Crée une sortie `libre`. Le créateur (sa première personne, ou celle qu'il choisit) y est inscrit automatiquement. |
| `sortie_modifier` | créateur ou admin | Modifie n'importe quel champ. |
| `sortie_horaire` | adhérent, sortie `recurrente` uniquement | Change seulement l'heure, du départ `depart_id` (défaut `d1` : l'heure de la sortie ; sinon sa ligne de `autres_departs`). Renseigne modifie_par et ajoute un message automatique dans la discussion. |
| `sortie_annuler` | créateur ou admin | Passe le statut à `annulee` et ajoute un message automatique. **Si c'est un admin qui annule**, l'annulation est aussi notifiée par mail et WhatsApp (§7.3). |
| `discussion_lire` | adhérent | `{sortie_id, depuis, avec_inscrits}`. Renvoie les messages plus récents que `depuis`. Avec `avec_inscrits` : `{messages, inscrits}`, les inscrits de la sortie au même format que dans `calendrier` (sans numéro, `a_moi` vu par le demandeur). |
| `discussion_ecrire` / `discussion_supprimer` | adhérent ; suppression : auteur ou admin | Un message peut contenir une trace jointe. |
| `trace_ajouter` | créateur, admin ou **adhérent inscrit** (une de ses personnes) pour la sortie elle-même, sinon `reserve_inscrits` ; tout adhérent si la trace est jointe à un message | `{sortie_id, nom_fichier, contenu_base64, km, dplus}`. Le fichier ne doit pas dépasser **5 Mo**. Il est enregistré dans le dossier Drive du club, **non partagé**. |
| `trace_lire` | adhérent | Renvoie le contenu GPX. Les fichiers ne sont donc jamais publics sur Drive. |
| `trace_supprimer` | créateur de la sortie, auteur de la trace, ou admin | Le calendrier renvoie pour chaque trace `ajoute_par_nom` et `a_moi` (auteur). Désinscription qui laisse la sortie sans inscrit : `retirerTracesSansInscrit` supprime ses traces (`sortie_id`), fichiers Drive compris, et ajoute un message automatique ; la trace par défaut de la règle et les traces jointes aux messages restent. |
| `admin_lire` / `admin_enregistrer` | admin | Lecture et écriture de `Regles` + `RegleSorties`, `Fermetures`, `Parametres` et `Modeles`. Enregistrer une fermeture déclenche immédiatement l'annulation des sorties déjà générées sur la période (§7.3). |
| `rappel_envoyer_maintenant` | admin | `{ type: 'R'|'G', id }` : envoie tout de suite ce rappel (individuel ou groupé), même désactivé ou couvert, avec la clé `rappel-manuel:<type>:<id>:<horodatage>`. Renvoie `{ nb_sorties }`. |
| `admin_stats` | admin | Statistiques d'une année (`annee`, par défaut l'année en cours) : sorties proposées et annulées, total des participants (inscriptions), participants et sorties par mois, participants par jour de la semaine et demi-journée (matin : départ avant 13 h). Réunit `Bilan` et les sorties encore présentes ; seules les sorties déjà parties comptent, les annulées sont mises à part. Renvoie aussi `annees`, les années disponibles. |
| `remorque_lire` | adhérent (page ouverte, sinon `remorque_fermee`, comme toutes les actions `remorque_*`) | `{aujourdhui, est_gestionnaire, verifie, periodes, mes_demandes}` ; `periodes` : demandées, validées et bloquées (id, debut, fin, statut, motif, a_moi ; demandeur_nom et commentaire pour le demandeur et le gestionnaire vérifié). Gestionnaire vérifié : `a_valider` et `blocages` (à venir) en plus. Le calendrier renvoie `remorque: {active, attente}` (`attente` pour un gestionnaire seulement). |
| `remorque_demander` / `remorque_annuler` | adhérent ; annulation : le demandeur | `{debut, fin, commentaire}` → `dates_invalides`, `periode_prise` (chevauche une période demandée, validée ou bloquée). Mail aux gestionnaires. Annulation d'une demande en attente ou d'une réservation pas encore finie → `annulee`. |
| `remorque_valider` / `remorque_refuser` / `remorque_bloquer` / `remorque_debloquer` | gestionnaire (email dans `remorque_gestionnaires`) à l'identité vérifiée, sinon `interdit` ou `identite_non_verifiee` | Décision sur une demande `demandee` (mail au demandeur s'il a un email, `{id, motif}` pour un refus) ; blocage `{debut, fin, motif: club|indisponible, commentaire}` refusé (`periode_prise`) sur une réservation ou un blocage, il refuse les demandes en attente recouvertes ; déblocage → `annulee`. Les mails n'empêchent pas l'action : un échec est noté au journal. |
| `remorque_stats` | admin | `{annee}` : réservations validées, jours_pret, adherents (numéros encore connus), refusees, annulees (hors blocages levés), jours_bloques_club / _indisponible, jours_par_mois (une période à cheval sur deux années ne compte que ses jours de l'année), annees. |
| `admin_code_demander` / `admin_code_verifier` | admin ou gestionnaire de la remorque | Code à 6 chiffres par mail (15 min, 5 essais) ; il pose `admin_verifie` sur le jeton. L'utilisateur courant expose `admin_verifie` (admin) et `identite_verifiee` (tout compte ayant saisi le code). |
| `admin_geocoder` | admin | Cherche une commune via l'API de géocodage Open-Meteo et renvoie des candidats avec latitude et longitude. |

## 5. PWA (front)

### Fichiers
Tous dans `site/sorties/` (voir l'arborescence au §2.1) :
- `index.html`, `app.js`, `api.js`, `meteo.js`, `gpx.js`, `admin.js`, `style.css`
- `config.js` : contient l'URL de l'API (`urlApi`) et l'option `menuBas` (`true` partout depuis la v35 ; `false` : bandeau d’origine ; pour l’activer sur un appareil malgré `false` : `localStorage['sorties-vtt-menu-bas'] = '1'`)
- `js/ui/sortie.js` (fiche) : `renderSortie` dans l'ordre en-tête (`lignesDeparts` : icône d'horloge en SVG, `<b>heure</b> — lieu`), `#inscrits` (`renderInscrits`, colonnes `.inscrits-departs` à partir de deux départs), `#zone-inscription` (`renderInscription(sortie, personnes, { modifier })` : questions `.grande-case`, bouton `.gros-bouton` dont le texte vient de `libelleBoutonInscription({ n, deja, seul })` et suit les cases cochées ; une fois inscrit, bandeau `.inscrit-ok` et bouton `.bouton-discret`), `#discussion`, traces (`.trace` en grille : `.trace-infos` à gauche, `.trace-boutons` empilés à droite, `.carte-trace` sur toute la largeur), actions du créateur. Icônes du menu (vélo, remorque porte-VTT, engrenage) : SVG de `logique/icones.js` (vélo et engrenage d’après Tabler Icons, MIT) ; la remorque sert aussi au titre de la page Remorque et au bandeau.
- `js/logique/menu-bas.js` (`entreesMenuBas(cal)` : entrées selon `cal.remorque` et `cal.est_admin`, initiales du profil ; `entreeActive(hash)`) et `js/ui/profil.js` (`renderMenuBas`, `renderProfil`, `renderBlocAffichage`) : barre `<nav id="menu-bas">` ajoutée au `body` (classe `avec-menu-bas`), mise à jour à chaque changement d'écran ; route `#/profil`. Le profil réutilise `renderChoixAffichage` (`ui/affichage.js`) et `formPersonnes` / `brancherPersonnes` (`ui/formulaire.js`).
- `manifest.webmanifest`, `sw.js`, `js/maj-appli.js` (mises à jour de l'appli installée), `js/version.js` (numéro de version en pied de page)
- **Icônes** : `icones/icone-192.png` et `icone-512.png` (*purpose* `any` : onglet, bandeau, page de connexion, Android), `icone-maskable-192/512.png` (*purpose* `maskable` : le logo tient dans le cercle central qu'Android peut découper), `apple-touch-icon.png` (180 px, iPhone). Toutes viennent de deux images sources de 1024 px, `logo.png` et `logo-maskable.png`, réduites par `npm run icones` (`outils/generer-icones.ps1`, Windows).
- **Logo du club** : `docs/logo/corbas-vtt.svg`, vectorisé depuis l'image fournie (`outils/vectoriser-logo.py`, potrace, avec le Python d'Inkscape). `outils/composer-icone.py` en compose les deux sources carrées sur fond blanc (logo à 88 % du côté, ou diagonale à 80 % pour la version découpable) et les exporte avec Inkscape.

La page de confidentialité est commune au site : `site/confidentialite.html`.

### Mise en page
- Mise en page inspirée de la capture fournie : **thème sombre**, une carte par jour, des encadrés de sortie à l'intérieur, une couleur d'accent vive pour les boutons d'action.
- **Classique** (PC et téléphone) : carrousel des jours (`ongletsJours`) et jour sélectionné (`renderJour`), largeur limitée à 760 px sur PC. `renderGrille` (grille de 7 colonnes) n'est plus appelée.
- **Sur téléphone** : une colonne, avec défilement automatique jusqu'au jour courant.

**Mises en page et thèmes à l'essai** (spec fonctionnelle §4.3)
- `ui/affichage.js` : listes `DISPOSITIONS` (`classique`, `agenda`), `THEMES` (`nuit`, `clair`, `contraste`, `club`, `ardoise`) et `ESPACEMENTS` (`compact`, `aere`), lecture et écriture du choix dans `localStorage` sous la clé `sorties-vtt-affichage` (`{disposition, theme, espacement}`). Une valeur inconnue ou un stockage illisible retombe sur les valeurs par défaut `agenda`, `club` et `compact` ; l'ancien thème `foret` et l'ancienne mise en page `frise`, retirés, retombent donc sur `club` et `agenda`. La page part déjà en `data-theme="club"` (pas d'éclair d'un autre thème au chargement), et le manifeste a les couleurs du thème Club (`theme_color` #b3000c, `background_color` #efecea). Le bouton 🎨 de l'en-tête ouvre le panneau de choix (`renderSelecteurAffichage`).
- `ui/calendrier-variantes.js` : `renderAgenda(cal, meteoParDate, heures)`. Il réutilise les briques de `ui/calendrier.js` (encadré de sortie, météo, bande heure par heure). Chaque jour porte l'ancre `id="jour-AAAA-MM-JJ"`.
- **Liens courts** (`logique/liens.js`, partagé avec le serveur) : `codeCourt(id)` (FNV-1a 32 bits ramené à 6 caractères en base 36), `lienSortie(urlAppli, id)` → `…/#/s/<code>`, utilisé par les rappels et les messages de partage. La route `#/s/<code>` retrouve la sortie du calendrier (`idDuCodeCourt`, `destinationLienCourt`) et la remplace dans l'historique par `#/sortie/<id>`. Un test vérifie l'absence de collision sur un an de récurrences.
- **Message WhatsApp** (`courrierWhatsApp`) : `miseEnFormeWhatsApp` met la date des lignes « 🚵 date – titre » entre astérisques (gras WhatsApp), écrit « Voir la sortie et s'inscrire : » devant le lien des lignes « 👉 », retire le retrait, puis `sansEmojis`.
- Les routes `#/` et `#/jour/AAAA-MM-JJ` affichent la même présentation (`vueDuCalendrier` de `ui/navigation.js`) : en Agenda, la page défile jusqu'au jour visé ; en Classique (PC et téléphone), le jour visé (ou aujourd'hui) est affiché sous le carrousel.
- **Thèmes** : l'attribut `data-theme` sur `<html>` redéfinit les variables de couleur (`--bg`, `--card`, `--acc`, `--sur-acc`, `--fond-bleu`, `--ombre`…). Le thème Nuit correspond aux valeurs de `commun/theme.css`. Les fonds des badges, encarts et traces passent par ces variables ; seuls restent écrits en dur le blanc des pastilles d’initiales, le dégradé du thème Clair et le bandeau rouge du thème Club (texte et puces en blanc). La balise `theme-color` suit le thème choisi.
- **Espacement** : l'attribut `data-espacement` sur `<html>` (`compact` ou `aere`). Les règles `:root[data-espacement="aere"]` de `style.css` ne changent que la mise en forme, jamais le HTML produit : en Agenda, en-tête du jour en bandeau, sorties séparées par un filet, jours plus espacés ; au-delà de 1000 px, `.agenda` passe de 720 à 1200 px et chaque jour devient une grille à deux colonnes (date et météo sur 300 px, sorties à droite) ; en Classique, sections soulignées et encadrés plus grands.

### Rafraîchissement
- Le calendrier est rechargé à l'ouverture, au retour au premier plan (`visibilitychange`) et après chaque action. Tant qu'il est à l'écran (`#/` ou `#/jour/…`, toutes mises en page, page visible), il est aussi relu toutes les 30 s (`doitRelireCalendrier`, `INTERVALLE_CALENDRIER_MS` dans `ui/navigation.js`), sans indicateur d'attente. Il n'est redessiné que si ses jours ont changé (`calendrierAChange`), en gardant la position de défilement et les sections dépliées ; jamais pendant que le panneau 🎨 est ouvert.
- Une discussion ouverte est interrogée toutes les 30 s (`discussion_lire` avec `depuis` et `avec_inscrits`). L'interrogation s'arrête quand l'onglet est masqué. La liste des inscrits de la fiche suit ainsi les inscriptions faites depuis d'autres appareils : elle est remplacée dans sa zone (`#inscrits`) ; le formulaire d'inscription (`#zone-inscription`) ne l'est que si les inscriptions du compte ont changé, car pour un compte d'une seule personne son bouton inscrit ou désinscrit selon cette liste.

### Météo (`meteo.js`) **[décidé : commune du club]**
- **Appel direct** du navigateur vers `https://api.open-meteo.com/v1/forecast`. Le service est gratuit, sans clé, et autorise le CORS.
  - Paramètres : `latitude`, `longitude`, `timezone=Europe/Paris`, `forecast_days=14`. Les jours passés n'affichent pas de météo **[décidé]**.
  - Données horaires : `temperature_2m`, `precipitation_probability`, `precipitation`, `weather_code`, `wind_speed_10m` (km/h, unité par défaut d'Open-Meteo), `wind_direction_10m` (degrés, d'où vient le vent). Le cache local d'une heure est rangé sous la clé `meteo2:<lat>,<lon>`, pour ne pas relire une ancienne réponse sans direction du vent.
- **Synthèse du matin (8–12 h) et de l'après-midi (13–18 h)** :
  - température minimale et maximale ;
  - probabilité de pluie maximale ;
  - cumul de pluie, affiché en mm (aussi heure par heure). `mm()` (`ui/calendrier.js`) l'écrit à la française et l'entoure de `<strong class="pluie">` dès qu'il dépasse 0 ; `<strong>` plutôt que `<b>`, car les `<b>` de la météo heure par heure ont leur propre mise en forme ;
  - vent maximal en km/h, avec son orientation (secteur d'où il vient : N, NE… et flèche dans le sens où il souffle) prise à l'heure du vent le plus fort ; heure par heure aussi ;
  - vent maximal ;
  - `weather_code` le plus défavorable, traduit en pictogramme et en libellé français. Les codes WMO ne sont **pas** classés par gravité : le plus défavorable se choisit avec une table de gravité explicite (par exemple orage > neige forte > pluie forte > averses > pluie faible > bruine > brouillard > couvert > éclaircies > clair), pas avec le code numérique le plus élevé.
- **Jour courant** : un tableau heure par heure de 6 h à 21 h.
- **Mise en cache** dans `localStorage` pendant 1 h. Si l'appel échoue, l'appli affiche « Météo indisponible » et le reste de l'écran fonctionne normalement.
- **Conditions d'Open-Meteo** : l'usage non commercial est gratuit, ce qui convient à une association sans but lucratif. La mention de la source « Météo : Open-Meteo » est obligatoire et figure en pied de page.
- Les coordonnées de la commune viennent des `Parametres` renvoyés par l'action `calendrier`.

### Traces GPX (`gpx.js`)
- **Lecture du fichier** avec `DOMParser`, sans bibliothèque. Points `trkpt` et `rtept`.
- **Distance** : formule de Haversine.
- **Dénivelé positif** : somme des hausses d'altitude supérieures à un seuil de 2 m, pour lisser le bruit du GPS.
- Le kilométrage et le dénivelé sont **calculés côté navigateur au moment de l'envoi**, puis transmis au serveur.
- **Affichage de chaque trace** **[décidé]** : nom, **distance** et **dénivelé positif cumulé**, ainsi qu'une **petite carte fixe, sans interaction**.
  - La carte utilise Leaflet 1.9.4 (cdnjs) avec les tuiles OpenStreetMap standard et l'attribution obligatoire.
  - Les fonctions de déplacement, de zoom, de molette et de toucher sont désactivées. La carte est cadrée automatiquement sur la trace avec `fitBounds`.
  - Le tracé est affiché en polyligne, avec un point de départ et un point d'arrivée.
  - La carte n'est chargée que lorsque la sortie est dépliée, pour limiter les appels de tuiles.
  - La politique d'usage des tuiles OSM tolère ce volume (faible, sans préchargement massif).
- **Téléchargement** : un blob créé à partir de `trace_lire`, enregistré sous le nom de fichier d'origine.
- **Avertissement à l'envoi** : « Évitez les traces qui partent de votre domicile ».

### Stockage local et installation
- **Stockage** : le jeton et le numéro de téléphone sont gardés dans `localStorage`, ainsi que le dernier calendrier reçu (affiché aussitôt à l'ouverture), la météo de l'heure et le choix d'affichage.
- **Particularités iOS** :
  - une appli installée sur l'écran d'accueil a un stockage séparé de Safari, il faut donc se reconnecter une fois après l'installation ;
  - dans Safari sans installation, les données peuvent être purgées après 7 jours sans visite ;
  - le navigateur intégré de WhatsApp ou de Gmail ne permet pas l'installation, et on ne peut pas le détecter de façon fiable. Quand l'appli n'est pas installée, l'encart d'installation affiche donc toujours le conseil général : « Si le bouton n'apparaît pas, ouvrez ce lien dans Chrome ou Safari » ;
  - un lien externe n'ouvre **jamais** l'appli installée sur iOS. L'écran de connexion détecte le mode navigateur avec `matchMedia('(display-mode: standalone)')` et `navigator.standalone`. En mode navigateur et sans jeton, il affiche en tête le bandeau « Vous avez installé l'appli ? Ouvrez-la depuis votre écran d'accueil. Sinon, saisissez votre numéro ci-dessous. » **[décidé]**.
- **Android** : le `manifest` déclare `scope` et `start_url` sur `/sorties/` (§2.1), pour que Chrome ouvre les liens vers `/sorties/` dans l'appli installée (WebAPK). Les liens vers les autres pages du site s'ouvrent dans le navigateur. Le résultat dépend de l'appli d'où part le lien : le navigateur intégré de Gmail, par exemple, peut rester dans le navigateur.
- **Installation** :
  - Android : bouton déclenché par `beforeinstallprompt` ;
  - iOS : encart « Partager → Sur l'écran d'accueil » (Safari, Chrome, Edge ou Firefox depuis iOS 16.4).
- **Service worker** : l'interface est mise en cache (*stale-while-revalidate*). Les données passent toujours par le réseau. Hors ligne, l'appli affiche les dernières données en lecture seule.
  - **Version** : le cache s'appelle `sorties-vtt-v<n>` (`VERSION` dans `sw.js`), et `js/version.js` porte le même numéro, affiché en pied de page ; un test vérifie qu'ils concordent. Changer ce numéro change `sw.js`, ce qui déclenche l'installation de la nouvelle version ; à l'activation, les anciens caches sont supprimés, sauf `sorties-vtt-reglages` (nom de l'association, voir `nom_appli`).
  - **Toujours depuis le serveur** : GitHub Pages autorise le navigateur à garder chaque fichier 10 min (`Cache-Control: max-age=600`). L'installation précharge donc la liste `COQUILLE` avec `cache: 'reload'`, et la mise à jour en arrière-plan d'un fichier part avec `cache: 'no-cache'` (le serveur confirme la copie par son ETag). Le service worker est inscrit avec `updateViaCache: 'none'`, pour que `sw.js` lui-même ne soit jamais pris dans ce cache.
  - **Mises à jour de l'appli installée** (`js/maj-appli.js`, `surveillerMisesAJour`) : sur iPhone, rouvrir l'appli depuis l'écran d'accueil la réveille souvent sans recharger la page, et le navigateur ne cherche alors aucune nouvelle version. L'appli appelle donc `registration.update()` à chaque retour au premier plan (`visibilitychange`). Sur `controllerchange` (une nouvelle version a pris la main, grâce à `skipWaiting` et `clients.claim`), elle se recharge une fois, sauf à la toute première installation ; si un formulaire est à l'écran, le rechargement attend que l'appli passe en arrière-plan.
  - Le service worker n'est pas inscrit sur `localhost` (développement).
- **Robustesse** : les appels d'API sont réessayés automatiquement 2 à 3 fois, avec un délai croissant, en cas d'erreur de verrou ou de quota. Cela couvre notamment l'affluence du jeudi soir.

## 6. Règles métier

1. **Normalisation des numéros** : on retire tout ce qui n'est ni un chiffre ni `+`. Les formes `0X…`, `0033X…` et `+33X…` deviennent `+33X…`. Cette fonction est unique et utilisée partout.
2. **Fenêtre affichée** : du lundi de la semaine courante au dimanche de la semaine suivante.
3. **Génération des sorties récurrentes** :
   - Une sortie est générée pour chaque règle active et chaque date D de la fenêtre lorsque :
     - le jour de la semaine de D correspond à celui de la règle ;
     - D ≥ date_depart ;
     - le nombre de semaines entre date_depart et D est un multiple de frequence_semaines ;
     - D n'est couverte par aucune `Fermeture` concernant cette règle ;
     - la sortie n'existe pas encore.
   - Pour chaque ligne de `RegleSorties`, la sortie est créée avec l'id `R:<regle>:<D>:<ordre>`, en copiant le titre, l'heure, le point de rendez-vous et les autres champs. Une trace par défaut est rattachée par référence.
   - La génération tourne à chaque `tic()` et immédiatement après chaque `admin_enregistrer`. Elle ne crée jamais deux fois la même sortie et ne modifie jamais une sortie déjà existante.
4. **Clôture** : la sortie accepte les inscriptions jusqu'à `date + heure`. Après, elle reste consultable sans être modifiable.
5. **Annulation** : une sortie annulée n'est jamais supprimée avant la purge. Elle s'affiche barrée avec le motif.

## 7. Tâches automatiques

### 7.1 `tic()` toutes les heures
Elle est installée une seule fois par `installer()` avec `ScriptApp.newTrigger('tic').timeBased().everyHours(1).create()`.

À chaque passage :
1. génération des sorties récurrentes (§6.3) ;
2. annulations à notifier (§7.3) ;
3. rappel hebdomadaire s'il est dû (§7.2) ;
4. une fois par jour, vers 3 h : purge (§7.4).

```mermaid
flowchart TD
  T(["Déclencheur horaire : tic()"]) --> G["Générer les sorties récurrentes manquantes (§6.3)"]
  G --> AN{"Sorties annulées<br/>non notifiées ?"}
  AN -- oui --> N["Un mail groupé à la liste<br/>+ mail WhatsApp aux destinataires<br/>+ message dans chaque discussion (§7.3)"]
  AN -- non --> R
  N --> R{"Jour et heure du rappel atteints<br/>et rappel:date pas terminé ?"}
  R -- oui --> RS["Envoyer le rappel (§7.2)"]
  R -- non --> P
  RS --> P{"Vers 3 h et purge<br/>pas encore faite aujourd'hui ?"}
  P -- oui --> PU["Purge RGPD (§7.4)"]
  P -- non --> F(["Fin"])
  PU --> F
```

L'exécution se produit dans l'heure qui suit l'horaire prévu, sans précision à la minute.

### 7.2 Rappels par récurrence et rappels groupés **[décidé]**
Conception complète : `docs/superpowers/specs/2026-11-16-rappels-par-recurrence-design.md`. Code : `backend/noyau/rappels.js`.

À chaque `tic()` :
1. `migrerRappels` (une seule fois, marquée par `rappels_migres = oui` dans `Parametres`) transforme l'ancien rappel du jeudi en rappel groupé « Week-end » et complète les `rappel_*` des règles.
2. `rappelsDuTic` calcule les rappels programmés (`rappelsProgrammes` : groupes actifs, puis rappels individuels des récurrences non couvertes), garde ceux dus (jour réglé, heure atteinte) dont la clé `rappel:<R|G>:<id>:<date>` n'est pas terminée dans `Envois` et qui ont des sorties à annoncer (`sortiesAAnnoncer` : prochaine date de chaque récurrence dans les 7 jours, sans les annulées).
3. La météo est lue **une seule fois** par tic, et seulement si un rappel part (`meteoServeur` : Open-Meteo par `UrlFetchApp`, mêmes variables que l'appli). Indisponible : « Météo pas encore disponible ».
4. `envoyerRappelProgramme` compose le message (`composerMessage`) et envoie les seules étapes des canaux cochés :
   - mail à `adresse_liste` (un seul destinataire dans le quota Gmail de 100 par jour) ;
   - mail aux `destinataires_whatsapp` avec un bouton vers `https://wa.me/?text=<texte encodé>`.

Aucune requête d'adhérent ne lit ni ne calcule de rappel : les performances de l'appli ne changent pas.

Chaque étape est enregistrée individuellement dans `Envois`, ce qui permet de reprendre sans doublon. Après 3 échecs, une alerte est envoyée à `email_alertes`.

⚠️ **À l'installation**, il faut autoriser l'adresse Gmail du club à publier dans le Google Groupe, en tant que membre ou via « tout le monde peut publier », et vérifier que ses messages ne sont pas retenus en modération.

### 7.3 Notification d'annulation **[décidé]**
Une sortie est concernée lorsqu'elle est `annulee` par un admin ou par une fermeture, que sa date n'est pas passée et que `annulation_notifiee` est faux. Pour chacune :
- un mail `annulation_mail_*` vers `adresse_liste` ;
- un mail WhatsApp `annulation_whatsapp` aux destinataires ;
- un message automatique dans la discussion ;
- `annulation_notifiee` passe à vrai.

**Regroupement** : si plusieurs sorties sont annulées en même temps (par exemple une fermeture de vacances), **un seul mail** les liste toutes **[choix du rédacteur]**.

Une sortie libre supprimée par son créateur n'envoie ni mail ni message WhatsApp.

### 7.4 Purge (RGPD)
Les éléments suivants, plus anciens que `conservation_mois` (1 mois par défaut), sont supprimés. Avant suppression, chaque sortie laisse sa ligne dans `Bilan` :
- sorties, inscriptions, discussions ;
- traces, y compris le fichier sur Drive, mis à la corbeille ;
- lignes `Envois`.

Pour un numéro absent de `Adherents` ou marqué inactif :
- ses jetons et ses personnes sont supprimés ;
- dans `Inscriptions`, `Discussions`, `Traces` et `Sorties`, la colonne téléphone est **vidée** : l'historique garde les noms, mais plus le numéro.

Les jetons inutilisés depuis plus de 12 mois sont également supprimés.

Les réservations de la remorque terminées depuis plus de `conservation_mois` sont **anonymisées** (demandeur_nom, demandeur_tel, commentaire vidés) et gardées pour les statistiques.

## 8. Sécurité
- Le Sheet et le dossier Drive ne sont **jamais partagés publiquement**. Seul le script y accède.
- Les jetons sont hachés en SHA-256. Les droits sont vérifiés côté serveur pour chaque action. Le front masque les boutons mais ne protège rien.
- **Double vérification des administrateurs** **[décidé]** :
  - Après `connexion`, si le numéro est administrateur, le jeton est créé avec `admin_verifie = faux`.
  - L'action `admin_code_demander` envoie par `MailApp` un code à 6 chiffres à l'email de l'administrateur. Le code est valable 15 minutes et seul son hash est stocké.
  - L'action `admin_code_verifier` passe le jeton à `admin_verifie = vrai`. Après 5 essais faux, le code est invalidé.
  - Toutes les actions `admin_*`, ainsi que les modifications ou annulations par un administrateur de sorties qui ne sont pas les siennes, exigent `admin_verifie`.
  - Sans cette vérification, l'administrateur garde l'accès normal d'un adhérent.
  - Le code n'est demandé qu'une fois par appareil, puisque le jeton reste mémorisé.
  - Côté quota : quelques mails par mois seulement.

```mermaid
sequenceDiagram
  autonumber
  actor A as Adhérent
  participant P as PWA
  participant S as Apps Script
  participant D as Sheets (Adherents, Jetons)
  A->>P: saisit son numéro
  P->>S: connexion {telephone}
  S->>D: numéro normalisé actif ?
  alt inconnu ou inactif
    S-->>P: erreur « Contactez le secrétaire »
  else adhérent
    S->>D: ajoute Jetons (hash, admin_verifie = faux)
    S-->>P: jeton, est_admin
    P->>P: garde le jeton dans localStorage
  end
  opt est_admin et ouverture de l'administration
    P->>S: admin_code_demander
    S->>A: mail avec code à 6 chiffres (15 min)
    A->>P: saisit le code
    P->>S: admin_code_verifier {code}
    alt code bon (5 essais maximum)
      S->>D: admin_verifie = vrai
      S-->>P: accès admin
    else trop d'essais ou code expiré
      S-->>P: refus, redemander un code
    end
  end
```

- **Énumération des numéros** : le risque est accepté (voir l'action `connexion`). Il n'y a ni délai ni compteur global : l'un comme l'autre permettrait à une seule personne de bloquer tout le monde.
- **Texte des discussions** : il est échappé à l'affichage, sans HTML ni Markdown, pour éviter l'injection de code. La longueur est limitée à 1 000 caractères.
- **Traces GPX** : seuls les fichiers `.gpx` sont acceptés, avec une vérification que le contenu est bien un XML GPX valide et une taille maximale de 5 Mo.
- **Le compte Google du club doit avoir la double authentification activée.**

## 9. Quotas et limites à connaître (compte Gmail gratuit)
- **Mail** : 100 destinataires par jour. Il n'y a qu'un destinataire par envoi vers la liste, plus 2 ou 3 envois WhatsApp. Le quota n'est donc pas un problème.
- **Déclencheurs** : environ 90 minutes de temps d'exécution cumulé par jour. `tic()` doit donc rester rapide, avec un objectif inférieur à 20 s.
- **Exécutions simultanées** : environ 30. La file d'attente sur le verrou est absorbée par les nouvelles tentatives côté front.
- **Drive** : 15 Go, largement suffisants pour des fichiers GPX.

## 10. Code, tests, déploiement
- **Dépôt Git** `vttclub.github.io` : un dossier `site/` (tout le site statique, §2.1), un dossier `backend/` (Apps Script via **clasp**) et `docs/` (specs). La publication de `site/` se fait par l'action GitHub officielle de déploiement Pages (`.github/workflows/pages.yml`), déclenchée à chaque modification de `main`.
- **Tests sous Node** (`node:test`) de la logique pure, isolée de Google :
  - normalisation des numéros ;
  - génération des récurrences ;
  - synthèse météo ;
  - calcul de la distance et du dénivelé d'un GPX ;
  - remplissage des modèles ;
  - règles de droits.
- `initialiser()` crée les onglets, leurs en-têtes, les paramètres et textes par défaut, le dossier des traces et, hors installation de l'association, un fichier adhérents vide. Le dossier des traces (`dossierTraces()`) est créé dans le même dossier Drive que le classeur ; à chaque usage, s'il a été supprimé ou mis à la corbeille, un nouveau est créé au même endroit et `TRACES_ID` mis à jour. Les fichiers sont ensuite retrouvés par leur identifiant Drive (propriétés `CLASSEUR_ID`, `ADHERENTS_ID`, `TRACES_ID`) : les renommer ou les déplacer ne change rien.
- **Démonstration** (éditeur Apps Script, feuille `Porteur` remplie) : `chargerDonneesDemo()` repart comme une nouvelle installation, avec seulement de faux adhérents (`creerDonneesVierges`) ; `chargerDonneesDemoCompletes()` charge le jeu complet (`creerDonneesDemo` : 3 récurrences du week-end avec un seul créneau, rendez-vous « PDL », sorties, inscriptions, discussions, traces, historique des statistiques), qui sert aussi aux tests et au serveur de développement. Les deux remplacent toutes les données et la liste des adhérents, effacent les connexions et mettent les anciennes traces à la corbeille.
- **Installation de l'association** (`npm run installer`, `outils/installer.js`) : à partir de zéro, sur les comptes Google et GitHub du club, quand seul le fichier des adhérents existe. Le script connecte clasp au compte Google, demande le lien du fichier adhérents, crée le classeur « Sorties VTT » et son script, y envoie le code avec un fichier `Installation.js` (non versionné) qui donne l'identifiant du fichier adhérents (`INSTALLATION_ADHERENTS_ID`), puis attend qu'on exécute `initialiser` et `installer` dans l'éditeur. `initialiser` se branche alors sur le fichier adhérents (`brancherAdherents`, qui vérifie que la ligne 1 de sa première feuille contient les colonnes `nom`, `telephone`, `email`, `actif`, `admin`) au lieu de charger la démo. Le script déploie ensuite l'API, écrit son adresse dans `site/sorties/config.js` et bascule le dépôt vers celui de l'association (l'ancien reste sous le nom `perso`). Les fonctions pures (lecture des liens et des sorties de clasp, configuration de production) sont dans `outils/installation.js` et testées.
- **Mises à jour du serveur** : `npm run gas:publier` (`outils/publier-gas.js`) envoie le code et publie une nouvelle version du déploiement dont l'identifiant est noté dans `backend/gas/.deploiement.json` (non versionné) ; l'adresse de l'API ne change pas.
- **`INSTALL.md`** : guide pas à pas pour un bénévole. Il couvre l'installation de l'association (ci-dessus), le changement du logo, puis, pour une installation de démonstration :
  - la création du Sheet ;
  - le déploiement du script ;
  - `installer()` ;
  - `config.js` ;
  - la création du compte d'organisation GitHub, du dépôt et l'activation de Pages ;
  - l'ajout d'une nouvelle page au site (dossier, `index.html`, ligne dans `commun/entete.js`) ;
  - le droit de publication dans le Google Groupe ;
  - l'épinglage du lien dans WhatsApp ;
  - la désignation du premier administrateur.

## 11. Laissé à l'appréciation du développeur
- Le détail visuel : la charte inspirée de la capture et les pictogrammes météo.
- L'organisation interne des fichiers et le choix des outils de test.
- Les textes par défaut des modèles, en attendant les textes actuels du secrétaire.
