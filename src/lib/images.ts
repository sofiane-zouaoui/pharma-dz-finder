import type { Med } from './types';
import { norm } from './normalize';
import { canonDosage } from './dosage';

/**
 * IMAGES PRODUIT À CORRESPONDANCE STRICTE.
 * Une photo n'est affichée que si l'entrée de public/data/images.json désigne CE produit (id de nomenclature) ET si la fiche
 * « verifiedFor » (marque, dosage, forme relevés sur la boîte photographiée) coïncide avec la nomenclature. Sinon : « Photo non disponible ».
 * Jamais d'image d'un autre dosage, d'une autre forme ou d'un autre médicament de même DCI.
 */
export interface ImageEntry {
  medId: string;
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
    if (e.medId !== med.i) continue;
    const v = e.verifiedFor;
    if (norm(v.brand) !== med.nb) continue;
    if (canonDosage(v.dosage) !== med.dose) continue;
    if (norm(v.form) !== med.nf) continue;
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
