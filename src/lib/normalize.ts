/** Normalisation de recherche : minuscules, sans accents, chiffres/lettres séparés, virgule décimale → point. */
export function norm(input: string | undefined | null): string {
  if (!input) return '';
  let s = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // accents latins
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // tashkeel + tatweel arabes
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[µμ]/g, 'u')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  s = s.replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2');
  s = s.replace(/[^a-z0-9.\u0600-\u06FF]+/g, ' ');
  s = s.replace(/(?<!\d)\.|\.(?!\d)/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

export function words(input: string | undefined | null): string[] {
  const n = norm(input);
  return n ? n.split(' ') : [];
}

export const isNumeric = (t: string) => /^[0-9.]+$/.test(t);

/** Distance de Levenshtein bornée (retourne max+1 si dépassée). */
export function levenshtein(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  if (!la) return lb;
  if (!lb) return la;
  let prev = new Array<number>(lb + 1);
  let cur = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[lb];
}

/** Similarité 0..1 entre deux chaînes déjà normalisées. */
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  const maxDist = Math.ceil(longest * 0.5);
  const d = levenshtein(a, b, maxDist);
  if (d > maxDist) return 0;
  return 1 - d / longest;
}
