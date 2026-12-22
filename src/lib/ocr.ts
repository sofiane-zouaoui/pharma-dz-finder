import { createWorker, PSM, type Worker } from 'tesseract.js';
import type { OcrWord, Segment } from './match';
import { segmentLine } from './match';

export interface OcrPaths {
  workerPath?: string;
  corePath?: string;
  langPath?: string;
}

export type Progress = (p: { status: string; progress: number }) => void;

/** Chemins locaux (même origine) : aucun CDN, aucune image envoyée à un serveur tiers. */
export function browserPaths(base = import.meta.env.BASE_URL): OcrPaths {
  const abs = (p: string) => new URL(`${base}${p}`, globalThis.location.href).href;
  return { workerPath: abs('ocr/worker.min.js'), corePath: abs('ocr/core/'), langPath: abs('ocr/lang') };
}

export async function createOcr(langs: string[], paths: OcrPaths, onProgress?: Progress): Promise<Worker> {
  const worker = await createWorker(langs, 1, {
    ...paths,
    gzip: true,
    logger: (m) => onProgress?.({ status: m.status, progress: m.progress }),
  });
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    preserve_interword_spaces: '1',
    user_defined_dpi: '300',
  });
  return worker;
}

interface RawWord {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}
interface RawLine {
  words?: RawWord[];
}
interface RawPara {
  lines?: RawLine[];
}
interface RawBlock {
  paragraphs?: RawPara[];
}

/** Reconnaît une image et retourne les segments de texte (colonnes séparées). */
export async function recognizeSegments(
  worker: Worker,
  image: Parameters<Worker['recognize']>[0],
  imageIndex: number,
  psm: PSM = PSM.SINGLE_BLOCK,
  lineOffset = 0,
): Promise<Segment[]> {
  await worker.setParameters({ tessedit_pageseg_mode: psm });
  const { data } = await worker.recognize(image, {}, { blocks: true });
  const blocks = ((data as unknown as { blocks?: RawBlock[] | null }).blocks ?? []) as RawBlock[];
  const segments: Segment[] = [];
  let lineNo = lineOffset;
  for (const b of blocks)
    for (const p of b.paragraphs ?? [])
      for (const l of p.lines ?? []) {
        lineNo++;
        const words: OcrWord[] = (l.words ?? []).map((w) => ({
          text: w.text,
          conf: w.confidence,
          x0: w.bbox.x0,
          y0: w.bbox.y0,
          x1: w.bbox.x1,
          y1: w.bbox.y1,
        }));
        segments.push(...segmentLine(words, imageIndex, lineNo));
      }
  return segments;
}

export { PSM };
