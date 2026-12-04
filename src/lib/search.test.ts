import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildIndex, type Index } from './data';
import { search, fuzzySearch } from './search';
import { sameDciGroups } from './grouping';
import { canonDosage } from './dosage';
import type { RawMed } from './types';

let index: Index;
beforeAll(() => {
  const raw = JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[];
  index = buildIndex(raw);
});

describe('recherche', () => {
  it('"maxi" retourne MAXILASE (marque réelle de la nomenclature)', () => {
    const r = search(index, 'maxi');
    expect(r.length).toBeGreaterThan(0);
    expect(r.map((h) => h.med.b)).toContain('MAXILASE');
  });
  it('insensible à la casse et aux accents', () => {
    expect(search(index, 'MAXILASE').length).toBe(search(index, 'maxilase').length);
    expect(search(index, 'créme').length).toBeGreaterThan(0);
  });
  it('par DCI', () => {
    const r = search(index, 'paracetamol');
    expect(r.length).toBeGreaterThan(20);
    expect(r.every((h) => /PARACETAMOL/.test(h.med.d) || h.med.nb.includes('paracetamol'))).toBe(true);
  });
  it('par dosage (mot exact) et combiné', () => {
    const r = search(index, 'paracetamol 500 mg');
    expect(r.length).toBeGreaterThan(5);
    expect(r.every((h) => h.med.dose.length > 0)).toBe(true);
    const r10 = search(index, 'cetirizine 10mg');
    expect(r10.length).toBeGreaterThan(3);
    // « 10mg » = dosage de 10 mg (y compris 10MG/ML) — jamais un conditionnement B/10
    expect(r10.every((h) => h.med.gw.includes('10') && h.med.gw.includes('mg'))).toBe(true);
  });
  it('par forme et laboratoire', () => {
    expect(search(index, 'collyre').length).toBeGreaterThan(10);
    expect(search(index, 'saidal').length).toBeGreaterThan(10);
  });
  it('texte partiel au milieu du mot', () => {
    expect(search(index, 'axilas').map((h) => h.med.b)).toContain('MAXILASE');
  });
  it('tolérance aux fautes en repli', () => {
    expect(fuzzySearch(index, 'maxilsae').map((h) => h.med.b)).toContain('MAXILASE');
  });
  it('latence : < 30 ms par requête (moyenne sur 50 requêtes)', () => {
    const qs = ['a', 'am', 'amox', 'para 500', 'vit c', 'insul', 'cef', 'doli', 'ome 20', 'gel'];
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) for (const q of qs) search(index, q);
    const avg = (performance.now() - t0) / 50;
    console.log(`latence moyenne: ${avg.toFixed(2)} ms/requête`);
    expect(avg).toBeLessThan(30);
  });
});

describe('même DCI', () => {
  it('sépare dosages, formes à libération différente et voies', () => {
    const lp = index.meds.find((m) => m.release === 'LP' && m.route === 'oral' && (index.byDci.get(m.k)?.length ?? 0) > 8)!;
    const groups = sameDciGroups(index, lp);
    const strict = groups.find((g) => g.level === 'strict');
    for (const m of strict?.meds ?? []) {
      expect(m.k).toBe(lp.k);
      expect(m.dose).toBe(lp.dose);
      expect(m.release).toBe(lp.release);
      expect(m.family).toBe(lp.family);
      expect(m.route).toBe(lp.route);
    }
    for (const g of groups.filter((g) => g.level === 'dosage')) for (const m of g.meds) expect(m.release).toBe(lp.release);
    const total = groups.reduce((a, g) => a + g.meds.length, 0);
    expect(total).toBe((index.byDci.get(lp.k)?.length ?? 1) - 1);
    console.log(`${lp.b} ${lp.g} ${lp.f}: ` + groups.map((g) => `${g.level}=${g.meds.length}`).join(' '));
  });
  it('aucun produit hors DCI dans les groupes', () => {
    const med = index.meds.find((m) => m.b === 'MAXILASE')!;
    for (const g of sameDciGroups(index, med)) for (const m of g.meds) expect(m.k).toBe(med.k);
  });
});

describe('dosage canonique', () => {
  it('unités équivalentes', () => {
    expect(canonDosage('1 G')).toBe(canonDosage('1000MG'));
    expect(canonDosage('0,5G')).toBe(canonDosage('500 mg'));
    expect(canonDosage('10MG')).not.toBe(canonDosage('100MG'));
  });
});
