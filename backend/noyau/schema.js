// Onglets du Google Sheet de l'appli et leurs en-têtes (spec technique §3).
// Le fichier « Adhérents » est séparé : colonnes nom, telephone, email, actif, admin.

export const ONGLETS = {
  Jetons: ['jeton_hash', 'telephone', 'appareil', 'admin_verifie', 'code_hash', 'code_expire', 'code_essais', 'cree_le', 'derniere_utilisation'],
  Personnes: ['id', 'telephone', 'nom_affiche', 'actif'],
  Sorties: ['id', 'date', 'heure', 'titre', 'point_rdv', 'lieu', 'km', 'dplus', 'description', 'type', 'regle_id', 'ordre', 'trace_regle_id',
    'createur_tel', 'createur_nom', 'statut', 'motif_annulation', 'a_notifier', 'annulation_notifiee', 'modifie_par', 'modifie_le', 'traces_masquees', 'cree_le',
    'autres_departs', 'titre_modifie'],
  Inscriptions: ['sortie_id', 'personne_id', 'nom_affiche', 'telephone', 'horodatage', 'depart_id'],
  Discussions: ['id', 'sortie_id', 'auteur_nom', 'telephone', 'texte', 'trace_id', 'horodatage', 'supprime', 'systeme'],
  Traces: ['id', 'sortie_id', 'regle_id', 'nom_fichier', 'drive_id', 'km', 'dplus', 'ajoute_par_tel', 'ajoute_par_nom', 'horodatage'],
  Regles: ['id', 'nom', 'jour', 'heure', 'point_rdv', 'frequence_semaines', 'date_depart', 'active',
    'rappel_actif', 'rappel_jour', 'rappel_heure', 'rappel_mail', 'rappel_whatsapp', 'rappel_objet', 'rappel_texte', 'autres_departs', 'responsables'],
  RegleSorties: ['regle_id', 'ordre', 'titre', 'lieu', 'km', 'dplus', 'description', 'trace_id'],
  Fermetures: ['id', 'debut', 'fin', 'regle_id', 'motif', 'cree_par'],
  Parametres: ['cle', 'valeur'],
  Modeles: ['cle', 'valeur'],
  Envois: ['cle', 'etape_mail', 'etape_whatsapp', 'tentatives', 'derniere_erreur', 'horodatage'],
  Journal: ['horodatage', 'type', 'detail'],
  Rappels: ['id', 'nom', 'regle_ids', 'jour', 'heure', 'mail', 'whatsapp', 'actif', 'objet', 'texte', 'responsables'],
  Bilan: ['sortie_id', 'date', 'heure', 'statut', 'participants'],
  Adherents: ['telephone', 'nom', 'prenom', 'nom_famille', 'email', 'actif', 'admin', 'admin_remorque', 'membre_ca'], // Cloudflare autonome : la liste des adhérents
  Remorque: ['id', 'debut', 'fin', 'statut', 'motif', 'commentaire', 'demandeur_tel', 'demandeur_nom', 'traite_par', 'traite_le', 'cree_le'],
  // Fréquentation : une ligne par personne (empreinte) et par jour ; la journée en cours, puis l'historique.
  FreqDuJour: ['jour', 'personne', 'heures', 'heures_adherent', 'pages'],
  FreqHistorique: ['jour', 'personne', 'heures', 'heures_adherent', 'pages'],
  ReunionsCA: ['id', 'date', 'heure', 'lieu', 'ordre_du_jour', 'modifie_le'], // réunions du conseil d'administration
  Evenements: ['id', 'titre', 'date', 'date_fin', 'texte', 'image_id', 'cree_par', 'modifie_le'], // dates à retenir (annonces)
};

export const ENTETES_ADHERENTS = ['nom', 'telephone', 'email', 'actif', 'admin'];

export const PARAMETRES_DEFAUT = {
  nom_appli: 'Sorties VTT', // nom de l'association : onglet du navigateur, bandeau, appli installée
  commune_nom: 'Fontainebleau',
  commune_lat: '48.4047',
  commune_lon: '2.7016',
  point_rdv_defaut: 'PDL',
  rappel_jour: '3',
  rappel_heure: '18:00', // rappel_jour / rappel_heure : ancien rappel du jeudi, lus seulement par la mise en service
  adresse_liste: '',
  whatsapp_numero: '',
  email_alertes: '',
  conservation_mois: '1',
  url_appli: '',
  contact_rgpd: '',
  remorque_active: 'non', // « oui » : bouton Remorque dans le bandeau
  dates_active: 'non', // « oui » : page « Dates à retenir » (menu du bas et bandeau)
  ca_dans_dates: 'non', // « oui » : les CA apparaissent dans « Dates à retenir » (le menu CA disparaît si la page est ouverte)
  ca_rappel_actif: 'non', // rappel par mail, individuel, aux membres du CA
  ca_rappel_jours: '3',
  ca_rappel_heure: '18:00',
  ca_rappel_objet: 'Prochain CA : {{date}}',
  ca_rappel_texte: "Bonjour,\n\nLe prochain conseil d'administration aura lieu {{date}} à {{heure}}, {{lieu}}.\n\nOrdre du jour :\n{{ordre_du_jour}}\n\n{{lien}}",
  ca_whatsapp_actif: 'non', // message à publier sur le groupe WhatsApp du CA, envoyé par mail aux responsables
  ca_whatsapp_responsables: '', // téléphones des responsables, séparés par des virgules
  ca_whatsapp_texte: "📅 Prochain CA {{date}} à {{heure}}, {{lieu}}. L'ordre du jour est dans vos mails.",
  mail_fournisseur: 'google', // envoi des mails : « google » (passerelle Apps Script) ou « brevo »
  mail_expediteur: '', // adresse d'expédition validée chez Brevo
};

// Les booléens peuvent revenir de Sheets en booléen ou en texte.
export function estVrai(v) {
  return v === true || v === 'TRUE' || v === 'true' || v === 'VRAI';
}

export function lireCleValeur(lignes) {
  const o = {};
  for (const l of lignes) if (l.cle) o[l.cle] = l.valeur == null ? '' : String(l.valeur);
  return o;
}

export function erreurMetier(code, message, extra) {
  const e = new Error(message);
  e.code = code;
  e.extra = extra || {};
  return e;
}
