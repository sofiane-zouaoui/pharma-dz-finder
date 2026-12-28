// Dépose un document déjà récupéré (par un opérateur ou un agent) dans le cache HTTP du moteur, sous l'URL officielle.
//   npx tsx scripts/cache-doc.ts <url> <fichier-texte>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHttp } from '../enrichment/src/http';
const [url, file] = process.argv.slice(2);
const dir = 'enrichment/cache';
mkdirSync(dir, { recursive: true });
const http = createHttp({ cacheDir: dir, offline: true });
writeFileSync(http.cachePath(url), JSON.stringify({ url, status: 200, fetchedAt: new Date().toISOString(), body: readFileSync(file, 'utf8') }));
console.log('document mis en cache :', url);
