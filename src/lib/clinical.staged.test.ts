import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildIndex } from './data';
import { resolveClinical, matchClinical, recordsToStore, type ClinicalDb, type ClinicalStore } from './clinical';
import type { RawMed } from './types';

const index = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
const store = recordsToStore(JSON.parse(readFileSync('public/data/clinical-db.json', 'utf8')) as ClinicalDb) as ClinicalStore;
const find = (brand: string, pick?: (m: (typeof index.meds)[number]) => boolean) => index.meds.find((m) => m.b === brand && (!pick || pick(m)));

describe('résolution par paliers — régression « information clinique absente »', () => {
  it('MAXILASE 200 U CEIP/ML sirop : trouvé (cas du bug signalé)', () => {
    const m = find('MAXILASE', (x) => x.f === 'SIROP')!;
    const r = resolveClinical(store, m);
    expect(r.tier).toBe('compatible');
    expect(r.entry!.reference.cis).toBe('64871233');
    expect(r.entry!.fr.indications).toMatch(/oropharynx/);
    expect(r.entry!.ar.indications).toBeTruthy();
  });
  it('MAXILASE comprimé enrobé 3000 U : PAS d’information du sirop (autre forme et dosage) — motifs exacts', () => {
    const m = index.meds.find((x) => x.b === 'MAXILASE' && x.f !== 'SIROP');
    if (!m) return;
    const r = resolveClinical(store, m);
    expect(r.tier).toBe('none');
    expect(r.examined[0].reasons.join(' ')).toMatch(/dosage différent/);
    expect(r.examined[0].reasons.join(' ')).toMatch(/forme différente/);
  });
  it('palier « proche » : comprimé pelliculé/enrobé/nu avec écart de forme affiché', () => {
    const oza = resolveClinical(store, find('OZAFLOX')!);
    expect(oza.tier).toBe('close');
    expect(oza.differences[0]).toMatch(/Forme/);
    const dioveine = resolveClinical(store, find('DIOVEINE')!);
    expect(dioveine.tier).toBe('close');
  });
  it('jamais de rattachement si dosage, voie ou libération diffèrent', () => {
    const z108 = resolveClinical(store, find('ZOLADEX', (m) => m.dose === 'm:10800')!);
    expect(z108.tier).toBe('none');
    expect(z108.entry).toBeNull();
    expect(z108.examined[0].reasons.join(' ')).toMatch(/dosage différent/);
    const cipro750 = index.meds.find((m) => m.k.startsWith('ciprofloxacine-chlorhydrate') && m.dose === 'm:750000' && m.route === 'oral');
    if (cipro750) expect(resolveClinical(store, cipro750).tier).toBe('none');
    // injectable de même substance : voie différente
    const inj = index.meds.find((m) => m.d.includes('CIPROFLOXACINE') && m.route === 'parenteral');
    if (inj) expect(resolveClinical(store, inj).tier).toBe('none');
  });
  it('matchClinical (strict) reste inchangé pour les palier « proche »', () => {
    expect(matchClinical(store, find('OZAFLOX')!)).toBeNull();
    expect(matchClinical(store, find('CIPRO 500')!)).not.toBeNull();
  });
});

describe('matrice de 20 médicaments (sirops, comprimés, gélules, injectables, crèmes, collyres, suppositoires…)', () => {
  const pick = (label: string, re: RegExp, pickFn?: (m: (typeof index.meds)[number]) => boolean) => ({ label, m: index.meds.find((x) => re.test(x.b) && (!pickFn || pickFn(x)))! });
  const cases = [
    pick('sirop', /^MAXILASE$/, (m) => m.f === 'SIROP'),
    pick('sirop', /^TOPLEXIL$/),
    pick('suspension buvable', /^CLAMOXYL$/),
    pick('sirop paracétamol', /^DOLIPRANE$/, (m) => m.family === 'sirop' || /SUSP|SOL/.test(m.f ?? '')),
    pick('comprimé pelliculé', /^CIPRO 500$/),
    pick('comprimé LM', /^VASTAREL$/),
    pick('comprimé', /^GLUCOPHAGE$/),
    pick('comprimé', /^DIO$/),
    pick('comprimé pelliculé (proche)', /^DIOVEINE$/),
    pick('comprimé enrobé (proche)', /^OZAFLOX$/),
    pick('gélule', /^DINALEXIN$/),
    pick('gélule gastro-résistante', /./, (m) => /omeprazole/.test(m.k) && m.family === 'gelule'),
    pick('injectable (implant 3,6)', /^ZOLADEX$/, (m) => m.dose === 'm:3600'),
    pick('injectable (implant 10,8)', /^ZOLADEX$/, (m) => m.dose === 'm:10800'),
    pick('injectable', /./, (m) => /heparine/.test(m.k) && m.route === 'parenteral'),
    pick('crème', /./, (m) => m.family === 'creme' && m.route === 'dermal'),
    pick('pommade', /./, (m) => m.family === 'pommade'),
    pick('collyre', /^VOLTARENE$/),
    pick('suppositoire', /^DOLIPRANE$/, (m) => m.family === 'suppositoire'),
    pick('sachet / poudre', /^AUGMENTIN$/),
  ];
  it('20 cas : seuls les rattachements justifiés par un RCP source affichent du contenu', () => {
    const lines: string[] = [];
    const out = { compatible: 0, close: 0, none: 0 };
    for (const { label, m } of cases) {
      expect(m, `produit introuvable pour « ${label} »`).toBeTruthy();
      const r = resolveClinical(store, m);
      out[r.tier]++;
      lines.push(`${label.padEnd(30)} | ${(m.b + ' ' + (m.g ?? '')).padEnd(32)} | ${(m.f ?? '').slice(0, 30).padEnd(30)} | ${m.route.padEnd(10)} | ${r.tier.padEnd(10)} | ${r.entry ? r.entry.reference.cis : r.examined.map((x) => x.reasons.join('/')).join(' ; ') || '(aucune référence curée pour cette substance)'}`);
      // garde-fou : aucun contenu clinique sans source ni sans correspondance
      if (r.tier === 'none') expect(r.entry).toBeNull();
      else expect(r.entry!.sources.length).toBeGreaterThan(0);
    }
    const covered = index.meds.filter((m) => resolveClinical(store, m).tier !== 'none');
    lines.push(`\nCouverture catalogue : ${covered.length}/${index.meds.length} produits (${((100 * covered.length) / index.meds.length).toFixed(2)} %), DCI : ${new Set(covered.map((m) => m.k)).size}/${new Set(index.meds.map((m) => m.k)).size}`);
    lines.push(`Matrice 20 : compatible=${out.compatible} proche=${out.close} aucune=${out.none}`);
    writeFileSync('/tmp/matrix20.txt', lines.join('\n'));
    console.log('\n' + lines.join('\n'));
    expect(cases).toHaveLength(20);
  });
});
