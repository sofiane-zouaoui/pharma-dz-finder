import type { Med } from './types';
import type { Index } from './data';
import { releaseLabel, ROUTE_LABEL } from './forms';

export type Level = 'strict' | 'dosage' | 'route' | 'other';

export interface DciGroup {
  level: Level;
  title: string;
  note: string;
  meds: Med[];
}

const sortMeds = (a: Med, b: Med) =>
  a.dose.localeCompare(b.dose, undefined, { numeric: true }) || a.nb.localeCompare(b.nb) || (a.lab ?? '').localeCompare(b.lab ?? '');

/**
 * Produits de même DCI (slug identique) issus UNIQUEMENT de la nomenclature, répartis en niveaux de prudence.
 * Aucun niveau n'affirme une équivalence thérapeutique : la substitution reste de la responsabilité du pharmacien.
 */
export function sameDciGroups(index: Index, med: Med): DciGroup[] {
  const all = (index.byDci.get(med.k) ?? []).filter((m) => m.i !== med.i);
  const strict: Med[] = [];
  const dosage: Med[] = [];
  const route: Med[] = [];
  const other: Med[] = [];
  const sameDose = (m: Med) => !!med.dose && !!m.dose && m.dose === med.dose;
  for (const m of all) {
    const sameRoute = m.route === med.route && med.route !== 'unknown' && med.route !== 'multiple';
    const sameForm = m.family === med.family && m.release === med.release;
    if (sameRoute && sameForm && sameDose(m)) strict.push(m);
    else if (sameRoute && sameForm) dosage.push(m);
    else if (sameRoute) route.push(m);
    else if (m.route === med.route && m.family === med.family && m.release === med.release && sameDose(m)) strict.push(m);
    else other.push(m);
  }
  const groups: DciGroup[] = [];
  const rel = releaseLabel(med.release);
  if (strict.length)
    groups.push({
      level: 'strict',
      title: 'Même dosage · même forme · même voie · même libération',
      note: `${med.g ?? 'dosage ?'} — ${med.family}, ${ROUTE_LABEL[med.route].toLowerCase()}, ${rel}. Correspondance sur les données de la nomenclature uniquement : la substitution reste à valider par le pharmacien.`,
      meds: strict.sort(sortMeds),
    });
  if (dosage.length)
    groups.push({
      level: 'dosage',
      title: 'Même forme et même voie — dosage différent ou non renseigné',
      note: 'Non interchangeables sans vérification du dosage.',
      meds: dosage.sort(sortMeds),
    });
  if (route.length)
    groups.push({
      level: 'route',
      title: 'Même voie — forme ou libération différente',
      note: 'Formes distinctes (ex. libération prolongée vs standard, comprimé vs gélule) : ne pas présenter comme équivalents.',
      meds: route.sort(sortMeds),
    });
  if (other.length)
    groups.push({
      level: 'other',
      title: 'Même DCI — autre voie d’administration',
      note: 'Voie d’administration différente.',
      meds: other.sort(sortMeds),
    });
  return groups;
}
