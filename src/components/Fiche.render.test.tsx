import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildIndex } from '../lib/data';
import type { ClinicalStore } from '../lib/clinical';
import type { RawMed } from '../lib/types';
import { Fiche } from './Fiche';

const index = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
const clinical = JSON.parse(readFileSync('public/data/clinical.json', 'utf8')) as ClinicalStore;
const html = (brand: string, pick?: (m: (typeof index.meds)[number]) => boolean) =>
  renderToStaticMarkup(
    <Fiche med={index.meds.find((m) => m.b === brand && (!pick || pick(m)))!} index={index} clinical={clinical} onOpen={() => {}} />,
  );

describe('rendu réel des fiches (HTML serveur)', () => {
  it('CIPRO 500 : cartes FR+AR, référence compatible, source BDPM, pas d’avertissement', () => {
    const h = html('CIPRO 500');
    expect(h).toContain('Référence compatible');
    expect(h).toContain('CIPROFLOXACINE EG 500 mg');
    expect(h).toContain('medicament/61378274/extrait');
    expect(h).toContain('لا يُؤخذ مع منتجات الألبان');
    expect(h).toContain('Contre-indications');
    expect(h).toContain('Photo non disponible');
    expect(h).not.toContain('non vérifiées pour cette formulation');
  });
  it('VASTAREL : même spécialité mais notice française signalée', () => {
    const h = html('VASTAREL');
    expect(h).toContain('62611660');
    expect(h).toContain('notice algérienne peut différer');
  });
  it('ZOLADEX 3,6 : informations ; ZOLADEX 10,8 : avertissement conservé', () => {
    expect(html('ZOLADEX', (m) => m.dose === 'm:3600')).toContain('67037162');
    const h = html('ZOLADEX', (m) => m.dose === 'm:10800');
    expect(h).toContain('non vérifiées pour cette formulation');
    expect(h).not.toContain('Référence compatible');
  });
  it('DIOSMINE : comprimé nu informé (RCP 2012 signalé) ; pelliculé avertissement', () => {
    const h = html('DIO');
    expect(h).toContain('66849292');
    expect(h).toContain('RCP ancien (2012)');
    expect(html('DIOVEINE')).toContain('non vérifiées pour cette formulation');
  });
});
