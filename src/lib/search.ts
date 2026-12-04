import type { Med } from './types';
import type { Index } from './data';
import { norm, isNumeric, similarity } from './normalize';

export interface Hit {
  med: Med;
  score: number;
}

const startsWithAny = (ws: string[], t: string) => {
  for (let i = 0; i < ws.length; i++) if (ws[i].startsWith(t)) return true;
  return false;
};
const equalsAny = (ws: string[], t: string) => ws.includes(t);

const UNITS = new Set(['mg', 'g', 'ml', 'ui', 'iu', 'ug', 'mcg', 'mui', 'meq', 'mmol']);

function tokenScore(m: Med, t: string, isLast: boolean, dosageOnly: boolean): number {
  const numeric = isNumeric(t);
  let best = 0;
  if (numeric && dosageOnly) {
    // « 10 mg » : le nombre doit être un dosage, pas un conditionnement (B/10)
    if (equalsAny(m.gw, t)) return 40;
    return isLast && startsWithAny(m.gw, t) ? 25 : 0;
  }
  if (numeric) {
    // les nombres (dosages, conditionnements) doivent correspondre exactement, sauf pour le dernier mot en cours de frappe
    if (equalsAny(m.gw, t)) best = 40;
    else if (isLast && startsWithAny(m.gw, t)) best = 25;
    if (best < 15 && equalsAny(m.cw, t)) best = 15;
    else if (best < 10 && isLast && startsWithAny(m.cw, t)) best = 10;
    if (best < 30 && equalsAny(m.bw, t)) best = 30;
    return best;
  }
  if (m.nb === t) best = 120;
  else if (m.nb.startsWith(t)) best = 90;
  else if (startsWithAny(m.bw, t)) best = 70;
  else if (t.length >= 3 && m.nb.includes(t)) best = 45;
  if (best < 50) {
    if (m.nd === t) best = Math.max(best, 60);
    else if (startsWithAny(m.dw, t)) best = Math.max(best, 50);
    else if (t.length >= 3 && m.nd.includes(t)) best = Math.max(best, 30);
  }
  if (best < 20) {
    if (startsWithAny(m.fw, t)) best = Math.max(best, 20);
    else if (startsWithAny(m.lw, t)) best = Math.max(best, 18);
    else if (t.length >= 4 && (m.nf.includes(t) || m.nl.includes(t))) best = Math.max(best, 10);
    else if (startsWithAny(m.gw, t)) best = Math.max(best, 10);
  }
  return best;
}

/** Recherche instantanée locale : tous les mots doivent correspondre (nom, DCI, dosage, forme, laboratoire…). */
export function search(index: Index, query: string, limit = 60): Hit[] {
  const q = norm(query);
  if (!q) return [];
  const tokens = q.split(' ');
  const dosageBound = tokens.map((t, i) => isNumeric(t) && i + 1 < tokens.length && UNITS.has(tokens[i + 1]));
  const hits: Hit[] = [];
  const meds = index.meds;
  for (let n = 0; n < meds.length; n++) {
    const m = meds[n];
    let total = 0;
    let ok = true;
    for (let i = 0; i < tokens.length; i++) {
      const s = tokenScore(m, tokens[i], i === tokens.length - 1, dosageBound[i]);
      if (s === 0) {
        ok = false;
        break;
      }
      total += s;
    }
    if (!ok) continue;
    if (m.nb.startsWith(q)) total += 60;
    hits.push({ med: m, score: total });
  }
  hits.sort(
    (a, b) =>
      b.score - a.score ||
      a.med.nb.length - b.med.nb.length ||
      a.med.nb.localeCompare(b.med.nb) ||
      a.med.dose.localeCompare(b.med.dose, undefined, { numeric: true }),
  );
  return hits.slice(0, limit);
}

export function countMatches(index: Index, query: string): number {
  // utilisé uniquement pour afficher « N résultats » au-delà de la limite
  const q = norm(query);
  if (!q) return 0;
  return search(index, query, index.meds.length).length;
}

/** Repli tolérant aux fautes de frappe (affiché seulement si la recherche exacte ne donne rien). */
export function fuzzySearch(index: Index, query: string, limit = 12): Hit[] {
  const q = norm(query).replace(/ /g, '');
  if (q.length < 4) return [];
  const scored: Array<{ key: string; sim: number; kind: 'b' | 'd' }> = [];
  for (const b of index.brands) {
    const sim = similarity(q, b.replace(/ /g, ''));
    if (sim >= 0.7) scored.push({ key: b, sim, kind: 'b' });
  }
  for (const d of index.dciNames) {
    const sim = similarity(q, d.replace(/ /g, ''));
    if (sim >= 0.75) scored.push({ key: d, sim, kind: 'd' });
  }
  scored.sort((a, b) => b.sim - a.sim);
  const out: Hit[] = [];
  const seen = new Set<string>();
  for (const s of scored.slice(0, 6)) {
    const list = s.kind === 'b' ? index.byBrand.get(s.key) : index.byDci.get(index.dcis.get(s.key) ?? '');
    for (const med of list ?? []) {
      if (seen.has(med.i)) continue;
      seen.add(med.i);
      out.push({ med, score: Math.round(s.sim * 100) });
      if (out.length >= limit) return out;
    }
  }
  return out;
}
