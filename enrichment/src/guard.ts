/**
 * Garde-fou de fidélité : une reformulation/traduction ne doit introduire AUCUN nombre absent de la source,
 * et la version arabe doit contenir exactement les mêmes nombres que la version française.
 */
const AR_DIGITS: Record<string, string> = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };

export function numbersOf(text: string): string[] {
  const t = text
    .replace(/[٠-٩۰-۹]/g, (c) => AR_DIGITS[c] ?? c)
    .replace(/[٫،]/g, ',')
    .replace(/(\d)\s(\d{3})(?!\d)/g, '$1$2') // 20 000 → 20000
    .replace(/(\d),(\d)/g, '$1.$2');
  const out: string[] = [];
  for (const m of t.matchAll(/\d+(?:\.\d+)?/g)) out.push(String(parseFloat(m[0]))); // 0,50 ≡ 0.5 ; 05 ≡ 5
  return out;
}

const multiset = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return m;
};

export interface GuardResult {
  ok: boolean;
  issues: string[];
}

/** source : texte(s) d'origine ; fr/ar : texte produit. Nombres « invention » = présents dans fr mais pas dans la source. */
export function guardTranslation(source: string, fr: string, ar?: string): GuardResult {
  const issues: string[] = [];
  const src = new Set(numbersOf(source));
  const frN = numbersOf(fr);
  for (const n of new Set(frN)) if (!src.has(n)) issues.push(`nombre « ${n} » absent de la source (français)`);
  if (ar !== undefined) {
    const a = multiset(numbersOf(ar));
    const f = multiset(frN);
    for (const [n, c] of f) if ((a.get(n) ?? 0) !== c) issues.push(`nombre « ${n} » : ${c}× en français, ${a.get(n) ?? 0}× en arabe`);
    for (const [n, c] of a) if (!f.has(n)) issues.push(`nombre « ${n} » (${c}×) présent seulement en arabe`);
  }
  return { ok: issues.length === 0, issues };
}

/** Unités critiques : si le français cite une unité, l'arabe doit en citer l'équivalent. */
const UNITS: Array<[RegExp, RegExp, string]> = [
  [/\bmg\b/i, /ملغ|مغ|ملجم|mg/i, 'mg'],
  [/\bml\b/i, /مل|ml/i, 'ml'],
  [/\bµg|mcg|\bmicrogramme/i, /ميكروغرام|مكغ|µg|mcg/i, 'µg'],
  [/\bUI\b|U\.CEIP|\bU\b/, /وحدة|UI|U\b/i, 'UI'],
];
export function guardUnits(fr: string, ar: string): GuardResult {
  const issues: string[] = [];
  for (const [f, a, name] of UNITS) if (f.test(fr) && !a.test(ar)) issues.push(`unité « ${name} » citée en français mais introuvable en arabe`);
  return { ok: issues.length === 0, issues };
}

const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const stems = (t: string) => fold(t).match(/[a-z]{5,}/g)?.map((w) => w.slice(0, 6)) ?? [];

/**
 * Ancrage lexical : chaque phrase française produite doit s'appuyer sur le texte source (au moins 60 % de ses mots significatifs y figurent,
 * comparés par racine de 6 lettres). Détecte l'ajout d'informations absentes de l'extrait. Complète le contrôle des nombres ; ne remplace pas la relecture.
 * Applicable seulement quand la source est en français (une source anglaise est traduite : les mots diffèrent).
 */
export function guardGrounding(source: string, frItems: string[]): GuardResult {
  const have = new Set(stems(source));
  const issues: string[] = [];
  for (const it of frItems) {
    const w = stems(it);
    if (w.length < 3) continue;
    const hit = w.filter((x) => have.has(x)).length / w.length;
    if (hit < 0.6) issues.push(`phrase non ancrée dans la source (${Math.round(hit * 100)} %) : « ${it.slice(0, 70)} »`);
  }
  return { ok: issues.length === 0, issues };
}
