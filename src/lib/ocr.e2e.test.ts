import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildIndex } from './data';
import { createOcr, recognizeSegments } from './ocr';
import { extractAll } from './match';
import type { RawMed } from './types';

const index = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
// les ids de la vérité terrain sont ceux de l'ancienne nomenclature : on les traduit vers le catalogue actuel (champ li)
const truth = (JSON.parse(readFileSync('tests/fixtures/shot_truth.json', 'utf8')) as RawMed[]).map((t) => ({ ...t, i: index.legacy.get(t.i) ?? t.i }));

describe('OCR de bout en bout (Tesseract.js local, langues fra+eng)', () => {
  for (const file of ['tests/fixtures/shot_light2.png', 'tests/fixtures/shot_dark_inv2.png']) {
    it(file, async () => {
      const worker = await createOcr(['fra', 'eng'], { langPath: 'public/ocr/lang' });
      const t0 = Date.now();
      const segs = await recognizeSegments(worker, readFileSync(file), 0);
      const ms = Date.now() - t0;
      await worker.terminate();
      const items = extractAll(index, segs);
      let found = 0;
      let exact = 0;
      const lines: string[] = [];
      for (const t of truth) {
        const hit = items.find((x) => x.candidates.some((c) => c.i === t.i) || x.matchedLabel === t.b);
        // le catalogue contient davantage de présentations par marque : « sûr » ou « plusieurs présentations » dont la bonne est proposée
        const sel = (hit?.status === 'sure' && hit.selected === t.i) || (hit?.status === 'choose' && hit.candidates.some((c) => c.i === t.i));
        if (hit) found++;
        if (sel) exact++;
        lines.push(`${t.b.padEnd(12)} ${(t.g ?? '').padEnd(14)} -> ${hit ? hit.status.padEnd(9) + ' sim=' + hit.sim.toFixed(2) + ' ncand=' + hit.candidates.length + (hit.dosageMismatch ? ' DOSAGE?' : '') : 'ABSENT'}`);
      }
      const wrongSure = items.filter((x) => x.status === 'sure' && !truth.some((t) => t.i === x.selected));
      console.log(`\n== ${file}  OCR ${ms} ms | segments=${segs.length} | items=${items.length}\n${lines.join('\n')}\nretrouvés=${found}/10  sûr+exact=${exact}/10  faux "sûr"=${wrongSure.length} ${wrongSure.map((x) => x.raw + '→' + x.matchedLabel).join(' ; ')}`);
      console.log('segments bruts:', segs.map((s) => s.text).slice(0, 14).join(' | '));
      expect(found).toBe(10);
      expect(exact).toBe(10);
      expect(wrongSure.length).toBe(0);
    }, 120_000);
  }
});

describe('OCR : quantités lues (colonne « Qté »)', () => {
  it('extrait la quantité de chaque médicament, sans la confondre avec le n° de ligne ni le prix', async () => {
    const qtyTruth = JSON.parse(readFileSync('tests/fixtures/shot_qty_truth.json', 'utf8')) as Array<{ i: string; b: string; qty: number }>;
    const worker = await createOcr(['fra', 'eng'], { langPath: 'public/ocr/lang' });
    const segs = await recognizeSegments(worker, readFileSync('tests/fixtures/shot_qty2.png'), 0);
    await worker.terminate();
    const items = extractAll(index, segs);
    let good = 0;
    const lines: string[] = [];
    for (const t of qtyTruth) {
      const id = index.legacy.get(t.i) ?? t.i;
      const hit = items.find((x) => x.candidates.some((c) => c.i === id) || x.matchedLabel === t.b);
      const okq = hit?.qty === t.qty;
      if (okq) good++;
      lines.push(`${t.b.padEnd(12)} attendu=${t.qty} lu=${hit?.qty ?? 'null'} (${hit?.qtyFrom ?? '-'})`);
    }
    console.log('\n' + lines.join('\n') + `\nquantités exactes: ${good}/${qtyTruth.length}`);
    expect(good).toBeGreaterThanOrEqual(9);
    // jamais de quantité inventée pour un texte non reconnu
    for (const x of items.filter((y) => y.status === 'none')) expect(x.qty).toBeNull();
  }, 120_000);
});
