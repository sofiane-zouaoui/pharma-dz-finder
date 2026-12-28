import { classifyForm } from '../../../src/lib/forms';
import { indexProducts, parseBdpm, type BdpmProduct } from '../../../src/lib/bdpm';
import type { Http } from '../http';
import { extractNotice, extractRcp } from '../extract';
import { htmlToText } from '../text';
import type { Excerpt, SourceDoc } from '../types';

export const BDPM_BASE = 'https://base-donnees-publique.medicaments.gouv.fr';
export const bdpmDocUrl = (cis: string) => `${BDPM_BASE}/medicament/${cis}/extrait`;

/** Fichiers officiels CIS_bdpm.txt + CIS_COMPO_bdpm.txt (ISO-8859-1, TSV) : composition, forme et voie de ~15 000 spécialités. */
export async function loadBdpm(http: Http): Promise<{ products: BdpmProduct[]; idx: Map<string, BdpmProduct[]> }> {
  const [cis, compo] = await Promise.all([
    http.get(`${BDPM_BASE}/download/file/CIS_bdpm.txt`, { encoding: 'latin1' }),
    http.get(`${BDPM_BASE}/download/file/CIS_COMPO_bdpm.txt`, { encoding: 'latin1' }),
  ]);
  if (cis.status !== 200 || compo.status !== 200) throw new Error(`fichiers BDPM indisponibles (HTTP ${cis.status}/${compo.status})`);
  const products = parseBdpm(cis.body, compo.body);
  if (products.length < 5000) throw new Error(`analyse BDPM suspecte (${products.length} produits)`);
  return { products, idx: indexProducts(products) };
}

export function productToDoc(p: BdpmProduct, retrievedAt: string, sections: Excerpt[] = []): SourceDoc {
  const fi = classifyForm(p.form);
  return {
    docId: `bdpm:${p.cis}`, source: 'bdpm', kind: 'rcp', url: bdpmDocUrl(p.cis), title: p.name, retrievedAt, language: 'fr',
    composition: p.actives.map((a) => ({ base: a.base, amount: a.amount })),
    form: p.form, family: fi.family, release: fi.release, routes: p.routes, sections, sourceId: p.cis,
  };
}

/** Texte → rubriques : RCP d'abord ; la notice complète seulement les rubriques absentes du RCP. */
export function sectionsFromText(text: string): { sections: Excerpt[]; kind: 'rcp' | 'notice' } {
  const rcp = extractRcp(text);
  const notice = extractNotice(text);
  const have = new Set(rcp.map((e) => e.key));
  const extra = notice.filter((e) => !have.has(e.key));
  return { sections: [...rcp, ...extra], kind: rcp.length ? 'rcp' : 'notice' };
}

export async function fetchBdpmDoc(http: Http, p: BdpmProduct): Promise<SourceDoc | null> {
  const res = await http.get(bdpmDocUrl(p.cis));
  if (res.status !== 200) return null;
  const text = htmlToText(res.body);
  const { sections, kind } = sectionsFromText(text);
  const doc = productToDoc(p, new Date().toISOString(), sections);
  doc.kind = kind;
  return doc;
}
