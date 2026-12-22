import type { Med } from './types';
import { candidateKey } from './bdpm';

export interface CandidateRow {
  cis: string;
  name: string;
  form: string;
  holder: string;
  stage: 'strict' | 'close' | 'partial';
  differences: string[];
}
interface Store {
  version: number;
  generatedAt: string | null;
  byKey: Record<string, Array<[string, string, string, string, string, string[]]>>;
}
const STAGE = { s: 'strict', c: 'close', p: 'partial' } as const;

let cached: Promise<Store | null> | null = null;
/** Chargé à la demande (ouverture d'une fiche sans information clinique) : ne ralentit ni le démarrage ni la recherche. */
export function loadCandidates(base = import.meta.env.BASE_URL): Promise<Store | null> {
  cached ??= fetch(`${base}data/bdpm-candidates.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Store>) : null))
    .catch(() => null);
  return cached;
}

export function candidatesOf(store: Store | null, med: Med): CandidateRow[] {
  const rows = store?.byKey[candidateKey(med)] ?? [];
  return rows.map(([cis, name, form, holder, s, differences]) => ({ cis, name, form, holder, stage: STAGE[s as 's'], differences }));
}
export const candidatesGeneratedAt = (s: Store | null) => s?.generatedAt ?? null;
