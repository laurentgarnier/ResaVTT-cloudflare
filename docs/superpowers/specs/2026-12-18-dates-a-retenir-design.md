# Dates à retenir — conception (validée le 18/12/2026)

## Intention
Annoncer aux adhérents les grands rendez-vous du club (vente du boudin, soirée, week-end club…) sous forme
d'annonces, et non dans le calendrier des sorties. Modèle visuel : l'affiche « Dates à retenir » du club,
avec la date en feuille d'agenda très visible.

## Ce que voient les adhérents (rendu A, maquette validée)
- Entrée « Dates » dans le menu du bas (et bouton « Dates » dans le bandeau quand le menu du bas est éteint),
  seulement si l'option est active.
- Évènements à venir, du plus proche au plus lointain. Un évènement disparaît le lendemain de sa date de fin.
- Chaque carte :
  - le **titre sur toute la largeur**, souligné d'un trait fin ;
  - dessous, à gauche, la **feuille d'agenda** : anneaux, bandeau rouge avec le nom du jour, gros numéro,
    mois et année (« Dimanche / 24 / janv. 2027 ») ; sur plusieurs jours : « Week-end » ou « Sam → lun »,
    « 15-17 », « mai 2027 » ;
  - au milieu, le badge « dans N jours » (« aujourd'hui », « demain », « dans N mois » au-delà de 60 jours)
    puis le **texte complet** (la carte grandit avec lui, retours à la ligne gardés) ;
  - à droite, quand il y en a une, une **vignette carrée de 72 px**, alignée en haut sous le titre (elle ne
    prend pas toute la hauteur). Un toucher l'ouvre en grand.
- Sans évènement : « Aucune date à retenir pour le moment. »

## Ce que voient les admins
- Onglet Admin « Dates » :
  - case « Afficher les dates à retenir (bouton Dates pour tous les adhérents) », paramètre `dates_active`
    (« oui » / « non », « non » par défaut), comme `remorque_active` ;
  - liste des évènements à venir avec « + Ajouter » ; les évènements passés repliés.
- Saisie : titre (obligatoire, 80 car.), date (obligatoire), date de fin (facultative, ≥ date),
  texte (facultatif, 2000 car.), image (facultative : choisir, changer, retirer). Enregistrer, Annuler, Supprimer.
- L'image est réduite dans le navigateur avant l'envoi (plus grand côté 1000 px, JPEG qualité 0,8), sans être
  coupée : la vignette la recadre au centre à l'affichage.

## Construction
- Table `Evenements` : id, titre, date, date_fin, texte, image_id, cree_par, modifie_le.
- Image : fichier du service `fichiers` (KV sur Cloudflare), contenu = data URL JPEG, 600 Ko maximum.
- Actions :
  - `evenements_lire` (tout adhérent connecté, option active) : évènements à venir avec leur image en data URL ;
  - `admin_evenements_lire`, `admin_evenement_enregistrer`, `admin_evenement_supprimer` (admin vérifié).
  - l'option passe par `admin_enregistrer` (paramètres), comme la remorque ;
  - le calendrier renvoie `dates: { active }` pour le menu et le bandeau.
- Approches écartées : afficher les évènements dans le calendrier (l'utilisateur veut une annonce, pas une vue
  calendaire) ; stocker l'image dans la table (taille des lignes D1).

## Contraintes
- Additif seulement : rien ne change pour le calendrier, les rappels, la démo GitHub ni l'essai.
- Livraison sur l'environnement de test uniquement, déploiement sur accord ; la prod ne bouge pas.
