import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Med } from '../../src/lib/types';
import { findCandidates, type BdpmProduct } from '../../src/lib/bdpm';
import { buildIdentity, identityKey } from './identity';
import { matchDoc } from './match';
import { composeRecord, type Translator } from './compose';
import { loadRecord, mergeRecord, recordFile, writeJsonAtomic, allRecords } from './store';
import { fetchBdpmDoc } from './sources/bdpm';
import { fetchSpl, searchDailyMed } from './sources/dailymed';
import { searchOpenFda } from './sources/openfda';
import { usNamesFor } from './usan';
import type { Http } from './http';
import type { DocMatch, QueueItem, RecordV2, SourceDoc, Status } from './types';

export const ENGINE = 'pharmadz-enrich/1.0';
export interface Queue {
  version: 1;
  createdAt: string;
  items: Record<string, QueueItem>;
}
export const MAX_ATTEMPTS = 3;

export interface Paths {
  root: string; // enrichment/
  records: string; // une fiche par identité
  queue: string;
  log: string;
  stop: string; // fichier d'arrêt : sa présence arrête proprement le traitement
}
export const pathsOf = (root: string): Paths => ({
  root,
  records: join(root, 'records'),
  queue: join(root, 'state', 'queue.json'),
  log: join(root, 'state', 'log.ndjson'),
  stop: join(root, 'state', 'STOP'),
});

export function loadQueue(p: Paths): Queue {
  return existsSync(p.queue) ? (JSON.parse(readFileSync(p.queue, 'utf8')) as Queue) : { version: 1, createdAt: new Date().toISOString(), items: {} };
}
export const saveQueue = (p: Paths, q: Queue) => writeJsonAtomic(p.queue, q);

export function logLine(p: Paths, o: Record<string, unknown>) {
  mkdirSync(join(p.log, '..'), { recursive: true });
  appendFileSync(p.log, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n');
}

/** Importe le catalogue : UNE entrée de file par identité pharmaceutique (les présentations identiques, toutes marques confondues, se partagent la fiche). Idempotent. */
export function initQueue(p: Paths, meds: Med[], now = new Date().toISOString()): { queue: Queue; added: number; identities: number; removed: number } {
  const q = loadQueue(p);
  const groups = new Map<string, string[]>();
  for (const m of meds) (groups.get(identityKey(m)) ?? groups.set(identityKey(m), []).get(identityKey(m))!).push(m.i);
  let added = 0;
  for (const [key, ids] of groups) {
    const it = q.items[key];
    if (it) it.ids = ids;
    else {
      q.items[key] = { key, ids, status: 'pending', attempts: 0, updatedAt: now };
      added++;
    }
  }
  // identités disparues (ex. règle de normalisation corrigée) : les éléments encore « en attente » sont retirés ; les fiches déjà produites sont conservées
  let removed = 0;
  for (const k of Object.keys(q.items)) if (!groups.has(k) && q.items[k].status === 'pending') (delete q.items[k], removed++);
  saveQueue(p, q);
  return { queue: q, added, identities: groups.size, removed };
}

export interface RunOpts {
  paths: Paths;
  meds: Med[]; // entrées principales du catalogue
  http: Http;
  bdpm: { idx: Map<string, BdpmProduct[]> } | null;
  translator?: Translator | null;
  sources?: { bdpm?: boolean; dailymed?: boolean; openfda?: boolean };
  limit?: number; // nb max d'identités traitées dans ce lot
  onlyKeys?: string[]; // pilote : restreint aux identités données
  refresh?: boolean; // retraite aussi les identités déjà terminées (la fusion protège la meilleure version)
  retryErrors?: boolean;
  shouldStop?: () => boolean;
  now?: () => string;
  log?: (m: string) => void;
  openFdaKey?: string;
}
export interface RunSummary {
  processed: number;
  byOutcome: Record<string, number>;
  errors: number;
  stopped: boolean;
  actions: Record<string, number>;
}

const US_NAME_CAP = 2;

/** Rassemble les documents plausibles pour une identité (BDPM, DailyMed, openFDA). Chaque source échoue indépendamment. */
export async function gatherDocs(o: RunOpts, med: Med): Promise<{ docs: Array<{ doc: SourceDoc; match: DocMatch }>; sourceErrors: string[]; networkFailures: number; attempted: number }> {
  const id = buildIdentity(med);
  const errors: string[] = [];
  const docs: Array<{ doc: SourceDoc; match: DocMatch }> = [];
  const seen = new Set<string>();
  let networkFailures = 0;
  let attempted = 0;
  const push = (doc: SourceDoc) => {
    if (seen.has(doc.docId)) return;
    seen.add(doc.docId);
    docs.push({ doc, match: matchDoc(id, doc) });
  };
  const src = { bdpm: true, dailymed: true, openfda: true, ...o.sources };
  if (src.bdpm && o.bdpm) {
    attempted++;
    try {
      const { candidates } = findCandidates(med, o.bdpm.idx);
      const pick = [...candidates.filter((c) => c.stage !== 'partial').slice(0, 3), ...candidates.filter((c) => c.stage === 'partial').slice(0, 1)];
      for (const c of pick) {
        const p = [...o.bdpm.idx.values()].flat().find((x) => x.cis === c.cis);
        const d = p ? await fetchBdpmDoc(o.http, p) : null;
        if (d) push(d);
      }
    } catch (e) {
      networkFailures++;
      errors.push(`bdpm: ${(e as Error).message}`);
    }
  }
  const actives = id.activeKey.split(' ').filter(Boolean);
  const names = usNamesFor(id.activeKey, US_NAME_CAP);
  if (src.dailymed) {
    attempted++;
    try {
      for (const n of names) {
        const found = await searchDailyMed(o.http, n);
        for (const f of found.slice(0, 3)) for (const d of await fetchSpl(o.http, f.setid)) push(d);
        if (docs.some((d) => d.doc.source === 'dailymed')) break;
      }
    } catch (e) {
      networkFailures++;
      errors.push(`dailymed: ${(e as Error).message}`);
    }
  }
  if (src.openfda) {
    attempted++;
    try {
      for (const d of await searchOpenFda(o.http, names[0] ?? actives[0] ?? '', o.openFdaKey)) push(d);
    } catch (e) {
      networkFailures++;
      errors.push(`openfda: ${(e as Error).message}`);
    }
  }
  return { docs, sourceErrors: errors, networkFailures, attempted };
}

/** Traite UNE identité : documents → rapprochement → fiche → fusion sans régression → écriture atomique. */
export async function processIdentity(o: RunOpts, item: QueueItem): Promise<{ status: Status; action: string }> {
  const med = o.meds.find((m) => m.i === item.ids[0]) ?? o.meds.find((m) => identityKey(m) === item.key);
  if (!med) throw new Error(`entrée de catalogue introuvable pour ${item.key}`);
  const now = (o.now ?? (() => new Date().toISOString()))();
  const g = await gatherDocs(o, med);
  // toutes les sources en échec réseau : on ne conclut pas « indisponible », on réessaiera
  if (g.attempted > 0 && g.networkFailures === g.attempted) throw new Error(`réseau : ${g.sourceErrors.join(' | ')}`);
  const rec = await composeRecord({ identity: buildIdentity(med), catalogueIds: item.ids, docs: g.docs, translator: o.translator, engine: ENGINE, now });
  if (g.sourceErrors.length) rec.humanReview.reasons.push(...g.sourceErrors.map((e) => `source en erreur : ${e}`));
  const old = loadRecord(o.paths.records, item.key);
  const { record, action } = mergeRecord(old, rec);
  writeJsonAtomic(recordFile(o.paths.records, item.key), record);
  return { status: record.status, action };
}

/** Un lot : reprend après interruption (les éléments « running » sont repris), ne retraite pas les éléments terminés, journalise tout. */
export async function runBatch(o: RunOpts): Promise<RunSummary> {
  const p = o.paths;
  const q = loadQueue(p);
  const log = o.log ?? (() => undefined);
  const sum: RunSummary = { processed: 0, byOutcome: {}, errors: 0, stopped: false, actions: {} };
  const eligible = Object.values(q.items).filter((it) => {
    if (o.onlyKeys && !o.onlyKeys.includes(it.key)) return false;
    if (it.status === 'pending' || it.status === 'running') return true; // « running » = interruption précédente
    if (it.status === 'error') return o.retryErrors || it.attempts < MAX_ATTEMPTS;
    return !!o.refresh; // done
  });
  for (const it of eligible) {
    if (o.limit !== undefined && sum.processed >= o.limit) break;
    if ((o.shouldStop && o.shouldStop()) || existsSync(p.stop)) {
      sum.stopped = true;
      log('arrêt demandé : état sauvegardé, reprise possible');
      break;
    }
    it.status = 'running';
    it.updatedAt = new Date().toISOString();
    saveQueue(p, q);
    try {
      const r = await processIdentity(o, it);
      it.status = 'done';
      it.outcome = r.status;
      it.lastError = undefined;
      sum.byOutcome[r.status] = (sum.byOutcome[r.status] ?? 0) + 1;
      sum.actions[r.action] = (sum.actions[r.action] ?? 0) + 1;
      logLine(p, { key: it.key, ids: it.ids.length, status: r.status, action: r.action });
      log(`✓ ${it.key} → ${r.status} (${r.action})`);
    } catch (e) {
      it.attempts++;
      it.status = 'error';
      it.lastError = (e as Error).message;
      sum.errors++;
      logLine(p, { key: it.key, error: it.lastError, attempts: it.attempts });
      log(`✗ ${it.key} : ${it.lastError}`);
    }
    it.updatedAt = new Date().toISOString();
    saveQueue(p, q); // enregistrement progressif
    sum.processed++;
  }
  return sum;
}

export interface Tracking {
  catalogueEntries: number;
  identities: number;
  processed: number;
  pending: number;
  errors: number;
  complete: number;
  partial: number;
  unverified: number;
  unavailable: number;
  humanReview: number;
  catalogueCovered: number; // entrées de catalogue rattachées à une identité terminée
}
/** Tableau de suivi. « Complète » = au moins 6 des 9 rubriques renseignées en français ET en arabe. */
export function tracking(p: Paths, totalEntries: number): Tracking {
  const q = loadQueue(p);
  const items = Object.values(q.items);
  const recs = new Map(allRecords(p.records).map((r) => [r.identityKey, r] as const));
  const t: Tracking = { catalogueEntries: totalEntries, identities: items.length, processed: 0, pending: 0, errors: 0, complete: 0, partial: 0, unverified: 0, unavailable: 0, humanReview: 0, catalogueCovered: 0 };
  for (const it of items) {
    if (it.status === 'done') {
      t.processed++;
      t.catalogueCovered += it.ids.length;
    } else if (it.status === 'error') t.errors++;
    else t.pending++;
    const r = recs.get(it.key);
    if (!r) continue;
    const filled = Object.values(r.sections).filter((s) => s && s.status !== 'unavailable' && s.fr?.length && s.ar?.length).length;
    if (r.status === 'verified' || (r.status === 'partially_verified' && filled >= 6)) t.complete++;
    else if (r.status === 'partially_verified') t.partial++;
    else if (r.status === 'unverified') t.unverified++;
    else t.unavailable++;
    if (r.humanReview.needed && !r.locked) t.humanReview++;
  }
  return t;
}
export const renderTracking = (t: Tracking) =>
  [
    `| Indicateur | Valeur |`, `|---|---|`,
    `| Entrées du catalogue | ${t.catalogueEntries} |`, `| Identités pharmaceutiques à traiter | ${t.identities} |`,
    `| Traitées | ${t.processed} |`, `| En attente | ${t.pending} |`, `| Erreurs de récupération | ${t.errors} |`,
    `| Fiches complètes | ${t.complete} |`, `| Fiches partielles | ${t.partial} |`, `| Fiches non vérifiées | ${t.unverified} |`, `| Fiches indisponibles | ${t.unavailable} |`,
    `| Nécessitant une validation humaine | ${t.humanReview} |`, `| Entrées du catalogue rattachées à une identité traitée | ${t.catalogueCovered} |`,
  ].join('\n') + '\n\n_« Complète » = au moins 6 rubriques sur 9 renseignées en français et en arabe ; cela ne signifie PAS « validée » : seule une relecture humaine (commande `lock`) verrouille une fiche._';

export type { RecordV2 };
