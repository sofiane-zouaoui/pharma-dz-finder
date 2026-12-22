import type { Med, MetaInfo, RawMed } from './types';
import { norm } from './normalize';
import { classifyForm } from './forms';
import { canonDosage, primaryDose } from './dosage';
import { baseKey } from './substance';

export interface Index {
  meds: Med[]; // entrées principales (recherche, listes) — les quasi-doublons fusionnés en sont exclus
  all: Med[]; // TOUTES les entrées du catalogue (aucune perte)
  dups: Map<string, Med[]>; // id principal -> lignes fusionnées
  legacy: Map<string, string>; // ancien id -> id actuel
  byId: Map<string, Med>;
  byDci: Map<string, Med[]>;
  byBrand: Map<string, Med[]>; // clé = marque normalisée
  brands: string[]; // marques normalisées uniques
  dcis: Map<string, string>; // dci normalisée -> slug
  dciNames: string[];
  meta: MetaInfo | null;
}

const clean = (s?: string) => (s ? s.replace(/\*+/g, '').replace(/\s+/g, ' ').trim() : s);

const kMemo = new Map<string, string>();
const kOf = (d: string) => {
  let v = kMemo.get(d);
  if (v === undefined) {
    v = baseKey(d).replace(/ /g, '-') || norm(d).replace(/ /g, '-');
    kMemo.set(d, v);
  }
  return v;
};
const memo = new Map<string, { n: string; w: string[] }>();
function nw(s?: string): { n: string; w: string[] } {
  const k = s ?? '';
  let v = memo.get(k);
  if (!v) {
    const n = norm(s);
    v = { n, w: n ? n.split(' ') : [] };
    memo.set(k, v);
  }
  return v;
}

export function buildIndex(raw: RawMed[], meta: MetaInfo | null = null): Index {
  const all: Med[] = new Array(raw.length);
  const meds: Med[] = [];
  const dups = new Map<string, Med[]>();
  const legacy = new Map<string, string>();
  const byId = new Map<string, Med>();
  const byDci = new Map<string, Med[]>();
  const byBrand = new Map<string, Med[]>();
  const dcis = new Map<string, string>();

  for (let n = 0; n < raw.length; n++) {
    const r0 = raw[n];
    const r: RawMed = { ...r0, d: clean(r0.d) ?? r0.d, g: clean(r0.g) };
    const fi = classifyForm(r.f);
    const nbv = nw(r.b), ndv = nw(r.d), ngv = nw(r.g), nfv = nw(r.f), nlv = nw(r.lab), ncv = nw(r.c);
    const m: Med = {
      ...r,
      k: kOf(r.d),
      nb: nbv.n,
      nd: ndv.n,
      ng: ngv.n,
      nf: nfv.n,
      nl: nlv.n,
      nc: ncv.n,
      bw: nbv.w,
      dw: ndv.w,
      gw: ngv.w,
      fw: nfv.w,
      lw: nlv.w,
      cw: ncv.w,
      route: fi.route,
      family: fi.family,
      release: fi.release,
      dose: canonDosage(primaryDose(r.g)),
    };
    all[n] = m;
    byId.set(m.i, m);
    if (m.li) legacy.set(m.li, m.i);
    if (m.dup) {
      (dups.get(m.dup) ?? dups.set(m.dup, []).get(m.dup)!).push(m);
      continue; // quasi-doublon : conservé (byId) mais hors recherche et hors listes
    }
    meds.push(m);
    (byDci.get(m.k) ?? byDci.set(m.k, []).get(m.k)!).push(m);
    (byBrand.get(m.nb) ?? byBrand.set(m.nb, []).get(m.nb)!).push(m);
    if (!dcis.has(m.nd)) dcis.set(m.nd, m.k);
  }
  return { meds, all, dups, legacy, byId, byDci, byBrand, brands: [...byBrand.keys()], dcis, dciNames: [...dcis.keys()], meta };
}

export async function loadIndex(base = import.meta.env.BASE_URL): Promise<Index> {
  const [medsRes, metaRes] = await Promise.all([
    fetch(`${base}data/meds.json`),
    fetch(`${base}data/meta.json`).catch(() => null),
  ]);
  if (!medsRes.ok) throw new Error(`Données indisponibles (HTTP ${medsRes.status})`);
  const raw = (await medsRes.json()) as RawMed[];
  const meta = metaRes && metaRes.ok ? ((await metaRes.json()) as MetaInfo) : null;
  return buildIndex(raw, meta);
}
