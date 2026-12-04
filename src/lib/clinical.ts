import type { Med } from './types';
import { norm } from './normalize';

/**
 * COUCHE CLINIQUE À CORRESPONDANCE STRICTE.
 * La nomenclature algérienne ne contient aucune donnée clinique. Les informations affichées proviennent
 * EXCLUSIVEMENT de public/data/clinical.json : chaque entrée cite un document officiel (RCP/notice) et n'est montrée que si
 * DCI + dosage + forme + voie + libération du produit algérien sont tous compatibles avec le produit de référence.
 *
 *  - level "exact"      : le document est celui du produit algérien lui-même (notice du fabricant). Réservé.
 *  - level "compatible" : document d'un produit de référence étranger, même substance, même dosage, même forme, même voie, même libération.
 */
export interface ClinicalSource {
  label: string;
  url: string;
  docType: 'RCP' | 'notice' | 'label' | 'autre';
  retrievedOn: string; // AAAA-MM-JJ
}

export interface ClinicalText {
  type?: string; // classe pharmacologique
  indications?: string;
  timing?: string; // quand le prendre — uniquement si établi dans la source
  meals?: string; // rapport aux repas — uniquement si établi dans la source
  how?: string; // mode d'administration
  contraindications?: string[];
  precautions?: string[];
}

export interface ClinicalEntry {
  id: string;
  level: 'exact' | 'compatible';
  match: {
    dciSlugs: string[];
    dosages: string[]; // dosages canoniques (voir canonDosage)
    forms: string[]; // libellés de forme de la nomenclature acceptés (comparés après normalisation)
    routes: string[];
    releases: string[];
  };
  reference: { product: string; holder: string; country: string; cis?: string; documentDate: string; note?: string };
  fr: ClinicalText;
  ar: ClinicalText;
  sources: ClinicalSource[];
  preparedBy: string; // qui a extrait/traduit
  preparedOn: string;
  reviewedBy?: string; // pharmacien relecteur (facultatif)
}

export interface ClinicalStore {
  version: number;
  entries: ClinicalEntry[];
}

export function matchClinical(store: ClinicalStore | null, med: Med): ClinicalEntry | null {
  if (!store) return null;
  for (const e of store.entries) {
    const m = e.match;
    if (!m.dciSlugs.includes(med.k)) continue;
    if (!m.dosages.includes(med.dose)) continue;
    if (!m.forms.some((f) => norm(f) === med.nf)) continue;
    if (!m.routes.includes(med.route)) continue;
    if (!m.releases.includes(med.release)) continue;
    if (!e.sources?.length) continue; // jamais d'information sans source
    return e;
  }
  return null;
}

let cached: Promise<ClinicalStore | null> | null = null;
export function loadClinical(base = import.meta.env.BASE_URL): Promise<ClinicalStore | null> {
  cached ??= fetch(`${base}data/clinical.json`)
    .then((r) => (r.ok ? (r.json() as Promise<ClinicalStore>) : null))
    .catch(() => null);
  return cached;
}
