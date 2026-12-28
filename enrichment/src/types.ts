import type { Route } from '../../src/lib/types';
import type { Amount } from '../../src/lib/bdpm';

export type SectionKey = 'type' | 'indications' | 'timing' | 'meals' | 'how' | 'contraindications' | 'interactions' | 'precautions' | 'sideEffects';
export const SECTION_KEYS: SectionKey[] = ['type', 'indications', 'timing', 'meals', 'how', 'contraindications', 'interactions', 'precautions', 'sideEffects'];
/** Rubriques propres au produit (dosage, forme, voie) : jamais alimentées par une source qui ne concerne que la substance. */
export const PRODUCT_ONLY: SectionKey[] = ['timing', 'meals', 'how'];

export type Status = 'verified' | 'partially_verified' | 'unverified' | 'unavailable';
export const STATUS_RANK: Record<Status, number> = { verified: 3, partially_verified: 2, unverified: 1, unavailable: 0 };

/** exact = documentation du fabricant du produit lui-même ; compatible = même composition, dosage, forme, voie, libération ;
 *  close = forme voisine ; substance = même principe(s) actif(s) seulement ; none = rejeté. */
export type MatchLevel = 'exact' | 'compatible' | 'close' | 'substance' | 'none';

export interface Identity {
  id: string; // 1er id de catalogue
  key: string; // clé d'identité (partagée par les présentations identiques, toutes marques confondues)
  brand: string;
  dci: string;
  activeKey: string;
  strengths: Amount[] | null;
  doseRaw: string;
  form: string;
  family: string;
  route: Route;
  release: string;
  lab: string;
  packaging: string;
  rn: string;
  flags: string[]; // ambiguïtés détectées (dosage illisible, voie inconnue, association non alignée…)
}

export interface Excerpt {
  key: SectionKey;
  text: string;
  ref: string; // ex. « RCP 4.2 », « SPL 34068-7 », « openFDA dosage_and_administration »
}

export interface SourceDoc {
  docId: string;
  source: 'bdpm' | 'dailymed' | 'openfda' | 'manufacturer';
  kind: 'rcp' | 'notice' | 'spl' | 'label';
  url: string;
  title: string;
  retrievedAt: string;
  language: 'fr' | 'en';
  composition: Array<{ base: string; amount: Amount | null }>;
  form: string;
  family: string; // famille de forme (même nomenclature que le catalogue)
  release: string; // clé de libération (STD, LP, LM, GR…)
  routes: Route[];
  sections: Excerpt[];
  sourceId?: string; // CIS, setid…
}

export interface DocMatch {
  docId: string;
  level: MatchLevel;
  reasons: string[]; // motifs de rejet / justification
  differences: string[]; // écarts conservés et affichés
}

export interface SourceRef {
  docId: string;
  source: SourceDoc['source'];
  kind: SourceDoc['kind'];
  url: string;
  title: string;
  retrievedAt: string;
  level: MatchLevel;
  sourceId?: string;
  differences: string[];
}

export interface SectionOut {
  key: SectionKey;
  status: Status;
  level: 'product' | 'substance';
  fr?: string[]; // un élément par ligne/puce
  ar?: string[];
  sources: Array<{ docId: string; url: string; ref: string }>;
  conflicts?: Array<{ docId: string; ref: string; text: string }>;
  note?: string; // ex. « Non précisé dans la documentation »
  noteAr?: string; // même note en arabe
  origin: 'verbatim' | 'llm'; // verbatim = extrait de la source ; llm = reformulé/traduit puis contrôlé par le garde-fou
}

export interface HistoryEntry {
  at: string;
  action: 'created' | 'updated' | 'ignored-lower-quality' | 'manual';
  by: string;
  summary: string;
}

export interface RecordV2 {
  v: 2;
  identityKey: string;
  catalogueIds: string[];
  identity: Pick<Identity, 'brand' | 'dci' | 'doseRaw' | 'form' | 'route' | 'release' | 'family' | 'flags'>;
  status: Status;
  sections: Partial<Record<SectionKey, SectionOut>>;
  sources: SourceRef[];
  humanReview: { needed: boolean; reasons: string[] };
  locked?: boolean; // validé par un humain : jamais remplacé automatiquement
  createdAt: string;
  checkedAt: string;
  engine: string;
  history: HistoryEntry[];
}

export interface QueueItem {
  key: string;
  ids: string[];
  status: 'pending' | 'running' | 'done' | 'error';
  attempts: number;
  lastError?: string;
  updatedAt: string;
  outcome?: Status;
}
