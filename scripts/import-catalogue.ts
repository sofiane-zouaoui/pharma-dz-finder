// Importe le catalogue algérien fourni (data-source/catalogue.dz.json) vers le format compact du site (public/data/meds.json).
//  - AUCUNE ligne n'est supprimée : les quasi-doublons sont « fusionnés en douceur » (champ dup) et restent dans les données ;
//  - les lignes de l'ancienne nomenclature absentes du catalogue sont conservées (src "n") ;
//  - provenance conservée par ligne (src) et dans public/data/meta.json.
//   npx tsx scripts/import-catalogue.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { norm } from '../src/lib/normalize';
import { canonDosage, primaryDose } from '../src/lib/dosage';
import { classifyForm } from '../src/lib/forms';
import { baseKey } from '../src/lib/substance';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = JSON.parse(readFileSync(join(root, 'data-source/catalogue.dz.json'), 'utf8'));
const legacy = JSON.parse(readFileSync(join(root, 'data-source/nomenclature-legacy.meds.json'), 'utf8')) as any[];
const rows = src.medicaments as Record<string, string>[];

const cl = (s?: string) => (s ?? '').replace(/\s+/g, ' ').trim();
const rnKey = (s?: string) => cl(s).replace(/\s+/g, '').toUpperCase();
const RN = 'N°ENREGISTREMENT';
const LAB = "LABORATOIRES DETENTEUR DE LA DECISION D'ENREGISTREMENT";
const CO = "PAYS DU LABORATOIRE DETENTEUR DE LA DECISION D'ENREGISTREMENT";

const listLabel = (s: string) => {
  const u = cl(s).toUpperCase();
  return u === 'LISTE I' || u === 'LISTE II' || u === 'STUPEFIANT' ? u : u;
};

// index de l'ancienne nomenclature pour reprendre date d'enregistrement / circuits si le catalogue est muet
const legacyByKey = new Map<string, any>();
for (const o of legacy) legacyByKey.set(`${rnKey(o.rn)}|${norm(o.b)}`, o);
const usedLegacy = new Set<string>();

const out: any[] = [];
for (const r of rows) {
  const o: any = { i: r.id, b: cl(r['NOM DE MARQUE']), d: cl(r['DENOMINATION COMMUNE INTERNATIONALE']), src: 'c' };
  const g = cl(r.DOSAGE), f = cl(r.FORME), c = cl(r.CONDITIONNEMENT), l = listLabel(r.LISTE), lab = cl(r[LAB]), co = cl(r[CO]);
  if (g) o.g = g;
  if (f) o.f = f;
  if (c) o.c = c;
  if (l) o.l = l;
  if (lab) o.lab = lab;
  if (co) o.co = co;
  if (cl(r.TYPE)) o.t = cl(r.TYPE).toUpperCase();
  if (cl(r.STATUT)) o.o = cl(r.STATUT).toUpperCase();
  if (cl(r.OBS)) o.ob = cl(r.OBS);
  if (cl(r[RN])) o.rn = cl(r[RN]);
  // circuits : P1 = hôpital, P2 = officine (variantes de saisie tolérées) ; vide = inconnu (jamais « non officine »)
  const p1 = cl(r.P1).toUpperCase(), p2 = cl(r.P2).toUpperCase();
  if (/HOP/.test(p1)) o.h = 1;
  if (/[O0]FF/.test(p2)) o.r = 1;
  const lg = legacyByKey.get(`${rnKey(o.rn)}|${norm(o.b)}`);
  if (lg) {
    usedLegacy.add(lg.i);
    if (lg.i !== o.i) o.li = lg.i;
    if (lg.rd) o.rd = lg.rd;
    if (o.r === undefined && lg.r === 1) o.r = 1;
    if (o.h === undefined && lg.h === 1) o.h = 1;
    if (!o.t && lg.t) o.t = lg.t;
    if (!o.o && lg.o) o.o = lg.o;
  }
  out.push(o);
}
let migrated = 0;
for (const o of legacy) {
  if (usedLegacy.has(o.i)) continue;
  out.push({ ...o, src: 'n' }); // conservé tel quel : absent du catalogue fourni
  migrated++;
}

// ── fusion « douce » des quasi-doublons : même marque + même forme/voie/libération + même dosage principal + même substance ──
const key = (o: any) => {
  const fi = classifyForm(o.f);
  return [norm(o.b), fi.route, fi.family, fi.release, canonDosage(primaryDose(o.g)), baseKey(o.d)].join('|');
};
const groups = new Map<string, any[]>();
for (const o of out) (groups.get(key(o)) ?? groups.set(key(o), []).get(key(o))!).push(o);
const score = (o: any) => (o.rn ? 100 : 0) + (o.t ? 5 : 0) + (o.o ? 5 : 0) + (o.l ? 2 : 0) + (o.lab ? 3 : 0) + (o.src === 'c' ? 1 : 0);
let dup = 0, dupGroups = 0, skippedConflict = 0;
for (const g of groups.values()) {
  if (g.length < 2) continue;
  const withRn = g.filter((x) => x.rn);
  const rns = new Set(withRn.map((x) => rnKey(x.rn)));
  if (rns.size > 1) { skippedConflict++; // plusieurs enregistrements distincts : jamais fusionnés
    // seules les lignes SANS n° sont rattachables, et seulement s'il n'y a pas d'ambiguïté
    continue;
  }
  g.sort((a, b) => score(b) - score(a) || a.i.localeCompare(b.i));
  const [primary, ...rest] = g;
  let any = false;
  for (const x of rest) {
    if (x.rn && rnKey(x.rn) !== rnKey(primary.rn)) continue;
    if (x.lab && primary.lab && norm(x.lab) !== norm(primary.lab)) continue; // laboratoires différents : pas de fusion
    // conditionnements : si les deux sont renseignés, les nombres de x doivent figurer dans ceux du primaire (B/14 ≠ B/12, FL/60 ML ≠ FL/40 ML)
    if (x.c && primary.c) {
      const nums = (t: string) => new Set(t.match(/\d+(?:[.,]\d+)?/g) ?? []);
      const a = nums(x.c), b = nums(primary.c);
      if ([...a].some((n) => !b.has(n))) continue;
    }
    x.dup = primary.i;
    dup++;
    any = true;
  }
  if (any) dupGroups++;
}

writeFileSync(join(root, 'public/data/meds.json'), JSON.stringify(out));
const metaOld = JSON.parse(readFileSync(join(root, 'data-source/nomenclature-legacy.meta.json'), 'utf8'));
const meta = {
  source: 'Catalogue algérien (classeur Catalogue_medicaments_Algerie_final_2.xlsx → catalogue.dz.json) + ancienne nomenclature JSON conservée pour les lignes absentes',
  sourceUrl: metaOld.sourceUrl,
  edition: 'catalogue.dz.json 2026-12-20',
  editionDate: src.meta.generated_on,
  editionStatement: `Catalogue algérien du ${new Date(src.meta.generated_on).toLocaleDateString('fr-FR')} — référence d'identification, pas une preuve de commercialisation`,
  note: src.meta.note,
  counts: { medications: out.length, catalogueRows: rows.length, legacyOnly: migrated, softDuplicates: dup },
  legacy: { edition: metaOld.edition, statement: metaOld.editionStatement },
  importedAt: new Date().toISOString(),
};
writeFileSync(join(root, 'public/data/meta.json'), JSON.stringify(meta, null, 2));
console.log(`[catalogue] lignes catalogue=${rows.length} + anciennes seules=${migrated} → ${out.length} entrées (aucune supprimée)`);
console.log(`[catalogue] quasi-doublons rattachés (dup)=${dup} dans ${dupGroups} groupes ; groupes à n° distincts non fusionnés=${skippedConflict}`);
console.log(`[catalogue] reprises depuis l'ancienne nomenclature (id/date/circuit) : ${usedLegacy.size}`);
