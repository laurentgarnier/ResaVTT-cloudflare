// Icônes dessinées au trait (SVG, couleur du texte), plus lisibles que les emojis pour la barre de menu.
// Vélo et engrenage d'après Tabler Icons (licence MIT) ; remorque porte-VTT dessinée pour l'appli.
const svg = (classe, contenu, taille = 26) => `<svg class="${classe}" width="${taille}" height="${taille}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${contenu}</svg>`;

export const ICONE_VELO = svg('icone-velo', '<circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M12 19v-4l-3-3 5-4 2 3h3"/><circle cx="17" cy="5" r="1"/>');

// Remorque à un essieu, un VTT posé dessus, timon et attelage à droite.
export const ICONE_REMORQUE = svg('icone-remorque', '<circle cx="5" cy="8.5" r="3"/><circle cx="15" cy="8.5" r="3"/><path d="M5 8.5l3.2-4.5h5.2l1.6 4.5M8.2 4l2 4.5 3.2-4.5M8.2 4V2.8M13.4 4l.6-1.3h1.4"/><path d="M1.5 13.5h17M1.5 13.5v-1.5M18.5 13.5v-1.5M18.5 13.5l3.5 2"/><circle cx="8" cy="18.5" r="2.6"/><path d="M8 13.5v2.4"/>');

export const ICONE_REGLAGES = svg('icone-reglages', '<path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37 1 .608 2.296.07 2.572-1.065z"/><circle cx="12" cy="12" r="3"/>');

// Même remorque en petit, pour les titres et le bandeau.
export const ICONE_REMORQUE_PETITE = svg('icone-remorque', ICONE_REMORQUE.slice(ICONE_REMORQUE.indexOf('>') + 1, -6), 22);

// Calendrier marqué d'un jour (d'après Tabler Icons « calendar-event », licence MIT) : dates à retenir.
export const ICONE_DATES = svg('icone-dates', '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/><rect x="8" y="15" width="2" height="2"/>');
// Trois personnes autour d'une table : réunions du CA.
export const ICONE_CA = svg('icone-ca', '<circle cx="12" cy="6" r="2.5"/><circle cx="5" cy="9" r="2"/><circle cx="19" cy="9" r="2"/><path d="M2 20v-3a3 3 0 0 1 3-3M22 20v-3a3 3 0 0 0-3-3M8 15v-2a4 4 0 0 1 8 0v2M3 20h18"/>');
export const ICONE_CA_PETITE = svg('icone-ca', ICONE_CA.slice(ICONE_CA.indexOf('>') + 1, -6), 20);
export const ICONE_DATES_PETITE = svg('icone-dates', ICONE_DATES.slice(ICONE_DATES.indexOf('>') + 1, -6), 20);
