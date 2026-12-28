import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { pdfToText, docFromInput } from '../src/pdf';
import { extractRcp } from '../src/extract';
import { buildIdentity } from '../src/identity';
import type { Med } from '../../src/lib/types';

// FIXTURE SYNTHÉTIQUE (PDF généré pour le test, non issu d'un laboratoire) : valide la chaîne PDF → texte → rubriques.
const pdf = new Uint8Array(readFileSync('enrichment/tests/fixtures/rcp-synthetique.pdf'));

describe('extraction de PDF', () => {
  it('lit le texte et reconstitue les lignes', async () => {
    const t = await pdfToText(pdf);
    expect(t).toMatch(/4\.2\. Posologie et mode d'administration/);
    expect(t).toMatch(/1 comprime de 10 mg deux fois par jour/);
  });
  it('découpe les rubriques RCP depuis le PDF, sans rien inventer', async () => {
    const ex = extractRcp(await pdfToText(pdf));
    const by = Object.fromEntries(ex.map((e) => [e.key, e.text]));
    expect(by.indications).toMatch(/etats de test/);
    expect(by.timing).toMatch(/deux fois par jour, pendant 7 jours/);
    expect(by.how).toMatch(/Voie orale/);
    expect(by.meals).toMatch(/pendant les repas/);
    expect(by.contraindications).toMatch(/Hypersensibilite/);
    expect(by.sideEffects).toMatch(/Nausees/);
    expect(by.interactions).toBeUndefined(); // 4.5 absent du document → reste indisponible
    expect(by.type).toBeUndefined();
  });
  it('document déposé : jamais « exact » sans attestation, composition prise du catalogue', async () => {
    const med = { i: 't', b: 'EXEMPLAZOL', d: 'EXEMPLAZOL', k: 'exemplazol', g: '10MG', f: 'COMPRIME', route: 'oral', family: 'comprime', release: 'STD', dose: 'm:10000', nb: 'exemplazol' } as unknown as Med;
    const doc = await docFromInput({ input: { kind: 'pdf', data: pdf }, identity: buildIdentity(med), title: 'RCP test', url: 'file:rcp-synthetique.pdf', kind: 'rcp', now: '2026-01-01T00:00:00Z' });
    expect(doc.source).toBe('manufacturer');
    expect(doc.sections.map((s) => s.key)).toContain('timing');
  });
});
