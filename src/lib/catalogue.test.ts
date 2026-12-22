import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildIndex } from './data';
import { search, fuzzySearch } from './search';
import { sameDciGroups } from './grouping';
import { matchImage, type ImageStore } from './images';
import { displayStatus, recordsToStore, resolveClinical, type ClinicalDb } from './clinical';
import { baseKey } from './substance';
import type { RawMed } from './types';

const src = JSON.parse(readFileSync('data-source/catalogue.dz.json', 'utf8')).medicaments as Record<string, string>[];
const raw = JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[];
const index = buildIndex(raw);
const db = JSON.parse(readFileSync('public/data/clinical-db.json', 'utf8')) as ClinicalDb;
const store = recordsToStore(db)!;
const cl = (s?: string) => (s ?? '').replace(/\s+/g, ' ').trim();

describe('intégrité du catalogue fourni (aucune donnée perdue)', () => {
  it('les 15 975 lignes du kit sont toutes présentes, champs conservés', () => {
    expect(src).toHaveLength(15975);
    let checked = 0;
    for (const r of src) {
      const m = index.byId.get(r.id);
      expect(m, `ligne ${r.id} perdue`).toBeTruthy();
      expect(cl(m!.b)).toBe(cl(r['NOM DE MARQUE']));
      expect(cl(m!.d).replace(/\*+/g, '').trim()).toBe(cl(r['DENOMINATION COMMUNE INTERNATIONALE']).replace(/\*+/g, '').replace(/\s+/g, ' ').trim());
      expect(cl(m!.f ?? '')).toBe(cl(r.FORME));
      expect(cl(m!.c ?? '')).toBe(cl(r.CONDITIONNEMENT));
      expect(cl(m!.rn ?? '')).toBe(cl(r['N°ENREGISTREMENT']));
      if (cl(r.DOSAGE)) expect(m!.g).toBeTruthy();
      checked++;
    }
    expect(checked).toBe(15975);
  });
  it('anciennes lignes conservées (migration) et identifiants historiques redirigés', () => {
    expect(index.all.length).toBe(15975 + raw.filter((r) => r.src === 'n').length);
    expect(raw.filter((r) => r.src === 'n').length).toBe(13);
    expect(index.legacy.size).toBeGreaterThan(5000);
    const [old, cur] = [...index.legacy.entries()][0];
    expect(index.byId.get(cur)).toBeTruthy();
    expect(old).not.toBe(cur);
  });
  it('quasi-doublons : conservés dans les données, absents de la recherche, jamais deux n° distincts fusionnés', () => {
    const dups = raw.filter((r) => r.dup);
    expect(dups.length).toBeGreaterThan(1000);
    const ids = new Set(index.meds.map((m) => m.i));
    for (const d of dups) {
      expect(index.byId.has(d.i)).toBe(true);
      expect(ids.has(d.i)).toBe(false);
      const p = index.byId.get(d.dup!)!;
      expect(!d.rn || !p.rn || d.rn.replace(/\s/g, '') === p.rn.replace(/\s/g, '')).toBe(true);
    }
    // présentations différentes d'une même marque (conditionnements différents) jamais fusionnées
    const eco = index.meds.filter((m) => m.b === 'ECOCLAV');
    expect(eco.length).toBeGreaterThanOrEqual(4);
  });
  it('circuits : inconnu ≠ « non officine »', () => {
    const unknown = raw.filter((r) => r.r === undefined && r.h === undefined);
    expect(unknown.length).toBeGreaterThan(1000);
  });
});

describe('recherche sur le catalogue complet', () => {
  it('« maxi » trouve MAXILASE ; accents/casse/espaces ; mots incomplets', () => {
    expect(search(index, 'maxi').map((h) => h.med.b)).toContain('MAXILASE');
    expect(search(index, '  MaXiLaSe ').length).toBe(search(index, 'maxilase').length);
    expect(search(index, 'axilas').map((h) => h.med.b)).toContain('MAXILASE');
    expect(fuzzySearch(index, 'maxilsae').map((h) => h.med.b)).toContain('MAXILASE');
  });
  it('par DCI, dosage et forme', () => {
    expect(search(index, 'ciprofloxacine').length).toBeGreaterThan(10);
    expect(search(index, 'cipro 500').some((h) => h.med.b === 'CIPRO 500')).toBe(true);
    expect(search(index, 'collyre').length).toBeGreaterThan(20);
    const r = search(index, 'cetirizine 10 mg');
    expect(r.length).toBeGreaterThan(3);
  });
  it('latence < 40 ms en moyenne (16 000 entrées)', () => {
    const qs = ['a', 'am', 'amox', 'para 500', 'vit c', 'insul', 'cef', 'doli', 'ome 20', 'gel'];
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) for (const q of qs) search(index, q);
    expect((performance.now() - t0) / 50).toBeLessThan(40);
  });
});

describe('même DCI et associations', () => {
  it('médicaments composés : toutes les substances comptent (amoxicilline seule ≠ amoxicilline + acide clavulanique)', () => {
    const aug = index.meds.find((m) => m.b === 'AUGMENTIN')!;
    expect(baseKey(aug.d).split(' ').length).toBeGreaterThanOrEqual(2);
    const amox = index.meds.find((m) => baseKey(m.d) === 'amoxicilline');
    expect(amox).toBeTruthy();
    expect(aug.k).not.toBe(amox!.k);
    for (const g of sameDciGroups(index, aug)) for (const m of g.meds) expect(m.k).toBe(aug.k);
  });
  it('dosages/formes différents séparés, jamais « équivalents » automatiquement', () => {
    const m = index.meds.find((x) => x.b === 'CIPRO 500')!;
    const groups = sameDciGroups(index, m);
    const strict = groups.find((g) => g.level === 'strict');
    for (const x of strict?.meds ?? []) {
      expect(x.dose).toBe(m.dose);
      expect(x.route).toBe(m.route);
    }
    for (const g of groups.filter((g) => g.level === 'dosage')) for (const x of g.meds) expect(x.dose).not.toBe(m.dose);
  });
});

describe('photos : marque + forme + dosage uniquement', () => {
  const v = index.meds.find((m) => m.b === 'VASTAREL' && m.dose === 'm:35000')!;
  const mk = (over: Partial<ImageStore['entries'][0]['verifiedFor']> = {}, medId?: string): ImageStore => ({
    version: 1,
    entries: [{ medId, src: 'images/x.webp', verifiedFor: { brand: 'VASTAREL', dosage: '35MG', form: 'COMPRIME PELLICULE A LIBERATION MODIFIEE', ...over }, source: { label: 't', url: 'https://x.y' }, verifiedBy: 't', verifiedOn: '2026-01-01' }],
  });
  it('accepte même si conditionnement, laboratoire ou DCI diffèrent (non utilisés)', () => {
    expect(matchImage(mk(), v)).not.toBeNull(); // FIXTURE DE TEST (non livrée)
    const other = { ...v, c: 'AUTRE CONDITIONNEMENT', lab: 'AUTRE LABO' };
    expect(matchImage(mk(), other)).not.toBeNull();
  });
  it('refuse autre dosage, autre forme, autre marque (même DCI)', () => {
    expect(matchImage(mk({ dosage: '20MG' }), v)).toBeNull();
    expect(matchImage(mk({ form: 'COMPRIME' }), v)).toBeNull();
    expect(matchImage(mk({ brand: 'TRIMETAZIDINE BIOGARAN' }), v)).toBeNull();
    const sameDci = index.meds.find((m) => m.k === v.k && m.b !== v.b);
    if (sameDci) expect(matchImage(mk(), sameDci)).toBeNull();
  });
  it('aucune photo générique livrée', () => {
    expect(JSON.parse(readFileSync('public/data/images.json', 'utf8')).entries).toHaveLength(0);
  });
});

describe('statuts de vérification', () => {
  const st = (brand: string, pick?: (m: (typeof index.meds)[number]) => boolean, cands = false) => {
    const m = index.meds.find((x) => x.b === brand && (!pick || pick(x)))!;
    return displayStatus(resolveClinical(store, m), cands);
  };
  it('compatible → partiellement vérifié (jamais « vérifié » : aucune notice du produit algérien)', () => {
    expect(st('MAXILASE', (m) => m.f === 'SIROP')).toBe('partially_verified');
    expect(st('CIPRO 500')).toBe('partially_verified');
    expect(db.records.every((r) => r.status !== 'verified')).toBe(true);
  });
  it('référence examinée mais rejetée → non vérifié ; rien du tout → indisponible', () => {
    expect(st('ZOLADEX', (m) => m.dose === 'm:10800')).toBe('unverified');
    expect(st('GLUCOPHAGE')).toBe('unavailable');
    expect(st('GLUCOPHAGE', undefined, true)).toBe('unverified');
  });
  it('les fiches needs_review / unavailable / rejected n’affichent jamais de contenu', () => {
    const bad: ClinicalDb = { records: db.records.map((r, i) => ({ ...r, status: (['needs_review', 'unavailable', 'rejected', 'needs_review', 'rejected'] as const)[i] })) };
    expect(recordsToStore(bad)!.entries).toHaveLength(0);
  });
});
