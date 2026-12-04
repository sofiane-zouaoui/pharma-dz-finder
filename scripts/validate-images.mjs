// Valide public/data/images.json et l'existence des fichiers locaux.
import { readFileSync, existsSync } from 'node:fs';
const root = new URL('../public/', import.meta.url);
const store = JSON.parse(readFileSync(new URL('data/images.json', root), 'utf8'));
const errors = [];
for (const e of store.entries ?? []) {
  const w = `image ${e.medId ?? '?'}`;
  if (!e.medId) errors.push('entrée sans medId');
  if (!/^(images\/|https:\/\/)/.test(e.src ?? '')) errors.push(`${w}: src doit commencer par images/ ou https://`);
  if (e.src?.startsWith('images/') && !existsSync(new URL(e.src, root))) errors.push(`${w}: fichier ${e.src} introuvable`);
  for (const k of ['brand', 'dosage', 'form']) if (!e.verifiedFor?.[k]) errors.push(`${w}: verifiedFor.${k} manquant`);
  if (!e.source?.url || !e.source?.label) errors.push(`${w}: source manquante`);
  if (!e.verifiedBy || !e.verifiedOn) errors.push(`${w}: verifiedBy/verifiedOn manquants`);
}
if (errors.length) {
  console.error('images.json invalide :\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log(`[images] ${store.entries?.length ?? 0} photo(s) vérifiée(s) — OK`);
