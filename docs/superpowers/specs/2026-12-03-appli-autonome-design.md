# Appli autonome sur Cloudflare — conception

*03/12/2026. Décisions de l'utilisateur : plus de GitHub Pages ni de Google Sheet ; adhérents gérés dans un onglet
Admin et stockés dans D1 ; gestionnaires de la remorque = statut « admin remorque » d'un adhérent ; mails au choix
Brevo ou Apps Script Google (réduit à l'envoi) ; ResaVTT-cloudflare = dépôt de développement, CorbasVTT/MobileApp =
dépôt de production, nouveau compte Cloudflare CorbasVTT = production. ResaVTT (version Google) n'est plus touché.*

## Environnements (même code, `worker/wrangler.toml` et `wrangler.jsonc`)
| | Essai (inchangé) | Dev | Prod |
|---|---|---|---|
| Compte | personnel | personnel | CorbasVTT (`3fe3ff23…9647`) |
| Worker API | `resavtt-essai` | `resavtt-dev` | `mobileapp-api` |
| Site | `resavtt-essai-site` (+ démo GitHub) | `resavtt-dev-site` | `mobileapp` → `mobileapp.corbasvtt.workers.dev` |
| Adhérents | passerelle (Google Sheet) | base (D1) | base (D1) |
| Tic | déclencheur Apps Script | à la main (`npm run cf:dev:tic`) | tâche planifiée Cloudflare |
| Mails | passerelle, mode essai | redirigés vers une adresse (`MAIL_ESSAI`) | Brevo ou Google, réglé dans l'admin |

L'essai reste tel quel tant que les bêta-testeurs utilisent la démo GitHub : on n'y déploie rien.
Le site reconnaît son environnement à son adresse (`site/sorties/config.js`).

## Adhérents en base
- Table `Adherents` : telephone (clé, format +33…), nom (pseudo affiché), email, actif, admin, admin_remorque.
- Variable du Worker `ADHERENTS = "base"` : le noyau lit la table au lieu de la passerelle (`ctx.adherents.enBase`).
- Actions (administrateur à l'identité vérifiée) : `adherents_lire`, `adherent_enregistrer` (création ou
  modification, `original` = ancien numéro), `adherent_supprimer`. Hors mode base : `adherents_externes`.
- Règles : numéro normalisé et unique, pseudo obligatoire, email au bon format s'il est donné. Un administrateur ne
  peut ni se supprimer, ni se désactiver, ni se retirer le statut admin ; il reste toujours au moins un
  administrateur actif.
- Numéro changé : reporté partout (jetons, personnes, inscriptions, messages, traces, sorties, remorque). Pseudo
  changé : la personne principale du compte est renommée.
- Suppression : comme le départ d'un adhérent à la purge (jetons et personnes effacés, numéro retiré de
  l'historique), puis la ligne disparaît.

## Remorque
`estGestionnaire` = statut admin remorque de l'adhérent connecté ; les mails de demande partent aux emails des
adhérents actifs ayant ce statut. Le paramètre `remorque_gestionnaires` disparaît.

## Mails
Paramètre `mail_fournisseur` (`google` par défaut, ou `brevo`) et `mail_expediteur` (adresse validée chez Brevo).
Brevo : API `https://api.brevo.com/v3/smtp/email`, clé dans le secret `BREVO_API_KEY` (posé par l'utilisateur).
Google : passerelle Apps Script existante (seule l'action `mail_envoyer` sert). `MAIL_ESSAI` (variable) redirige tous
les mails vers une adresse, objet préfixé « [Essai] ».

## Onglet « Adhérents » (dernier onglet de l'administration)
Recherche, tableau (pseudo, téléphone, email, actif, admin appli, admin remorque, ✎, ✕), « + Nouvel adhérent »,
formulaire de création/modification, confirmation avant suppression.

## Outils
`cf:dev:*` (données de démonstration avec adhérents, tic à la main), `cf:adherents:importer` (CSV exporté du Google
Sheet, jamais commité), `cf:prod:initialiser` (paramètres et textes du test, premier administrateur).
