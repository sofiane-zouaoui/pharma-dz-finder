import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SHARDS, shardOf } from '../../src/lib/clinicalShard';
import { qualityScore } from './compose';
import { SECTION_KEYS, STATUS_RANK, type RecordV2, type SectionOut, type Status } from './types';

export const fileKey = (identityKey: string) => createHash('sha1').update(identityKey).digest('hex').slice(0, 16);
export const recordFile = (dir: string, key: string) => join(dir, `${fileKey(key)}.json`);

export function writeJsonAtomic(file: string, data: unknown) {
  mkdirSync(join(file, '..'), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(data));
  renameSync(tmp, file); // écriture atomique : une interruption ne corrompt jamais un fichier
}
export const loadRecord = (dir: string, key: string): RecordV2 | null => {
  const f = recordFile(dir, key);
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as RecordV2) : null;
};
export function allRecords(dir: string): RecordV2[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as RecordV2);
}

const secScore = (s?: SectionOut) => (!s || s.status === 'unavailable' ? -1 : STATUS_RANK[s.status] * 100 + (s.level === 'product' ? 20 : 0) + (s.ar?.length ? 6 : 0) + (s.fr?.length ? 4 : 0) + (s.origin === 'llm' ? 1 : 0));

export type MergeAction = 'created' | 'updated' | 'ignored-lower-quality' | 'kept-locked' | 'unchanged';
/**
 * Fusion sans régression : une fiche verrouillée (validée par un humain) n'est jamais modifiée ; une fiche de qualité inférieure
 * n'écrase jamais une meilleure ; rubrique par rubrique, la meilleure version est conservée.
 */
const RECOMPUTED = /^version arabe absente/;
export function mergeRecord(old: RecordV2 | null, next: RecordV2): { record: RecordV2; action: MergeAction } {
  if (!old) return { record: next, action: 'created' };
  const hist = (action: RecordV2['history'][number]['action'], summary: string) => ({ at: next.checkedAt, action, by: next.engine, summary });
  if (old.locked) return { record: { ...old, checkedAt: next.checkedAt, history: [...old.history, hist('ignored-lower-quality', 'fiche verrouillée (validation humaine) : aucune modification automatique')] }, action: 'kept-locked' };
  if (STATUS_RANK[next.status] < STATUS_RANK[old.status]) {
    return { record: { ...old, checkedAt: next.checkedAt, history: [...old.history, hist('ignored-lower-quality', `nouvelle version de statut inférieur (${next.status} < ${old.status}) ignorée`)] }, action: 'ignored-lower-quality' };
  }
  const sections: RecordV2['sections'] = {};
  let changed = 0;
  for (const k of SECTION_KEYS) {
    const a = old.sections[k], b = next.sections[k];
    const pick = secScore(b) > secScore(a) ? b : (a ?? b);
    if (pick !== a) changed++;
    if (pick) sections[k] = pick;
  }
  if (!changed && qualityScore(next) <= qualityScore(old)) {
    return { record: { ...old, checkedAt: next.checkedAt, history: [...old.history, hist('ignored-lower-quality', 'aucune amélioration : fiche conservée')] }, action: 'unchanged' };
  }
  const bySrc = new Map([...old.sources, ...next.sources].map((s) => [s.docId, s]));
  const status: Status = STATUS_RANK[next.status] >= STATUS_RANK[old.status] ? next.status : old.status;
  const record: RecordV2 = {
    ...next, createdAt: old.createdAt, catalogueIds: [...new Set([...old.catalogueIds, ...next.catalogueIds])], sections, sources: [...bySrc.values()], status,
    // motifs recalculables à chaque passage (ex. arabe absent) : seule la dernière évaluation compte ; les autres motifs sont cumulés
    humanReview: { needed: true, reasons: [...new Set([...old.humanReview.reasons.filter((r) => !RECOMPUTED.test(r) || next.humanReview.reasons.includes(r)), ...next.humanReview.reasons])] },
    history: [...old.history, hist('updated', `${changed} rubrique(s) améliorée(s)`)],
  };
  return { record, action: 'updated' };
}

/** Fiches → fragments publics (public/data/clinical/sNNN.json) + index de contrôle. L'historique interne n'est pas publié. */
export function buildShards(recordsDir: string, outDir: string, n = SHARDS) {
  mkdirSync(outDir, { recursive: true });
  const shards: Array<Record<string, unknown>> = Array.from({ length: n }, () => ({}));
  const counts: Record<string, number> = {};
  for (const r of allRecords(recordsDir)) {
    const { history, ...pub } = r;
    void history;
    shards[shardOf(r.identityKey, n)][r.identityKey] = pub;
    counts[r.status] = (counts[r.status] ?? 0) + 1;
  }
  shards.forEach((s, i) => writeJsonAtomic(join(outDir, `s${i}.json`), s));
  writeJsonAtomic(join(outDir, 'index.json'), { version: 2, shards: n, generatedAt: new Date().toISOString(), counts, total: Object.values(counts).reduce((a, b) => a + b, 0) });
  return { shards: n, counts };
}
