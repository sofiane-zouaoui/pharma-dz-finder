import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildIndex } from './data';
import { matchSegment, segmentLine } from './match';
import type { RawMed } from './types';

const index = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
const seg = (text: string, conf = 90) => ({ text, conf, image: 0 });

describe('correspondance OCR → nomenclature', () => {
  it('nom exact + dosage → sûr', () => {
    const x = matchSegment(index, seg('GLUCOPHAGE 1000MG CP B/30'))!;
    expect(x.status).toBe('sure');
    expect(index.byId.get(x.selected!)!.b).toBe('GLUCOPHAGE');
  });
  it('faute OCR → jamais « sûr » : proposé à confirmer', () => {
    const x = matchSegment(index, seg('GLUCOPHAGF 1000MG'))!;
    expect(x.status).not.toBe('sure');
    expect(x.selected).toBeNull();
  });
  it('texte inconnu → non reconnu, aucune substitution', () => {
    const x = matchSegment(index, seg('QWXZVBNM PLKJH'))!;
    expect(x.status).toBe('none');
    expect(x.candidates).toHaveLength(0);
  });
  it('nombres seuls et en-têtes ignorés', () => {
    expect(matchSegment(index, seg('1266,00'))).toBeNull();
    expect(matchSegment(index, seg('Désignation'))).toBeNull();
  });
  it('plusieurs présentations → choix explicite', () => {
    const x = matchSegment(index, seg('PARACETAMOL'))!;
    expect(['dci', 'choose']).toContain(x.status);
    expect(x.selected).toBeNull();
  });
  it('segmentation par colonnes', () => {
    const w = (t: string, x0: number, x1: number) => ({ text: t, conf: 90, x0, x1, y0: 0, y1: 20 });
    const s = segmentLine([w('DOLIPRANE', 0, 90), w('500MG', 100, 150), w('SANOFI', 400, 460)], 0);
    expect(s.map((x) => x.text)).toEqual(['DOLIPRANE 500MG', 'SANOFI']);
  });
});
