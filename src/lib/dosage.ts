/**
 * Dosage canonique : permet de comparer "10MG", "10 mg", "0,01 G" ou "1 G" / "1000 MG".
 * Les masses sont converties en µg ; les autres unités sont conservées telles quelles.
 */
const MASS: Record<string, number> = { g: 1e6, mg: 1e3, ug: 1, mcg: 1, µg: 1, μg: 1 };

function canonPart(part: string): string {
  const p = part.trim().toLowerCase().replace(/\s+/g, '').replace(/,/g, '.').replace(/\.$/, '');
  const m = /^(\d+(?:\.\d+)?)(g|mg|ug|mcg|µg|μg)$/.exec(p);
  if (m) return `m:${Math.round(parseFloat(m[1]) * MASS[m[2]] * 1000) / 1000}`;
  return p.replace(/\biu\b/g, 'ui').replace(/(\d)iu$/, '$1ui').replace(/u\.i\.?/g, 'ui');
}

export function canonDosage(g: string | undefined | null): string {
  if (!g) return '';
  return g
    .split('/')
    .map(canonPart)
    .filter(Boolean)
    .join('/');
}

/** Extrait les dosages visibles dans un texte libre (OCR). */
export function extractDosages(text: string): string[] {
  const out: string[] = [];
  const re = /(\d+(?:[.,]\d+)?)\s*(mg|g|µg|μg|mcg|ug|ml|ui|iu|%|mui|meq|mmol)(?![a-z])/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(canonPart(`${m[1]}${m[2]}`));
  return out;
}

/**
 * Dosage « principal » d'une ligne de catalogue : retire les astérisques, les alternatives (« OU 250MG/5ML… »,
 * « - 500MG/10ML ») et les parenthèses d'équivalence. Le texte d'origine reste conservé tel quel dans les données.
 */
export function primaryDose(g: string | undefined | null): string {
  if (!g) return '';
  let s = g.replace(/\*+/g, ' ').trim();
  s = s.split(/\s+(?:OU|ET\/OU)\s+|\s+-\s+|;/i)[0];
  s = s.replace(/\(.*$/, '').trim();
  return s;
}
