# Mise en production « mobileapp » (appli autonome)

*03/12/2026, mis à jour le 19/12/2026 (prod en version 57). Schéma de déploiement : `README.md`. Un seul code (ce dépôt, ResaVTT-cloudflare = dépôt de développement), trois environnements :*

| | Essai (bêta-testeurs) | Dev | Prod |
|---|---|---|---|
| Adresse de l'appli | `resavtt-essai-site.lologar69.workers.dev/sorties/` et la démo GitHub | `resavtt-dev-site.lologar69.workers.dev/sorties/` | `mobileapp.corbasvtt.workers.dev/sorties/` |
| Compte Cloudflare | personnel | personnel | CorbasVTT (`3fe3ff23…`) |
| API (Worker) | `resavtt-essai` | `resavtt-dev` | `mobileapp-api` |
| Base D1 / KV | `resavtt-essai` | `resavtt-dev` | `mobileapp` / `mobileapp-traces` |
| Adhérents | fichier Google (passerelle) | **dans la base** (faux adhérents) | **dans la base**, gérés dans ⚙ Admin → Adhérents |
| Mails | passerelle, mode essai | Google ou Brevo, tous redirigés vers `MAIL_ESSAI` | Google ou Brevo, aux vrais destinataires |
| Tic horaire | déclencheur Apps Script | à la main : `npm run cf:dev:tic` | tâches planifiées Cloudflare (`5 * * * *` et `10 * * * *`) |
| Publier | `cf:deployer`, `cf:site` | `cf:deployer:dev`, `cf:site:dev` | `cf:deployer:prod`, `cf:site:prod`, puis `prod:sauvegarder` |

L'appli choisit son API selon l'adresse où elle est ouverte (`site/sorties/config.js`). L'essai reste tel quel tant que
les bêta-testeurs jouent : rien de ce qui suit ne le touche. Le code de prod est sauvegardé sur
`github.com/CorbasVTT/MobileApp` ; il n'y a plus de publication GitHub Pages ni de fichier Google en prod.

Légende : 👤 = à faire par toi ; 🤖 = fait par Claude, toujours après ton accord.

## 1. Dev (compte personnel)
1. 🤖 Créer la base D1 `resavtt-dev` et l'espace KV de dev, reporter leurs identifiants dans `worker/wrangler.toml`
   (valeurs `A_CREER_…` de `[env.dev]`).
2. 🤖 Générer un secret et le poser : `npx wrangler secret put SECRET_PASSERELLE -c worker/wrangler.toml --env dev`
   (copie gardée dans `.wrangler/secret-dev.txt`, ignoré par git).
3. 👤 Poser l'adresse qui reçoit tous les mails du dev :
   `npx wrangler secret put MAIL_ESSAI -c worker/wrangler.toml --env dev`.
4. 🤖 `npm run cf:deployer:dev`, `npm run cf:site:dev`, puis données de démonstration avec toi comme administrateur :
   `PORTEUR_NOM=… PORTEUR_TEL=… PORTEUR_EMAIL=… npm run cf:dev:demo`.
5. 👤 Jouer sur `resavtt-dev-site.lologar69.workers.dev/sorties/` (onglet ⚙ Admin → Adhérents compris). Tic à la main :
   `SECRET_PASSERELLE=… npm run cf:dev:tic`.

## 2. Mails : Brevo (conseillé) ou Google
- **Brevo** (gratuit jusqu'à 300 mails par jour) :
  1. 👤 Créer un compte Brevo avec l'adresse du club ; Expéditeurs → ajouter et valider l'adresse d'expédition.
  2. 👤 SMTP & API → Clés API → créer une clé, puis la poser toi-même (je ne la vois pas) :
     `npx wrangler secret put BREVO_API_KEY -c worker/wrangler.toml --env prod` (et `--env dev` pour essayer en dev).
- **Google** (choix retenu, la liste `corbasvtt@googlegroups.com` n'accepte que ses membres) : la passerelle
  « mails seuls » (`passerelle-mails/`) installée sur le compte Gmail de l'appli, membre de la liste (publication oui,
  réception non). Les mails partent exactement de cette adresse ; seul droit demandé : envoyer des mails.
  1. 👤 Connecté avec le compte Gmail de l'appli : script.google.com → Nouveau projet « Corbas VTT – mails ». Coller
     `passerelle-mails/Passerelle.js` dans `Code.gs` ; ⚙ Paramètres du projet → cocher « Afficher le fichier manifeste »
     et remplacer `appsscript.json` par celui de `passerelle-mails/`.
  2. 👤 ⚙ Paramètres du projet → Propriétés du script : `SECRET_PASSERELLE` = contenu de `.wrangler/secret-prod.txt`.
  3. 👤 Choisir la fonction `autoriser` → Exécuter → accepter ; le journal affiche le nombre de mails possibles.
  4. 👤 Déployer → Nouveau déploiement → Application Web (exécuter en tant que : moi ; accès : tout le monde) → me donner
     l'adresse `…/exec`.
  5. 🤖 La reporter dans `URL_PASSERELLE` de `[env.prod.vars]` ; initialiser la prod avec `MAIL_FOURNISSEUR=google`.

Le choix se change ensuite à tout moment dans ⚙ Admin → Paramètres → Envoi des mails.

## 3. Ressources de prod (compte CorbasVTT)
1. 🤖 Créer la base D1 `mobileapp` et l'espace KV `mobileapp-traces` dans le compte du club, reporter les identifiants
   dans `[env.prod]` de `worker/wrangler.toml` (l'Account ID y est déjà, ainsi que dans `wrangler.jsonc`).
2. 🤖 Générer un **nouveau** secret (différent de l'essai et du dev) et le poser :
   `npx wrangler secret put SECRET_PASSERELLE -c worker/wrangler.toml --env prod` (copie dans
   `.wrangler/secret-prod.txt`, ignoré par git). Il signe le tic planifié.

## 4. Déploiement, premier administrateur, adhérents
1. 🤖 `npm run cf:deployer:prod`.
2. 🤖 Initialiser la base : paramètres et textes de l'essai (adresses vidées, adresse de l'appli = prod, remorque fermée),
   envoi des mails, et toi comme premier administrateur (seul adhérent). Refusé si la prod contient déjà des sorties,
   des comptes ou des adhérents ; demande de taper « PROD ».
   `ADMIN_NOM=… ADMIN_TEL=… ADMIN_EMAIL=… MAIL_EXPEDITEUR=… npm run cf:prod:initialiser`
   (avec Google : `MAIL_FOURNISSEUR=google` à la place de `MAIL_EXPEDITEUR`).
3. 👤 Exporter l'onglet des adhérents du fichier Google en CSV (Fichier → Télécharger → CSV), **hors du dépôt**
   (par exemple dans Téléchargements). Colonnes reconnues : téléphone, nom (ou pseudo), email, actif, admin,
   admin remorque ; statuts « oui ». Il faut au moins un administrateur actif.
4. 🤖 `npm run cf:adherents:importer -- C:\chemin\adherents.csv --env prod` : résumé, puis « oui » pour remplacer
   toute la liste. Le CSV n'est jamais copié dans le dépôt (`*.csv` est ignoré par git).
5. 🤖 `npm run cf:site:prod`, puis vérifications : `GET https://mobileapp-api.corbasvtt.workers.dev/` → OK ; le site
   s'ouvre sur `mobileapp.corbasvtt.workers.dev/sorties/` sans indice de démo ; le tic de l'heure suivante apparaît dans
   Cloudflare (Workers → mobileapp-api → Logs).

## 5. Réglages et ouverture
1. 👤 Te connecter à la prod avec ton numéro, saisir le code reçu par mail.
2. 👤 ⚙ Admin → Adhérents : vérifier la liste, cocher les « Admin remorque ». Paramètres : liste de diffusion,
   destinataires WhatsApp, email des alertes ; Remorque : ouverture. Récurrences et rappels.
3. 👤 Envoyer le lien `https://mobileapp.corbasvtt.workers.dev/sorties/` aux adhérents.

## 6. Sauvegarde du code de prod
- Fait le 06/12/2026 : un seul commit propre, auteur neutre « Corbas VTT » (aucune adresse personnelle), sans
  l'historique du dépôt de dev ni `.github/workflows` (le jeton du compte CorbasVTT n'a pas le droit « workflow »).
- Ensuite, à chaque mise en prod, une fois le travail commité : `npm run prod:sauvegarder`. Ajoute un commit
  « Mise en prod — version N » à la branche locale `prod` et l'envoie sur `main` de CorbasVTT/MobileApp (remote `prod`,
  compte CorbasVTT dans le gestionnaire d'identifiants de Git). Rien n'est envoyé si le code n'a pas changé.
- Jamais de CSV, de secret ni de fichier `.wrangler/` : ils sont ignorés par git.

## Ensuite
- Une évolution : la tester en dev (`cf:deployer:dev`, `cf:site:dev`), puis la publier en prod (`cf:deployer:prod`,
  `cf:site:prod`) et la sauvegarder sur CorbasVTT/MobileApp (`prod:sauvegarder`). Le schéma de la base suit tout seul (tables et colonnes
  ajoutées au premier appel).
- Un domaine du club (par exemple `sorties.corbasvtt.fr`) pourra s'ajouter plus tard ; il est déjà reconnu comme prod.
