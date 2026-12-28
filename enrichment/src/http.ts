import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface HttpOpts {
  cacheDir: string;
  offline?: boolean; // n'utilise que le cache (aucun appel réseau)
  retries?: number;
  minIntervalMs?: number; // limite de débit par hôte
  fetchImpl?: typeof fetch;
  log?: (msg: string) => void;
  sleep?: (ms: number) => Promise<void>;
}
export interface HttpResult {
  status: number;
  body: string;
  cached: boolean;
}

/** Client HTTP avec cache disque (clé = URL), nouvelles tentatives (réseau, 429, 5xx), limite de débit par hôte, mode hors-ligne. */
export function createHttp(o: HttpOpts) {
  mkdirSync(o.cacheDir, { recursive: true });
  const f = o.fetchImpl ?? fetch;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const last = new Map<string, number>();
  const retries = o.retries ?? 3;
  const path = (url: string) => join(o.cacheDir, createHash('sha1').update(url).digest('hex') + '.json');

  async function get(url: string, opts: { headers?: Record<string, string>; encoding?: 'utf-8' | 'latin1' } = {}): Promise<HttpResult> {
    const file = path(url);
    if (existsSync(file)) {
      const c = JSON.parse(readFileSync(file, 'utf8')) as { status: number; body: string };
      return { ...c, cached: true };
    }
    if (o.offline) throw new Error(`hors-ligne : document absent du cache (${url})`);
    const host = new URL(url).host;
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const wait = Math.max(0, (last.get(host) ?? 0) + (o.minIntervalMs ?? 500) - Date.now());
      if (wait) await sleep(wait);
      last.set(host, Date.now());
      try {
        const res = await f(url, { headers: { 'user-agent': 'PharmaDZ-Finder-enrichment/1.0', accept: '*/*', ...opts.headers } });
        if (res.status === 429 || res.status >= 500) {
          const ra = Number(res.headers.get('retry-after')) * 1000 || 0;
          lastErr = new Error(`HTTP ${res.status}`);
          if (attempt < retries) {
            o.log?.(`retry ${attempt + 1}/${retries} ${url} (${res.status})`);
            await sleep(Math.max(ra, 1000 * 2 ** attempt));
            continue;
          }
          throw lastErr;
        }
        const buf = new Uint8Array(await res.arrayBuffer());
        const body = new TextDecoder(opts.encoding ?? 'utf-8').decode(buf);
        if (res.status === 200 || res.status === 404) writeFileSync(file, JSON.stringify({ url, status: res.status, fetchedAt: new Date().toISOString(), body }));
        return { status: res.status, body, cached: false };
      } catch (e) {
        lastErr = e;
        if (attempt < retries) {
          o.log?.(`retry ${attempt + 1}/${retries} ${url} (${(e as Error).message})`);
          await sleep(1000 * 2 ** attempt);
        }
      }
    }
    throw new Error(`échec réseau après ${retries + 1} essais : ${url} — ${(lastErr as Error)?.message}`);
  }
  return { get, cachePath: path };
}
export type Http = ReturnType<typeof createHttp>;
