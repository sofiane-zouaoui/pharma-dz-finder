import { extractNotice, extractRcp } from './extract';
import type { Excerpt, Identity, SourceDoc } from './types';
import { htmlToText } from './text';
import { classifyForm } from '../../src/lib/forms';

/** PDF → texte brut (lignes reconstituées). pdfjs-dist est chargé à la demande : le navigateur du site n'en dépend pas. */
export async function pdfToText(data: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    let line = '';
    let lastY: number | null = null;
    const lines: string[] = [];
    for (const it of tc.items as Array<{ str: string; transform: number[]; hasEOL?: boolean }>) {
      const y = it.transform?.[5];
      if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) {
        lines.push(line.trim());
        line = '';
      }
      line += it.str + (it.hasEOL ? '\n' : ' ');
      lastY = y ?? lastY;
    }
    lines.push(line.trim());
    pages.push(lines.filter(Boolean).join('\n'));
  }
  await task.destroy();
  return pages.join('\n');
}

export type RawInput = { kind: 'pdf'; data: Uint8Array } | { kind: 'html' | 'text'; data: string };
export async function toText(inp: RawInput): Promise<string> {
  if (inp.kind === 'pdf') return pdfToText(inp.data);
  return inp.kind === 'html' ? htmlToText(inp.data) : inp.data;
}

/**
 * Document déposé manuellement (notice du fabricant, PDF téléchargé…) → SourceDoc.
 * `exact` = l'opérateur atteste que le document est celui du produit lui-même ; sinon il est traité comme « compatible »
 * seulement si l'opérateur fournit la composition, et jamais comme « exact ».
 */
export async function docFromInput(o: { input: RawInput; identity: Identity; title: string; url: string; kind: 'rcp' | 'notice'; language?: 'fr' | 'en'; exact?: boolean; now: string }): Promise<SourceDoc> {
  const text = await toText(o.input);
  const rcp = extractRcp(text);
  const sections: Excerpt[] = o.kind === 'rcp' || rcp.length ? rcp : [];
  const have = new Set(sections.map((s) => s.key));
  for (const e of extractNotice(text)) if (!have.has(e.key)) sections.push(e);
  const fi = classifyForm(o.identity.form);
  return {
    docId: `manufacturer:${o.url}`, source: 'manufacturer', kind: o.kind, url: o.url, title: o.title, retrievedAt: o.now, language: o.language ?? 'fr',
    composition: o.identity.activeKey.split(' ').length === (o.identity.strengths?.length ?? -1)
      ? o.identity.activeKey.split(' ').map((base, i) => ({ base, amount: o.identity.strengths![i] ?? null }))
      : [{ base: o.identity.activeKey, amount: o.identity.strengths?.[0] ?? null }],
    form: o.identity.form, family: fi.family, release: fi.release, routes: [o.identity.route], sections,
  };
}
