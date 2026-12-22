import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { classifyForm } from './forms';
import type { RawMed } from './types';

const meds = JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[];

describe('classification des formes', () => {
  it('cas connus', () => {
    const c = (f: string) => classifyForm(f);
    expect(c('COMPRIME PELLICULE A LIBERATION PROLONGEE')).toMatchObject({ route: 'oral', family: 'comprime', release: 'LP' });
    expect(c('COMPRIME PELLICULE')).toMatchObject({ route: 'oral', family: 'comprime', release: 'STD' });
    expect(c('COLLYRE EN SOLUTION').route).toBe('ophthalmic');
    expect(c('POMMADE OPHTALMIQUE').route).toBe('ophthalmic');
    expect(c('SOLUTION INJECTABLE SOUS CUTANE EN SERINGUE PRE-REMPLIE').route).toBe('parenteral');
    expect(c('SUPPOSITOIRE').route).toBe('rectal');
    expect(c('CREME VAGINALE').route).toBe('vaginal');
    expect(c('COMPRIME EFFERVESSANT').release).toBe('EFF');
    expect(c('GELULE A MICRO-GRANULES GASTRO-RESISTANTS').release).toBe('GR');
    expect(c('SOLUTION INJECTABLE ET BUVABLE').route).toBe('multiple');
  });
  it('moins de 1 % des produits sans voie déterminée (catalogue complet, formes abrégées)', () => {
    const unknown = meds.filter((m) => classifyForm(m.f).route === 'unknown').length;
    console.log(`voie non déterminée: ${unknown}/${meds.length}`);
    expect(unknown / meds.length).toBeLessThan(0.01);
  });
});
