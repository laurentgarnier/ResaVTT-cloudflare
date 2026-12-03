// Envoi d'un mail préparé par le noyau, selon le réglage de l'administration (paramètre mail_fournisseur) :
//   - « google » (par défaut) : la passerelle Apps Script (MailApp) ;
//   - « brevo » : l'API d'envoi de Brevo, clé dans le secret BREVO_API_KEY, expéditeur = paramètre mail_expediteur.
// MAIL_ESSAI (variable de l'environnement de dev) : tout mail part à cette seule adresse, objet préfixé « [Essai] ».
export const URL_BREVO = 'https://api.brevo.com/v3/smtp/email';

export async function envoyerMail(env, m, fetchImpl) {
  let to = m.to;
  let subject = m.subject;
  if (env.MAIL_ESSAI) {
    to = env.MAIL_ESSAI;
    subject = `[Essai] ${subject}`;
  }
  if (m.fournisseur !== 'brevo') {
    await env.passerelle.mail({ to, subject, body: m.body, html: m.html, name: m.name });
    return;
  }
  if (!env.BREVO_API_KEY) throw new Error('Brevo : la clé BREVO_API_KEY n\'est pas posée sur le Worker.');
  if (!m.expediteur) throw new Error('Brevo : renseignez l\'adresse d\'expédition dans ⚙ Admin → Paramètres.');
  const corps = {
    sender: { name: m.name, email: m.expediteur },
    to: String(to).split(/[,;]/).map((e) => e.trim()).filter(Boolean).map((email) => ({ email })),
    subject,
    textContent: m.body,
  };
  if (m.html) corps.htmlContent = m.html;
  const rep = await fetchImpl(URL_BREVO, {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(corps),
  });
  if (!rep.ok) throw new Error(`Brevo a refusé l'envoi (code ${rep.status}).`);
}
