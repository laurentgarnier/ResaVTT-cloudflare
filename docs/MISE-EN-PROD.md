# Mise en production « corbasvtt »

*28/11/2026. Deux environnements, un seul code (ce dépôt) :*

| | Test (inchangé) | Prod |
|---|---|---|
| Adresse de l'appli | `resavtt-essai-site.lologar69.workers.dev/sorties/` et `laurentgarnier.github.io/ResaVTT/sorties/` | `sorties.corbasvtt.workers.dev/sorties/` |
| Compte Cloudflare | personnel (`lologar69`) | du club (`corbasvtt`) |
| API (Worker) | `resavtt-essai` | `sorties-api` |
| Données | D1 `resavtt-essai` : faux adhérents, on peut jouer, `npm run cf:repartir` | D1 `sorties-prod` : vraies données |
| Adhérents | copie du fichier (passerelle de test) | **vrai** fichier des adhérents (passerelle de prod) |
| Mails | mode essai : tout au porteur, « [Essai] » | aux vrais destinataires (`MODE_ESSAI = non`) |
| Tic horaire | déclencheur Apps Script de la passerelle | tâche planifiée Cloudflare (`5 * * * *`) |
| Publier | `npm run cf:deployer`, `npm run cf:site` | `npm run cf:deployer:prod`, `npm run cf:site:prod` |

L'appli choisit son API selon l'adresse où elle est ouverte (`site/sorties/config.js`) : un site « corbasvtt » parle à
la prod, tout autre à la base de test. La démo GitHub (dépôt ResaVTT) reste sur le test.

`cf:demo`, `cf:vierge` et `cf:repartir` ne visent **que** la base de test.

## Étapes

Légende : 👤 = à faire par toi (tes comptes) ; 🤖 = fait par Claude une fois l'étape précédente faite.

### 1. Compte Cloudflare du club
1. 👤 Créer un compte Cloudflare gratuit avec l'adresse du club (dash.cloudflare.com → Sign up).
2. 👤 Workers & Pages → choisir le sous-domaine **`corbasvtt`** (→ `*.corbasvtt.workers.dev`). S'il est pris, me
   donner celui choisi : il faudra changer `config.js`, `cf-prod.js` et cette note.
3. 👤 Manage Account → Members → inviter **ton** adresse Cloudflare personnelle comme *Super Administrator*, puis
   accepter l'invitation. Wrangler, déjà connecté avec ton compte, pourra alors agir sur les deux comptes.
4. 👤 Me donner l'**Account ID** du compte du club (tableau de bord, colonne de droite) : ce n'est pas un secret.

### 2. Ressources Cloudflare de prod
1. 🤖 Créer la base D1 `sorties-prod` et l'espace KV `sorties-prod-traces` dans le compte du club, reporter les
   identifiants et l'Account ID dans `worker/wrangler.toml` et `wrangler.jsonc` (valeurs `A_REMPLIR_…`).
2. 🤖 Générer un **nouveau** secret de passerelle (différent du test), le poser sur le Worker de prod
   (`wrangler secret put SECRET_PASSERELLE --env prod`) et le garder dans `.wrangler/secret-passerelle-prod.txt`
   (ignoré par git).

### 3. Passerelle de prod (compte Google du club)
1. 👤 Partager le **vrai** fichier des adhérents avec le compte Google du club (lecture suffit), s'il n'en est pas
   propriétaire.
2. 👤 Connecté avec le compte du club : script.google.com → Nouveau projet, nommé « Sorties VTT – passerelle prod ».
   Coller le contenu de `passerelle/Passerelle.js` dans `Code.gs` ; dans ⚙ Paramètres du projet, cocher « Afficher le
   fichier manifeste », puis remplacer `appsscript.json` par celui du dossier `passerelle/`.
3. 👤 ⚙ Paramètres du projet → Propriétés du script :
   - `SECRET_PASSERELLE` : la valeur de `.wrangler/secret-passerelle-prod.txt` (je te dirai où la trouver) ;
   - `ADHERENTS_ID` : identifiant du **vrai** fichier (dans son adresse, entre `/d/` et `/edit`) ;
   - `URL_WORKER` : `https://sorties-api.corbasvtt.workers.dev` ;
   - `PORTEUR_EMAIL` : ton adresse (sert seulement si le mode essai est remis) ;
   - `MODE_ESSAI` : `non`.
4. 👤 Choisir la fonction **`autoriser`** → Exécuter → accepter les autorisations. Le journal doit afficher le
   nombre d'adhérents lus. **Ne pas exécuter `installer`** : en prod, le tic est lancé par Cloudflare.
5. 👤 Déployer → Nouveau déploiement → Application Web (exécuter en tant que : moi ; accès : tout le monde) →
   me donner l'adresse `…/exec`.

### 4. Déploiement et données
1. 🤖 Reporter l'adresse `/exec` dans `URL_PASSERELLE` (`[env.prod.vars]`), puis `npm run cf:deployer:prod`.
2. 🤖 `npm run cf:prod:initialiser` : base de prod avec les paramètres et les textes du test (adresses vidées,
   adresse de l'appli = prod, remorque fermée) ; refusé si la prod contient déjà des sorties ou des comptes.
3. 🤖 `npm run cf:site:prod`, puis vérifications : `GET https://sorties-api.corbasvtt.workers.dev/` → OK ; le site
   s'ouvre sur `sorties.corbasvtt.workers.dev/sorties/` sans indice de démo ; le tic de l'heure suivante apparaît dans
   Cloudflare (Workers → sorties-api → Logs / Cron events).

### 5. Réglages et ouverture
1. 👤 Se connecter à la prod avec ton numéro (tu dois être administrateur dans le vrai fichier), saisir le code reçu
   par mail.
2. 👤 ⚙ Admin → Paramètres : liste de diffusion, destinataires WhatsApp, email des alertes, gestionnaires et
   ouverture de la remorque. Récurrences et rappels.
3. 👤 Envoyer le lien `https://sorties.corbasvtt.workers.dev/sorties/` aux adhérents.

## Ensuite
- Une évolution : la tester sur le test (`cf:deployer`, `cf:site`), puis la publier en prod (`cf:deployer:prod`,
  `cf:site:prod`). Le schéma de la base suit tout seul (tables et colonnes ajoutées au premier appel).
- Un domaine du club (par exemple `sorties.corbasvtt.fr`) pourra s'ajouter plus tard sur le site de prod ; il est
  déjà reconnu comme prod par `config.js`.
