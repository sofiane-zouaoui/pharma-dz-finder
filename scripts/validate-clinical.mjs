// Valide public/data/clinical.json : aucune entrée sans source, sans critères de correspondance stricts ni vérificateur.
import { readFileSync } from 'node:fs';
const store = JSON.parse(readFileSync(new URL('../public/data/clinical.json', import.meta.url), 'utf8'));
const errors = [];
for (const e of store.entries ?? []) {
  const where = `entrée ${e.id ?? '?'}`;
  if (!e.id) errors.push('entrée sans id');
  const m = e.match ?? {};
  for (const k of ['dciSlug']) if (!m[k]) errors.push(`${where}: match.${k} manquant`);
  for (const k of ['dosages', 'families', 'routes', 'releases'])
    if (!Array.isArray(m[k]) || !m[k].length) errors.push(`${where}: match.${k} doit être une liste non vide`);
  if ((m.dosages ?? []).includes('*')) errors.push(`${where}: dosage générique « * » interdit`);
  if (!e.sources?.length) errors.push(`${where}: aucune source`);
  for (const s of e.sources ?? []) if (!/^https?:\/\//.test(s.url ?? '') || !s.retrievedOn) errors.push(`${where}: source incomplète`);
  if (!e.verifiedBy || !e.verifiedOn) errors.push(`${where}: verifiedBy/verifiedOn manquants`);
  if (!(e.indicationsAr || e.timingAr || e.mealsAr || e.howAr || e.precautionsAr?.length || e.typeFr))
    errors.push(`${where}: aucun contenu`);
}
if (errors.length) {
  console.error('clinical.json invalide :\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log(`[clinical] ${store.entries?.length ?? 0} entrée(s) vérifiée(s) — OK`);
