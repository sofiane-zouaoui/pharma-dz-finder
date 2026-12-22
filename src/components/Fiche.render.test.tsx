import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildIndex } from '../lib/data';
import { recordsToStore, type ClinicalDb, type ClinicalStore } from '../lib/clinical';
import type { RawMed } from '../lib/types';
import { Fiche } from './Fiche';

const index = buildIndex(JSON.parse(readFileSync('public/data/meds.json', 'utf8')) as RawMed[]);
const clinical = recordsToStore(JSON.parse(readFileSync('public/data/clinical-db.json', 'utf8')) as ClinicalDb) as ClinicalStore;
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
    const h = html('VASTAREL', (m) => m.dose === 'm:35000');
    expect(h).toContain('62611660');
    expect(h).toContain('notice algérienne peut différer');
  });
  it('ZOLADEX 3,6 : informations ; ZOLADEX 10,8 : avertissement conservé', () => {
    expect(html('ZOLADEX', (m) => m.dose === 'm:3600')).toContain('67037162');
    const h = html('ZOLADEX', (m) => m.dose === 'm:10800');
    expect(h).toContain('non vérifiées pour cette formulation');
    expect(h).not.toContain('Référence compatible');
  });
  it('DIOSMINE : comprimé nu informé (RCP 2012 signalé) ; pelliculé = « référence proche » avec écart de forme affiché', () => {
    const h = html('DIO', (m) => m.dose === 'm:300000' && /^COMPRIMES?$/.test(m.f ?? ''));
    expect(h).toContain('66849292');
    expect(h).toContain('RCP ancien (2012)');
    // CHANGEMENT VOLONTAIRE (résolution par paliers) : avant, DIOVEINE (pelliculé) affichait l'avertissement.
    const d = html('DIOVEINE');
    expect(d).toContain('Référence proche');
    expect(d).toContain('COMPRIME PELLICULE');
    expect(d).toContain('66849292');
    expect(d).not.toContain('non vérifiées pour cette formulation');
  });
  it('MAXILASE sirop : informations, concentration équivalente signalée', () => {
    const h = html('MAXILASE');
    expect(h).toContain('64871233');
    expect(h).toContain('Référence compatible');
    expect(h).toContain('3 fois par jour');
    expect(h).toContain('3 مرات في اليوم');
    expect(h).not.toContain('non vérifiées pour cette formulation');
  });
  it('ZOLADEX 10,8 : trace des références écartées avec le motif exact', () => {
    const h = html('ZOLADEX', (m) => m.dose === 'm:10800');
    expect(h).toContain('Références examinées et écartées');
    expect(h).toContain('dosage différent');
  });
});

import { LangProvider, dirOf } from '../i18n';

describe('langues et statuts à l’affichage', () => {
  const med = (b: string, pick?: (m: (typeof index.meds)[number]) => boolean) => index.meds.find((m) => m.b === b && (!pick || pick(m)))!;
  const render = (m: ReturnType<typeof med>, lang: 'fr' | 'ar') =>
    renderToStaticMarkup(
      <LangProvider initial={lang}>
        <Fiche med={m} index={index} clinical={clinical} onOpen={() => {}} />
      </LangProvider>,
    );
  it('français : statut « Partiellement vérifié », blocs FR en LTR et AR en RTL', () => {
    const h = render(med('CIPRO 500'), 'fr');
    expect(h).toContain('Partiellement vérifié');
    expect(h).toContain('lang="fr" dir="ltr"');
    expect(h).toContain('lang="ar" dir="rtl"');
  });
  it('arabe : libellés arabes, bloc arabe placé en premier, noms/DCI/dosages non traduits', () => {
    const m = med('CIPRO 500');
    const h = render(m, 'ar');
    expect(h).toContain('موثّق جزئيا');
    expect(h).toContain('المصادر');
    expect(h).toContain(m.b);
    expect(h).toContain(m.g!);
    expect(h.indexOf('lang="ar"')).toBeLessThan(h.indexOf('lang="fr"'));
    expect(dirOf('ar')).toBe('rtl');
    expect(dirOf('fr')).toBe('ltr');
  });
  it('fiche sans donnée clinique : « Indisponible » (arabe : غير متاح), pas de contenu, catalogue toujours consultable', () => {
    const m = med('GLUCOPHAGE');
    const fr = render(m, 'fr');
    expect(fr).toContain('Indisponible');
    expect(fr).not.toContain('Contre-indications');
    expect(fr).toContain('GLUCOPHAGE');
    expect(render(m, 'ar')).toContain('غير متاح');
  });
  it('« Non vérifié » quand une référence a été examinée puis écartée', () => {
    expect(render(med('ZOLADEX', (m) => m.dose === 'm:10800'), 'fr')).toContain('Non vérifié');
  });
  it('circuit inconnu : aucune mention hospitalière trompeuse', () => {
    const unknown = index.meds.find((m) => m.r === undefined && m.h === undefined)!;
    expect(render(unknown, 'fr')).not.toContain('Circuit hospitalier');
  });
  it('effets indésirables affichés quand la fiche en contient (MAXILASE)', () => {
    expect(render(med('MAXILASE', (m) => m.f === 'SIROP'), 'fr')).toContain('Effets indésirables');
  });
});
