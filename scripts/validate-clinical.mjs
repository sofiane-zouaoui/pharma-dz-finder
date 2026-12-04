// Valide public/data/clinical.json : source officielle obligatoire, critères stricts, aucun dosage joker.
import { readFileSync } from 'node:fs';
const store = JSON.parse(readFileSync(new URL('../public/data/clinical.json', import.meta.url), 'utf8'));
const errors = [];
const TEXT = ['type', 'indications', 'timing', 'meals', 'how', 'contraindications', 'precautions'];
for (const e of store.entries ?? []) {
  const w = `entrée ${e.id ?? '?'}`;
  if (!e.id) errors.push('entrée sans id');
  if (!['exact', 'compatible'].includes(e.level)) errors.push(`${w}: level doit être "exact" ou "compatible"`);
  const m = e.match ?? {};
  for (const k of ['dciSlugs', 'dosages', 'forms', 'routes', 'releases'])
    if (!Array.isArray(m[k]) || !m[k].length) errors.push(`${w}: match.${k} doit être une liste non vide`);
  if ((m.dosages ?? []).includes('*')) errors.push(`${w}: dosage générique « * » interdit`);
  const r = e.reference ?? {};
  for (const k of ['product', 'holder', 'country', 'documentDate']) if (!r[k]) errors.push(`${w}: reference.${k} manquant`);
  if (!e.sources?.length) errors.push(`${w}: aucune source`);
  for (const s of e.sources ?? []) if (!/^https:\/\//.test(s.url ?? '') || !s.retrievedOn || !s.label) errors.push(`${w}: source incomplète`);
  if (!e.preparedBy || !e.preparedOn) errors.push(`${w}: preparedBy/preparedOn manquants`);
  for (const lang of ['fr', 'ar']) {
    const t = e[lang];
    if (!t || !TEXT.some((k) => (Array.isArray(t[k]) ? t[k].length : t[k]))) errors.push(`${w}: bloc ${lang} vide`);
    for (const k of ['indications', 'timing', 'meals', 'how'])
      if (t?.[k] === '') errors.push(`${w}: ${lang}.${k} vide (omettre le champ plutôt que d'écrire du vide)`);
  }
  // AR et FR doivent couvrir les mêmes champs : pas de contenu dans une seule langue
  for (const k of TEXT) if (Boolean(e.fr?.[k]?.length) !== Boolean(e.ar?.[k]?.length)) errors.push(`${w}: champ « ${k} » présent dans une seule langue`);
}
if (errors.length) {
  console.error('clinical.json invalide :\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log(`[clinical] ${store.entries?.length ?? 0} entrée(s) — OK`);
