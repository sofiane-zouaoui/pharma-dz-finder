import type { Med } from './types';
import { candidateKey } from './bdpm';
import { shardOf } from './clinicalShard';
import type { RecordV2 } from '../../enrichment/src/types';

export type { RecordV2 };
/** Même clé que le moteur d'enrichissement (identityKey = candidateKey) : substance(s) + dosage + voie + forme + libération. */
export const enrichedKey = (m: Med) => candidateKey(m);

const shards = new Map<number, Promise<Record<string, RecordV2> | null>>();

/**
 * Fiche enrichie enregistrée pour ce médicament. UN petit fragment (≈ 1/128e des fiches) est chargé à l'ouverture de la fiche, puis mis en cache
 * (mémoire + service worker). Aucune recherche documentaire n'est lancée dans le navigateur ; si le fragment n'existe pas : null.
 */
export function loadEnriched(med: Med, base = import.meta.env.BASE_URL): Promise<RecordV2 | null> {
  const key = enrichedKey(med);
  const n = shardOf(key);
  let p = shards.get(n);
  if (!p) {
    p = fetch(`${base}data/clinical/s${n}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, RecordV2>>) : null))
      .catch(() => null);
    shards.set(n, p);
  }
  return p.then((s) => s?.[key] ?? null);
}
