/* Passerelle mails de la prod (appli autonome) : à installer sur le compte Gmail de l'appli, qui devient l'expéditeur.
 * Elle ne fait qu'envoyer les mails demandés par le Worker : pas de fichier des adhérents (ils sont dans la base),
 * pas de déclencheur (le tic est lancé par la tâche planifiée Cloudflare). Seul droit demandé : envoyer des mails.
 * Chaque demande est signée : enveloppe { h: horodatage, s: HMAC-SHA256 hexadécimal de « h.c », c: contenu JSON },
 * refusée si la signature est fausse ou date de plus de 5 minutes.
 *
 * Propriété du script (Paramètres du projet → Propriétés du script) :
 *   SECRET_PASSERELLE  même valeur que le secret du Worker de prod
 * Puis exécuter une fois « autoriser » depuis l'éditeur, et déployer en application Web.
 */

var VALIDITE_MS = 5 * 60 * 1000;

function propriete(cle) {
  return PropertiesService.getScriptProperties().getProperty(cle);
}

function repondre(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Passerelle mails : OK').setMimeType(ContentService.MimeType.TEXT);
}

function signature(secret, h, c) {
  return Utilities.computeHmacSha256Signature(h + '.' + c, secret, Utilities.Charset.UTF_8)
    .map(function (o) { var v = (o < 0 ? o + 256 : o).toString(16); return v.length < 2 ? '0' + v : v; })
    .join('');
}

// Comparaison à durée constante.
function egales(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function enveloppeValide(env) {
  var secret = propriete('SECRET_PASSERELLE');
  if (!secret || !env || typeof env.c !== 'string') return false;
  var h = Number(env.h);
  if (!isFinite(h) || Math.abs(Date.now() - h) > VALIDITE_MS) return false;
  return egales(signature(secret, h, env.c), String(env.s || ''));
}

function doPost(e) {
  var env;
  try { env = JSON.parse(e.postData.contents); } catch (err) { env = null; }
  if (!enveloppeValide(env)) return repondre({ ok: false, erreur: 'refuse', message: 'Signature absente ou invalide.' });
  var req = JSON.parse(env.c);
  if (req.action === 'mail_envoyer') {
    var options = { to: req.to, subject: req.subject, body: req.body, name: req.name || 'Sorties VTT' };
    if (req.html) options.htmlBody = req.html;
    MailApp.sendEmail(options);
    return repondre({ ok: true, data: null });
  }
  return repondre({ ok: false, erreur: 'action_inconnue', message: 'Action inconnue.' });
}

// À exécuter une fois depuis l'éditeur : accorde le droit d'envoyer des mails, puis lire le journal d'exécution.
function autoriser() {
  if (!propriete('SECRET_PASSERELLE')) {
    Logger.log('Il manque la propriété SECRET_PASSERELLE (Paramètres du projet → Propriétés du script).');
    return;
  }
  Logger.log('Autorisation accordée : ' + MailApp.getRemainingDailyQuota() + ' mails encore possibles aujourd’hui.');
}
