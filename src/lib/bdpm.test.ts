import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildIndex } from './data';
import { findCandidates, indexProducts, parseAlgerianDose, parseAmount, parseBdpm } from './bdpm';
import { baseKey } from './substance';
import type { RawMed } from './types';

// FIXTURES SYNTHÉTIQUES au format réel BDPM (colonnes vérifiées) — pas les vrais fichiers (non téléchargeables depuis ce bac à sable).
const products = parseBdpm(readFileSync('tests/fixtures/bdpm/CIS_bdpm.txt', 'utf8'), readFileSync('tests/fixtures/bdpm/CIS_COMPO_bdpm.txt', 'utf8'));
const idx = indexProducts(products);
const index = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
const med = (brand: string, pick?: (m: (typeof index.meds)[number]) => boolean) => index.meds.find((m) => m.b === brand && (!pick || pick(m)))!;
const run = (m: ReturnType<typeof med>) => findCandidates(m, idx);

describe('normalisation des substances et dosages', () => {
  it('variantes d’orthographe et sels', () => {
    expect(baseKey('ALPHA-AMYLASE')).toBe(baseKey('ALFA-AMYLASE'));
    expect(baseKey('CIPROFLOXACINE CHLORHYDRATE EXPRIME EN CIPROFLOXACINE')).toBe(baseKey('CIPROFLOXACINE'));
    expect(baseKey('TRIMETAZIDINE DICHLORHYDRATE')).toBe(baseKey('DICHLORHYDRATE DE TRIMETAZIDINE'));
    expect(baseKey('GOSERELINE ACETATE EXPRIME EN GOSERELINE')).toBe(baseKey('ACETATE DE GOSERELINE'));
  });
  it('concentrations équivalentes sans confondre les dosages', () => {
    const a = parseAmount('20000 U.CEIP', '100 ml de sirop')!;
    const b = parseAlgerianDose('200 U CEIP/ML')![0];
    expect(a.v).toBeCloseTo(b.v);
    expect(a.unit).toBe(b.unit);
    expect(parseAlgerianDose('500MG/5ML')![0].v).toBeCloseTo(100); // 100 mg/ml
    expect(parseAlgerianDose('500MG/5ML')![0].v).not.toBeCloseTo(parseAlgerianDose('500MG/10ML')![0].v);
    expect(parseAlgerianDose('1G/125MG')).toHaveLength(2);
    expect(parseAlgerianDose('0,001')).toBeNull(); // sans unité : non comparable
  });
  it('format BDPM : la fraction thérapeutique (FT) porte la teneur', () => {
    const c = products.find((p) => p.cis === '61378274')!;
    expect(c.actives).toHaveLength(1);
    expect(c.actives[0].amount!.v).toBe(500);
    expect(products.find((p) => p.cis === '99000006')!.multiElement).toBe(true);
  });
});

describe('récupération puis évaluation des candidats', () => {
  it('MAXILASE sirop : alfa/alpha + 20000 U/100 ml = 200 U/ml → palier strict ; comprimé enrobé rejeté', () => {
    const r = run(med('MAXILASE'));
    expect(r.candidates[0]).toMatchObject({ cis: '64871233', stage: 'strict' });
    expect(r.rejected.map((x) => x.cis)).toContain('99000001');
    expect(r.rejected.find((x) => x.cis === '99000001')!.reasons.join(' ')).toMatch(/forme différente/);
  });
  it('CIPRO 500 : strict ; 250 mg en « partiel » avec écart de dosage ; collyre rejeté (voie)', () => {
    const r = run(med('CIPRO 500'));
    expect(r.candidates[0]).toMatchObject({ cis: '61378274', stage: 'strict' });
    const p = r.candidates.find((c) => c.cis === '99000002')!;
    expect(p.stage).toBe('partial');
    expect(p.differences.join(' ')).toMatch(/dosage différent/);
    expect(r.rejected.find((x) => x.cis === '99000003')!.reasons.join(' ')).toMatch(/voie différente/);
  });
  it('VASTAREL : strict ; trimétazidine non LM rejetée (libération)', () => {
    const r = run(med('VASTAREL', (m) => m.dose === 'm:35000'));
    expect(r.candidates[0]).toMatchObject({ cis: '62611660', stage: 'strict' });
    expect(r.rejected.find((x) => x.cis === '99000005')!.reasons.join(' ')).toMatch(/libération différente/);
  });
  it('ZOLADEX : 3,6 → 67037162 strict, 10,8 → candidat strict distinct ; dosages jamais confondus', () => {
    const z36 = run(med('ZOLADEX', (m) => m.dose === 'm:3600'));
    const z108 = run(med('ZOLADEX', (m) => m.dose === 'm:10800'));
    expect(z36.candidates[0]).toMatchObject({ cis: '67037162', stage: 'strict' });
    expect(z36.candidates.find((c) => c.cis === '99000004')!.stage).toBe('partial');
    expect(z108.candidates[0]).toMatchObject({ cis: '99000004', stage: 'strict' });
    expect(z108.candidates.find((c) => c.cis === '67037162')!.stage).toBe('partial');
  });
  it('DIOSMINE 300 comprimé → MEDIVEINE strict', () => {
    expect(run(med('DIO', (m) => m.dose === 'm:300000' && /^COMPRIMES?$/.test(m.f ?? ''))).candidates[0]).toMatchObject({ cis: '66849292', stage: 'strict' });
  });
  it('substance absente de la BDPM → aucun candidat (rien d’inventé)', () => {
    expect(run(med('GLUCOPHAGE')).candidates).toHaveLength(0);
  });
});
