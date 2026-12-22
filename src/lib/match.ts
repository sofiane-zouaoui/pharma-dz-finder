import type { Med } from './types';
import type { Index } from './data';
import { norm, isNumeric, similarity } from './normalize';
import { extractDosages } from './dosage';

/* ───────────── Types OCR (indépendants de Tesseract) ───────────── */

export interface OcrWord {
  text: string;
  conf: number; // 0..100
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Segment {
  text: string;
  conf: number; // 0..100
  image: number; // index de la capture
  line?: number; // n° de ligne OCR dans la capture
  x0?: number; // position horizontale (pour retrouver la colonne « Qté »)
  x1?: number;
}

/** Sépare une ligne OCR en segments (colonnes) quand l'espace horizontal entre deux mots est anormalement grand. */
export function segmentLine(wordsIn: OcrWord[], image: number, line = 0): Segment[] {
  const ws = wordsIn.filter((w) => w.text.trim()).sort((a, b) => a.x0 - b.x0);
  if (!ws.length) return [];
  const heights = ws.map((w) => w.y1 - w.y0).sort((a, b) => a - b);
  const med = heights[Math.floor(heights.length / 2)] || 10;
  const gapMax = Math.max(1.8 * med, 14);
  const segs: Segment[] = [];
  let cur: OcrWord[] = [ws[0]];
  const flush = () => {
    const text = cur.map((w) => w.text).join(' ').trim();
    const conf = cur.reduce((a, w) => a + w.conf, 0) / cur.length;
    if (text) segs.push({ text, conf, image, line, x0: cur[0].x0, x1: cur[cur.length - 1].x1 });
  };
  for (let i = 1; i < ws.length; i++) {
    if (ws[i].x0 - ws[i - 1].x1 > gapMax) {
      flush();
      cur = [];
    }
    cur.push(ws[i]);
  }
  flush();
  return segs;
}

/* ───────────── Extraction / correspondance ───────────── */

export type MatchStatus = 'sure' | 'choose' | 'uncertain' | 'dci' | 'none';

export interface Extracted {
  id: string;
  raw: string;
  ocrConf: number; // 0..100
  sim: number; // 0..1 similarité de nom
  status: MatchStatus;
  guess: string; // nom lu après nettoyage
  matchedBy: 'brand' | 'dci' | null;
  matchedLabel: string | null; // marque / DCI de la nomenclature retenue comme la plus proche
  dosageRead: string[]; // dosages lus (bruts)
  dosageMismatch: boolean;
  candidates: Med[]; // présentations proposées (jamais substituées silencieusement)
  selected: string | null; // id de la présentation confirmée (pré-rempli seulement si sûr)
  count: number; // nb d'occurrences fusionnées
  qty: number | null; // quantité lue dans la capture (modifiable) ; null = illisible, jamais inventée
  qtyFrom: 'colonne' | 'ligne' | null;
}

const NOISE = new Set([
  'b', 'bt', 'bte', 'boite', 'boites', 'x', 'qte', 'qt', 'qty', 'prix', 'pu', 'dzd', 'da', 'dinar', 'ttc', 'ht',
  'total', 'date', 'client', 'facture', 'stock', 'code', 'libelle', 'designation', 'produit', 'produits', 'quantite',
  'laboratoire', 'lot', 'ppa', 'shp', 'tva', 'remise', 'unite', 'unites', 'dci', 'forme', 'dosage', 'nom', 'liste',
  'cp', 'cpr', 'comp', 'comprime', 'comprimes', 'gelule', 'gelules', 'sirop', 'sp', 'amp', 'inj', 'sach', 'sachet',
  'supp', 'suppo', 'mg', 'g', 'ml', 'ui', 'ug', 'mcg', 'pellicule', 'pelliculé', 'sec', 'secable', 'flacon', 'fl',
]);

const FORM_HINTS: Array<[RegExp, string]> = [
  [/\b(cp|cpr|comp|comprimes?)\b/, 'comprime'],
  [/\b(gelules?|gel\.?|gl)\b(?!\s*(derm|oph))/, 'gelule'],
  [/\b(sp|sirop)\b/, 'sirop'],
  [/\b(sach|sachets?)\b/, 'poudre/granule oral'],
  [/\b(supp|suppo|suppositoires?)\b/, 'suppositoire'],
  [/\b(creme|cr)\b/, 'creme'],
  [/\b(pommade|pom)\b/, 'pommade'],
  [/\b(coll|collyre)\b/, 'collyre'],
  [/\b(ovules?)\b/, 'ovule'],
];

function lettersCount(s: string) {
  return (s.match(/[a-zA-ZÀ-ÿ\u0600-\u06FF]/g) ?? []).length;
}

function formHints(n: string): string[] {
  const out: string[] = [];
  for (const [re, fam] of FORM_HINTS) if (re.test(n)) out.push(fam);
  if (/\b(amp|inj|injectable)\b/.test(n)) out.push('solution injectable/perfusion');
  return out;
}

const isVolume = (d: string) => /^\d+(\.\d+)?ml$/.test(d);
/** Dosages « de force » lus (hors volumes de contenant type FL/150ML, qui ne sont pas des dosages). */
const strengthsOf = (dosages: string[]) => dosages.filter((d) => !isVolume(d));

function dosageMatches(m: Med, dosages: string[]): boolean {
  const req = strengthsOf(dosages);
  if (!req.length || !m.dose) return false;
  const parts = m.dose.split('/');
  return req.every((d) => parts.includes(d));
}

function refine(cands: Med[], dosages: string[], hints: string[], pack: string[]) {
  let list = cands;
  let dosageMismatch = false;
  if (strengthsOf(dosages).length) {
    const f = list.filter((m) => dosageMatches(m, dosages));
    if (f.length) list = f;
    else dosageMismatch = true;
  }
  if (hints.length) {
    const f = list.filter((m) => hints.includes(m.family) || (hints.includes('solution injectable/perfusion') && m.route === 'parenteral'));
    if (f.length) list = f;
  }
  if (pack.length && list.length > 1) {
    const f = list.filter((m) => pack.some((p) => m.cw.includes(p)));
    if (f.length) list = f;
  }
  return { list, dosageMismatch };
}

const lenBucket = new WeakMap<Index, Map<number, string[]>>();
function bucketsOf(index: Index): Map<number, string[]> {
  let b = lenBucket.get(index);
  if (!b) {
    b = new Map();
    for (const br of index.brands) {
      const l = br.replace(/ /g, '').length;
      (b.get(l) ?? b.set(l, []).get(l)!).push(br);
    }
    lenBucket.set(index, b);
  }
  return b;
}

function bestBrands(index: Index, w: string): Array<{ brand: string; sim: number }> {
  const out: Array<{ brand: string; sim: number }> = [];
  if (index.byBrand.has(w)) out.push({ brand: w, sim: 1 });
  const flat = w.replace(/ /g, '');
  const slack = Math.max(2, Math.ceil(flat.length * 0.25));
  const buckets = bucketsOf(index);
  for (let l = flat.length - slack; l <= flat.length + slack; l++) {
    for (const br of buckets.get(l) ?? []) {
      if (br === w) continue;
      const s = Math.max(similarity(w, br), similarity(flat, br.replace(/ /g, '')));
      if (s >= 0.75) out.push({ brand: br, sim: s });
    }
  }
  return out;
}

let uid = 0;

/** Analyse un segment de texte OCR et propose des présentations de la nomenclature. Retourne null si ce n'est pas un nom candidat. */
export function matchSegment(index: Index, seg: Segment): Extracted | null {
  const rawLower = seg.text.toLowerCase();
  if (lettersCount(seg.text) < 3) return null;
  const n = norm(seg.text);
  const tokensAll = n.split(' ').filter(Boolean);
  const dosagesRead = seg.text.match(/(\d+(?:[.,]\d+)?)\s*(mg|g|µg|μg|mcg|ug|ml|ui|iu|%|mui|meq|mmol)(?![a-z])/gi) ?? [];
  const dosages = extractDosages(seg.text);
  const hints = formHints(n);
  const pack = [...rawLower.matchAll(/\b(?:b|bt|bte|boite)\s*\/?\s*(?:de\s*)?(\d{1,3})\b/g)].map((m) => m[1]);

  const UNIT = new Set(['mg', 'g', 'ml', 'ui', 'iu', 'ug', 'mcg', 'mui', 'meq', 'mmol', 'u']);
  // jetons « nom » : mots + nombres faisant partie du nom (un nombre suivi d'une unité est un dosage)
  const nameTokens: string[] = [];
  const startable: number[] = []; // positions où une fenêtre de nom peut commencer (mots, pas nombres)
  for (let k = 0; k < tokensAll.length; k++) {
    const t = tokensAll[k];
    if (isNumeric(t)) {
      if (!UNIT.has(tokensAll[k + 1] ?? '') && nameTokens.length) nameTokens.push(t);
      continue;
    }
    if (t.length < 2 || NOISE.has(t)) continue;
    startable.push(nameTokens.length);
    nameTokens.push(t);
  }
  const tokens = nameTokens.filter((t) => !isNumeric(t)); // mots seuls (DCI, devinette affichée)
  if (!tokens.length) return null;
  if (tokens.every((t) => t.length < 3)) return null;

  const make = (partial: Partial<Extracted>): Extracted => ({
    id: `x${++uid}`,
    raw: seg.text,
    ocrConf: Math.round(seg.conf),
    sim: 0,
    status: 'none',
    guess: tokens.slice(0, 3).join(' '),
    matchedBy: null,
    matchedLabel: null,
    dosageRead: dosagesRead.map((d) => d.trim()),
    dosageMismatch: false,
    candidates: [],
    selected: null,
    count: 1,
    qty: null,
    qtyFrom: null,
    ...partial,
  });

  // 1) marques : fenêtres de 1 à 3 mots, départ parmi les 3 premiers mots
  let top: { brand: string; sim: number; len: number; guess: string } | null = null;
  const alts = new Map<string, number>();
  for (let si = 0; si < Math.min(3, startable.length); si++) {
    const i = startable[si];
    for (let L = 1; L <= 3 && i + L <= nameTokens.length; L++) {
      const w = nameTokens.slice(i, i + L).join(' ');
      if (w.length < 3) continue;
      for (const b of bestBrands(index, w)) {
        // pondère légèrement : une fenêtre qui commence plus tard ou trop longue gagne moins
        const adj = b.sim - si * 0.01;
        alts.set(b.brand, Math.max(alts.get(b.brand) ?? 0, adj));
        if (!top || adj > top.sim + 1e-9 || (Math.abs(adj - top.sim) < 1e-9 && L > top.len)) {
          top = { brand: b.brand, sim: adj, len: L, guess: w };
        }
      }
    }
  }

  // 2) DCI : fenêtres de 1 à 4 mots
  let topDci: { name: string; sim: number; guess: string } | null = null;
  if (!top || top.sim < 0.99) {
    for (let i = 0; i < Math.min(3, tokens.length); i++) {
      for (let L = 1; L <= 4 && i + L <= tokens.length; L++) {
        const w = tokens.slice(i, i + L).join(' ');
        if (w.length < 5) continue;
        if (index.dcis.has(w)) {
          if (!topDci || topDci.sim < 1) topDci = { name: w, sim: 1, guess: w };
          continue;
        }
        for (const d of index.dciNames) {
          if (Math.abs(d.length - w.length) > Math.max(2, w.length * 0.2)) continue;
          const s = similarity(w, d);
          if (s >= 0.86 && (!topDci || s > topDci.sim)) topDci = { name: d, sim: s, guess: w };
        }
      }
    }
  }

  if (top && top.sim >= 0.995) {
    const { list, dosageMismatch } = refine(index.byBrand.get(top.brand)!, dosages, hints, pack);
    const status: MatchStatus = list.length === 1 && !dosageMismatch ? 'sure' : 'choose';
    return make({
      sim: 1,
      status,
      guess: top.guess,
      matchedBy: 'brand',
      matchedLabel: list[0]?.b ?? top.brand,
      candidates: list.slice(0, 40),
      selected: status === 'sure' ? list[0].i : null,
      dosageMismatch,
    });
  }

  if (topDci && (!top || topDci.sim >= top.sim)) {
    const slug = index.dcis.get(topDci.name)!;
    const { list, dosageMismatch } = refine(index.byDci.get(slug) ?? [], dosages, hints, pack);
    return make({
      sim: topDci.sim,
      status: topDci.sim >= 0.995 ? 'dci' : 'uncertain',
      guess: topDci.guess,
      matchedBy: 'dci',
      matchedLabel: list[0]?.d ?? topDci.name,
      candidates: list.slice(0, 40),
      dosageMismatch,
    });
  }

  if (top && top.sim >= 0.75) {
    const brands = [...alts.entries()]
      .filter(([, s]) => s >= 0.75)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([b]) => b);
    let cands: Med[] = [];
    let mismatch = false;
    for (const b of brands) {
      const { list, dosageMismatch } = refine(index.byBrand.get(b)!, dosages, hints, pack);
      cands = cands.concat(list);
      mismatch = mismatch || dosageMismatch;
    }
    return make({
      sim: top.sim,
      status: 'uncertain',
      guess: top.guess,
      matchedBy: 'brand',
      matchedLabel: top.brand.toUpperCase(),
      candidates: cands.slice(0, 40),
      dosageMismatch: mismatch,
    });
  }

  // texte non reconnu : conservé pour correction manuelle, jamais remplacé
  if (lettersCount(seg.text) >= 4 && seg.conf >= 30) return make({ status: 'none', sim: top?.sim ?? 0 });
  return null;
}

const QTY_HEADER = /^(qt[eé]s?|quantit[eé]s?|qty|nb)\.?$/i;
const isQtyToken = (t: string) => /^\d{1,3}$/.test(t.trim());

/**
 * Quantité d'une ligne : colonne « Qté » repérée par son en-tête (centre horizontal), sinon premier entier isolé (1–999)
 * situé à droite du nom, hors numéro de ligne en tête. Aucune quantité n'est inventée : null si rien de lisible.
 */
function quantityFor(seg: Segment, lineMates: Segment[], qtyCenter: number | undefined): { qty: number; from: 'colonne' | 'ligne' } | null {
  const nums = lineMates.filter((m) => m !== seg && isQtyToken(m.text) && m.x0 !== undefined);
  if (qtyCenter !== undefined) {
    const col = nums
      .map((m) => ({ m, d: Math.abs(((m.x0 ?? 0) + (m.x1 ?? 0)) / 2 - qtyCenter) }))
      .filter((x) => x.d < 80)
      .sort((a, b) => a.d - b.d)[0];
    if (col) return { qty: parseInt(col.m.text, 10), from: 'colonne' };
  }
  const right = nums.filter((m) => (m.x0 ?? 0) > (seg.x1 ?? 0)).sort((a, b) => (a.x0 ?? 0) - (b.x0 ?? 0));
  if (right.length) return { qty: parseInt(right[0].text, 10), from: 'ligne' };
  return null;
}

/** Fusionne les doublons (même présentation lue plusieurs fois, ou même texte non reconnu) et additionne les quantités lues. */
export function extractAll(index: Index, segments: Segment[]): Extracted[] {
  const out: Extracted[] = [];
  const seen = new Map<string, Extracted>();
  const lines = new Map<string, Segment[]>();
  const qtyCenter = new Map<number, number>();
  for (const s of segments) {
    if (s.line === undefined) continue;
    (lines.get(`${s.image}:${s.line}`) ?? lines.set(`${s.image}:${s.line}`, []).get(`${s.image}:${s.line}`)!).push(s);
    if (QTY_HEADER.test(s.text.trim()) && s.x0 !== undefined) qtyCenter.set(s.image, ((s.x0 ?? 0) + (s.x1 ?? 0)) / 2);
  }
  for (const s of segments) {
    const x = matchSegment(index, s);
    if (!x) continue;
    if (s.line !== undefined && x.status !== 'none') {
      const q = quantityFor(s, lines.get(`${s.image}:${s.line}`) ?? [], qtyCenter.get(s.image));
      if (q) {
        x.qty = q.qty;
        x.qtyFrom = q.from;
      }
    }
    const key =
      x.status === 'sure' ? `sure:${x.selected}` : `${x.status}:${norm(x.guess)}:${x.dosageRead.map(norm).join('|')}`;
    const prev = seen.get(key);
    if (prev) {
      prev.count++;
      prev.ocrConf = Math.max(prev.ocrConf, x.ocrConf);
      if (x.qty !== null) prev.qty = (prev.qty ?? 0) + x.qty;
      continue;
    }
    seen.set(key, x);
    out.push(x);
  }
  return out;
}
