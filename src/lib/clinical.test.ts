import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildIndex } from './data';
import { matchClinical, recordsToStore, type ClinicalDb, type ClinicalStore } from './clinical';
import { matchImage, type ImageStore } from './images';
import type { RawMed } from './types';

const index = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
const store = recordsToStore(JSON.parse(readFileSync('public/data/clinical-db.json', 'utf8')) as ClinicalDb) as ClinicalStore;
const images = JSON.parse(readFileSync('public/data/images.json', 'utf8')) as ImageStore;
const byBrand = (b: string) => index.meds.filter((m) => m.b === b);
const idOf = (m: { i: string }) => matchClinical(store, m as never)?.id ?? null;

describe('CIPRO 500 mg comprimé pelliculé', () => {
  it('apparié au RCP ciprofloxacine 500 mg cp pelliculé ; comprimé ENROBÉ et autres dosages exclus', () => {
    const cipro = byBrand('CIPRO 500')[0];
    expect(idOf(cipro)).toBe('ciprofloxacine-500-cp-pellicule');
    const e = matchClinical(store, cipro)!;
    expect(e.level).toBe('compatible');
    expect(e.reference.cis).toBe('61378274');
    expect(e.fr.meals).toMatch(/indépendamment des repas/);
    expect(e.ar.meals).toBeTruthy();
    // comprimé enrobé : forme non identique au RCP → pas d'information
    expect(idOf(byBrand('OZAFLOX')[0])).toBeNull();
    // autres dosages de ciprofloxacine → pas d'information
    const other = index.meds.filter((m) => m.k === cipro.k && m.dose !== cipro.dose);
    for (const m of other) expect(idOf(m)).toBeNull();
    const rows = index.meds.filter((m) => m.k === cipro.k && m.dose === cipro.dose).map((m) => `${m.b} [${m.f}] -> ${idOf(m) ? 'INFO' : 'non vérifié'}`);
    console.log('CIPRO 500 :\n  ' + rows.join('\n  '));
  });
});

describe('VASTAREL 35 mg', () => {
  it('apparié (LM, 35 mg, oral)', () => {
    const v = index.meds.find((m) => m.b === 'VASTAREL' && m.dose === 'm:35000')!;
    expect(idOf(v)).toBe('trimetazidine-35-cp-lm');
    const e = matchClinical(store, v)!;
    expect(e.fr.timing).toMatch(/matin et une fois le soir/);
    expect(e.fr.meals).toMatch(/repas/);
    expect(e.fr.contraindications?.join(' ')).toMatch(/Parkinson/);
    expect(e.reference.note).toMatch(/notice algérienne peut différer/);
  });
});

describe('ZOLADEX', () => {
  it('3,6 mg apparié ; 10,8 mg NON apparié (autre RCP non vérifié)', () => {
    const z = byBrand('ZOLADEX');
    const z36 = z.find((m) => m.dose === 'm:3600')!;
    const z108 = z.find((m) => m.dose === 'm:10800')!;
    expect(idOf(z36)).toBe('gosereline-3-6-implant');
    expect(idOf(z108)).toBeNull();
    expect(z36.family).toBe('implant');
  });
});

describe('DIOSMINE 300 mg', () => {
  it('comprimé nu apparié ; comprimé pelliculé non apparié', () => {
    const dio = index.meds.find((m) => m.b === 'DIO' && m.dose === 'm:300000' && /^COMPRIMES?$/.test(m.f ?? ''))!;
    const lam = byBrand('LAMOVEN')[0];
    const dioveine = byBrand('DIOVEINE')[0];
    expect(idOf(dio)).toBe('diosmine-300-comprime');
    expect(idOf(lam)).toBe('diosmine-300-comprime');
    expect(idOf(dioveine)).toBeNull();
    expect(dioveine.f).toMatch(/PELLICULE/);
  });
});

describe('garde-fous', () => {
  it('toute entrée a une source https et rien n’est affiché sans source', () => {
    for (const e of store.entries) {
      expect(e.sources.length).toBeGreaterThan(0);
      for (const s of e.sources) expect(s.url).toMatch(/^https:\/\//);
    }
    const copy: ClinicalStore = JSON.parse(JSON.stringify(store));
    copy.entries[0].sources = [];
    expect(matchClinical(copy, byBrand('CIPRO 500')[0])).toBeNull();
  });
  it('aucune photo livrée sans vérification ; une photo n’est acceptée que pour le produit exact', () => {
    expect(images.entries).toHaveLength(0);
    const v = index.meds.find((m) => m.b === 'VASTAREL' && m.dose === 'm:35000')!;
    const ok: ImageStore = {
      version: 1,
      entries: [{ medId: v.i, src: 'images/test.webp', verifiedFor: { brand: 'VASTAREL', dosage: '35MG', form: v.f! }, source: { label: 't', url: 'https://x.y' }, verifiedBy: 't', verifiedOn: '2026-01-01' }],
    };
    expect(matchImage(ok, v)).not.toBeNull(); // FIXTURE DE TEST (non livrée)
    // mauvais dosage vérifié → refusé
    const bad = JSON.parse(JSON.stringify(ok)) as ImageStore;
    bad.entries[0].verifiedFor.dosage = '20MG';
    expect(matchImage(bad, v)).toBeNull();
    // autre produit de même DCI → refusé
    const other = index.meds.find((m) => m.k === v.k && m.i !== v.i);
    if (other) expect(matchImage(ok, other)).toBeNull();
  });
});
