/**
 * Client de la passerelle API (worker/worker.js). Désactivé tant que VITE_API_BASE n'est pas défini au build
 * (ex. https://pharmadz-api.<compte>.workers.dev). Appel UNIQUEMENT sur action de l'utilisateur ; résultats mis en cache mémoire.
 * Les réponses sont des candidats documentaires (needs_review) : jamais des informations cliniques vérifiées.
 */
export interface ApiItem {
  id: string;
  name?: string;
  form?: string;
  holder?: string;
  marketed?: boolean;
  url?: string;
  composition?: Array<{ substance?: string; dosage?: string; reference?: string; nature?: string }>;
}
export interface ApiSource {
  source: string;
  label: string;
  ok: boolean;
  count: number;
  items: ApiItem[];
  error?: string;
  retry_after?: string;
  too_broad?: boolean;
}
export interface ApiResult {
  state: 'ok' | 'error';
  sources: ApiSource[];
  warning?: string;
  message?: string;
}

const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '');
export const apiEnabled = !!BASE;

const cache = new Map<string, Promise<ApiResult>>();

export function fetchCandidates(q: string, fetchImpl: typeof fetch = fetch, base = BASE): Promise<ApiResult> {
  const key = q.trim().toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const p = (async (): Promise<ApiResult> => {
    if (!base) return { state: 'error', sources: [], message: 'API non configurée' };
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 12000);
      const res = await fetchImpl(`${base}/api/source-search?q=${encodeURIComponent(q.trim())}`, { signal: ctl.signal });
      clearTimeout(timer);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) return { state: 'error', sources: body?.sources ?? [], message: body?.error ?? `HTTP ${res.status}` };
      return { state: 'ok', sources: body.sources ?? [], warning: body.warning };
    } catch (e) {
      return { state: 'error', sources: [], message: e instanceof Error && e.name === 'AbortError' ? 'délai dépassé' : 'réseau indisponible' };
    }
  })();
  cache.set(key, p);
  // une erreur ne doit pas rester en cache : nouvel essai possible
  p.then((r) => r.state === 'error' && cache.delete(key));
  return p;
}
