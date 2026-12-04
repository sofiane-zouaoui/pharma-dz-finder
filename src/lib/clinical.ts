import type { Med } from './types';

/**
 * COUCHE CLINIQUE VÉRIFIÉE.
 * La nomenclature algérienne ne contient aucune donnée clinique. Les informations affichées dans les sections
 * « Type », « À quoi sert ? », « Quand / repas / comment le prendre ? », « Précautions » proviennent EXCLUSIVEMENT
 * de public/data/clinical.json. Une entrée n'est affichée que si TOUS ses critères de correspondance valent pour la
 * présentation exacte (DCI, dosage, famille de forme, voie, libération). Sinon : message « non vérifié ».
 * Voir docs/CLINICAL_DATA.md pour le format et la procédure de vérification.
 */
export interface ClinicalSource {
  label: string; // ex. « BDPM — RCP »
  url: string;
  docType: 'RCP' | 'notice' | 'label' | 'autre';
  retrievedOn: string; // AAAA-MM-JJ
}

export interface ClinicalEntry {
  id: string;
  match: {
    dciSlug: string;
    dosages: string[]; // dosages canoniques admis (voir canonDosage), "*" = tous (à éviter)
    families: string[];
    routes: string[];
    releases: string[];
  };
  typeFr?: string;
  typeAr?: string;
  indicationsAr?: string;
  timingAr?: string; // quand le prendre — uniquement si établi dans la source
  mealsAr?: string; // rapport aux repas — uniquement si établi dans la source
  howAr?: string;
  precautionsAr?: string[];
  sources: ClinicalSource[];
  verifiedBy: string;
  verifiedOn: string;
}

export interface ClinicalStore {
  version: number;
  entries: ClinicalEntry[];
}

export function matchClinical(store: ClinicalStore | null, med: Med): ClinicalEntry | null {
  if (!store) return null;
  for (const e of store.entries) {
    const m = e.match;
    if (m.dciSlug !== med.k) continue;
    if (!m.dosages.includes(med.dose)) continue;
    if (!m.families.includes(med.family)) continue;
    if (!m.routes.includes(med.route)) continue;
    if (!m.releases.includes(med.release)) continue;
    if (!e.sources?.length) continue; // jamais d'information sans source
    return e;
  }
  return null;
}

export async function loadClinical(base = import.meta.env.BASE_URL): Promise<ClinicalStore | null> {
  try {
    const res = await fetch(`${base}data/clinical.json`);
    if (!res.ok) return null;
    return (await res.json()) as ClinicalStore;
  } catch {
    return null;
  }
}
