import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LangProvider } from '../i18n';
import { EnrichedCards } from './Fiche';
import type { RecordV2 } from '../lib/enriched';
import { enrichedKey } from '../lib/enriched';
import { shardOf } from '../lib/clinicalShard';
import { identityKey } from '../../enrichment/src/identity';
import { readFileSync } from 'node:fs';
import { buildIndex } from '../lib/data';
import type { RawMed } from '../lib/types';

// FICHE DE TEST SYNTHÉTIQUE (construite pour vérifier l'affichage ; ce n'est pas une donnée clinique réelle).
const src = (ref: string) => ({ docId: 'bdpm:1', url: 'https://example.test/rcp', ref });
const rec = (): RecordV2 =>
  ({
    v: 2, identityKey: 'k', catalogueIds: ['dz-1'], identity: { brand: 'TEST', dci: 'testamide', doseRaw: '5MG', form: 'COMPRIME', route: 'oral', release: 'STD', family: 'comprime', flags: [] },
    status: 'partially_verified', locked: false, createdAt: '2026-12-22', checkedAt: '2026-12-22T10:00:00Z', engine: 'x', history: [],
    humanReview: { needed: true, reasons: ['aucun humain n’a relu cette fiche'] },
    sources: [{ docId: 'bdpm:1', source: 'bdpm', kind: 'rcp', url: 'https://example.test/rcp', title: 'RCP TESTAMIDE 5 mg', retrievedAt: '2026-12-22T10:00:00Z', level: 'compatible', differences: [] }],
    sections: {
      indications: { key: 'indications', status: 'partially_verified', level: 'product', fr: ['Traitement des états de test.'], ar: ['علاج حالات الاختبار.'], sources: [src('RCP 4.1')], origin: 'verbatim' },
      timing: { key: 'timing', status: 'partially_verified', level: 'product', fr: ['1 comprimé de 5 mg par jour.'], ar: ['1 قرص من 5 ملغ يوميا.'], sources: [src('RCP 4.2')], origin: 'llm',
        conflicts: [{ docId: 'dailymed:2', ref: 'SPL 34068-7', text: 'Take 2.5 mg once daily.' }] },
      contraindications: { key: 'contraindications', status: 'partially_verified', level: 'substance', fr: ['Hypersensibilité.'], ar: ['فرط الحساسية.'], sources: [src('RCP 4.3')], origin: 'verbatim' },
      meals: { key: 'meals', status: 'unavailable', level: 'product', sources: [], origin: 'verbatim', note: 'Non précisé dans la documentation disponible.' },
    },
  }) as unknown as RecordV2;
const html = (lang: 'fr' | 'ar', r = rec()) => renderToStaticMarkup(<LangProvider initial={lang}><EnrichedCards rec={r} /></LangProvider>);

describe('fiche enrichie : statuts par rubrique, niveau, conflits, sources', () => {
  it('affiche pour chaque rubrique son statut, son niveau (produit / substance) et sa source ; jamais « validé » sans humain', () => {
    const h = html('fr');
    expect(h).toContain('Partiellement vérifié');
    expect(h).toContain('Propre au produit');
    expect(h).toContain('Information sur la substance — pas propre à ce produit');
    expect(h).toContain('Indisponible'); // rubrique « repas » absente de la source
    expect(h).toContain('Non précisé dans la documentation disponible.');
    expect(h).toContain('href="https://example.test/rcp"');
    expect(h).toContain("Elle n’a pas été validée par un pharmacien");
    expect(h).toContain('aucun humain n’a relu cette fiche');
    expect(h).not.toContain('Fiche validée par un humain');
  });
  it('conflit entre sources : les deux informations sont visibles', () => {
    const h = html('fr');
    expect(h).toContain('Sources en désaccord');
    expect(h).toContain('Take 2.5 mg once daily.');
    expect(h).toContain('1 comprimé de 5 mg par jour.');
  });
  it('traduction contrôlée signalée ; fiche verrouillée = validée par un humain', () => {
    expect(html('fr')).toContain('chiffres et unités contrôlés');
    expect(html('fr', { ...rec(), locked: true })).toContain('Fiche validée par un humain');
  });
  it('arabe : interface RTL, bloc arabe en premier, mêmes rubriques', () => {
    const h = html('ar');
    expect(h).toContain('خاص بهذا المنتج');
    expect(h).toContain('نقاط تحتاج مراجعة بشرية');
    expect(h).toContain('لا توجد معلومة محددة');
    expect(h.indexOf('lang="ar"')).toBeLessThan(h.indexOf('lang="fr"'));
    expect(h).toContain('1 قرص من 5 ملغ يوميا.');
  });
});

describe('clé de fiche partagée client / moteur', () => {
  it('le navigateur retrouve la fiche avec la même clé et le même fragment que le moteur', () => {
    const idx = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
    for (const id of ['dz-08822', 'dz-05251', 'dz-01152', 'dz-07601']) {
      const m = idx.byId.get(id)!;
      expect(enrichedKey(m)).toBe(identityKey(m));
      expect(shardOf(enrichedKey(m))).toBeGreaterThanOrEqual(0);
    }
  });
});
