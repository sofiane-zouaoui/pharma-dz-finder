/* eslint-disable no-console */
// Commandes d'enrichissement (exécutées côté serveur / CI, jamais dans le navigateur).
//   npx tsx enrichment/src/cli.ts <commande> [options]
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildIndex } from '../../src/lib/data';
import { indexProducts, parseBdpm } from '../../src/lib/bdpm';
import type { RawMed } from '../../src/lib/types';
import { createHttp } from './http';
import { identityKey } from './identity';
import { anthropicTranslator, fileTranslator } from './llm';
import { PILOT } from './pilot';
import { allRecords, buildShards, loadRecord, recordFile, writeJsonAtomic } from './store';
import { initQueue, loadQueue, pathsOf, renderTracking, runBatch, saveQueue, tracking, type RunOpts } from './runner';
import { loadBdpm } from './sources/bdpm';
import { buildIdentity } from './identity';
import { numbersOf } from './guard';
import { usNamesFor } from './usan';

const root = resolve(process.cwd(), 'enrichment');
const [cmd = 'help', ...rest] = process.argv.slice(2);
const flag = (n: string) => rest.includes(`--${n}`);
const opt = (n: string) => {
  const i = rest.indexOf(`--${n}`);
  return i >= 0 ? rest[i + 1] : undefined;
};

const paths = pathsOf(root);
const idx = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
const meds = idx.meds;

const HELP = `Commandes :
  init                     importe le catalogue et crée/complète la file (1 élément par identité pharmaceutique)
  run [--limit N]          traite un lot (reprend là où le traitement s'était arrêté)
       --pilot             uniquement les 20 médicaments du pilote
       --only id1,id2      uniquement ces entrées du catalogue (ex. dz-05251)
       --refresh           retraite aussi les éléments terminés (la fusion ne dégrade jamais une meilleure fiche)
       --retry-errors      relance les éléments en erreur
       --offline           n'utilise que le cache de documents (aucun appel réseau)
       --assist DIR        FR/AR rédigés dans des fichiers (mode assisté) au lieu de l'API
       --no-llm            extraits français verbatim seulement (pas d'arabe)
       --bdpm-dir DIR      fichiers CIS_bdpm.txt / CIS_COMPO_bdpm.txt déjà téléchargés
       --sources a,b,c     parmi bdpm,dailymed,openfda
  status                   tableau de suivi (écrit aussi enrichment/state/report.{md,json})
  stop | resume            demande l'arrêt propre / supprime le drapeau d'arrêt
  retry                    = run --retry-errors
  review [N]               fiches nécessitant une validation humaine
  lock <clé> | unlock <clé>   verrouille une fiche validée par un humain (jamais écrasée)
  build                    produit public/data/clinical/*.json (fragments chargés à l'ouverture d'une fiche)`;

async function main() {
  const log = (m: string) => console.log(m);
  mkdirSync(paths.records, { recursive: true });
  if (cmd === 'init') {
    const r = initQueue(paths, meds);
    log(`catalogue : ${idx.all.length} entrées (${meds.length} principales) → ${r.identities} identités ; ${r.added} nouvelles dans la file`);
    return;
  }
  if (cmd === 'status') {
    const t = tracking(paths, idx.all.length);
    const md = `# Tableau de suivi de l'enrichissement\n\nMis à jour : ${new Date().toISOString()}\n\n${renderTracking(t)}\n`;
    writeFileSync(join(root, 'state', 'report.md'), md);
    writeJsonAtomic(join(root, 'state', 'report.json'), { at: new Date().toISOString(), ...t });
    log(md);
    return;
  }
  if (cmd === 'stop') { mkdirSync(join(root, 'state'), { recursive: true }); writeFileSync(paths.stop, new Date().toISOString()); log('arrêt demandé'); return; }
  if (cmd === 'resume') { rmSync(paths.stop, { force: true }); log('drapeau d’arrêt supprimé : lancez « run »'); return; }
  if (cmd === 'review') {
    const n = Number(rest[0]) || 20;
    for (const r of allRecords(paths.records).filter((x) => x.humanReview.needed && !x.locked).slice(0, n)) log(`${r.identityKey} | ${r.status} | ${r.identity.brand} ${r.identity.doseRaw} | ${r.humanReview.reasons.slice(0, 3).join(' ; ')}`);
    return;
  }
  if (cmd === 'lock' || cmd === 'unlock') {
    const r = loadRecord(paths.records, rest[0] ?? '');
    if (!r) throw new Error('fiche introuvable');
    r.locked = cmd === 'lock';
    r.history.push({ at: new Date().toISOString(), action: 'manual', by: 'opérateur', summary: cmd === 'lock' ? 'fiche verrouillée après validation humaine' : 'verrou retiré' });
    writeJsonAtomic(recordFile(paths.records, r.identityKey), r);
    log(`${cmd} ${r.identityKey}`);
    return;
  }
  if (cmd === 'pilot-report') {
    const q = loadQueue(paths);
    const recs = new Map(allRecords(paths.records).map((r) => [r.identityKey, r] as const));
    const L: string[] = ['# Pilote de 20 médicaments — état réel', '', `Généré le ${new Date().toISOString()}.`, ''];
    const executed = PILOT.filter((p) => recs.has(identityKey(idx.byId.get(p.id)!)));
    L.push(`**Exécutés avec de vraies sources : ${executed.length}/20.** Les autres sont \`en attente\` : aucun résultat n'est inventé.`, '');
    L.push('| # | id | Médicament | Identité (substances · dosage · voie · forme · libération) | Entrées partageant l\'identité | Noms de recherche DailyMed/openFDA | État |', '|---|---|---|---|---|---|---|');
    PILOT.forEach((p, i) => {
      const m = idx.byId.get(p.id)!;
      const id = buildIdentity(m);
      const key = identityKey(m);
      const r = recs.get(key);
      const it = q.items[key];
      const st = r ? `**${r.status}** (${Object.values(r.sections).filter((x) => x && x.status !== 'unavailable').length}/9 rubriques, ${r.sources.length} source(s))` : (it?.status ?? 'hors file');
      L.push(`| ${i + 1} | ${p.id} | ${m.b} ${m.g ?? ''} | ${id.activeKey} · ${m.dose || '?'} · ${m.route} · ${m.family} · ${m.release} | ${it?.ids.length ?? '?'} | ${usNamesFor(id.activeKey).join(', ')} | ${st} |`);
    });
    L.push('', '## Pourquoi ces 20', '', ...PILOT.map((p, i) => `${i + 1}. \`${p.id}\` — ${p.why}`), '');
    for (const p of executed) {
      const key = identityKey(idx.byId.get(p.id)!);
      const r = recs.get(key)!;
      const pm = idx.byId.get(p.id)!;
      const brands = [...new Set(r.catalogueIds.map((i) => idx.byId.get(i)?.b).filter(Boolean))];
      L.push(`## Détail : ${pm.b} ${pm.g ?? ''} (${p.id})`, '', `Fiche partagée par ${r.catalogueIds.length} entrées du catalogue de même identité (marques : ${brands.join(', ')}).`, '', `Statut général : **${r.status}** · validation humaine requise : ${r.humanReview.needed ? 'oui' : 'non'} (${r.humanReview.reasons.join(' ; ')})`, '');
      L.push('Sources :', ...r.sources.map((s) => `- ${s.title} — ${s.source}/${s.kind}, niveau **${s.level}**, ${s.url} (consulté le ${s.retrievedAt.slice(0, 10)})`), '');
      const srcName = readdirSync(join(root, 'pilot')).find((f) => f.endsWith(`-bdpm-${r.sources[0]?.sourceId}.source.txt`));
      const srcText = srcName ? readFileSync(join(root, 'pilot', srcName), 'utf8') : '';
      const srcNums = new Set(numbersOf(srcText));
      for (const [k, sec] of Object.entries(r.sections)) {
        if (!sec) continue;
        L.push(`### ${k} — ${sec.status} · niveau ${sec.level} · origine ${sec.origin}${sec.note ? ` · ${sec.note}` : ''}`);
        if (sec.status === 'unavailable') { L.push(`_Indisponible — ${sec.note ?? ''}_`, ''); continue; }
        const nums = numbersOf((sec.fr ?? []).join(' '));
        const bad = srcText ? nums.filter((n) => !srcNums.has(n)) : [];
        L.push(`Sources : ${sec.sources.map((x) => x.ref).join(', ')} · contrôle automatique des nombres (FR ⊆ document) : ${srcText ? (bad.length ? '❌ ' + bad.join(',') : '✅') : 'document source non conservé'}`);
        L.push('', '**FR**', ...(sec.fr ?? []).map((x) => `- ${x}`), '', '**AR**', ...(sec.ar ?? []).map((x) => `- ${x}`), '');
      }
    }
    const cmp = join(root, 'pilot', 'COMPARISON.md');
    if (existsSync(cmp)) L.push(readFileSync(cmp, 'utf8'));
    writeFileSync(join(root, 'pilot', 'REPORT.md'), L.join('\n'));
    log(L.slice(0, 32).join('\n'));
    return;
  }
  if (cmd === 'build') {
    const r = buildShards(paths.records, resolve('public/data/clinical'));
    log(`fragments écrits : ${r.shards} ; fiches par statut : ${JSON.stringify(r.counts)}`);
    return;
  }
  if (cmd === 'run' || cmd === 'retry') {
    initQueue(paths, meds);
    const http = createHttp({ cacheDir: join(root, 'cache'), offline: flag('offline'), log });
    let bdpm: RunOpts['bdpm'] = null;
    const srcs = (opt('sources') ?? 'bdpm,dailymed,openfda').split(',');
    if (srcs.includes('bdpm')) {
      const dir = opt('bdpm-dir');
      if (dir) {
        const dec = (f: string) => new TextDecoder('latin1').decode(readFileSync(join(dir, f)));
        bdpm = { idx: indexProducts(parseBdpm(dec('CIS_bdpm.txt'), dec('CIS_COMPO_bdpm.txt'))) };
      } else if (existsSync(join(root, 'cache', 'bdpm-products.skip'))) bdpm = null;
      else bdpm = { idx: (await loadBdpm(http)).idx };
    }
    const key = process.env.ANTHROPIC_API_KEY;
    const translator = flag('no-llm') ? null : opt('assist') ? fileTranslator(resolve(opt('assist')!)) : key ? anthropicTranslator({ apiKey: key, model: process.env.ENRICH_MODEL }) : null;
    if (!translator && !flag('no-llm')) log('⚠ ni ANTHROPIC_API_KEY ni --assist : extraits français verbatim seulement, aucune version arabe');
    let stop = false;
    process.on('SIGINT', () => { stop = true; log('SIGINT : arrêt après l’élément en cours…'); });
    const onlyIds = opt('only')?.split(',');
    const onlyKeys = onlyIds ? onlyIds.map((i) => identityKey(idx.byId.get(i)!)) : flag('pilot') ? PILOT.map((p) => identityKey(idx.byId.get(p.id)!)) : undefined;
    const sum = await runBatch({
      paths, meds, http, bdpm, translator, onlyKeys, limit: opt('limit') ? Number(opt('limit')) : undefined,
      refresh: flag('refresh'), retryErrors: flag('retry-errors') || cmd === 'retry', shouldStop: () => stop, log,
      sources: { bdpm: srcs.includes('bdpm'), dailymed: srcs.includes('dailymed'), openfda: srcs.includes('openfda') }, openFdaKey: process.env.OPENFDA_API_KEY,
    });
    log(JSON.stringify(sum));
    return;
  }
  log(HELP);
}
main().catch((e) => { console.error(e); process.exit(1); });
