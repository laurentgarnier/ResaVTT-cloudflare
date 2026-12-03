// Tic de l'environnement de dev, à la main (le compte personnel n'a plus de tâche planifiée libre) :
// récurrences, rappels, annulations, purge, comme le ferait la tâche planifiée de la prod.
//   SECRET_PASSERELLE=… node outils/cf-tic.js      (npm run cf:dev:tic)
// Le secret est celui posé sur le Worker de dev (npx wrangler secret put SECRET_PASSERELLE -c worker/wrangler.toml --env dev).
import { fileURLToPath } from 'node:url';
import { signer } from '../worker/crypto.js';
import { API_DEV } from '../site/sorties/config.js';

export async function requeteTic(secret, maintenant = new Date()) {
  const c = JSON.stringify({ action: 'tic' });
  const h = maintenant.getTime();
  const s = await signer(secret, h, c);
  return { url: new URL('tic', API_DEV).href, options: { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ h, s, c }) } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const secret = process.env.SECRET_PASSERELLE;
  if (!secret) { console.error('Renseignez SECRET_PASSERELLE (le secret du Worker de dev).'); process.exit(1); }
  const { url, options } = await requeteTic(secret);
  const r = await fetch(url, options);
  console.log(`Tic de dev : ${r.status} ${await r.text()}`);
  if (!r.ok) process.exit(1);
}
