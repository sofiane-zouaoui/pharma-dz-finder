import { norm } from './normalize';

/** Mots de sels/hydrates retirés pour comparer la substance « base » (CIPROFLOXACINE CHLORHYDRATE ≡ ciprofloxacine). */
const SALT = new Set([
  'chlorhydrate', 'dichlorhydrate', 'hydrochlorure', 'chlorure', 'sulfate', 'sulphate', 'besilate', 'maleate', 'fumarate',
  'tartrate', 'citrate', 'acetate', 'succinate', 'mesilate', 'phosphate', 'nitrate', 'bromhydrate', 'bromure', 'sodique',
  'sodium', 'calcique', 'calcium', 'potassique', 'potassium', 'magnesium', 'trihydrate', 'monohydrate', 'dihydrate',
  'hemihydrate', 'anhydre', 'hydrate', 'tert', 'ter', 'butylamine', 'erbumine', 'tromethamine', 'trometamol', 'de', 'd', 'du', 'la', 'le', 'en', 'et', 'exprime', 'base',
]);
const SYN: Record<string, string> = { alfa: 'alpha', sulphate: 'sulfate' };

/**
 * Clé de substance active : mots du principe actif (sels, hydrates et mots de liaison retirés), triés.
 * Gère « X SEL EXPRIME EN X », « X SOUS FORME DE SEL » et les variantes d'orthographe (alfa/alpha).
 */
export function baseKey(name: string | undefined | null): string {
  let n = norm(name);
  if (!n) return '';
  const e = n.indexOf(' exprime en ');
  if (e >= 0) n = n.slice(e + ' exprime en '.length);
  const s = n.indexOf(' sous forme de ');
  if (s >= 0) n = n.slice(0, s);
  const toks = n
    .split(' ')
    .map((t) => SYN[t] ?? t)
    .filter((t) => t && !/^[0-9.]+$/.test(t) && !SALT.has(t));
  const uniq = [...new Set(toks)].sort();
  return uniq.length ? uniq.join(' ') : n;
}
