import type { Route } from '../../../src/lib/types';
import type { Amount } from '../../../src/lib/bdpm';
import type { Http } from '../http';
import { decodeEntities, htmlToText } from '../text';
import type { Excerpt, SectionKey, SourceDoc } from '../types';

const BASE = 'https://dailymed.nlm.nih.gov/dailymed/services/v2';
const LOINC: Record<string, SectionKey> = {
  '34067-9': 'indications', '34068-7': 'timing', '34070-3': 'contraindications', '43685-7': 'precautions',
  '34071-1': 'precautions', '34073-7': 'interactions', '34084-4': 'sideEffects',
};
const MEAL_EN = /\b(with or without food|with food|without regard to (?:meals|food)|on an empty stomach|before meals|after meals|with meals|taken with|food (?:effect|increases|decreases|has))\b/i;

const ROUTE_EN: Array<[RegExp, Route]> = [
  [/ORAL|SUBLINGUAL|BUCCAL/, 'oral'], [/INTRAVENOUS|INTRAMUSCULAR|SUBCUTANEOUS|INTRADERMAL|INTRATHECAL|PARENTERAL|EPIDURAL|INTRAVITREAL/, 'parenteral'],
  [/TOPICAL|TRANSDERMAL|CUTANEOUS/, 'dermal'], [/OPHTHALMIC/, 'ophthalmic'], [/OTIC/, 'otic'], [/NASAL/, 'nasal'],
  [/RESPIRATORY|INHALATION/, 'inhalation'], [/RECTAL/, 'rectal'], [/VAGINAL/, 'vaginal'],
];
export const routeEn = (s: string): Route | null => ROUTE_EN.find(([re]) => re.test(s.toUpperCase()))?.[1] ?? null;

/** Forme américaine → famille/libération du catalogue. */
export function engForm(d: string): { family: string; release: string } {
  const u = d.toUpperCase();
  const flags = new Set<string>();
  if (/EXTENDED.?RELEASE|CONTROLLED.?RELEASE|SUSTAINED/.test(u)) flags.add('LP');
  if (/DELAYED.?RELEASE|ENTERIC/.test(u)) flags.add('GR');
  if (/ORALLY DISINTEGRATING/.test(u)) flags.add('OD');
  if (/CHEWABLE/.test(u)) flags.add('CHEW');
  if (/EFFERVESCENT/.test(u)) flags.add('EFF');
  const release = flags.size ? [...flags].sort().join('+') : 'STD';
  let family = u.toLowerCase();
  if (/TABLET|CAPLET/.test(u)) family = 'comprime';
  else if (/SOFTGEL|CAPSULE, LIQUID|SOFT/.test(u)) family = 'capsule';
  else if (/CAPSULE/.test(u)) family = 'gelule';
  else if (/SYRUP/.test(u)) family = 'sirop';
  else if (/SUSPENSION/.test(u) && /ORAL/.test(u)) family = 'suspension buvable';
  else if (/SOLUTION/.test(u) && /ORAL/.test(u)) family = 'solution buvable';
  else if (/CREAM/.test(u)) family = 'creme';
  else if (/OINTMENT/.test(u)) family = 'pommade';
  else if (/\bGEL\b/.test(u)) family = 'gel';
  else if (/SUPPOSITORY/.test(u)) family = 'suppositoire';
  else if (/IMPLANT/.test(u)) family = 'implant';
  else if (/POWDER.*(INJECTION|SOLUTION)|LYOPHILIZED/.test(u)) family = 'poudre injectable';
  else if (/INJECTION|INFUSION/.test(u)) family = 'solution injectable/perfusion';
  else if (/DROPS|OPHTHALMIC/.test(u)) family = 'collyre';
  return { family, release };
}

const attr = (s: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(s)?.[1];
function amountOf(block: string): Amount | null {
  const num = /<numerator\b[^>]*>/.exec(block)?.[0];
  if (!num) return null;
  const v = parseFloat(attr(num, 'value') ?? '');
  const u = (attr(num, 'unit') ?? '').toLowerCase();
  if (!isFinite(v)) return null;
  const mass: Record<string, number> = { mg: 1, g: 1000, ug: 0.001, mcg: 0.001 };
  let out: Amount = mass[u] !== undefined ? { v: v * mass[u], unit: 'mg', perMl: false } : { v, unit: u.replace(/[[\]]/g, '').replace(/^iu$/, 'ui'), perMl: false };
  const den = /<denominator\b[^>]*>/.exec(block)?.[0];
  if (den) {
    const dv = parseFloat(attr(den, 'value') ?? '1');
    const du = (attr(den, 'unit') ?? '').toLowerCase();
    if (du === 'ml' && dv > 0) out = { ...out, v: out.v / dv, perMl: true };
  }
  return out;
}

/** Découpe les <section> (imbriquées) d'un SPL avec leur code LOINC. */
export function splitSplSections(xml: string): Array<{ code: string; body: string }> {
  const out: Array<{ code: string; body: string }> = [];
  const stack: number[] = [];
  const re = /<section\b|<\/section>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    if (m[0] === '<section') stack.push(m.index);
    else {
      const start = stack.pop();
      if (start === undefined) continue;
      const chunk = xml.slice(start, m.index + m[0].length);
      const code = /<code\b[^>]*\bcode="([\d-]+)"/.exec(chunk)?.[1];
      if (code) out.push({ code, body: chunk });
    }
  }
  return out;
}

export function parseSpl(xml: string, setid: string, retrievedAt: string): SourceDoc[] {
  const title = htmlToText(/<title>([\s\S]*?)<\/title>/.exec(xml)?.[1] ?? setid).replace(/\s+/g, ' ');
  const secs = splitSplSections(xml);
  const sections: Excerpt[] = [];
  for (const s of secs) {
    const key = LOINC[s.code];
    const text = htmlToText(s.body.replace(/<code\b[^>]*\/>/g, '').replace(/<title>[\s\S]*?<\/title>/, ''));
    if (key && text.length > 5) sections.push({ key, text, ref: `SPL LOINC ${s.code}` });
    if (s.code === '34090-1' || s.code === '34068-7') {
      const meal = text.split(/(?<=[.!?])\s+/).filter((x) => MEAL_EN.test(x));
      if (meal.length) sections.push({ key: 'meals', text: meal.join(' '), ref: `SPL LOINC ${s.code} (food)` });
    }
  }
  const products = xml.split(/<manufacturedProduct\b/).slice(1);
  const docs: SourceDoc[] = [];
  products.forEach((p, i) => {
    const form = decodeEntities(/<formCode\b[^>]*displayName="([^"]+)"/.exec(p)?.[1] ?? '');
    const routes = [...p.matchAll(/<routeCode\b[^>]*displayName="([^"]+)"/g)].map((r) => routeEn(r[1])).filter((r): r is Route => !!r);
    const composition: SourceDoc['composition'] = [];
    for (const ing of p.matchAll(/<ingredient\b[^>]*classCode="(ACTIB|ACTIM|ACTIR)"[^>]*>([\s\S]*?)<\/ingredient>/g)) {
      const moiety = /<activeMoiety>[\s\S]*?<name>([^<]+)<\/name>/.exec(ing[2])?.[1] ?? /<ingredientSubstance>[\s\S]*?<name>([^<]+)<\/name>/.exec(ing[2])?.[1];
      if (!moiety) continue;
      composition.push({ base: decodeEntities(moiety).toLowerCase().trim(), amount: amountOf(ing[2]) });
    }
    if (!composition.length) return;
    const ef = engForm(form);
    docs.push({
      docId: `dailymed:${setid}#${i}`, source: 'dailymed', kind: 'spl', url: `https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=${setid}`,
      title, retrievedAt, language: 'en', composition, form, family: ef.family, release: ef.release, routes, sections, sourceId: setid,
    });
  });
  return docs;
}

export async function searchDailyMed(http: Http, name: string): Promise<Array<{ setid: string; title: string }>> {
  const r = await http.get(`${BASE}/spls.json?drug_name=${encodeURIComponent(name)}&pagesize=25`);
  if (r.status !== 200) return [];
  const j = JSON.parse(r.body) as { data?: Array<{ setid: string; title: string }> };
  return (j.data ?? []).map((d) => ({ setid: d.setid, title: d.title }));
}
export async function fetchSpl(http: Http, setid: string): Promise<SourceDoc[]> {
  const r = await http.get(`${BASE}/spls/${setid}.xml`);
  return r.status === 200 ? parseSpl(r.body, setid, new Date().toISOString()) : [];
}
