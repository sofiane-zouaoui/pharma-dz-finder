import { useCallback, useRef, useState } from 'react';
import type { Index } from '../lib/data';
import { extractAll, type Extracted, type Segment } from '../lib/match';

export type Phase = 'idle' | 'running' | 'review' | 'results';

export interface ScanState {
  phase: Phase;
  status: string;
  pct: number;
  fileIdx: number;
  fileTotal: number;
  items: Extracted[];
  error: string | null;
  arabic: boolean;
}

const initial: ScanState = {
  phase: 'idle',
  status: '',
  pct: 0,
  fileIdx: 0,
  fileTotal: 0,
  items: [],
  error: null,
  arabic: false,
};

const STATUS_FR: Record<string, string> = {
  'loading tesseract core': 'Chargement du moteur OCR (local)…',
  'initializing tesseract': 'Initialisation…',
  'initialized tesseract': 'Initialisation…',
  'loading language traineddata': 'Chargement des langues…',
  'loaded language traineddata': 'Chargement des langues…',
  'initializing api': 'Initialisation…',
  'initialized api': 'Initialisation…',
  'recognizing text': 'Lecture de la capture',
};

const MAX_FILES = 20;

export function useScanner(index: Index | null) {
  const [state, setState] = useState<ScanState>(initial);
  const busy = useRef(false);

  const patch = useCallback((p: Partial<ScanState>) => setState((s) => ({ ...s, ...p })), []);

  const start = useCallback(
    async (filesIn: File[]) => {
      if (!index || busy.current) return;
      const files = filesIn.filter((f) => f.type.startsWith('image/')).slice(0, MAX_FILES);
      if (!files.length) {
        patch({ error: 'Aucune image valide sélectionnée.' });
        return;
      }
      busy.current = true;
      const arabic = state.arabic;
      setState((s) => ({ ...s, phase: 'running', error: null, items: [], fileIdx: 0, fileTotal: files.length, pct: 0, status: 'Préparation…' }));
      let worker: Awaited<ReturnType<typeof import('../lib/ocr').createOcr>> | null = null;
      try {
        // OCR chargé à la demande : n'alourdit pas le démarrage de l'application
        const [ocr, prep] = await Promise.all([import('../lib/ocr'), import('../lib/preprocess')]);
        let current = 0;
        worker = await ocr.createOcr(arabic ? ['fra', 'eng', 'ara'] : ['fra', 'eng'], ocr.browserPaths(), (p) => {
          const label = STATUS_FR[p.status] ?? p.status;
          const isRead = p.status === 'recognizing text';
          setState((s) => ({
            ...s,
            status: isRead ? `${label} ${current + 1}/${files.length}…` : label,
            pct: isRead ? Math.round(p.progress * 100) : s.pct,
          }));
        });
        const all: Segment[] = [];
        for (let i = 0; i < files.length; i++) {
          current = i;
          setState((s) => ({ ...s, fileIdx: i, pct: 0 }));
          const canvas = await prep.prepareImage(files[i]);
          let segs = await ocr.recognizeSegments(worker, canvas, i, ocr.PSM.SINGLE_BLOCK);
          if (extractAll(index, segs).filter((x) => x.status !== 'none').length === 0) {
            // repli : texte épars (captures très aérées / multi-colonnes)
            segs = segs.concat(await ocr.recognizeSegments(worker, canvas, i, ocr.PSM.SPARSE_TEXT, 10000));
          }
          all.push(...segs);
          canvas.width = canvas.height = 0; // libère la mémoire ; aucune capture n'est conservée
        }
        await worker.terminate();
        worker = null;
        const items = extractAll(index, all);
        setState((s) => ({
          ...s,
          phase: 'review',
          items,
          status: '',
          error: items.length ? null : 'Aucun nom de médicament lisible dans ces captures.',
        }));
      } catch (e) {
        if (worker) await worker.terminate().catch(() => undefined);
        setState((s) => ({
          ...s,
          phase: 'idle',
          error: `Échec de l’OCR : ${e instanceof Error ? e.message : String(e)}. Le moteur OCR se télécharge à la première utilisation (connexion requise une fois).`,
        }));
      } finally {
        busy.current = false;
      }
    },
    [index, patch, state.arabic],
  );

  const setSelected = useCallback(
    (id: string, medId: string | null) =>
      setState((s) => ({ ...s, items: s.items.map((x) => (x.id === id ? { ...x, selected: medId } : x)) })),
    [],
  );
  const setQty = useCallback(
    (id: string, qty: number | null) => setState((s) => ({ ...s, items: s.items.map((x) => (x.id === id ? { ...x, qty, qtyFrom: null } : x)) })),
    [],
  );
  const remove = useCallback(
    (id: string) => setState((s) => ({ ...s, items: s.items.filter((x) => x.id !== id) })),
    [],
  );
  const setPhase = useCallback((phase: Phase) => patch({ phase }), [patch]);
  const reset = useCallback(() => setState((s) => ({ ...initial, arabic: s.arabic })), []);
  const setArabic = useCallback((arabic: boolean) => patch({ arabic }), [patch]);

  return { state, start, setSelected, setQty, remove, setPhase, reset, setArabic };
}
