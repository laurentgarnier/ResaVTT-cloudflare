// Point d'entrée du Worker : même API que le serveur Apps Script (POST JSON en texte brut, sans préflight CORS).
//   GET  /      → « API Sorties VTT : OK »
//   POST /      → action de l'appli (traiter du noyau)
//   POST /tic   → récurrences, rappels, annulations, purge ; appelé toutes les heures par la passerelle Apps Script,
//                 signé avec le secret partagé (pas de Cron Trigger Cloudflare).
// Toutes les requêtes POST passent par un Durable Object unique (VerrouSorties) qui les traite une par une, comme le
// verrou du script sur Google : le noyau lit puis écrit (essais d'un code, sorties récurrentes, inscriptions…), deux
// requêtes ne doivent pas s'entrelacer. Il garde aussi en mémoire la liste des adhérents.
import { traiter } from '../backend/noyau/actions.js';
import { ticNoyau } from '../backend/noyau/automate.js';
import { executer } from './contexte.js';
import { adherentsPourRequete } from './adherents.js';
import { creerPasserelle } from './passerelle-client.js';
import { verifier, signer } from './crypto.js';
import { ONGLETS_REQUETE } from './depot-d1.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

// Tables lues d'emblée selon l'action ; une table oubliée est chargée à la demande (contexte.js), jamais ignorée.
const ONGLETS_BILAN = [...ONGLETS_REQUETE, 'Bilan'];
const TABLES_PAR_ACTION = {
  discussion_lire: ['Jetons', 'Discussions', 'Inscriptions'],
  trace_lire: ['Jetons', 'Traces'],
  admin_stats: ONGLETS_BILAN,
  page_vue: ['Jetons', 'Adherents', 'Parametres', 'FreqDuJour'],
  admin_frequentation: ['Jetons', 'Adherents', 'Parametres', 'FreqDuJour', 'FreqHistorique'],
};

const json = (objet, status = 200) => new Response(JSON.stringify(objet), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });

// Environnement d'exécution : celui de Cloudflare, complété de la passerelle (sauf si un test la fournit).
function environnement(env) {
  if (env.passerelle) return env;
  return { ...env, passerelle: creerPasserelle({ url: env.URL_PASSERELLE, secret: env.SECRET_PASSERELLE, maintenant: env.maintenant }) };
}

async function api(request, env, memoire) {
  const debut = Date.now();
  let requete;
  try {
    requete = JSON.parse(await request.text());
    if (!requete || typeof requete !== 'object') throw new Error();
  } catch (e) {
    return json({ ok: false, erreur: 'requete_invalide', message: 'Requête invalide.' });
  }
  // Mode base (appli autonome) : les adhérents sont dans D1 ; sinon, la liste vient de la passerelle (fichier Google).
  const enBase = env.ADHERENTS === 'base';
  let adherents = [];
  try {
    if (!enBase) adherents = await adherentsPourRequete(env, requete, { memoire });
  } catch (e) {
    if (e.code) return json({ ok: false, erreur: e.code, message: e.message });
    throw e;
  }
  const onglets = TABLES_PAR_ACTION[requete.action] || ONGLETS_REQUETE;
  const reponse = await executer(env, (ctx) => traiter(requete, ctx), { onglets, adherents, adherentsEnBase: enBase });
  if (requete.mesure) reponse.mesure = { total_ms: Date.now() - debut, serveur: 'cloudflare' };
  return json(reponse);
}

async function tic(request, env, memoire) {
  let enveloppe = null;
  try { enveloppe = JSON.parse(await request.text()); } catch (e) { enveloppe = null; }
  const maintenant = (env.maintenant ? env.maintenant() : new Date()).getTime();
  const valide = enveloppe && env.SECRET_PASSERELLE
    && await verifier(env.SECRET_PASSERELLE, enveloppe.h, String(enveloppe.c), enveloppe.s, maintenant);
  if (!valide) return json({ ok: false, erreur: 'refuse', message: 'Signature absente ou invalide.' }, 401);
  // Comme sur Google, la purge s'appuie sur la liste fraîche des adhérents (cache seulement si la passerelle échoue).
  const enBase = env.ADHERENTS === 'base';
  const adherents = enBase ? [] : await adherentsPourRequete(env, { action: 'tic' }, { forcer: true, memoire });
  await executer(env, (ctx) => ticNoyau(ctx), { onglets: ONGLETS_BILAN, adherents, adherentsEnBase: enBase });
  return json({ ok: true });
}

async function traiterPost(request, env, memoire) {
  try {
    return new URL(request.url).pathname === '/tic' ? await tic(request, env, memoire) : await api(request, env, memoire);
  } catch (e) {
    return json({ ok: false, erreur: 'erreur_interne', message: 'Erreur technique, réessayez.' }, 500);
  }
}

// Durable Object : une seule instance (idFromName('principal')), une requête à la fois, dans l'ordre d'arrivée.
export class VerrouSorties {
  constructor(etat, env) {
    this.env = environnement(env);
    this.memoire = {};
    this.file = Promise.resolve();
  }

  fetch(request) {
    const tour = this.file.then(() => traiterPost(request, this.env, this.memoire));
    this.file = tour.catch(() => {});
    return tour;
  }
}

const memoiresSansVerrou = new WeakMap(); // sans Durable Object (tests) : mémoire par environnement

// Tâche planifiée Cloudflare (prod : [triggers] de l'environnement) : le tic passe par le même chemin que celui de la
// passerelle, une requête POST /tic signée avec le secret, traitée par le Durable Object comme les autres.
async function ticPlanifie(envCloudflare) {
  if (!envCloudflare.SECRET_PASSERELLE) return;
  const c = JSON.stringify({ action: 'tic' });
  const h = (envCloudflare.maintenant ? envCloudflare.maintenant() : new Date()).getTime();
  const s = await signer(envCloudflare.SECRET_PASSERELLE, h, c);
  await travailleur.fetch(new Request('https://tache-planifiee/tic', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ h, s, c }) }), envCloudflare);
}

const travailleur = {
  scheduled(evenement, envCloudflare, execution) {
    execution.waitUntil(ticPlanifie(envCloudflare));
  },
  async fetch(request, envCloudflare) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method === 'GET') return new Response('API Sorties VTT : OK', { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...CORS } });
    if (request.method !== 'POST') return json({ ok: false, erreur: 'methode', message: 'Méthode non prise en charge.' }, 405);
    if (envCloudflare.VERROU) return envCloudflare.VERROU.get(envCloudflare.VERROU.idFromName('principal')).fetch(request);
    if (!memoiresSansVerrou.has(envCloudflare)) memoiresSansVerrou.set(envCloudflare, {});
    return traiterPost(request, environnement(envCloudflare), memoiresSansVerrou.get(envCloudflare));
  },
};

export default travailleur;
