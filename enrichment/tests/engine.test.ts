import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildIndex, type Index } from '../../src/lib/data';
import { indexProducts, parseBdpm } from '../../src/lib/bdpm';
import type { RawMed } from '../../src/lib/types';
import { buildIdentity, identityKey } from '../src/identity';
import { matchDoc } from '../src/match';
import { composeRecord, type Translator } from '../src/compose';
import { guardTranslation, guardUnits } from '../src/guard';
import { createHttp } from '../src/http';
import { initQueue, loadQueue, pathsOf, runBatch, tracking, ENGINE } from '../src/runner';
import { loadRecord, mergeRecord, recordFile, writeJsonAtomic, buildShards } from '../src/store';
import { BDPM_BASE } from '../src/sources/bdpm';
import { parseSpl } from '../src/sources/dailymed';
import { openFdaToDoc } from '../src/sources/openfda';
import { shardOf, SHARDS } from '../../src/lib/clinicalShard';
import type { SourceDoc, RecordV2 } from '../src/types';

let idx: Index;
beforeAll(() => {
  idx = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
});
const med = (id: string) => idx.byId.get(id)!;
const NOW = '2026-12-22T10:00:00Z';

// Documents de test SYNTHÉTIQUES (construits pour vérifier les règles de rapprochement ; ce ne sont pas des sources réelles).
const doc = (o: Partial<SourceDoc> & { docId: string }): SourceDoc => ({
  source: 'bdpm', kind: 'rcp', url: `https://example.test/${o.docId}`, title: o.docId, retrievedAt: NOW, language: 'fr',
  composition: [{ base: 'tadalafil', amount: { v: 5, unit: 'mg', perMl: false } }], form: 'comprimé pelliculé', family: 'comprime', release: 'STD', routes: ['oral'],
  sections: [{ key: 'timing', text: 'Adulte : 1 comprimé de 5 mg par jour.', ref: 'RCP 4.2' }], ...o,
});

describe('identité et rapprochement strict', () => {
  it('TYRA 5 mg : un document à 20 mg n’est JAMAIS « compatible » (la posologie ne se transfère pas)', () => {
    const id = buildIdentity(med('dz-08822'));
    expect(id.activeKey).toBe('tadalafil');
    const m20 = matchDoc(id, doc({ docId: 'd20', composition: [{ base: 'tadalafil', amount: { v: 20, unit: 'mg', perMl: false } }] }));
    expect(m20.level).toBe('substance');
    expect(m20.differences.join(' ')).toMatch(/dosage différent/);
    expect(matchDoc(id, doc({ docId: 'd5' })).level).toBe('compatible');
  });
  it('association : tous les principes actifs doivent coïncider', () => {
    const id = buildIdentity(med('dz-01152')); // BIPRETERAX périndopril + indapamide
    expect(id.activeKey).toBe('indapamide perindopril');
    const only = doc({ docId: 'x', composition: [{ base: 'perindopril', amount: { v: 4, unit: 'mg', perMl: false } }] });
    expect(matchDoc(id, only).level).toBe('none');
    const both = doc({ docId: 'y', composition: [{ base: 'perindopril', amount: { v: 4, unit: 'mg', perMl: false } }, { base: 'indapamide', amount: { v: 1.25, unit: 'mg', perMl: false } }] });
    expect(matchDoc(id, both).level).toBe('compatible');
    const swapped = doc({ docId: 'z', composition: [{ base: 'perindopril', amount: { v: 1.25, unit: 'mg', perMl: false } }, { base: 'indapamide', amount: { v: 4, unit: 'mg', perMl: false } }] });
    expect(matchDoc(id, swapped).level).toBe('compatible'); // comparaison en ensemble : l'ordre des dosages du catalogue n'est pas fiable
  });
  it('association à 3 actifs vs un seul actif : rejet', () => {
    const id = buildIdentity(med('dz-07601'));
    expect(id.activeKey.split(' ').length).toBe(3);
    expect(matchDoc(id, doc({ docId: 'p', composition: [{ base: 'paracetamol', amount: { v: 125, unit: 'mg', perMl: false } }] })).level).toBe('none');
  });
  it('libération prolongée ≠ standard ; forme voisine signalée ; voie différente rejetée', () => {
    const lp = buildIdentity(med('dz-00120')); // ADALAT RETARD LP
    const std = doc({ docId: 's', composition: [{ base: 'nifedipine', amount: { v: 20, unit: 'mg', perMl: false } }], release: 'STD' });
    expect(matchDoc(lp, std).level).toBe('substance');
    expect(matchDoc(lp, { ...std, docId: 'lp', release: 'LP' }).level).toBe('compatible');
    const syr = buildIdentity(med('dz-05251')); // MAXILASE sirop 200 U/ml
    const solution = doc({ docId: 'sol', composition: [{ base: 'alpha amylase', amount: { v: 200, unit: 'uceip', perMl: true } }], form: 'solution buvable', family: 'solution buvable', routes: ['oral'] });
    expect(matchDoc(syr, solution).level).toBe('close');
    expect(matchDoc(syr, { ...solution, docId: 'inj', routes: ['parenteral'] }).level).toBe('none');
    const cp = buildIdentity(med('dz-05252')); // comprimé : ne reçoit pas le sirop
    expect(matchDoc(cp, solution).level).not.toBe('compatible');
  });
  it('CIPRO 500 vs 750 : identités différentes, jamais fusionnées', () => {
    expect(identityKey(med('dz-01650'))).not.toBe(identityKey(med('dz-01651')));
    expect(matchDoc(buildIdentity(med('dz-01651')), doc({ docId: 'c', composition: [{ base: 'ciprofloxacine', amount: { v: 500, unit: 'mg', perMl: false } }] })).level).not.toBe('compatible');
  });
});

describe('composition de la fiche, conflits, garde-fou', () => {
  const id = () => buildIdentity(med('dz-08822'));
  it('une source « substance » ne remplit JAMAIS posologie, repas, mode d’emploi', async () => {
    const d = doc({ docId: 'sub', composition: [{ base: 'tadalafil', amount: { v: 20, unit: 'mg', perMl: false } }], sections: [
      { key: 'timing', text: '20 mg avant l’activité.', ref: 'RCP 4.2' }, { key: 'meals', text: 'avec ou sans aliments', ref: 'RCP 5.2' },
      { key: 'indications', text: 'Dysfonction érectile.', ref: 'RCP 4.1' }] });
    const rec = await composeRecord({ identity: id(), catalogueIds: ['dz-08822'], docs: [{ doc: d, match: matchDoc(id(), d) }], engine: ENGINE, now: NOW });
    expect(rec.sections.timing!.status).toBe('unavailable');
    expect(rec.sections.meals!.status).toBe('unavailable');
    expect(rec.sections.indications!.level).toBe('substance');
    expect(rec.sections.indications!.note).toMatch(/substance active/);
  });
  it('deux sources compatibles divergentes : les deux sont conservées et le conflit est signalé', async () => {
    const a = doc({ docId: 'a' });
    const b = doc({ docId: 'b', source: 'dailymed', language: 'en', sections: [{ key: 'timing', text: 'Take 2.5 mg once daily.', ref: 'SPL 34068-7' }] });
    const rec = await composeRecord({ identity: id(), catalogueIds: ['x'], docs: [a, b].map((d) => ({ doc: d, match: matchDoc(id(), d) })), engine: ENGINE, now: NOW });
    expect(rec.sections.timing!.conflicts?.length).toBe(1);
    expect(rec.humanReview.reasons.join(' ')).toMatch(/conflit/);
  });
  it('traduction : un nombre inventé ou une divergence FR/AR est rejeté, une traduction fidèle est acceptée', async () => {
    const d = doc({ docId: 'a' });
    const docs = [{ doc: d, match: matchDoc(id(), d) }];
    const bad: Translator = async () => ({ timing: { fr: ['1 comprimé de 10 mg par jour.'], ar: ['قرص واحد من 10 ملغ يوميا.'] } });
    const r1 = await composeRecord({ identity: id(), catalogueIds: ['x'], docs, translator: bad, engine: ENGINE, now: NOW });
    expect(r1.sections.timing!.origin).toBe('verbatim');
    expect(r1.humanReview.reasons.join(' ')).toMatch(/traduction rejetée \(timing\)/);
    const mismatch: Translator = async () => ({ timing: { fr: ['1 comprimé de 5 mg par jour.'], ar: ['قرص واحد من 50 ملغ يوميا.'] } });
    expect((await composeRecord({ identity: id(), catalogueIds: ['x'], docs, translator: mismatch, engine: ENGINE, now: NOW })).sections.timing!.origin).toBe('verbatim');
    const good: Translator = async () => ({ timing: { fr: ['1 comprimé de 5 mg par jour.'], ar: ['1 قرص من 5 ملغ يوميا.'] } });
    const r3 = await composeRecord({ identity: id(), catalogueIds: ['x'], docs, translator: good, engine: ENGINE, now: NOW });
    expect(r3.sections.timing!.origin).toBe('llm');
    expect(r3.sections.timing!.ar).toEqual(['1 قرص من 5 ملغ يوميا.']);
    // chiffre écrit en toutes lettres (« واحد ») au lieu de « 1 » : rejeté par le garde-fou (le prompt impose les chiffres)
    const words: Translator = async () => ({ timing: { fr: ['1 comprimé de 5 mg par jour.'], ar: ['قرص واحد من 5 ملغ يوميا.'] } });
    expect((await composeRecord({ identity: id(), catalogueIds: ['x'], docs, translator: words, engine: ENGINE, now: NOW })).sections.timing!.origin).toBe('verbatim');
  });
  it('garde-fou : chiffres arabes orientaux, unités, décimales', () => {
    expect(guardTranslation('0,5 mg par jour', '0,5 mg par jour', '٠٫٥ ملغ يوميا').ok).toBe(true);
    expect(guardTranslation('20 000 U', '20 000 U', '20000 وحدة').ok).toBe(true);
    expect(guardUnits('5 mg', 'خمسة').ok).toBe(false);
  });
  it('ancrage lexical : une phrase qui ajoute une information absente de la source est rejetée (même sans nombre)', async () => {
    const d = doc({ docId: 'a', sections: [{ key: 'indications', text: 'Traitement symptomatique des états de test chez l’adulte.', ref: 'RCP 4.1' }] });
    const docs = [{ doc: d, match: matchDoc(id(), d) }];
    const ok: Translator = async () => ({ indications: { fr: ['Traitement symptomatique des états de test chez l’adulte.'], ar: ['علاج الأعراض لحالات الاختبار عند البالغ.'] } });
    expect((await composeRecord({ identity: id(), catalogueIds: ['x'], docs, translator: ok, engine: ENGINE, now: NOW })).sections.indications!.origin).toBe('llm');
    const invented: Translator = async () => ({ indications: { fr: ['Ce médicament guérit définitivement les migraines sévères et protège le foie.'], ar: ['يشفي هذا الدواء الصداع النصفي نهائيا.'] } });
    const r = await composeRecord({ identity: id(), catalogueIds: ['x'], docs, translator: invented, engine: ENGINE, now: NOW });
    expect(r.sections.indications!.origin).toBe('verbatim');
    expect(r.humanReview.reasons.join(' ')).toMatch(/non ancrée/);
  });
  it('aucune source → fiche « indisponible » et aucun contenu', async () => {
    const rec = await composeRecord({ identity: id(), catalogueIds: ['x'], docs: [], engine: ENGINE, now: NOW });
    expect(rec.status).toBe('unavailable');
    expect(Object.values(rec.sections).every((s) => s!.status === 'unavailable' && !s!.fr?.length)).toBe(true);
  });
});

describe('fusion sans régression', () => {
  const base = async (status: 'verified' | 'partially_verified', locked = false): Promise<RecordV2> => {
    const d = doc({ docId: 'a' });
    const id = buildIdentity(med('dz-08822'));
    const r = await composeRecord({ identity: id, catalogueIds: ['dz-08822'], docs: [{ doc: d, match: matchDoc(id, d) }], engine: ENGINE, now: NOW });
    return { ...r, status, locked };
  };
  it('une fiche vérifiée n’est jamais remplacée par une fiche de statut inférieur', async () => {
    const old = await base('verified');
    const worse = { ...(await base('partially_verified')), status: 'unverified' as const, checkedAt: '2027-01-01' };
    const { record, action } = mergeRecord(old, worse);
    expect(action).toBe('ignored-lower-quality');
    expect(record.status).toBe('verified');
    expect(record.sections.timing).toEqual(old.sections.timing);
  });
  it('une fiche verrouillée par un humain n’est jamais modifiée', async () => {
    const old = await base('partially_verified', true);
    const { record, action } = mergeRecord(old, await base('verified'));
    expect(action).toBe('kept-locked');
    expect(record.status).toBe('partially_verified');
  });
  it('une meilleure rubrique remplace la précédente, rubrique par rubrique', async () => {
    const old = await base('partially_verified');
    old.sections.timing = { ...old.sections.timing!, status: 'unavailable', fr: undefined, sources: [] };
    const { record, action } = mergeRecord(old, await base('partially_verified'));
    expect(action).toBe('updated');
    expect(record.sections.timing!.status).not.toBe('unavailable');
  });
});

describe('file d’attente, lots, reprise, erreurs réseau', () => {
  const RCP = (n: string) => `<html><body><h2>4.1. Indications thérapeutiques</h2><p>Indication ${n}.</p><h2>4.2. Posologie et mode d'administration</h2><p>1 comprimé de 500 mg deux fois par jour.</p><p>Le comprime peut être pris indépendamment des repas.</p><h2>4.3. Contre-indications</h2><p>Hypersensibilité.</p></body></html>`;
  const bdpm = () => {
    const p = parseBdpm(readFileSync('tests/fixtures/bdpm/CIS_bdpm.txt', 'utf8'), readFileSync('tests/fixtures/bdpm/CIS_COMPO_bdpm.txt', 'utf8'));
    return { idx: indexProducts(p) };
  };
  const setup = (fail = { n: 0 }) => {
    const dir = mkdtempSync(join(tmpdir(), 'enrich-'));
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(String(url));
      if (fail.n > 0) {
        fail.n--;
        throw new Error('ECONNRESET');
      }
      return new Response(RCP(String(url).split('/').slice(-2)[0]), { status: 200 });
    }) as unknown as typeof fetch;
    const http = createHttp({ cacheDir: join(dir, 'cache'), fetchImpl, minIntervalMs: 0, sleep: async () => undefined, retries: 0 });
    return { dir, paths: pathsOf(join(dir, 'e')), http, calls };
  };
  const two = () => [med('dz-01650'), med('dz-01651'), med('dz-08984')];

  it('une entrée de file par identité ; les présentations identiques partagent la fiche (aucun doublon de traitement)', () => {
    const { paths } = setup();
    const r = initQueue(paths, idx.meds);
    const q = loadQueue(paths);
    const ids = Object.values(q.items).flatMap((i) => i.ids);
    expect(new Set(ids).size).toBe(ids.length); // un id de catalogue n'est que dans une seule identité
    expect(ids.length).toBe(idx.meds.length);
    expect(r.identities).toBeLessThan(idx.meds.length);
    expect(initQueue(paths, idx.meds).added).toBe(0); // idempotent
  });
  it('toutes les 15 988 entrées sont conservées : principales + quasi-doublons rattachés à une entrée principale', () => {
    expect(idx.all.length).toBe(15988);
    const mainIds = new Set(idx.meds.map((m) => m.i));
    for (const d of idx.all.filter((m) => m.dup)) expect(mainIds.has(d.dup!)).toBe(true);
    expect(idx.meds.length + idx.all.filter((m) => m.dup).length).toBe(15988);
  });
  it('reprise après interruption : l’arrêt est propre, rien n’est retraité, rien n’est perdu', async () => {
    const { paths, http, calls } = setup();
    const meds = two();
    initQueue(paths, meds);
    let n = 0;
    const s1 = await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, shouldStop: () => n++ >= 1, now: () => NOW });
    expect(s1.stopped).toBe(true);
    expect(s1.processed).toBe(1);
    const after1 = Object.values(loadQueue(paths).items);
    expect(after1.filter((i) => i.status === 'done').length).toBe(1);
    // simulation d'un plantage : un élément resté « running » est repris
    const q = loadQueue(paths);
    const pend = Object.values(q.items).find((i) => i.status === 'pending')!;
    pend.status = 'running';
    writeJsonAtomic(paths.queue, q);
    const callsBefore = calls.length;
    const s2 = await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, now: () => NOW });
    expect(s2.processed).toBe(Object.keys(q.items).length - 1);
    expect(calls.length).toBeGreaterThanOrEqual(callsBefore);
    expect(Object.values(loadQueue(paths).items).every((i) => i.status === 'done')).toBe(true);
    // 3e passage : tout est terminé, aucun retraitement
    const s3 = await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, now: () => NOW });
    expect(s3.processed).toBe(0);
  });
  it('le fichier STOP arrête le traitement ; l’erreur réseau est journalisée puis réessayée', async () => {
    const fail = { n: 99 };
    const { paths, http } = setup(fail);
    const meds = [med('dz-01650')];
    initQueue(paths, meds);
    const s1 = await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, now: () => NOW });
    expect(s1.errors).toBe(1);
    const it1 = Object.values(loadQueue(paths).items)[0];
    expect(it1.status).toBe('error');
    expect(it1.attempts).toBe(1);
    expect(it1.lastError).toMatch(/réseau|ECONNRESET/);
    expect(existsSync(paths.log)).toBe(true);
    fail.n = 0;
    const s2 = await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, retryErrors: true, now: () => NOW });
    expect(s2.errors).toBe(0);
    expect(Object.values(loadQueue(paths).items)[0].status).toBe('done');
    // STOP
    writeFileSync(paths.stop, 'x');
    const s3 = await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, refresh: true, now: () => NOW });
    expect(s3.stopped).toBe(true);
    expect(s3.processed).toBe(0);
  });
  it('document BDPM mis en cache : une 2e exécution n’appelle plus le réseau', async () => {
    const { paths, http, calls } = setup();
    const meds = [med('dz-01650')];
    initQueue(paths, meds);
    await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, now: () => NOW });
    const n = calls.length;
    expect(n).toBeGreaterThan(0);
    await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, refresh: true, now: () => NOW });
    expect(calls.length).toBe(n);
  });
  it('la fiche produite est rattachée au bon rapprochement (CIPRO 500 → document 500 mg, pas 250 mg)', async () => {
    const { paths, http } = setup();
    const meds = [med('dz-01650')];
    initQueue(paths, meds);
    await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, now: () => NOW });
    const rec = loadRecord(paths.records, identityKey(meds[0]))!;
    expect(rec.sources.map((s) => s.sourceId)).toContain('61378274');
    // le document 250 mg peut être retrouvé, mais seulement au niveau « substance » : jamais source de posologie
    expect(rec.sources.find((s) => s.sourceId === '99000002')?.level ?? 'substance').toBe('substance');
    expect(rec.sections.timing!.sources[0].docId).toBe('bdpm:61378274');
    expect(rec.sections.timing!.level).toBe('product');
    expect(rec.sections.timing!.status).toBe('partially_verified');
    expect(rec.sections.meals!.fr?.join(' ')).toMatch(/indépendamment des repas/);
    expect(rec.status).toBe('partially_verified');
    expect(rec.humanReview.needed).toBe(true); // jamais présenté comme validé par un humain
    const t = tracking(paths, idx.all.length);
    expect(t.processed).toBe(1);
    expect(t.humanReview).toBe(1);
  });
  it('fragments publics : une fiche = un fragment retrouvable par sa clé ; historique non publié', async () => {
    const { paths, http, dir } = setup();
    const meds = [med('dz-01650')];
    initQueue(paths, meds);
    await runBatch({ paths, meds, http, bdpm: bdpm(), sources: { dailymed: false, openfda: false }, now: () => NOW });
    const out = join(dir, 'pub');
    buildShards(paths.records, out);
    const k = identityKey(meds[0]);
    const shard = JSON.parse(readFileSync(join(out, `s${shardOf(k)}.json`), 'utf8'));
    expect(shard[k].identityKey).toBe(k);
    expect(shard[k].history).toBeUndefined();
    expect(SHARDS).toBe(128);
    expect(existsSync(recordFile(paths.records, k))).toBe(true);
  });
});

describe('sources DailyMed / openFDA (fixtures synthétiques au format documenté)', () => {
  it('SPL : composition, forme, voie, rubriques LOINC, repas', () => {
    const xml = `<document><title>EXAMPLETAB (testamide) tablet</title><component><structuredBody>
      <component><section><code code="34067-9"/><title>INDICATIONS</title><text><paragraph>Used for test conditions.</paragraph></text></section></component>
      <component><section><code code="34068-7"/><title>DOSAGE</title><text><paragraph>Take 5 mg once daily with or without food.</paragraph></text></section></component>
      <subject><manufacturedProduct><manufacturedProduct><formCode code="C42998" displayName="TABLET, FILM COATED"/>
       <ingredient classCode="ACTIB"><quantity><numerator value="5" unit="mg"/><denominator value="1" unit="1"/></quantity><ingredientSubstance><name>TESTAMIDE</name><activeMoiety><name>TESTAMIDE</name></activeMoiety></ingredientSubstance></ingredient>
       <consumedIn><substanceAdministration><routeCode displayName="ORAL"/></substanceAdministration></consumedIn></manufacturedProduct></manufacturedProduct></subject>
      </structuredBody></component></document>`;
    const docs = parseSpl(xml, 'abc-123', NOW);
    expect(docs.length).toBeGreaterThan(0);
    const d = docs[0];
    expect(d.composition[0].base).toBe('testamide');
    expect(d.composition[0].amount).toMatchObject({ v: 5, unit: 'mg' });
    expect(d.family).toBe('comprime');
    expect(d.routes).toContain('oral');
    expect(d.sections.map((s) => s.key)).toEqual(expect.arrayContaining(['indications', 'timing', 'meals']));
  });
  it('openFDA : étiquette → document « substance » (la forme n’est pas fiable), rubriques extraites', () => {
    const d = openFdaToDoc({ id: 'x1', active_ingredient: ['Testamide 5 mg'], indications_and_usage: ['INDICATIONS AND USAGE Used for tests.'], dosage_and_administration: ['Take 5 mg daily. May be taken with or without food.'], openfda: { route: ['ORAL'], brand_name: ['EXAMPLETAB'], generic_name: ['TESTAMIDE'], spl_set_id: ['s1'] } }, NOW)!;
    expect(d.source).toBe('openfda');
    expect(d.family).toBe('inconnue');
    expect(d.sections.map((s) => s.key)).toEqual(expect.arrayContaining(['indications', 'timing', 'meals']));
    const id = buildIdentity(med('dz-08822'));
    expect(matchDoc(id, { ...d, composition: [{ base: 'tadalafil', amount: { v: 5, unit: 'mg', perMl: false } }] }).level).toBe('substance'); // forme inconnue → jamais compatible
  });
});

describe('normalisation des dosages « par contenant » et associations', () => {
  it('« 1G/FL. DE PDRE. » = 1 g par flacon : même identité que « 1G » (pas un second principe actif)', () => {
    const a = med('dz-01512');
    expect(a.dose).toBe('m:1000000');
    expect(identityKey(a)).toBe('ceftriaxone|m:1000000|parenteral|poudre injectable|STD');
  });
  it('associations : un nom américain par principe actif (acide clavulanique regroupé)', async () => {
    const { usNamesFor, activeNames } = await import('../src/usan');
    expect(activeNames('acide amoxicilline clavulanique')).toEqual(['amoxicilline', 'clavulanique']);
    expect(usNamesFor('acide amoxicilline clavulanique')).toEqual(['amoxicillin', 'clavulanate potassium']);
    expect(usNamesFor(buildIdentity(med('dz-01152')).activeKey)).toEqual(['indapamide', 'perindopril']);
    expect(usNamesFor('amoxicilline').includes('amoxicillin')).toBe(true);
  });
  it('la file retire les identités disparues en attente mais conserve les fiches existantes', () => {
    const { paths } = { paths: pathsOf(join(mkdtempSync(join(tmpdir(), 'enrich-')), 'e')) };
    initQueue(paths, [med('dz-01650')]);
    const q = loadQueue(paths);
    q.items['ancienne|cle'] = { key: 'ancienne|cle', ids: ['x'], status: 'pending', attempts: 0, updatedAt: NOW };
    q.items['faite|cle'] = { key: 'faite|cle', ids: ['y'], status: 'done', attempts: 0, updatedAt: NOW };
    writeJsonAtomic(paths.queue, q);
    const r = initQueue(paths, [med('dz-01650')]);
    expect(r.removed).toBe(1);
    expect(loadQueue(paths).items['faite|cle']).toBeTruthy();
  });
});

describe('extraction sur un VRAI RCP (BDPM, MAXILASE sirop, page officielle du 20/08/2024 conservée dans enrichment/pilot)', () => {
  it('rubriques correctement délimitées, sans fuite d’une section dans la suivante', async () => {
    const { extractRcp, splitRcp } = await import('../src/extract');
    const text = readFileSync('enrichment/pilot/maxilase-bdpm-64871233.source.txt', 'utf8');
    const s = splitRcp(text);
    expect(s.get('4.2')).toMatch(/3 fois par jour/);
    expect(s.get('4.2')).not.toMatch(/Contre-indications/);
    expect(s.get('5.2')).toBe('Non renseignée'); // ne doit contenir ni 6.4 ni 6.6
    expect(s.get('6.6')).toMatch(/bouchon sécurité-enfant/);
    const ex = Object.fromEntries(extractRcp(text).map((e) => [e.key, e]));
    expect(ex.how.text).toMatch(/Voie orale/);
    expect(ex.how.text).toMatch(/tourner le bouchon/); // manipulation (6.6) rattachée au mode d'administration
    expect(ex.how.ref).toMatch(/6\.6/);
    expect(ex.timing.text).not.toMatch(/^Voie orale/m);
    expect(ex.meals).toBeUndefined(); // rien sur les repas dans le RCP : reste indisponible
    expect(ex.precautions.text).toMatch(/Grossesse et allaitement/);
    expect(ex.sideEffects.text).toMatch(/nausées, vomissements/);
  });
});
