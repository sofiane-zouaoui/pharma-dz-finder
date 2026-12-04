import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildIndex } from './data';
import { matchClinical, type ClinicalStore } from './clinical';
import type { RawMed } from './types';

const index = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
const real = JSON.parse(readFileSync('public/data/clinical.json', 'utf8')) as ClinicalStore;

describe('couche clinique stricte', () => {
  it('aucune donnée clinique n’est livrée sans vérification', () => {
    expect(real.entries).toHaveLength(0);
    expect(matchClinical(real, index.meds[0])).toBeNull();
  });
  it('FIXTURE DE TEST (non livrée) : correspondance exacte requise sur dosage, forme, voie, libération', () => {
    const lp = index.meds.find((m) => m.release === 'LP' && m.route === 'oral')!;
    const store: ClinicalStore = {
      version: 1,
      entries: [
        {
          id: 'test',
          match: { dciSlug: lp.k, dosages: [lp.dose], families: [lp.family], routes: ['oral'], releases: ['LP'] },
          indicationsAr: 'نص اختبار',
          sources: [{ label: 'test', url: 'https://example.org', docType: 'RCP', retrievedOn: '2026-01-01' }],
          verifiedBy: 'test',
          verifiedOn: '2026-01-01',
        },
      ],
    };
    expect(matchClinical(store, lp)).not.toBeNull();
    // même DCI, autre libération ou autre dosage → pas d'information
    const other = (index.byDci.get(lp.k) ?? []).find((m) => m.release !== 'LP' || m.dose !== lp.dose);
    if (other) expect(matchClinical(store, other)).toBeNull();
    // entrée sans source → jamais affichée
    store.entries[0].sources = [];
    expect(matchClinical(store, lp)).toBeNull();
  });
});
