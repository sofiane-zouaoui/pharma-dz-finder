// Construit public/data/bdpm-candidates.json : pour chaque présentation algérienne, les RCP BDPM plausibles (palier + écarts).
//   npx tsx scripts/build-bdpm-candidates.ts                       -> télécharge CIS_bdpm.txt et CIS_COMPO_bdpm.txt (BDPM officielle)
//   npx tsx scripts/build-bdpm-candidates.ts --dir <dossier>       -> lit des fichiers déjà téléchargés
// Imprime des statistiques de contrôle (à relire dans le journal) et échoue si l'analyse paraît incorrecte.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIndex } from '../src/lib/data';
import { candidateKey, findCandidates, indexProducts, parseBdpm } from '../src/lib/bdpm';
import type { RawMed } from '../src/lib/types';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://base-donnees-publique.medicaments.gouv.fr/download/file';
const dirIdx = process.argv.indexOf('--dir');
const dir = dirIdx > -1 ? process.argv[dirIdx + 1] : null;

async function load(name: string): Promise<string> {
  if (dir) return new TextDecoder('latin1').decode(readFileSync(join(dir, name)));
  const res = await fetch(`${BASE}/${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length < 100_000 || buf[0] === 0x3c) throw new Error(`${name}: réponse vide ou HTML (${buf.length} octets)`);
  return new TextDecoder('latin1').decode(buf); // fichiers BDPM : ISO-8859-1, séparateur tabulation
}

const [cisText, compoText] = await Promise.all([load('CIS_bdpm.txt'), load('CIS_COMPO_bdpm.txt')]);
const products = parseBdpm(cisText, compoText);
const withActives = products.filter((p) => p.actives.length > 0).length;
const withAmount = products.filter((p) => p.actives.length > 0 && p.actives.every((a) => a.amount)).length;
console.log(`[bdpm] produits=${products.length} avec principes actifs=${withActives} (${((100 * withActives) / products.length).toFixed(1)} %) dosages lisibles=${withAmount}`);
if (!dir && (products.length < 10_000 || withActives / products.length < 0.8)) {
  throw new Error('Analyse BDPM suspecte (colonnes décalées ?) : abandon, fichier non écrit.');
}

const idx = indexProducts(products);
const meds = buildIndex(JSON.parse(readFileSync(join(root, 'public/data/meds.json'), 'utf8')) as RawMed[]).meds;
const byKey: Record<string, Array<[string, string, string, string, string, string[]]>> = {};
const seen = new Set<string>();
const stats = { keys: 0, strict: 0, close: 0, partial: 0, none: 0 };
for (const m of meds) {
  const key = candidateKey(m);
  if (seen.has(key)) continue;
  seen.add(key);
  stats.keys++;
  const { candidates } = findCandidates(m, idx);
  if (!candidates.length) {
    stats.none++;
    continue;
  }
  const best = candidates[0].stage;
  stats[best]++;
  byKey[key] = candidates.slice(0, 3).map((c) => [c.cis, c.name, c.form, c.holder, c.stage[0], c.differences]);
}
console.log(`[bdpm] présentations algériennes distinctes=${stats.keys} → palier strict=${stats.strict} proche=${stats.close} partiel=${stats.partial} aucune référence=${stats.none}`);
writeFileSync(
  join(root, 'public/data/bdpm-candidates.json'),
  JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), source: BASE, bdpmProducts: products.length, stats, byKey }),
);
console.log('[bdpm] public/data/bdpm-candidates.json écrit');
