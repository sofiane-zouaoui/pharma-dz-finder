import type { Med, Route } from './types';
import { baseKey } from './substance';
import { CONTAINER_DENOM } from './dosage';
import { classifyForm } from './forms';
import { norm } from './normalize';

/**
 * Récupération de RÉFÉRENCES CANDIDATES dans la BDPM (fichiers officiels CIS_bdpm.txt + CIS_COMPO_bdpm.txt,
 * TSV latin-1). Cette étape ne rattache AUCUN texte clinique : elle liste les RCP plausibles, avec un palier de
 * compatibilité et les écarts, pour que la fiche renvoie vers eux.
 *
 * CIS_bdpm.txt      : 0 CIS · 1 dénomination · 2 forme · 3 voies (;) · 4 statut AMM · 5 procédure · 6 commercialisation · 10 titulaire
 * CIS_COMPO_bdpm.txt: 0 CIS · 1 élément pharmaceutique · 2 code substance · 3 dénomination · 4 dosage · 5 référence dosage · 6 SA/FT · 7 liaison
 */
export interface Amount {
  v: number; // mg pour les masses ; valeur brute sinon
  unit: string; // 'mg', 'uceip', 'ui', '%', …
  perMl: boolean; // concentration par ml
}
export interface BdpmActive {
  base: string;
  amount: Amount | null;
}
export interface BdpmProduct {
  cis: string;
  name: string;
  form: string;
  routes: Route[];
  marketed: boolean;
  holder: string;
  actives: BdpmActive[];
  key: string; // clé de substances (union triée des bases)
  multiElement: boolean;
}

const MASS: Record<string, number> = { g: 1000, mg: 1, ug: 0.001, mcg: 0.001, 'µg': 0.001, 'μg': 0.001 };
const num = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.'));

function normUnit(u: string): string {
  const x = u.toLowerCase().replace(/[.\s]/g, '');
  if (x === 'iu') return 'ui';
  return x;
}

/** "500 mg" / "20000 U.CEIP" + référence ("un comprimé", "100 ml de sirop", "100 g de crème") → montant par unité/ml/%. */
export function parseAmount(dosage: string, ref = ''): Amount | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(.*?)\s*$/.exec(dosage ?? '');
  if (!m || !m[2]) return null;
  let v = num(m[1]);
  let unit = normUnit(m[2]);
  if (MASS[unit] !== undefined) {
    v *= MASS[unit];
    unit = 'mg';
  }
  const r = (ref ?? '').toLowerCase();
  const ml = /(\d+(?:[.,]\d+)?)\s*ml/.exec(r);
  const g = /(\d+(?:[.,]\d+)?)\s*g\b/.exec(r);
  if (ml) return { v: v / num(ml[1]), unit, perMl: true };
  if (g && unit === 'mg') return { v: ((v / 1000) / num(g[1])) * 100, unit: '%', perMl: false };
  return { v, unit, perMl: false };
}

/** Dosage algérien ("500MG", "500MG/5ML", "200 U CEIP/ML", "1G/125MG", "1%") → montants (un par principe actif ou un seul pour une concentration). */
export function parseAlgerianDose(g: string | undefined): Amount[] | null {
  if (!g) return null;
  const parts = g.split('/').map((p) => p.trim());
  if (parts.length >= 2 && CONTAINER_DENOM.test(parts[parts.length - 1])) parts.pop();
  const last = parts[parts.length - 1];
  const vol = /^(\d+(?:[.,]\d+)?)?\s*(ml|l)$/i.exec(last);
  if (vol && parts.length >= 2) {
    const q = vol[1] ? num(vol[1]) : 1;
    const f = vol[2].toLowerCase() === 'l' ? 1000 : 1;
    const out: Amount[] = [];
    for (const p of parts.slice(0, -1)) {
      const a = parseAmount(p);
      if (!a) return null;
      out.push({ ...a, v: a.v / (q * f), perMl: true });
    }
    return out;
  }
  const out: Amount[] = [];
  for (const p of parts) {
    const a = parseAmount(p);
    if (!a) return null;
    out.push(a);
  }
  return out;
}

const same = (a: Amount, b: Amount) => a.unit === b.unit && a.perMl === b.perMl && Math.abs(a.v - b.v) <= 1e-3 * Math.max(a.v, b.v, 1e-9);
export function sameMultiset(a: Amount[], b: Amount[]): boolean {
  if (a.length !== b.length) return false;
  const rest = [...b];
  for (const x of a) {
    const i = rest.findIndex((y) => same(x, y));
    if (i < 0) return false;
    rest.splice(i, 1);
  }
  return true;
}
export const fmt = (a: Amount[] | null) => (a ? a.map((x) => `${+x.v.toFixed(4)} ${x.unit}${x.perMl ? '/ml' : ''}`).join(' + ') : 'non lisible');

const ROUTE_MAP: Array<[RegExp, Route]> = [
  [/ophtalm/, 'ophthalmic'], [/auricul/, 'otic'], [/nasal/, 'nasal'], [/inhal|respiratoire|nebulis/, 'inhalation'],
  [/rectal/, 'rectal'], [/vaginal/, 'vaginal'],
  [/sous.?cutan|intramusc|intraveineu|intradermi|intravitr|intrath|perfusion|parenter|intra.?arti|epidural/, 'parenteral'],
  [/cutan|transdermi|dermique/, 'dermal'],
  [/orale|sublingual|buccal|gingival|oropharyng|gastro/, 'oral'],
];
export function mapRoutes(raw: string): Route[] {
  const out = new Set<Route>();
  for (const r of norm(raw).split(';')) for (const [re, route] of ROUTE_MAP) if (re.test(r)) { out.add(route); break; }
  // « sous-cutanée » contient « cutan » : parenteral est testé avant dermal
  return [...out];
}

export function parseBdpm(cisText: string, compoText: string): BdpmProduct[] {
  type Row = { elt: string; code: string; name: string; dose: string; ref: string; nature: string; link: string };
  const compo = new Map<string, Row[]>();
  for (const line of compoText.split(/\r?\n/)) {
    const f = line.split('\t');
    if (f.length < 7 || !/^\d+$/.test(f[0].trim())) continue;
    const cis = f[0].trim();
    (compo.get(cis) ?? compo.set(cis, []).get(cis)!).push({
      elt: f[1].trim(), code: f[2].trim(), name: f[3].trim(), dose: f[4].trim(), ref: f[5].trim(), nature: f[6].trim(), link: (f[7] ?? '').trim(),
    });
  }
  const out: BdpmProduct[] = [];
  for (const line of cisText.split(/\r?\n/)) {
    const f = line.split('\t');
    if (f.length < 7 || !/^\d+$/.test(f[0].trim())) continue;
    const cis = f[0].trim();
    const rows = compo.get(cis) ?? [];
    const elements = new Set(rows.map((r) => r.elt));
    // fraction thérapeutique (FT) liée à une substance (SA) : c'est elle qui porte la teneur « exprimée en »
    const ft = new Map(rows.filter((r) => r.nature === 'FT' && r.link).map((r) => [`${r.elt}|${r.link}`, r]));
    const actives: BdpmActive[] = [];
    for (const r of rows) {
      if (r.nature !== 'SA') continue;
      const use = (r.link && ft.get(`${r.elt}|${r.link}`)) || r;
      actives.push({ base: baseKey(use.name), amount: parseAmount(use.dose, use.ref) });
    }
    const key = [...new Set(actives.flatMap((a) => a.base.split(' ')))].sort().join(' ');
    out.push({
      cis,
      name: f[1].trim(),
      form: f[2].trim(),
      routes: mapRoutes(f[3] ?? ''),
      marketed: /commercialis/i.test(f[6] ?? '') && !/non commercialis/i.test(f[6] ?? ''),
      holder: (f[10] ?? '').trim(),
      actives,
      key,
      multiElement: elements.size > 1,
    });
  }
  return out;
}

export type Stage = 'strict' | 'close' | 'partial';
export interface Candidate {
  cis: string;
  name: string;
  form: string;
  holder: string;
  marketed: boolean;
  stage: Stage;
  differences: string[];
  score: number;
}
export interface Rejected {
  cis: string;
  name: string;
  reasons: string[];
}

export const candidateKey = (m: Pick<Med, 'k' | 'dose' | 'route' | 'family' | 'release'>) => `${m.k}|${m.dose}|${m.route}|${m.family}|${m.release}`;

const FAMILY_GROUPS: string[][] = [['sirop', 'solution buvable']];
export const sameGroup = (a: string, b: string) => a === b || FAMILY_GROUPS.some((g) => g.includes(a) && g.includes(b));

export function indexProducts(products: BdpmProduct[]): Map<string, BdpmProduct[]> {
  const idx = new Map<string, BdpmProduct[]>();
  for (const p of products) if (p.key && !p.multiElement) (idx.get(p.key) ?? idx.set(p.key, []).get(p.key)!).push(p);
  return idx;
}

/** Étape 1 (recherche large par substance) puis étape 2 (évaluation du palier, avec motifs de rejet). */
export function findCandidates(med: Med, idx: Map<string, BdpmProduct[]>): { candidates: Candidate[]; rejected: Rejected[] } {
  const pool = idx.get(baseKey(med.d)) ?? [];
  if (!pool.length) return { candidates: [], rejected: [] };
  const algDose = parseAlgerianDose(med.g);
  const candidates: Candidate[] = [];
  const rejected: Rejected[] = [];
  for (const p of pool) {
    const reasons: string[] = [];
    const diffs: string[] = [];
    const fi = classifyForm(p.form);
    if (med.route !== 'unknown' && med.route !== 'multiple' && p.routes.length && !p.routes.includes(med.route)) reasons.push(`voie différente (${p.routes.join('/')})`);
    if (fi.release !== med.release) reasons.push(`libération différente (${fi.release} ≠ ${med.release})`);
    let stage: Stage = 'strict';
    if (fi.family !== med.family) {
      if (sameGroup(fi.family, med.family)) {
        stage = 'close';
        diffs.push(`forme « ${p.form} » ≠ « ${med.f ?? '?'} »`);
      } else reasons.push(`forme différente (« ${p.form} »)`);
    }
    if (!reasons.length) {
      const bd = p.actives.map((a) => a.amount);
      if (!algDose || bd.some((a) => !a)) {
        stage = 'partial';
        diffs.push('dosage non comparable automatiquement : à vérifier');
      } else if (!sameMultiset(algDose, bd as Amount[])) {
        stage = 'partial';
        diffs.push(`dosage différent (${fmt(algDose)} ≠ ${fmt(bd as Amount[])}) — ne pas appliquer la posologie`);
      }
    }
    if (reasons.length) {
      rejected.push({ cis: p.cis, name: p.name, reasons });
      continue;
    }
    const brandHit = norm(p.name).split(' ')[0] === med.nb.split(' ')[0] ? 10 : 0;
    candidates.push({
      cis: p.cis, name: p.name, form: p.form, holder: p.holder, marketed: p.marketed, stage, differences: diffs,
      score: (stage === 'strict' ? 100 : stage === 'close' ? 80 : 40) + (p.marketed ? 5 : 0) + brandHit,
    });
  }
  candidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return { candidates, rejected };
}
