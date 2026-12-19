# Fréquentation de l'appli — conception (validée le 19/12/2026)

## Intention
Savoir combien de personnes utilisent l'appli, à quelles heures, et quelles pages elles consultent, en séparant
l'usage des adhérents de celui des pages soumises à autorisation (CA, Admin). Livraison sur dev uniquement.

## Règles décidées avec l'utilisateur
- **Visite** = une personne active pendant une heure donnée (tranches d'une heure, 0 h à 23 h, heure locale).
- **Visite adhérent** : au moins une page ouverte à tous dans l'heure. **Visite accès réservés** : seulement des pages
  CA ou Admin dans l'heure. Une visite mixte compte comme adhérent.
- **Personnes** : comptées une fois par compteur sur la période, quel que soit l'appareil (numéro de téléphone).
- **Pages** : toutes comptées pareil (CA et Admin compris) : vues et personnes différentes.
- Écran : bloc « Fréquentation » en tête d'Admin → Statistiques, période 7 jours / 30 jours / 12 mois / dates au choix,
  deux compteurs (Adhérents, Accès réservés), graphique 24 tranches en deux couleurs, tableau des pages en deux groupes.

## Pages suivies
sorties (calendrier et jour), sortie (fiche), proposer (créer ou modifier une sortie), dates, remorque, profil
(profil et personnes) ; réservées : ca, admin. Liste et libellés dans `site/sorties/js/logique/frequentation.js`.

## Données (mon choix, pour ne pas ralentir l'appli)
- Chaque requête charge toutes les tables ordinaires : les deux tables de fréquentation en sont exclues
  (comme Journal et Bilan) et ne sont chargées que par `page_vue`, `admin_frequentation` et la purge.
- Une ligne par personne et par jour : `jour, personne, heures, heures_adherent, pages`
  (heures « 07,19 », pages « sorties:5,admin:2 »).
  - `FreqDuJour` : la journée en cours (quelques dizaines de lignes), lue à chaque vue de page ;
  - `FreqHistorique` : les jours passés, où `page_vue` déplace les lignes d'un jour terminé (ajout sans lecture).
- `personne` = empreinte (16 caractères) du numéro mélangé à une clé propre au club (`frequentation_sel`, créée au
  premier usage) : le numéro n'est pas stocké. Pseudonymisation, pas anonymat : c'est dit dans « Données personnelles ».
- Conservation : 13 mois (les sorties ne sont gardées qu'un mois, `conservation_mois`), pour permettre la vue sur 12 mois ; purge quotidienne.

## Appel de l'appli
À chaque changement de page, l'appli envoie `page_vue { page }` en silence (pas d'indicateur d'attente, erreurs
ignorées, pas de calendrier en retour). La même page n'est pas recomptée si elle est réaffichée dans les 10 secondes.

## Approches écartées
- Cloudflare Web Analytics : compte des visites, pas des personnes, et voit mal les pages de l'appli.
- Déduire les pages des appels serveur : sous-compte (l'appli garde le calendrier en mémoire).
- Empreinte changeant chaque jour : empêcherait de compter une personne une seule fois sur une période.
