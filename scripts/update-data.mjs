// Importe la Nomenclature Nationale (source unique) et génère public/data/{meds,meta}.json.
//
//   node scripts/update-data.mjs                 -> télécharge depuis l'API publique
//   node scripts/update-data.mjs --from <dir>    -> lit un dossier local contenant meta.json + medications.json
//                                                  (ex. clone de AllaouaYoucef/dz-pharma-nomenclature : docs/v1)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://allaouayoucef.github.io/dz-pharma-nomenclature/v1';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'data');
const fromIdx = process.argv.indexOf('--from');
const fromDir = fromIdx > -1 ? process.argv[fromIdx + 1] : null;

async function load(name) {
  if (fromDir) return JSON.parse(readFileSync(join(fromDir, name), 'utf8'));
  const res = await fetch(`${BASE}/${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

const [meta, all] = await Promise.all([load('meta.json'), load('medications.json')]);
if (!Array.isArray(all) || all.length < 1000) throw new Error('Jeu de données inattendu : abandon.');
if (meta.counts?.medications && meta.counts.medications !== all.length) {
  throw new Error(`Incohérence : meta=${meta.counts.medications} / fichier=${all.length}`);
}

const clean = (v) => (typeof v === 'string' ? v.trim() : v);
const meds = all.map((m) => {
  const o = {
    i: m.id,
    b: clean(m.brandName),
    d: clean(m.dci),
    k: m.dciSlug,
    g: clean(m.dosage) || undefined,
    f: clean(m.form) || undefined,
    c: clean(m.packaging) || undefined,
    l: m.list || undefined,
    lab: clean(m.laboratory) || undefined,
    co: clean(m.country) || undefined,
    t: m.type?.code || undefined,
    o: m.origin?.code || undefined,
    r: m.retailUse ? 1 : 0,
    h: m.hospitalUse ? 1 : 0,
    ob: clean(m.observation) || undefined,
    rn: m.registrationNumber || undefined,
    rd: m.registrationDateFinal || undefined,
  };
  return o;
});

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'meds.json'), JSON.stringify(meds));
writeFileSync(
  join(outDir, 'meta.json'),
  JSON.stringify(
    {
      source: 'Nomenclature Nationale des Produits Pharmaceutiques à usage de la médecine humaine (Algérie)',
      sourceUrl: 'https://allaouayoucef.github.io/dz-pharma-nomenclature/',
      edition: meta.edition,
      editionDate: meta.editionDate,
      editionStatement: meta.editionStatement,
      sourceChecksumSha256: meta.sourceChecksumSha256,
      publisher: meta.publisher,
      counts: meta.counts,
      importedAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);
console.log(`[data] ${meds.length} médicaments importés — ${meta.editionStatement}`);
