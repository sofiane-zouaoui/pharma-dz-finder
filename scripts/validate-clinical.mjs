// Valide public/data/clinical-db.json contre public/data/clinical-record.schema.json (validateur minimal, sans dépendance)
// + règles de fiabilité : source https obligatoire, aucun contenu pour needs_review/unavailable/rejected, FR et AR symétriques.
import { readFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), 'utf8'));
const db = read('clinical-db.json');
const schema = read('clinical-record.schema.json');
const errors = [];
const typeOk = (v, t) => (t === 'array' ? Array.isArray(v) : t === 'object' ? v && typeof v === 'object' && !Array.isArray(v) : typeof v === t);

function check(v, sch, path) {
  if (sch.$ref) return check(v, sch.$ref.split('/').reduce((o, k) => (k === '#' ? schema : o[k]), schema), path);
  if (sch.enum && !sch.enum.includes(v)) errors.push(`${path}: valeur « ${v} » hors enum`);
  if (sch.type && !typeOk(v, sch.type)) return errors.push(`${path}: type ${sch.type} attendu`);
  if (sch.type === 'object') {
    for (const k of sch.required ?? []) if (v[k] === undefined) errors.push(`${path}.${k}: obligatoire`);
    for (const [k, s2] of Object.entries(sch.properties ?? {})) if (v[k] !== undefined) check(v[k], s2, `${path}.${k}`);
  }
  if (sch.type === 'array' && sch.items) v.forEach((x, i) => check(x, sch.items, `${path}[${i}]`));
}
const ids = new Set();
for (const r of db.records ?? []) {
  const w = `fiche ${r.id ?? '?'}`;
  check(r, schema, w);
  if (ids.has(r.id)) errors.push(`${w}: id en double`);
  ids.add(r.id);
  if (!/^https:\/\//.test(r.provenance?.source_url ?? '')) errors.push(`${w}: provenance.source_url https obligatoire`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.provenance?.checked_at ?? '')) errors.push(`${w}: provenance.checked_at AAAA-MM-JJ`);
  if (!r.match?.dci?.length || !r.match?.strength) errors.push(`${w}: dci et strength obligatoires`);
  const fields = ['type', 'uses', 'how_to_take', 'timing', 'with_food', 'contraindications', 'precautions', 'side_effects'];
  const has = (l, k) => (Array.isArray(l?.[k]) ? l[k].length > 0 : !!l?.[k]);
  for (const k of fields) if (has(r.content?.fr, k) !== has(r.content?.ar, k)) errors.push(`${w}: champ « ${k} » présent dans une seule langue`);
  const any = fields.some((k) => has(r.content?.fr, k));
  if (['needs_review', 'unavailable', 'rejected'].includes(r.status) && any) errors.push(`${w}: contenu clinique interdit pour le statut ${r.status}`);
  if (['verified', 'partially_verified'].includes(r.status) && !any) errors.push(`${w}: statut ${r.status} sans contenu`);
  if (r.status === 'verified' && !/notice|RCP/i.test(r.provenance?.document_type ?? '')) errors.push(`${w}: « verified » exige une notice/RCP du produit exact`);
  if (r.match?.strength === '*') errors.push(`${w}: dosage joker interdit`);
}
if (errors.length) {
  console.error('clinical-db.json invalide :\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log(`[clinical] ${db.records.length} fiche(s) conformes au schéma — OK`);
