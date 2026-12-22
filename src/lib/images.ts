import type { Med } from './types';
import { norm } from './normalize';
import { canonDosage, primaryDose } from './dosage';
import { canonForm } from './forms';

/**
 * IMAGES PRODUIT À CORRESPONDANCE STRICTE.
 * RÈGLE : nom commercial + forme pharmaceutique + dosage — et RIEN d'autre (ni DCI, ni conditionnement, ni laboratoire).
 * Une photo n'est affichée que si « verifiedFor » (marque, forme, dosage relevés sur la boîte photographiée) coïncide avec la fiche.
 * `medId` est facultatif ; s'il est présent il doit aussi coïncider. Jamais de photo générique partagée entre produits différents.
 * Sinon : « Photo non disponible ».
 */
export interface ImageEntry {
  medId?: string; // facultatif : restreint la photo à une entrée précise
  src: string; // chemin relatif à la base (ex. "images/xxx.webp") ou URL https
  alt?: string;
  verifiedFor: { brand: string; dosage: string; form: string };
  source: { label: string; url: string };
  verifiedBy: string;
  verifiedOn: string;
}
export interface ImageStore {
  version: number;
  entries: ImageEntry[];
}

export function matchImage(store: ImageStore | null, med: Med): ImageEntry | null {
  if (!store) return null;
  for (const e of store.entries) {
    if (e.medId && e.medId !== med.i) continue;
    const v = e.verifiedFor;
    if (norm(v.brand) !== med.nb) continue;
    if (canonDosage(primaryDose(v.dosage)) !== med.dose) continue;
    if (canonForm(v.form) !== canonForm(med.f)) continue;
    if (!/^(images\/|https:\/\/)/.test(e.src)) continue;
    return e;
  }
  return null;
}

let cached: Promise<ImageStore | null> | null = null;
/** Chargé seulement à l'ouverture d'une fiche : n'alourdit ni le démarrage ni la recherche. */
export function loadImages(base = import.meta.env.BASE_URL): Promise<ImageStore | null> {
  cached ??= fetch(`${base}data/images.json`)
    .then((r) => (r.ok ? (r.json() as Promise<ImageStore>) : null))
    .catch(() => null);
  return cached;
}

export const imageUrl = (src: string, base = import.meta.env.BASE_URL) => (src.startsWith('https://') ? src : `${base}${src}`);
