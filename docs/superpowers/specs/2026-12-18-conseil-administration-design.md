# Conseil d'administration (CA) — conception (validée le 18/12/2026)

## Intention
Organiser les réunions du CA dans l'appli : les membres du CA voient les prochaines dates, reçoivent un rappel
individuel par mail, et un ou plusieurs responsables reçoivent un message prêt à publier sur le groupe WhatsApp du CA.
Les CA peuvent aussi être annoncés à tous dans « Dates à retenir ». Livraison sur dev uniquement.

## Ce qui est décidé
- **Statut** : case « Membre du CA » dans la fiche adhérent (colonne `membre_ca` de la table Adherents), colonne « CA »
  dans la liste. Un adhérent inactif n'est pas membre effectif.
- **Réunion** : date, heure, lieu (obligatoires), ordre du jour (facultatif, 3000 car.). Table `ReunionsCA`.
- **Onglet Admin « CA »** (après « Dates ») — maquette validée :
  - réunions à venir avec « + Ajouter », passées repliées ; saisie : date, heure, lieu, ordre du jour,
    Enregistrer / Annuler / Supprimer ;
  - Affichage : case « Afficher les CA dans les évènements club » (`ca_dans_dates`), liste des membres du CA,
    signalement de ceux sans adresse mail ;
  - Rappel mail : case (`ca_rappel_actif`), X jours avant (`ca_rappel_jours`, 0 à 30, défaut 3), à l'heure
    (`ca_rappel_heure`, défaut 18:00), objet et message modifiables (`ca_rappel_objet`, `ca_rappel_texte`) ;
  - Rappel WhatsApp (option) : case (`ca_whatsapp_actif`), **plusieurs responsables** cochés parmi les membres du CA
    (`ca_whatsapp_responsables`), message modifiable (`ca_whatsapp_texte`) ;
  - repères : `{date}` (« mardi 12 janvier »), `{heure}` (« 20:30 »), `{lieu}`, `{ordre_du_jour}`, `{lien}` (page CA) ;
  - « Enregistrer les réglages » et « Envoyer maintenant » (prochaine réunion, tout de suite).
- **Rappel** : **un mail individuel à chaque membre du CA** (son adresse de fiche, personne ne voit les autres).
  Chaque responsable WhatsApp reçoit en plus le mail « À poster sur WhatsApp » (bouton wa.me).
  - Dû quand aujourd'hui ≥ date − X jours (et, le jour même de l'échéance, à partir de l'heure réglée),
    tant que la réunion n'est pas passée. Une réunion saisie trop tard part au passage suivant de la tâche horaire.
  - Une seule fois par réunion, date et heure : changer la date ou l'heure relance le rappel.
  - Une ligne Envois par membre (`ca:<id>:<date>:<heure>:<téléphone>`) : étape mail = rappel, étape whatsapp = message
    WhatsApp (« sans objet » si le membre n'est pas responsable). Visible dans Admin → Messages → Derniers envois.
- **Menu « CA »** : pour les membres du CA seulement, page comme « Dates à retenir » avec les seuls CA (titre
  « Conseil d'administration », heure et lieu, ordre du jour). Masqué pour tous quand `ca_dans_dates` est coché **et**
  la page Dates est ouverte (sinon les membres ne verraient plus les CA nulle part).
- **Dans « Dates à retenir »** (option cochée) : chaque CA à venir devient une carte « Conseil d'administration » avec
  heure et lieu ; l'ordre du jour n'y figure **que pour les membres du CA** (demande du 18/12/2026).

## Approches écartées
- Mail unique à la liste du club : refusé (rappel individuel voulu).
- Un seul responsable WhatsApp : remplacé par plusieurs.
- Texte fixe sans réglage : l'utilisateur a choisi le modèle modifiable (B).

## Contraintes
- Additif ; GAS/essai et prod non touchés (déploiement dev seulement, sur accord).
- Noms globaux uniques (le noyau est fusionné en un seul script Apps Script).
