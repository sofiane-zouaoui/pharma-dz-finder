import type { Med, MetaInfo, RawMed } from './types';
import { norm, words } from './normalize';
import { classifyForm } from './forms';
import { canonDosage } from './dosage';

export interface Index {
  meds: Med[];
  byId: Map<string, Med>;
  byDci: Map<string, Med[]>;
  byBrand: Map<string, Med[]>; // clé = marque normalisée
  brands: string[]; // marques normalisées uniques
  dcis: Map<string, string>; // dci normalisée -> slug
  dciNames: string[];
  meta: MetaInfo | null;
}

export function buildIndex(raw: RawMed[], meta: MetaInfo | null = null): Index {
  const meds: Med[] = new Array(raw.length);
  const byId = new Map<string, Med>();
  const byDci = new Map<string, Med[]>();
  const byBrand = new Map<string, Med[]>();
  const dcis = new Map<string, string>();

  for (let n = 0; n < raw.length; n++) {
    const r = raw[n];
    const fi = classifyForm(r.f);
    const m: Med = {
      ...r,
      nb: norm(r.b),
      nd: norm(r.d),
      ng: norm(r.g),
      nf: norm(r.f),
      nl: norm(r.lab),
      nc: norm(r.c),
      bw: words(r.b),
      dw: words(r.d),
      gw: words(r.g),
      fw: words(r.f),
      lw: words(r.lab),
      cw: words(r.c),
      route: fi.route,
      family: fi.family,
      release: fi.release,
      dose: canonDosage(r.g),
    };
    meds[n] = m;
    byId.set(m.i, m);
    (byDci.get(m.k) ?? byDci.set(m.k, []).get(m.k)!).push(m);
    (byBrand.get(m.nb) ?? byBrand.set(m.nb, []).get(m.nb)!).push(m);
    if (!dcis.has(m.nd)) dcis.set(m.nd, m.k);
  }
  return { meds, byId, byDci, byBrand, brands: [...byBrand.keys()], dcis, dciNames: [...dcis.keys()], meta };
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
