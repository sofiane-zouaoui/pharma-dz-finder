import { norm } from '../../src/lib/normalize';

/** DCI françaises ≠ noms américains (USAN) utilisés par DailyMed / openFDA. */
export const FR_TO_US: Record<string, string> = {
  paracetamol: 'acetaminophen', adrenaline: 'epinephrine', noradrenaline: 'norepinephrine', salbutamol: 'albuterol',
  clavulanique: 'clavulanate potassium', 'acide clavulanique': 'clavulanate potassium', ciclosporine: 'cyclosporine', rifampicine: 'rifampin', amoxicilline: 'amoxicillin', ciprofloxacine: 'ciprofloxacin',
  ibuprofene: 'ibuprofen', metformine: 'metformin', gosereline: 'goserelin', diosmine: 'diosmin', 'alpha amylase': 'amylase',
  furosemide: 'furosemide', glibenclamide: 'glyburide', 'acide acetylsalicylique': 'aspirin', retinol: 'vitamin a',
  vitamine: 'vitamin', cefalexine: 'cephalexin', cefuroxime: 'cefuroxime', ceftriaxone: 'ceftriaxone', lidocaine: 'lidocaine',
};
const US_TO_FR = Object.fromEntries(Object.entries(FR_TO_US).map(([f, u]) => [u, f]));

/** Noms à essayer pour une substance (français) : table, puis graphies voisines. La correspondance finale est vérifiée sur la composition. */
export function usCandidates(frName: string): string[] {
  const n = norm(frName);
  const out = new Set<string>();
  if (FR_TO_US[n]) out.add(FR_TO_US[n]);
  out.add(n);
  out.add(n.replace(/ine$/, 'in'));
  out.add(n.replace(/ene$/, 'en'));
  out.add(n.replace(/e$/, ''));
  out.add(n.replace(/ique$/, 'ic'));
  return [...out].filter(Boolean);
}

/** Clé « lâche » pour comparer des substances françaises et anglaises (mot à mot). */
export function looseToken(t: string): string {
  const n = norm(t).replace(/ /g, '');
  const fr = US_TO_FR[n] ?? n;
  return fr.replace(/ine$/, 'in').replace(/ene$/, 'en').replace(/ique$/, 'ic').replace(/e$/, '');
}
export const looseSet = (key: string) => [...new Set(key.split(' ').filter(Boolean).map(looseToken))].sort().join(' ');

/** Principes actifs d'une clé de substances (mots triés) : le mot « acide » seul n'est pas une substance (acide clavulanique → clavulanique). */
export function activeNames(activeKey: string): string[] {
  return activeKey.split(' ').filter((t) => t && t !== 'acide');
}
/** Noms à interroger côté DailyMed/openFDA : association → le premier nom américain de CHAQUE principe actif ; le rapprochement exige ensuite la composition complète. */
export function usNamesFor(activeKey: string, cap = 2): string[] {
  const acts = activeNames(activeKey);
  return acts.length > 1 ? acts.map((a) => usCandidates(a)[0]) : usCandidates(acts[0] ?? '').slice(0, cap);
}
