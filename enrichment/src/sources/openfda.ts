import type { Amount } from '../../../src/lib/bdpm';
import type { Http } from '../http';
import { routeEn } from './dailymed';
import type { Excerpt, SectionKey, SourceDoc } from '../types';

const FIELDS: Array<[string, SectionKey]> = [
  ['indications_and_usage', 'indications'], ['dosage_and_administration', 'timing'], ['contraindications', 'contraindications'],
  ['warnings_and_cautions', 'precautions'], ['warnings', 'precautions'], ['precautions', 'precautions'], ['pregnancy', 'precautions'],
  ['drug_interactions', 'interactions'], ['adverse_reactions', 'sideEffects'],
];
const MEAL_EN = /\b(with or without food|with food|without regard to (?:meals|food)|on an empty stomach|before meals|after meals|with meals)\b/i;
const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/^[A-Z ]{4,}\s+(?=\d|[A-Z][a-z])/, '').trim();

type Label = Record<string, unknown> & { openfda?: Record<string, string[]>; id?: string; effective_time?: string };
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

function parseIngredient(s: string): { base: string; amount: Amount | null } {
  const m = /^(.*?)\s+([\d.,]+)\s*(mg|g|mcg|ug|ml|\[?iu\]?|units?)\b/i.exec(s);
  if (!m) return { base: s.toLowerCase().trim(), amount: null };
  const v = parseFloat(m[2].replace(',', '.'));
  const u = m[3].toLowerCase();
  const mass: Record<string, number> = { mg: 1, g: 1000, ug: 0.001, mcg: 0.001 };
  return { base: m[1].toLowerCase().trim(), amount: mass[u] !== undefined ? { v: v * mass[u], unit: 'mg', perMl: false } : null };
}

/** Une étiquette openFDA → document. La forme n'est pas fournie de façon fiable : la correspondance reste « substance » sauf preuve contraire. */
export function openFdaToDoc(l: Label, retrievedAt: string): SourceDoc | null {
  const ofda = l.openfda ?? {};
  const ai = arr(l.active_ingredient);
  const composition = ai.length ? ai.map(parseIngredient) : arr(ofda.substance_name).map((n) => ({ base: n.toLowerCase(), amount: null }));
  if (!composition.length) return null;
  const sections: Excerpt[] = [];
  for (const [field, key] of FIELDS) {
    const t = arr(l[field]).map(clean).join('\n').trim();
    if (t.length > 5) sections.push({ key, text: t, ref: `openFDA ${field}` });
  }
  const dosage = arr(l.dosage_and_administration).join(' ') + ' ' + arr(l.clinical_pharmacology).join(' ');
  const meal = dosage.split(/(?<=[.!?])\s+/).filter((x) => MEAL_EN.test(x));
  if (meal.length) sections.push({ key: 'meals', text: meal.join(' '), ref: 'openFDA dosage/clinical_pharmacology (food)' });
  const cls = arr(ofda.pharm_class_epc)[0];
  if (cls) sections.push({ key: 'type', text: cls, ref: 'openFDA openfda.pharm_class_epc' });
  const routes = arr(ofda.route).map(routeEn).filter((r): r is NonNullable<ReturnType<typeof routeEn>> => !!r);
  return {
    docId: `openfda:${l.id ?? arr(ofda.spl_set_id)[0] ?? 'x'}`, source: 'openfda', kind: 'label',
    url: `https://api.fda.gov/drug/label.json?search=id:${l.id ?? ''}`, title: `${arr(ofda.brand_name)[0] ?? ''} ${arr(ofda.generic_name)[0] ?? ''}`.trim(),
    retrievedAt, language: 'en', composition, form: '', family: 'inconnue', release: 'STD', routes, sections, sourceId: arr(ofda.spl_set_id)[0],
  };
}

export async function searchOpenFda(http: Http, name: string, apiKey?: string): Promise<SourceDoc[]> {
  const q = encodeURIComponent(`openfda.generic_name:"${name.replace(/"/g, '')}"`);
  const url = `https://api.fda.gov/drug/label.json?search=${q}&limit=5${apiKey ? `&api_key=${apiKey}` : ''}`;
  const r = await http.get(url);
  if (r.status !== 200) return [];
  const j = JSON.parse(r.body) as { results?: Label[] };
  return (j.results ?? []).map((l) => openFdaToDoc(l, new Date().toISOString())).filter((d): d is SourceDoc => !!d);
}
